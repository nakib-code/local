import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  Platform,
  ActivityIndicator,
  Image,
  Linking,
  Alert,
  Modal,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store/store';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import { backButtonSvg, chatPhoneSvg, chatVideoSvg, bgPatternSvg } from '@/components/icons/svg-icon-sources';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { saveImageToMediaLibrary } from '@/utils/media-library';
import { useCallSignalingContext } from '@/components/IncomingCallProvider';
import type { CallType } from '@/hooks/use-call-signaling';
import {
  useGetMessagesQuery,
  useSendMessageMutation,
  useSendAttachmentMessageMutation,
  useCreateConversationMutation,
  useGetDoctorAppointmentsQuery,
  useGetConversationsQuery,
  type ChatMessage,
} from '@/store/chatApi';
import { compressImageForUpload } from '@/utils/compress-image';
import {
  useGetByIdQuery as useGetConsultationQuery,
  useGetForAppointmentQuery,
  useStartForAppointmentMutation,
  useEndConsultationMutation,
  consultationStartedAt,
} from '@/store/consultationsApi';
import { useGetByAppointmentQuery } from '@/store/prescriptionsApi';
import { useGetMyProfileQuery } from '@/store/usersApi';
import { useGetMyDoctorProfileQuery, useGetDoctorBookingsQuery } from '@/store/doctorPortalApi';
import { useChatSocket } from '@/hooks/use-chat-socket';
import { useTranslation } from '@/hooks/use-translation';
import { ErrorBoundary, RouteErrorBoundary } from '@/components/error-boundary';
import i18n from '@/i18n';

export { RouteErrorBoundary as ErrorBoundary };

type ConsultationState = 'idle' | 'active' | 'ended' | 'prescription_sent';

const DHAKA_TZ = 'Asia/Dhaka';

