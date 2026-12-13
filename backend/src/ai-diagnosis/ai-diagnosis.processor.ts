import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { AiDiagnosisService } from './ai-diagnosis.service';
import { AiDiagnosisAnalyzerService } from './ai-diagnosis-analyzer.service';
import { ChatGateway } from '../chat/chat.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/notification.entity';

interface AnalyzeDiagnosisJobData {
  diagnosisId: number;
  userId: number;
  images: string[];
  symptoms: string[];
}

// Concurrency > 1: a farmer's retry enqueues a second job while the first
// may still be burning its deadline — with concurrency 1 the retry would
// queue behind it and blow the client's 90s polling window.
@Processor('ai-diagnosis-queue', { concurrency: 3 })
export class AiDiagnosisProcessor extends WorkerHost {
  private readonly logger = new Logger(AiDiagnosisProcessor.name);

  constructor(
    private readonly aiDiagnosisService: AiDiagnosisService,
    private readonly analyzerService: AiDiagnosisAnalyzerService,
    private readonly chatGateway: ChatGateway,
    private readonly notificationsService: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    if (job.name !== 'analyze-diagnosis') {
      return;
    }

    const { diagnosisId, userId, images, symptoms } =
      job.data as AnalyzeDiagnosisJobData;
    this.logger.log(`Analyzing AI diagnosis ${diagnosisId} (job ${job.id})...`);

    try {
      const result = await this.analyzerService.diagnose(images, symptoms);
      await this.aiDiagnosisService.applyResult(diagnosisId, result);

      this.chatGateway.notifyUser(userId, 'aiDiagnosisStatusUpdate', {
        id: diagnosisId,
        status: 'READY',
      });
      await this.notificationsService.createNotification(
        userId,
        'AI diagnosis ready',
        `Your AI diagnosis is ready: ${result.analysisResult}.`,
        NotificationType.AI_READY,
        'AiDiagnosis',
        String(diagnosisId),
      );

      return { success: true, diagnosisId };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`AI diagnosis ${diagnosisId} failed`, err);
      await this.aiDiagnosisService.markFailed(diagnosisId, message);

      this.chatGateway.notifyUser(userId, 'aiDiagnosisStatusUpdate', {
        id: diagnosisId,
        status: 'FAILED',
      });
      await this.notificationsService.createNotification(
        userId,
        'AI diagnosis failed',
        'We could not complete your AI diagnosis. Please try again.',
        NotificationType.SYSTEM,
        'AiDiagnosis',
        String(diagnosisId),
      );

      return { success: false, diagnosisId };
    }
  }

  /**
   * Job-level failures that bypass `process()`'s own catch — worker crash,
   * stalled job exceeding `maxStalledJobs`, or an unexpected throw. Without
   * this the row stayed PENDING forever and the client only ever saw the
   * polling timeout.
   */
  @OnWorkerEvent('failed')
  async onJobFailed(job: Job, error: Error | string): Promise<void> {
    const diagnosisId = (job.data as AnalyzeDiagnosisJobData | undefined)
      ?.diagnosisId;
    if (!diagnosisId) return;
    const reason =
      error instanceof Error ? error.message : String(error || 'Job failed');
    try {
      // PENDING-only guard: the job can fail after applyResult (e.g. a
      // notification error) and an already-READY diagnosis must survive.
      await this.aiDiagnosisService.markFailedIfPending(diagnosisId, reason);
    } catch (err) {
      this.logger.error(
        `Could not mark AI diagnosis ${diagnosisId} failed after job failure`,
        err,
      );
    }
  }
}
