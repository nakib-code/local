import { Repository } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';

jest.mock('../meilisearch/meilisearch.service', () => ({
  MeilisearchService: class MeilisearchService {},
}));

import { AlertsService } from './alerts.service';
import { Alert, AlertActionType, AlertSeverity } from './alert.entity';
import { AlertActionLog } from './alert-action-log.entity';
import { MeilisearchService } from '../meilisearch/meilisearch.service';

describe('AlertsService', () => {
  let service: AlertsService;
  let alertRepo: Partial<Repository<Alert>>;
  let logRepo: Partial<Repository<AlertActionLog>>;
  let alertsQueue: Partial<Queue>;
  let meilisearch: Partial<MeilisearchService>;

  beforeEach(() => {
    alertRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOneBy: jest.fn(),
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((entity) => Promise.resolve({ id: 1, ...entity })),
    };
    logRepo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn().mockImplementation((entity) => Promise.resolve({ id: 1, ...entity })),
    };
    alertsQueue = {
      add: jest.fn().mockResolvedValue({} as any),
    };
    meilisearch = {
      search: jest.fn().mockResolvedValue(null),
      indexDocument: jest.fn().mockResolvedValue({} as any),
      deleteDocument: jest.fn().mockResolvedValue({} as any),
    };

    service = new AlertsService(
      alertRepo as Repository<Alert>,
      logRepo as Repository<AlertActionLog>,
      alertsQueue as Queue,
      meilisearch as MeilisearchService,
    );
  });

  it('getActiveAlerts queries active alerts', async () => {
    await service.getActiveAlerts(AlertSeverity.HIGH);
    expect(alertRepo.find).toHaveBeenCalledWith({
      where: { isActive: true, severity: AlertSeverity.HIGH },
      order: { createdAt: 'DESC' },
    });
  });

  it('recordAction throws if alert not found', async () => {
    (alertRepo.findOneBy as jest.Mock).mockResolvedValue(null);
    await expect(
      service.recordAction(999, 1, AlertActionType.MANAGE),
    ).rejects.toThrow(NotFoundException);
  });

  it('recordAction enqueues log-alert-action job if alert exists', async () => {
    (alertRepo.findOneBy as jest.Mock).mockResolvedValue({ id: 5 });
    const result = await service.recordAction(5, 2, AlertActionType.SCHEDULE);
    expect(result).toEqual({ success: true });
    expect(alertsQueue.add).toHaveBeenCalledWith('log-alert-action', {
      alertId: 5,
      userId: 2,
      actionChoice: AlertActionType.SCHEDULE,
    });
  });

  it('createAlert saves alert and enqueues broadcast-alert', async () => {
    const dto = {
      title: 'Flood Alert',
      crop: 'Rice',
      severity: AlertSeverity.CRITICAL,
      message: 'Take precautions',
    } as any;

    const saved = await service.createAlert(dto);
    expect(alertRepo.save).toHaveBeenCalled();
    expect(alertsQueue.add).toHaveBeenCalledWith('broadcast-alert', { alert: saved });
  });

  it('deactivateAlert marks alert inactive', async () => {
    const alert = { id: 10, isActive: true };
    (alertRepo.findOneBy as jest.Mock).mockResolvedValue(alert);

    await service.deactivateAlert(10);
    expect(alert.isActive).toBe(false);
    expect(alertRepo.save).toHaveBeenCalledWith(alert);
    expect(meilisearch.deleteDocument).toHaveBeenCalledWith('alerts', 10);
  });

  it('search returns empty array for falsy query', async () => {
    expect(await service.search('')).toEqual([]);
  });

  it('search returns meilisearch results when available', async () => {
    const hits = [{ id: 1, title: 'Storm' }] as Alert[];
    (meilisearch.search as jest.Mock).mockResolvedValue(hits);
    expect(await service.search('Storm')).toBe(hits);
  });

  it('search falls back to repository if meilisearch returns null', async () => {
    (meilisearch.search as jest.Mock).mockResolvedValue(null);
    (alertRepo.find as jest.Mock).mockResolvedValue([{ id: 2, title: 'Rain' }]);
    const result = await service.search('Rain');
    expect(result).toHaveLength(1);
    expect(alertRepo.find).toHaveBeenCalled();
  });
});