function formatDhakaClock(value: string | number | Date): string {
  return new Date(value).toLocaleTimeString('en-GB', {
    timeZone: DHAKA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDhakaTime12h(value: string | number | Date): string {
  return new Date(value).toLocaleTimeString('en-US', {
    timeZone: DHAKA_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function dhakaDayKey(value: string | number | Date): string {
  return new Date(value).toLocaleDateString('en-CA', { timeZone: DHAKA_TZ });
}

function formatDhakaDayLabel(value: string | number | Date): string {
  const key = dhakaDayKey(value);
  const now = Date.now();
  if (key === dhakaDayKey(now)) return i18n.t('chat.date.today');
  if (key === dhakaDayKey(now - 86_400_000)) return i18n.t('chat.date.yesterday');
  return new Date(value).toLocaleDateString('en-GB', {
    timeZone: DHAKA_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDhakaDate(value: string | number | Date): string {
  return new Date(value).toLocaleDateString('en-GB', {
    timeZone: DHAKA_TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

interface ChatMessageUI {
  id: string;
  sender: 'patient' | 'doctor';
  text: string;
  time: string;
  createdAt: string;
  status?: ChatMessage['status'];
  isPrescription?: boolean;
  prescriptionDate?: string;
  prescriptionSize?: string;
  attachmentUrl?: string;
  attachmentType?: 'image' | 'document';
  isPdf?: boolean;
  pdfUri?: string;
}

const CONSULTATION_DURATION_SECONDS = 30 * 60;

function toUIMessage(msg: ChatMessage): ChatMessageUI {
  const isPdf =
    msg.attachmentType === 'document' && !!msg.attachmentMimeType?.includes('pdf');
  return {
    id: msg.id.toString(),
    sender: msg.sender === 'doctor' ? 'doctor' : 'patient',
    text: msg.text,
    time: formatDhakaClock(msg.createdAt),
    createdAt: msg.createdAt,
    status: msg.status,
    isPrescription: !!(
      msg.attachmentType === 'document' ||
      (msg.text?.startsWith('Prescription -') && msg.attachmentUrl)
    ),
    isPdf: msg.attachmentType === 'document' ? isPdf : undefined,
    prescriptionDate: msg.attachmentUrl ? formatDhakaDate(msg.createdAt) : undefined,
    prescriptionSize:
      msg.attachmentType === 'document' ? (isPdf ? `PDF` : i18n.t('chat.prescription.file')) : undefined,
    attachmentUrl: msg.attachmentUrl || undefined,
    attachmentType: msg.attachmentType || undefined,
  };
}

function formatTimeRemaining(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function ReadTicks({ status, light }: { status?: ChatMessage['status']; light?: boolean }) {
  return (
    <Ionicons
      name="checkmark-done"
      size={14}
      color={status === 'READ' ? '#38BDF8' : light ? '#9C9690' : 'rgba(255,255,255,0.75)'}
    />
  );
}

function MessageAvatar({ uri, mine }: { uri?: string; mine: boolean }) {
  return (
    <View style={[styles.patientAvatar, mine && styles.mineAvatar]}>
      {uri ? (
        <Image source={{ uri }} style={styles.patientAvatarImage} />
      ) : (
        <Ionicons name="person" size={16} color="#BD632F" />
      )}
    </View>
  );
}

function ChatImageBubble({
  uri,
  isMine,
  time,
  caption,
  status,
  onView,
}: {
  uri: string;
  isMine: boolean;
  time: string;
  caption?: string;
  status?: ChatMessage['status'];
  onView: (uri: string, mine: boolean) => void;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);

  return (
    <View style={isMine ? styles.imageBubble : styles.imageBubbleLeft}>
      <TouchableOpacity activeOpacity={0.8} onPress={() => onView(uri, isMine)}>
        {failed ? (
          <View style={styles.imageFallback}>
            <Ionicons name="image-outline" size={36} color="#BD632F" />
            <Text style={styles.imageFallbackText}>{t('chat.viewer.tapToOpen')}</Text>
          </View>
        ) : (
          <Image
            source={{ uri }}
            style={styles.messageImage}
            resizeMode="cover"
            onError={() => setFailed(true)}
          />
        )}
      </TouchableOpacity>
      {!!caption && (
        <Text style={isMine ? styles.imageCaptionMine : styles.imageCaption}>{caption}</Text>
      )}
      <View style={styles.metaRow}>
        <Text style={isMine ? styles.imageTimeMine : styles.imageTime}>{time}</Text>
        {isMine && <ReadTicks status={status} light />}
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{
    consultationId?: string;
    conversationId?: string;
    patientName?: string;
    peerName?: string;
    animalImage?: string;
    theirAvatar?: string;
    animalId?: string;
    animalName?: string;
    appointmentId?: string;
    appointmentTime?: string;
  }>();

  const [consultationId, setConsultationId] = useState(params.consultationId || '');
  const [conversationId, setConversationId] = useState<number | undefined>(() => {
    if (!params.conversationId) return undefined;
    const parsed = parseInt(params.conversationId, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
  });
  const patientName = params.patientName || t('chat.fallbacks.patient');
  const animalImage = params.animalImage || '';
  const animalId = params.animalId || '';
  const rawAppointmentId = params.appointmentId || '';
  const paramAppointmentId =
    rawAppointmentId && rawAppointmentId !== '0' && rawAppointmentId !== 'undefined'
      ? rawAppointmentId
      : '';

  const viewerRole = useSelector((state: RootState) => state.auth.user?.role);
  const isViewerDoctor = viewerRole === 'doctor';
  // Counterparty shown in the header/banners: the doctor sees the patient,
  // the farmer sees the doctor (peerName supplied by the entry point).
  const peerName = isViewerDoctor ? patientName : params.peerName || t('chat.fallbacks.doctor');

  const { data: myProfile } = useGetMyProfileQuery();
  const { data: myDoctorProfile } = useGetMyDoctorProfileQuery(undefined, {
    skip: !isViewerDoctor,
  });
  // Doctor's photo lives in the doctors table; farmer's in users.
  const myAvatarUri = isViewerDoctor
    ? myDoctorProfile?.avatar || undefined
    : myProfile?.avatar || myProfile?.profilePhoto || undefined;
  // Doctor: patient photo. Farmer: doctor photo. Resolve from API — several
  // navigators pass nothing (or the animal photo), which showed a dummy avatar.
  const { data: conversations } = useGetConversationsQuery();
  const { data: myBookings } = useGetDoctorBookingsQuery(undefined, {
    skip: isViewerDoctor,
  });
  const { data: doctorAppointments } = useGetDoctorAppointmentsQuery(
    { limit: 100 },
    { skip: !isViewerDoctor },
  );
  const resolvedAppointmentId = useMemo(() => {
    if (paramAppointmentId) return paramAppointmentId;
    if (!isViewerDoctor) return '';
    const list = doctorAppointments?.data;
    if (!list?.length) return '';
    const conversation = conversations?.find(
      (c) => String(c.id) === String(conversationId),
    );
    const byPatient = conversation
      ? list.filter((a) => String(a.patientId) === String(conversation.patientId))
      : [];
    const pool =
      byPatient.length > 0
        ? byPatient
        : animalId
          ? list.filter((a) => String(a.animalId) === String(animalId))
          : [];
    if (!pool.length) return '';
    const now = new Date().getTime();
    const sorted = [...pool].sort((a, b) => {
      const aUp = new Date(a.startAt).getTime() >= now;
      const bUp = new Date(b.startAt).getTime() >= now;
      if (aUp !== bUp) return aUp ? -1 : 1;
      return aUp
        ? new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
        : new Date(b.startAt).getTime() - new Date(a.startAt).getTime();
    });
    return String(sorted[0].id);
  }, [paramAppointmentId, isViewerDoctor, conversations, conversationId, doctorAppointments, animalId]);
  const appointmentId = paramAppointmentId || resolvedAppointmentId;
  const resolvedTheirAvatar = useMemo(() => {
    if (isViewerDoctor) {
      return (
        conversations?.find((c) => String(c.id) === String(conversationId))
          ?.patientPhoto || undefined
      );
    }
    return (
      myBookings?.find((a) => String(a.id) === appointmentId)?.doctorAvatar ||
      undefined
    );
  }, [isViewerDoctor, conversations, conversationId, myBookings, appointmentId]);
  const theirAvatarUri =
    params.theirAvatar || resolvedTheirAvatar || (!isViewerDoctor ? animalImage : undefined) || undefined;
  // Counterparty NAME, resolved live from API (same sources as the avatar) —
  // navigators pass a stale/missing name often; params stay as fallback only.
  const resolvedTheirName = useMemo(() => {
    if (isViewerDoctor) {
      return (
        conversations?.find((c) => String(c.id) === String(conversationId))
          ?.patientName || undefined
      );
    }
    return (
      myBookings?.find((a) => String(a.id) === appointmentId)?.doctorName ||
      undefined
    );
  }, [isViewerDoctor, conversations, conversationId, myBookings, appointmentId]);
  const counterpartyName = resolvedTheirName || patientName;

  // Prescriptions need animalId, but most navigators only pass appointmentId —
  // resolve it (plus the appointment time / animal name for the session card)
  // from the doctor's appointment list.
  const appointmentInfo = useMemo(
    () => doctorAppointments?.data?.find((a) => String(a.id) === appointmentId),
    [doctorAppointments, appointmentId],
  );
  const resolvedAnimalId =
    animalId || (appointmentInfo?.animalId ? String(appointmentInfo.animalId) : '');
  const appointmentTime =
    params.appointmentTime || appointmentInfo?.startAt || '';
  const animalName = params.animalName || appointmentInfo?.animalName || '';

  // Dynamic Join card: only when a real upcoming appointment exists —
  // completed/cancelled ones (or chats opened without appointment context)
  // must not show it. The chat appointments endpoint only lists
  // CONFIRMED/RESCHEDULED/COMPLETED, so undefined = nothing upcoming.
  const hasUpcomingAppointment =
    (!!appointmentId &&
      (!appointmentInfo ||
        ['PENDING', 'CONFIRMED', 'RESCHEDULED'].includes(appointmentInfo.status))) ||
    !!params.appointmentTime;

  const { data: consultation } = useGetConsultationQuery(consultationId, { skip: !consultationId });
  // Re-attach to an already-running consultation when the chat is (re)opened —
  // params.consultationId is rarely passed by navigators.
  const { data: appointmentConsultation } = useGetForAppointmentQuery(appointmentId, {
    skip: !appointmentId,
  });
  const activeConsultation = consultation ?? appointmentConsultation ?? undefined;
  // params.consultationId is rarely passed — fall back to the appointment's
  // consultation so End / auto-end / prescription always hit the API. Without
  // this, ending was local-only and a reload resurrected the session.
  const resolvedConsultationId =
    consultationId ||
    (appointmentConsultation?.id ? String(appointmentConsultation.id) : '');
  const { data: apiMessages, isLoading: messagesLoading } = useGetMessagesQuery(conversationId, { skip: !conversationId });
  const [sendMessage, { isLoading: sending }] = useSendMessageMutation();
  const [startConsultation, { isLoading: starting }] = useStartForAppointmentMutation();
  const [endConsultation, { isLoading: ending }] = useEndConsultationMutation();
  const [sendAttachment, { isLoading: sendingAttachment }] = useSendAttachmentMessageMutation();
  const [createConversation] = useCreateConversationMutation();
  // Green check in Next Step when a prescription already exists for THIS
  // appointment — survives navigation and sends done from the video screen.
  const { data: existingPrescription } = useGetByAppointmentQuery(appointmentId, {
    skip: !appointmentId,
  });

  useEffect(() => {
    if (conversationId || !appointmentId) return;
    let cancelled = false;
    (async () => {
      try {
        const conv = await createConversation({
          appointmentId: parseInt(appointmentId, 10),
        }).unwrap();
        if (!cancelled && conv?.id) setConversationId(conv.id);
      } catch {
        // leave undefined — backend still auto-resolves for the farmer
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId, appointmentId, createConversation]);

  useChatSocket(conversationId, isViewerDoctor ? 'doctor' : 'user');
  const { ringCall } = useCallSignalingContext();

  const [consultationState, setConsultationState] = useState<ConsultationState>('idle');
  const [startingCall, setStartingCall] = useState(false);
  const [inputText, setInputText] = useState('');
  const [remainingTime, setRemainingTime] = useState(CONSULTATION_DURATION_SECONDS);
  const flatListRef = useRef<FlatList>(null);
  const atBottomRef = useRef(true);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [localMessages, setLocalMessages] = useState<ChatMessageUI[]>([]);
  const locallyEndedRef = useRef(false);
  // In-app full-screen viewer for chat images (never leaves to a browser).
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const [viewerMine, setViewerMine] = useState<boolean | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState(false);
  const [sharingImage, setSharingImage] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const savedFlashTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const consultationFinished =
    consultationState === 'ended' || consultationState === 'prescription_sent';
  const appointmentCallStatusOk =
    !appointmentInfo ||
    appointmentInfo.status === 'CONFIRMED' ||
    appointmentInfo.status === 'RESCHEDULED';
  const canCall =
    !consultationFinished &&
    appointmentCallStatusOk &&
    (consultationState === 'active' || !!appointmentInfo);
  // Doctor, session not started yet and an appointment to run it against:
  // this is the state where Figma swaps the composer for Start Consultation.
  const showStartConsultation =
    isViewerDoctor && consultationState === 'idle' && !!appointmentId;

  useEffect(() => {
    return () => {
      if (savedFlashTimeoutRef.current) clearTimeout(savedFlashTimeoutRef.current);
    };
  }, []);

  const openImageViewer = (uri: string, mine: boolean) => {
    setViewerError(false);
    setViewerLoading(true);
    setViewerMine(mine);
    setViewerUri(uri);
  };

  const closeImageViewer = () => {
    if (savedFlashTimeoutRef.current) clearTimeout(savedFlashTimeoutRef.current);
    setSavedFlash(false);
    setViewerUri(null);
    setViewerMine(null);
    setViewerLoading(false);
    setViewerError(false);
  };

  /** Fetch the remote image into cache; returns local uri + extension. */
  const downloadToCache = async (
    uri: string,
  ): Promise<{ cacheUri: string; ext: string }> => {
    const rawExt = uri.split('?')[0].match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
    const ext = rawExt && ['png', 'webp', 'gif'].includes(rawExt) ? rawExt : 'jpg';
    const file = await File.downloadFileAsync(
      uri,
      new File(Paths.cache, `chat-image-${Date.now()}.${ext}`),
    );
    return { cacheUri: file.uri, ext };
  };

  /** Download to cache, then open the native share sheet — stays in-app. */
  const shareViewedImage = async () => {
    if (!viewerUri || sharingImage) return;
    setSharingImage(true);
    try {
      const { cacheUri, ext } = await downloadToCache(viewerUri);
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error('Sharing is not available on this device');
      }
      await Sharing.shareAsync(cacheUri, {
        mimeType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}`,
        dialogTitle: t('chat.viewer.shareDialogTitle'),
      });
    } catch {
      Alert.alert(t('chat.alerts.error'), t('chat.alerts.shareFailed'));
    } finally {
      setSharingImage(false);
    }
  };

  /** Save the viewed image into the device gallery/photos (or share sheet in Expo Go). */
  const downloadViewedImage = async () => {
    if (!viewerUri || savingImage) return;
    setSavingImage(true);
    try {
      const { cacheUri, ext } = await downloadToCache(viewerUri);
      const result = await saveImageToMediaLibrary(cacheUri);
      if (result === 'denied') {
        Alert.alert(
          t('chat.alerts.permissionTitle'),
          t('chat.alerts.savePermissionMsg'),
        );
        return;
      }
      if (result === 'unavailable') {
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(cacheUri, {
            mimeType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}`,
            dialogTitle: t('chat.viewer.shareDialogTitle'),
          });
          return;
        }
        Alert.alert(t('chat.alerts.error'), t('chat.alerts.saveImageFailed'));
        return;
      }
      setSavedFlash(true);
      if (savedFlashTimeoutRef.current) clearTimeout(savedFlashTimeoutRef.current);
      savedFlashTimeoutRef.current = setTimeout(() => setSavedFlash(false), 2000);
    } catch {
      Alert.alert(t('chat.alerts.error'), t('chat.alerts.saveImageFailed'));
    } finally {
      setSavingImage(false);
    }
  };

  useEffect(() => {
    if (!activeConsultation) return;
    if (activeConsultation.status === 'COMPLETED') {
      if (!locallyEndedRef.current) {
        setRemainingTime(0);
      }
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConsultationState((prev) => (prev === 'prescription_sent' ? prev : 'ended'));
      return;
    }
    if (activeConsultation.status === 'ONGOING') {
      locallyEndedRef.current = false;
      setConsultationState((prev) =>
        prev === 'ended' || prev === 'prescription_sent' ? prev : 'active',
      );
      const elapsed = Math.floor(
        (Date.now() - new Date(consultationStartedAt(activeConsultation)).getTime()) / 1000,
      );
      setRemainingTime(Math.max(0, CONSULTATION_DURATION_SECONDS - elapsed));
    }
  }, [activeConsultation]);

  useEffect(() => {
    if (consultationState !== 'active') return;
    // Auto-end at 0: nobody has to press "End Consultation". finish() runs
    // from a deferred timeout so it stays out of the effect body (lint) and
    // after the updater flushes; the `finished` guard makes double fires safe.
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      setConsultationState('ended');
      if (resolvedConsultationId) {
        endConsultation(resolvedConsultationId).unwrap().catch(() => { });
      }
    };
    const interval = setInterval(() => {
      setRemainingTime((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setTimeout(finish, 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [consultationState, resolvedConsultationId, endConsultation]);

  // Farmer: consultation ended while chat is open (doctor pressed End, or the
  // 30-min timer auto-ended) — congratulate once and offer a Home shortcut.
  // Mounting into an already-ended consultation (history view) stays silent.
  const farmerEndNotifiedRef = useRef(false);
  const prevConsultationStateRef = useRef<ConsultationState>(consultationState);
  useEffect(() => {
    const prev = prevConsultationStateRef.current;
    prevConsultationStateRef.current = consultationState;
    if (isViewerDoctor || farmerEndNotifiedRef.current) return;
    if (prev !== 'active') return;
    if (consultationState !== 'ended' && consultationState !== 'prescription_sent') return;
    farmerEndNotifiedRef.current = true;
    Alert.alert(
      t('chat.alerts.congratsTitle'),
      t('chat.alerts.congratsMsg'),
      [{ text: t('chat.alerts.goToHome'), onPress: () => router.replace('/(tabs)') }],
      { cancelable: false },
    );
  }, [consultationState, isViewerDoctor, router, t]);

  useEffect(() => {
    if (!apiMessages) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocalMessages((prev) => {
      // Build a map from the server response (authoritative, deduplicated by real ID).
      const serverMap = new Map<string, ChatMessageUI>();
      apiMessages.forEach((m) => serverMap.set(String(m.id), toUIMessage(m)));

      // Preserve any in-flight optimistic bubbles (temp-* IDs) that haven't
      // been confirmed by the server yet — they will be replaced once the
      // mutation resolves and writes the real server ID into localMessages.
      // Drop the ones the server has ALREADY echoed back under a real ID,
      // otherwise the same message renders twice (temp + server copy).
      const confirmedByText = (opt: ChatMessageUI) =>
        [...serverMap.values()].some(
          (srv) =>
            srv.sender === opt.sender &&
            srv.text === opt.text &&
            Math.abs(
              new Date(srv.createdAt).getTime() - new Date(opt.createdAt).getTime(),
            ) <= 30_000,
        );
      const optimistic = prev.filter(
        (m) => m.id.startsWith('temp-') && !confirmedByText(m),
      );

      // Merge: server messages first (sorted by id), then any pending optimistic ones.
      const merged = [...serverMap.values()].sort(
        (a, b) => Number(a.id) - Number(b.id),
      );
      for (const opt of optimistic) {
        if (!serverMap.has(opt.id)) merged.push(opt);
      }
      return merged;
    });
  }, [apiMessages]);

  const handleStartConsultation = async (): Promise<'started' | 'ended' | 'failed'> => {
    if (!appointmentId) {
      Alert.alert(
        t('chat.alerts.error'),
        t('chat.alerts.missingAppointment'),
      );
      return 'failed';
    }
    try {
      const started = await startConsultation(appointmentId).unwrap();
      setConsultationId(String(started.id));
      if (started.status === 'COMPLETED') {
        // One consultation per appointment — a finished session stays ended.
        setRemainingTime(0);
        setConsultationState('ended');
        return 'ended';
      }
      setConsultationState('active');
      const elapsed = Math.floor(
        (Date.now() - new Date(consultationStartedAt(started)).getTime()) / 1000,
      );
      setRemainingTime(Math.max(0, CONSULTATION_DURATION_SECONDS - elapsed));
      return 'started';
    } catch {
      Alert.alert(t('chat.alerts.error'), t('chat.alerts.startFailed'));
      return 'failed';
    }
  };

  const handleEndConsultation = async () => {
    locallyEndedRef.current = true;
    if (resolvedConsultationId) {
      try {
        await endConsultation(resolvedConsultationId).unwrap();
      } catch {
        Alert.alert(t('chat.alerts.error'), t('chat.alerts.endFailed'));
      }
    }
    setConsultationState('ended');
    router.push({
      pathname: '/consultation-ended',
      params: {
        consultationId: resolvedConsultationId,
        patientName: counterpartyName,
        peerName: counterpartyName,
        startedAt: activeConsultation ? consultationStartedAt(activeConsultation) : '',
        conversationId: conversationId ? String(conversationId) : '',
        animalId: resolvedAnimalId,
        appointmentId,
        fromScreen: 'chat',
        remainingSeconds: String(remainingTime),
      },
    });
  };

  const openSendPrescription = () => {
    if (!isViewerDoctor || !appointmentId) {
      Alert.alert(
        t('chat.alerts.error'),
        t('chat.alerts.missingAppointment'),
      );
      return;
    }
    const ownerEmail =
      conversations?.find((c) => String(c.id) === String(conversationId))
        ?.patientEmail || '';
    router.push({
      pathname: '/send-prescription',
      params: {
        appointmentId,
        conversationId: conversationId ? String(conversationId) : '',
        animalId: resolvedAnimalId,
        patientName,
        userEmail: ownerEmail,
      },
    });
  };

  /**
   * Ring the other party (socket callStarted), then join the call screen
   * immediately and wait in the Agora channel.
   */
  const handleStartCall = (callType: CallType = 'video') => {
    if (!appointmentId) {
      Alert.alert(
        t('chat.alerts.error'),
        t('chat.alerts.missingAppointment'),
      );
      return;
    }
    ringCall(parseInt(appointmentId, 10), callType);
    router.push({
      pathname: '/video-call',
      params: {
        appointmentId,
        callType,
        conversationId: conversationId ? String(conversationId) : '',
        patientName,
        peerName,
        animalImage,
        animalId: resolvedAnimalId,
      },
    });
  };

  const handleCallPress = async (callType: CallType) => {
    if (startingCall) return;
    if (!appointmentId || !canCall) {
      Alert.alert(
        t('chat.alerts.callsUnavailableTitle'),
        consultationFinished
          ? t('chat.alerts.callEndedOnlyMsg')
          : t('chat.alerts.callNotAvailableMsg'),
      );
      return;
    }
    setStartingCall(true);
    try {
      if (consultationState === 'idle') {
        const result = await handleStartConsultation();
        if (result === 'ended') {
          Alert.alert(t('chat.alerts.callsUnavailableTitle'), t('chat.alerts.callEndedOnlyMsg'));
          return;
        }
        if (result === 'failed') return;
      }
      handleStartCall(callType);
    } finally {
      setStartingCall(false);
    }
  };

  const textInputRef = useRef<TextInput>(null);

  const handleSendNote = () => {
    if (Platform.OS === 'ios') {
      Alert.prompt(t('chat.actions.sendNote'), t('chat.alerts.sendNoteMsg'), (text) => {
        if (text && text.trim()) {
          setInputText(text.trim());
        }
      });
    } else {
      textInputRef.current?.focus();
    }
  };

  const handleSendAttachment = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t('chat.alerts.permissionRequiredTitle'), t('chat.alerts.sendPermissionMsg'));
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });

      if (result.canceled || !result.assets[0]) return;

      const asset = result.assets[0];
      const fileName = asset.fileName || `photo-${Date.now()}.jpg`;

      const isImage = (asset.mimeType || 'image/jpeg').startsWith('image/');
      const file = isImage
        ? await compressImageForUpload(asset.uri, {
          fileName,
          mimeType: asset.mimeType || 'image/jpeg',
        })
        : { uri: asset.uri, name: fileName, type: asset.mimeType || 'application/octet-stream' };

      let targetConversationId = conversationId;
      if (!targetConversationId) {
        if (!appointmentId) {
          Alert.alert(t('chat.alerts.error'), t('chat.alerts.openFromAppointment'));
          return;
        }
        const conv = await createConversation({
          appointmentId: parseInt(appointmentId, 10),
        }).unwrap();
        targetConversationId = conv.id;
        setConversationId(conv.id);
      }

      const saved = await sendAttachment({
        conversationId: targetConversationId,
        file: { uri: file.uri, name: file.name, type: file.type },
      }).unwrap();

      atBottomRef.current = true;
      setLocalMessages((prev) =>
        prev.some((m) => m.id === String(saved.id)) ? prev : [...prev, toUIMessage(saved)],
      );
    } catch (err) {
      const status = (err as { status?: number | string })?.status;
      Alert.alert(
        t('chat.alerts.error'),
        status === 413
          ? t('chat.alerts.attachmentTooLarge')
          : t('chat.alerts.attachmentFailed'),
      );
    }
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() || sending) return;
    const text = inputText.trim();
    setInputText('');
    const optimistic: ChatMessageUI = {
      id: `temp-${Date.now()}`,
      sender: isViewerDoctor ? 'doctor' : 'patient',
      text,
      time: formatDhakaClock(new Date()),
      createdAt: new Date().toISOString(),
      status: 'SENT',
    };
    atBottomRef.current = true;
    setLocalMessages((prev) => [...prev, optimistic]);
    try {
      const saved = await sendMessage({ text, conversationId }).unwrap();
      // Replace the optimistic bubble with the server copy so the double-tick
      // status updates patch the same id (avoids temp/real duplicates). If a
      // refetch already inserted the server copy, just drop the temp entry.
      setLocalMessages((prev) => {
        const rest = prev.filter((m) => m.id !== optimistic.id);
        return rest.some((m) => m.id === String(saved.id))
          ? rest
          : [...rest, toUIMessage(saved)];
      });
    } catch {
      setLocalMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      Alert.alert(t('chat.alerts.error'), t('chat.alerts.messageFailed'));
    }
  };

  const renderMessage = ({ item, index }: { item: ChatMessageUI; index: number }) => {
    const isMine = isViewerDoctor ? item.sender === 'doctor' : item.sender === 'patient';
    const prev = index > 0 ? localMessages[index - 1] : undefined;
    const itemKey = dhakaDayKey(item.createdAt);
    const prevKey = prev ? dhakaDayKey(prev.createdAt) : undefined;
    const showDateSeparator =
      itemKey !== 'Invalid Date' && (!prev || prevKey !== itemKey);
    const separator = showDateSeparator ? (
      <View style={styles.dateSeparator}>
        <Text style={styles.dateSeparatorText}>{formatDhakaDayLabel(item.createdAt)}</Text>
      </View>
    ) : null;

    let content: React.ReactNode;

    if (item.attachmentType === 'image' && item.attachmentUrl && !item.isPrescription) {
      content = (
        <View style={isMine ? styles.messageRowRight : styles.messageRowLeft}>
          {!isMine && <MessageAvatar uri={theirAvatarUri} mine={false} />}
          <ChatImageBubble
            uri={item.attachmentUrl}
            isMine={isMine}
            time={item.time}
            caption={item.text}
            status={item.status}
            onView={openImageViewer}
          />
        </View>
      );
    } else if (item.isPrescription) {
      content = (
        <View style={isMine ? styles.messageRowRight : styles.messageRowLeft}>
          {!isMine && <MessageAvatar uri={theirAvatarUri} mine={false} />}
          <View style={isMine ? styles.prescriptionBubble : styles.prescriptionBubbleLeft}>
            <View style={styles.prescriptionTopRow}>
              <View style={styles.prescriptionIconBox}>
                <Ionicons name="document-text-outline" size={20} color="#B85A28" />
              </View>
              <View style={styles.prescriptionInfo}>
                <Text style={styles.prescriptionTitle} numberOfLines={1}>
                  {t('chat.prescription.title', { date: item.prescriptionDate ?? '' })}
                </Text>
                <Text style={styles.prescriptionMeta} numberOfLines={1}>
                  {item.prescriptionDate} · {item.prescriptionSize}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.prescriptionDownloadBtn}
                activeOpacity={0.7}
                onPress={() => {
                  if (item.attachmentUrl) {
                    Linking.openURL(item.attachmentUrl);
                  }
                }}
              >
                <Ionicons name="download-outline" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <View style={styles.metaRowPrescription}>
              <Text style={styles.prescriptionTime}>{item.time}</Text>
              {isMine && <ReadTicks status={item.status} />}
            </View>
          </View>
        </View>
      );
    } else {
      content = (
        <View style={isMine ? styles.messageRowRight : styles.messageRowLeft}>
          {!isMine && <MessageAvatar uri={theirAvatarUri} mine={false} />}
          <View style={isMine ? styles.mineBubble : styles.theirsBubble}>
            <Text style={isMine ? styles.mineBubbleText : styles.theirsBubbleText}>
              {item.text}
            </Text>
            <View style={isMine ? styles.metaRowLeft : styles.metaRow}>
              <Text style={isMine ? styles.mineTimeText : styles.theirsTimeText}>
                {item.time}
              </Text>
              {isMine && <ReadTicks status={item.status} />}
            </View>
          </View>
        </View>
      );
    }

    return (
      <View>
        {separator}
        {content}
      </View>
    );
  };

  const prescriptionAlreadySent =
    consultationState === 'prescription_sent' || !!existingPrescription;

  const KeyboardContainer = Platform.OS === 'web' ? View : KeyboardAvoidingView;
  const keyboardContainerProps =
    Platform.OS === 'web'
      ? { style: styles.chatBody }
      : { behavior: 'padding' as const, style: styles.chatBody };

  return (
    <ErrorBoundary>
    <SafeAreaView style={styles.container}>
      {/* Figma backdrop: faint blob watermark behind the whole conversation. */}
      <View style={styles.bgPattern} pointerEvents="none">
        <SvgXml width="100%" height="100%" xml={bgPatternSvg} />
      </View>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
            <SvgXml width={20} height={20} xml={backButtonSvg} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {isViewerDoctor ? (animalName || counterpartyName) : counterpartyName}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[styles.headerActionBtn, startingCall && styles.headerActionBtnDisabled]}
            activeOpacity={0.7}
            disabled={startingCall}
            onPress={() => handleCallPress('audio')}
          >
            <SvgXml width={20} height={20} xml={chatPhoneSvg} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.headerActionBtn, startingCall && styles.headerActionBtnDisabled]}
            activeOpacity={0.7}
            disabled={startingCall}
            onPress={() => handleCallPress('video')}
          >
            <SvgXml width={22} height={18} xml={chatVideoSvg} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerActionBtn} activeOpacity={0.7} onPress={() => setShowActionsMenu((prev) => !prev)}>
            <Ionicons name="ellipsis-vertical" size={18} color="#141B34" />
          </TouchableOpacity>
        </View>
      </View>

      {showActionsMenu && (
        <>
          <TouchableOpacity style={styles.actionsMenuBackdrop} activeOpacity={1} onPress={() => setShowActionsMenu(false)} />
          <View style={styles.actionsMenuContainer}>
            {isViewerDoctor && (
              <TouchableOpacity
                style={styles.actionsMenuItem}
                activeOpacity={0.7}
                onPress={() => {
                  setShowActionsMenu(false);
                  openSendPrescription();
                }}
              >
                <Ionicons name="document-text-outline" size={18} color="#B85A28" />
                <Text style={styles.actionsMenuItemText}>{t('chat.actions.sendRecommendation')}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.actionsMenuItem}
              activeOpacity={0.7}
              onPress={() => {
                setShowActionsMenu(false);
                handleSendNote();
              }}
            >
              <Ionicons name="chatbubble-outline" size={18} color="#B85A28" />
              <Text style={styles.actionsMenuItemText}>{t('chat.actions.sendNote')}</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* Upcoming-session card (doctor's entry point): Join jumps into the
          video call before the consultation timer starts. */}
      {isViewerDoctor && consultationState === 'idle' && hasUpcomingAppointment && (
        <View style={styles.upcomingBanner}>
          <View style={styles.upcomingBannerLeft}>
            <View style={styles.upcomingBannerAvatar}>
              {animalImage ? (
                <Image source={{ uri: animalImage }} style={styles.upcomingBannerAvatarImage} />
              ) : (
                <Ionicons name="paw" size={24} color="#B85A28" />
              )}
            </View>
            <View style={styles.upcomingBannerInfo}>
              <Text style={styles.upcomingBannerTime}>
                {appointmentTime
                  ? `${formatDhakaTime12h(appointmentTime)} · ${formatDhakaDayLabel(appointmentTime)}`
                  : t('chat.date.today')}
              </Text>
              <Text style={styles.upcomingBannerName} numberOfLines={1}>
                {animalName || counterpartyName}
              </Text>
              {!!counterpartyName && (
                <View style={styles.upcomingBannerMetaRow}>
                  <View style={styles.upcomingBannerOwnerBlock}>
                    <Text style={styles.upcomingBannerOwnerLabel}>{t('chat.upcoming.ownerLabel')}</Text>
                    <Text style={styles.upcomingBannerOwner} numberOfLines={1}>{counterpartyName}</Text>
                  </View>
                </View>
              )}
            </View>
          </View>
          <TouchableOpacity
            style={styles.upcomingBannerJoin}
            activeOpacity={0.85}
            onPress={() => handleStartCall('video')}
          >
            <Text style={styles.upcomingBannerJoinText}>{t('chat.upcoming.join')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {isViewerDoctor && consultationState === 'active' && (
        <View style={styles.consultationBanner}>
          <Text style={styles.consultationBannerTitle}>{t('chat.consultation.startedTitle')}</Text>
          <Text style={styles.consultationBannerDesc}>{t('chat.consultation.startedDesc', { name: counterpartyName })}</Text>
          <Text style={styles.consultationBannerBullet}>{t('chat.consultation.startTime', { time: activeConsultation ? formatDhakaTime12h(consultationStartedAt(activeConsultation)) : '' })}</Text>
          <Text style={styles.consultationBannerBullet}>{t('chat.consultation.maxDuration')}</Text>
          <Text style={styles.consultationBannerRemaining}>{t('chat.consultation.remainingTime', { time: formatTimeRemaining(remainingTime) })}</Text>
          <TouchableOpacity style={styles.endConsultationBtn} onPress={handleEndConsultation} activeOpacity={0.85} disabled={ending}>
            {ending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.endConsultationBtnText}>{t('chat.actions.endConsultation')}</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {isViewerDoctor &&
        (consultationState === 'ended' || consultationState === 'prescription_sent') &&
        !prescriptionAlreadySent && (
          <View style={styles.consultationBanner}>
            <Text style={styles.consultationBannerEndedTitle}>{t('chat.consultation.endedTitle')}</Text>
            <Text style={styles.consultationBannerDesc}>{t('chat.consultation.endedDesc', { name: counterpartyName })}</Text>
            <Text style={styles.consultationBannerBullet}>{t('chat.consultation.startTime', { time: activeConsultation ? formatDhakaTime12h(consultationStartedAt(activeConsultation)) : '' })}</Text>
            <Text style={styles.consultationBannerBullet}>{t('chat.consultation.maxDuration')}</Text>
            <Text style={styles.consultationBannerRemaining}>{t('chat.consultation.remainingTime', { time: formatTimeRemaining(remainingTime) })}</Text>
            <View style={styles.nextStepBox}>
              <Text style={styles.nextStepBoxTitle}>{t('chat.nextStep.title')}</Text>
              <View style={styles.nextStepInlineOption}>
                <View style={styles.radioOuter}>
                  <View style={styles.radioInner} />
                </View>
                <Text style={styles.nextStepInlineText}>{t('chat.nextStep.option')}</Text>
              </View>
            </View>
            {consultationState === 'ended' && (
              <TouchableOpacity style={styles.sendPrescriptionInlineBtn} onPress={openSendPrescription} activeOpacity={0.85}>
                <Text style={styles.sendPrescriptionInlineBtnText}>{t('chat.actions.sendPrescription')}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

      {isViewerDoctor &&
        (consultationState === 'ended' || consultationState === 'prescription_sent') &&
        prescriptionAlreadySent && (
          <View style={styles.nextStepInline}>
            <View style={styles.nextStepInnerCard}>
              <Text style={styles.nextStepInlineTitle}>{t('chat.nextStep.title')}</Text>
              <View style={styles.nextStepInlineOption}>
                <Ionicons name="checkmark-circle-outline" size={20} color="#669933" />
                <Text style={styles.nextStepInlineText}>{t('chat.nextStep.option')}</Text>
              </View>
            </View>
          </View>
        )}

      <KeyboardContainer {...keyboardContainerProps}>
        {messagesLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#B85A28" />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            style={{ flex: 1 }}
            data={localMessages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.messagesList}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            removeClippedSubviews={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
              const distanceFromBottom =
                contentSize.height - layoutMeasurement.height - contentOffset.y;
              atBottomRef.current = distanceFromBottom < 80;
            }}
            onContentSizeChange={() => {
              if (atBottomRef.current) {
                flatListRef.current?.scrollToEnd({ animated: true });
              }
            }}
          />
        )}

        {isViewerDoctor && consultationState === 'active' && (
          <View style={styles.quickActionsContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickActions}>
              <TouchableOpacity style={styles.quickActionBtn} activeOpacity={0.8} onPress={openSendPrescription}>
                <Text style={styles.quickActionText}>{t('chat.actions.sendPrescriptionLower')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.quickActionBtn} activeOpacity={0.8} onPress={openSendPrescription}>
                <Text style={styles.quickActionText}>{t('chat.actions.sendRecommendationLower')}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        )}

        {showStartConsultation && (
          <View style={styles.startConsultationContainer}>
            <TouchableOpacity style={styles.startConsultationBtn} onPress={handleStartConsultation} activeOpacity={0.85} disabled={starting}>
              {starting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.startConsultationBtnText}>{t('chat.actions.startConsultation')}</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Pre-consultation the Start Consultation button IS the bottom control
            (Figma) — the composer only appears once the session is running or
            the doctor has no appointment context. */}
        {(!!conversationId || consultationState !== 'idle') && !showStartConsultation && (
          <View style={styles.composerRow}>
            <View style={styles.inputPill}>
              <TextInput
                ref={textInputRef}
                style={styles.textInput}
                placeholder={t('chat.input.placeholder')}
                placeholderTextColor="#9E9E9E"
                value={inputText}
                onChangeText={setInputText}
              />
            </View>
            <TouchableOpacity style={[styles.plusBtn, sendingAttachment && { opacity: 0.5 }]} activeOpacity={0.8} onPress={handleSendAttachment} disabled={sendingAttachment}>
              <Ionicons name="add" size={22} color="#B85A28" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.micBtn, sending && { opacity: 0.5 }]}
              activeOpacity={0.8}
              onPress={inputText.trim() ? handleSendMessage : () => Alert.alert(t('chat.alerts.audioTitle'), t('chat.alerts.audioMsg'))}
              disabled={sending}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name={inputText.trim() ? 'send' : 'mic-outline'} size={20} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
        )}
      </KeyboardContainer>

      {/* In-app full-screen viewer for chat images */}
      <Modal
        visible={!!viewerUri}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeImageViewer}
      >
        <View style={styles.viewerContainer}>
          <Image
            source={{ uri: viewerUri ?? undefined }}
            style={styles.viewerImage}
            resizeMode="contain"
            onLoad={() => setViewerLoading(false)}
            onError={() => {
              setViewerLoading(false);
              setViewerError(true);
            }}
          />
          {viewerLoading && !viewerError && (
            <View style={styles.viewerCenter} pointerEvents="none">
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          )}
          {viewerError && (
            <View style={styles.viewerCenter} pointerEvents="none">
              <Ionicons name="image-outline" size={48} color="rgba(255,255,255,0.6)" />
              <Text style={styles.viewerErrorText}>{t('chat.viewer.loadFailed')}</Text>
            </View>
          )}
          <SafeAreaView style={styles.viewerTopBar} edges={['top']}>
            <TouchableOpacity
              style={styles.viewerIconBtn}
              onPress={closeImageViewer}
              activeOpacity={0.7}
              accessibilityLabel={t('chat.viewer.closeImage')}
            >
              <Ionicons name="close" size={26} color="#FFFFFF" />
            </TouchableOpacity>
            {viewerMine !== null && viewerUri && (
              <View style={styles.viewerSenderRow}>
                <MessageAvatar
                  uri={viewerMine ? myAvatarUri : theirAvatarUri}
                  mine={false}
                />
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.viewerSenderName}>
                  {viewerMine ? t('chat.viewer.you') : counterpartyName}
                </Text>
              </View>
            )}
            <View style={styles.viewerTopActions}>
              <TouchableOpacity
                style={styles.viewerIconBtn}
                onPress={downloadViewedImage}
                activeOpacity={0.7}
                disabled={savingImage || sharingImage}
                accessibilityLabel={t('chat.viewer.downloadImage')}
              >
                {savingImage ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name={savedFlash ? 'checkmark' : 'download-outline'}
                    size={24}
                    color={savedFlash ? '#4CAF50' : '#FFFFFF'}
                  />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.viewerIconBtn}
                onPress={shareViewedImage}
                activeOpacity={0.7}
                disabled={sharingImage || savingImage}
                accessibilityLabel={t('chat.viewer.shareImage')}
              >
                {sharingImage ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="share-outline" size={24} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAF8F5' },
  bgPattern: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  chatBody: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 10, backgroundColor: 'transparent' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, marginRight: 8 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#B85A28', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#1A1A1A', flexShrink: 1 },
  headerActions: { flexDirection: 'row', gap: 6 },
  headerActionBtn: { width: 36, height: 36, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  headerActionBtnDisabled: { opacity: 0.4 },
  upcomingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EFECE8',
    marginHorizontal: 16,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  upcomingBannerLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  upcomingBannerInfo: { flex: 1, minWidth: 0 },
  upcomingBannerAvatar: { width: 64, height: 64, borderRadius: 16, backgroundColor: '#F9EFEA', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  upcomingBannerAvatarImage: { width: 64, height: 64, borderRadius: 16 },
  upcomingBannerTime: { fontSize: 12, fontWeight: '600', color: '#B85A28', marginBottom: 2 },
  upcomingBannerName: { fontSize: 17, fontWeight: '800', color: '#1A1A1A' },
  upcomingBannerMetaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 4 },
  upcomingBannerStartsIn: { fontSize: 12, fontWeight: '600', color: '#B85A28' },
  upcomingBannerOwnerBlock: { flexShrink: 1 },
  upcomingBannerOwnerLabel: { fontSize: 11, fontWeight: '600', color: '#B85A28' },
  upcomingBannerOwner: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  upcomingBannerJoin: {
    backgroundColor: '#B85A28',
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    shadowColor: '#B85A28',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  upcomingBannerJoinText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  consultationBanner: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EFECE8',
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  consultationBannerTitle: { fontSize: 17, fontWeight: '700', color: '#1A1A1A', marginBottom: 6 },
  consultationBannerEndedTitle: { fontSize: 17, fontWeight: '700', color: '#669933', marginBottom: 6 },
  consultationBannerDesc: { fontSize: 13, fontWeight: '500', color: '#6B7280', marginBottom: 10, lineHeight: 19 },
  consultationBannerBullet: { fontSize: 13, fontWeight: '500', color: '#1A1A1A', lineHeight: 22 },
  consultationBannerRemaining: { fontSize: 13, fontWeight: '700', color: '#B85A28', lineHeight: 22, fontVariant: ['tabular-nums'] },
  endConsultationBtn: {
    backgroundColor: '#A3A3A3',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  endConsultationBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  nextStepBox: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#EFECE8', padding: 14, marginTop: 14 },
  nextStepBoxTitle: { fontSize: 16, fontWeight: '700', color: '#1A1A1A', marginBottom: 8 },
  nextStepInline: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EFECE8',
    padding: 14,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  nextStepInnerCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EFECE8',
    padding: 14,
  },
  nextStepInlineTitle: { fontSize: 16, fontWeight: '700', color: '#1A1A1A', marginBottom: 10 },
  nextStepInlineOption: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nextStepInlineText: { fontSize: 13, fontWeight: '500', color: '#6B7280', flex: 1, lineHeight: 18 },
  sendPrescriptionInlineBtn: {
    backgroundColor: '#B85A28',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 14,
    shadowColor: '#B85A28',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  sendPrescriptionInlineBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  radioOuter: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#9E9E9E', justifyContent: 'center', alignItems: 'center' },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: 'transparent' },
  messagesList: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  dateSeparator: { alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#EFECE8', paddingHorizontal: 14, paddingVertical: 5, marginVertical: 12 },
  dateSeparatorText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  messageRowLeft: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 14, maxWidth: '85%' },
  messageRowRight: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 14, maxWidth: '85%', alignSelf: 'flex-end' },
  patientAvatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F9EFEA', justifyContent: 'center', alignItems: 'center', marginRight: 8, overflow: 'hidden' },
  mineAvatar: { marginRight: 0, marginLeft: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', marginTop: 4 },
  metaRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 4 },
  metaRowPrescription: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  patientAvatarImage: { width: 30, height: 30, borderRadius: 15 },
  theirsBubble: { backgroundColor: '#F9EFEA', borderRadius: 16, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: '#F3E3DB', paddingHorizontal: 14, paddingVertical: 10, maxWidth: '100%' },
  theirsBubbleText: { fontSize: 14, fontWeight: '400', color: '#1A1A1A', lineHeight: 20 },
  theirsTimeText: { fontSize: 11, fontWeight: '500', color: '#6B7280' },
  mineBubble: { backgroundColor: '#B85A28', borderRadius: 16, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '100%' },
  mineBubbleText: { fontSize: 14, fontWeight: '400', color: '#FFFFFF', lineHeight: 20 },
  mineTimeText: { fontSize: 11, fontWeight: '500', color: 'rgba(255,255,255,0.8)' },
  imageBubble: {
    backgroundColor: '#F9EFEA',
    borderRadius: 16,
    borderBottomRightRadius: 4,
    overflow: 'hidden',
    maxWidth: '100%',
  },
  imageBubbleLeft: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#F3E3DB',
    overflow: 'hidden',
    maxWidth: '100%',
  },
  messageImage: { width: 200, height: 200, backgroundColor: '#EFECE8' },
  imageFallback: {
    width: 200,
    height: 200,
    backgroundColor: '#F0EAE1',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  imageFallbackText: { fontSize: 12, fontWeight: '600', color: '#B85A28' },
  imageCaption: {
    fontSize: 14,
    fontWeight: '500',
    color: '#B85A28',
    lineHeight: 19,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  imageCaptionMine: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1A1A1A',
    lineHeight: 20,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  imageTime: {
    fontSize: 10,
    fontWeight: '500',
    color: 'rgba(184, 90, 40, 0.7)',
    paddingHorizontal: 12,
    paddingBottom: 8,
    paddingTop: 4,
    alignSelf: 'flex-end',
  },
  imageTimeMine: {
    fontSize: 10,
    fontWeight: '500',
    color: 'rgba(184, 90, 40, 0.8)',
    paddingHorizontal: 12,
    paddingBottom: 8,
    paddingTop: 4,
    alignSelf: 'flex-end',
  },
  prescriptionBubble: { backgroundColor: '#B85A28', borderRadius: 16, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 12, maxWidth: '100%', minWidth: 250 },
  prescriptionBubbleLeft: { backgroundColor: '#B85A28', borderRadius: 16, borderBottomLeftRadius: 4, borderBottomRightRadius: 16, paddingHorizontal: 14, paddingVertical: 12, maxWidth: '100%', minWidth: 250 },
  prescriptionTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prescriptionIconBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' },
  prescriptionInfo: { flex: 1, minWidth: 0 },
  prescriptionTitle: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  prescriptionMeta: { fontSize: 11, fontWeight: '500', color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  prescriptionDownloadBtn: { width: 32, height: 32, justifyContent: 'center', alignItems: 'center' },
  prescriptionTime: { fontSize: 11, fontWeight: '500', color: 'rgba(255,255,255,0.8)' },
  quickActionsContainer: { paddingHorizontal: 16, paddingBottom: 8 },
  quickActions: { flexDirection: 'row', gap: 8 },
  quickActionBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E5E1DC', paddingHorizontal: 14, paddingVertical: 8, gap: 4 },
  quickActionText: { fontSize: 13, fontWeight: '500', color: '#6B7280' },
  startConsultationContainer: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 6 },
  startConsultationBtn: {
    backgroundColor: '#B85A28',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: '#B85A28',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  startConsultationBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  composerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, paddingTop: 4, gap: 10 },
  inputPill: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 26, borderWidth: 1, borderColor: '#E5E1DC', height: 48, paddingHorizontal: 18, justifyContent: 'center' },
  textInput: { fontSize: 14, color: '#1A1A1A', height: '100%', textAlignVertical: 'center' },
  plusBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: '#B85A28', backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' },
  micBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#B85A28', justifyContent: 'center', alignItems: 'center' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  actionsMenuBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 100 },
  actionsMenuContainer: {
    position: 'absolute',
    top: 56,
    right: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E6E1DC',
    paddingVertical: 4,
    minWidth: 190,
    zIndex: 101,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  actionsMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  actionsMenuItemText: { fontSize: 14, fontWeight: '600', color: '#1A1817' },
  viewerContainer: { flex: 1, backgroundColor: '#000000', justifyContent: 'center' },
  viewerImage: { width: '100%', height: '100%' },
  viewerCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  viewerErrorText: { color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '600' },
  viewerTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    zIndex: 10,
  },
  viewerIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  viewerTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  viewerSenderRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 8,
    minWidth: 0,
  },
  viewerSenderName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
});

