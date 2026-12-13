import React, { useState, useMemo, useCallback, useRef } from 'react';
import { useRequireDoctor } from '@/hooks/use-require-doctor';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import { bgPatternSvg } from '@/components/icons/svg-icon-sources';
import { useGetConversationsQuery, useCreateConversationMutation } from '@/store/chatApi';
import { useConversationListSocket } from '@/hooks/use-chat-socket';
import { useCallSignalingContext } from '@/components/IncomingCallProvider';
import {
  useGetDoctorBookingsQuery,
  type DoctorAppointment,
} from '@/store/doctorPortalApi';
import { PatientAvatar } from '@/components/patient-avatar';
import { EmptyState } from '@/components/ui/empty-state';
import { formatTime12h } from '@/utils/date';
import { useTranslation } from '@/hooks/use-translation';
import { ErrorBoundary, RouteErrorBoundary } from '@/components/error-boundary';

export { RouteErrorBoundary as ErrorBoundary };

interface EnrichedChat {
  id: string;
  name: string;
  lastMessage: string;
  time: string;
  unreadCount: number;
  isPending: boolean;
  animalImage?: string;
  patientAvatar?: string;
  patientId: number;
  conversationId?: number;
  appointmentId?: number;
  appointmentStatus?: string;
  consultationType?: string;
  startAt?: string;
  animalId?: number;
  animalName?: string;
}

function formatChatTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

function formatAppointmentTime(iso?: string): string {
  if (!iso) return '';
  return formatTime12h(iso);
}

function formatStartsIn(iso?: string): string {
  if (!iso) return '';
  const diffMin = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (Number.isNaN(diffMin)) return '';
  if (diffMin <= 0) return 'Now';
  if (diffMin < 60) return `${diffMin} min`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export default function DoctorMessagesScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { ringCall } = useCallSignalingContext();
  const isDoctor = useRequireDoctor();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<TextInput>(null);
  const [creatingId, setCreatingId] = useState<number | null>(null);

  const openSearch = useCallback(() => {
    setSearchOpen(true);
    requestAnimationFrame(() => searchInputRef.current?.focus());
  }, []);

  const closeSearch = useCallback(() => {
    setSearchQuery('');
    setSearchOpen(false);
    searchInputRef.current?.blur();
  }, []);

  const { data: conversations = [] } = useGetConversationsQuery();
  // Live-refresh the list (incl. unread badges) when the gateway broadcasts
  // conversationUpdated — e.g. a new patient message or a read receipt.
  useConversationListSocket();
  const { data: bookings = [] } = useGetDoctorBookingsQuery();
  const [createConversation] = useCreateConversationMutation();

  const patientLookup = useMemo(() => {
    const map = new Map<number, DoctorAppointment>();
    const now = new Date().getTime();
    // Prefer the soonest upcoming appointment per patient, otherwise the
    // most recent past one — chat should link to the relevant appointment.
    const sorted = [...bookings].sort((a, b) => {
      const aUp = new Date(a.startAt).getTime() >= now;
      const bUp = new Date(b.startAt).getTime() >= now;
      if (aUp !== bUp) return aUp ? -1 : 1;
      return aUp
        ? new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
        : new Date(b.startAt).getTime() - new Date(a.startAt).getTime();
    });
    sorted.forEach((b) => {
      if (!map.has(b.patientId)) {
        map.set(b.patientId, b);
      }
    });
    return map;
  }, [bookings]);

  const enrichedChats = useMemo<EnrichedChat[]>(() => {
    const chatMap = new Map<number, EnrichedChat>();

    conversations.forEach((conv) => {
      const appointment = patientLookup.get(conv.patientId);
      chatMap.set(conv.patientId, {
        id: String(conv.id),
        name:
          conv.patientName ||
          appointment?.patientName ||
          conv.animalName ||
          appointment?.animalName ||
          t('doctorMessages.fallback.patient'),
        lastMessage: conv.lastMessageText || t('doctorMessages.startConversation'),
        time: formatChatTime(conv.lastMessageAt),
        unreadCount: conv.unreadCount || 0,
        isPending: false,
        animalImage: appointment?.animalImage,
        patientAvatar: appointment?.patientAvatar,
        patientId: conv.patientId,
        conversationId: conv.id,
        appointmentId: appointment?.id != null ? Number(appointment.id) : undefined,
        animalId: appointment?.animalId,
        animalName: appointment?.animalName,
        startAt: appointment?.startAt,
      });
    });

    bookings.forEach((b) => {
      if (!chatMap.has(b.patientId)) {
        chatMap.set(b.patientId, {
          id: `apt-${b.patientId}`,
          name: b.patientName || b.animalName || t('doctorMessages.fallback.patient'),
          lastMessage: '',
          time: formatAppointmentTime(b.startAt),
          unreadCount: 0,
          isPending: true,
              animalImage: b.animalImage,
              patientAvatar: b.patientAvatar,
              patientId: b.patientId,
          appointmentId: Number(b.id),
          appointmentStatus: b.status,
          consultationType: b.consultationType,
          startAt: b.startAt,
          animalId: b.animalId,
          animalName: b.animalName,
        });
      }
    });

    return Array.from(chatMap.values());
  }, [conversations, bookings, patientLookup, t]);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return enrichedChats;
    return enrichedChats.filter(
      (c) => c.name.toLowerCase().includes(q) || c.lastMessage.toLowerCase().includes(q),
    );
  }, [enrichedChats, searchQuery]);

  const nextAppointment = useMemo(() => {
    const now = new Date();
    return bookings
      .filter((b) => new Date(b.startAt) >= now && b.status !== 'CANCELLED')
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())[0];
  }, [bookings]);

  const handleChatPress = useCallback(
    async (chat: EnrichedChat) => {
      const baseParams = {
        patientName: chat.name,
        animalImage: chat.animalImage || '',
        theirAvatar: chat.patientAvatar,
        appointmentId:
          chat.appointmentId != null ? String(chat.appointmentId) : undefined,
        animalId: chat.animalId != null ? String(chat.animalId) : undefined,
        animalName: chat.animalName,
        appointmentTime: chat.startAt,
      };
      if (chat.conversationId) {
        router.push({
          pathname: '/chat',
          params: {
            conversationId: String(chat.conversationId),
            ...baseParams,
          },
        });
        return;
      }

      setCreatingId(chat.patientId);
      try {
        const result = await createConversation({ patientId: chat.patientId }).unwrap();
        router.push({
          pathname: '/chat',
          params: {
            conversationId: String(result.id),
            ...baseParams,
          },
        });
      } catch {
        Alert.alert(t('chat.alerts.error'), t('chat.alerts.messageFailed'));
      } finally {
        setCreatingId(null);
      }
    },
    [createConversation, router, t]
  );

  const handleJoinAppointment = useCallback(
    async (appointment: DoctorAppointment) => {
      // Online video/voice appointments must start the call session — opening
      // the text chat here silently swallowed the video consultation.
      if (
        appointment.consultationType === 'online_video' ||
        appointment.consultationType === 'online_voice'
      ) {
        const callType =
          appointment.consultationType === 'online_voice' ? 'audio' : 'video';
        ringCall(Number(appointment.id), callType);
        router.push({
          pathname: '/video-call',
          params: {
            appointmentId: String(appointment.id),
            callType,
            patientName: appointment.patientName ?? '',
            animalImage: appointment.animalImage ?? '',
            animalId:
              appointment.animalId != null ? String(appointment.animalId) : '',
          },
        });
        return;
      }
      setCreatingId(Number(appointment.patientId));
      try {
        const result = await createConversation({ patientId: Number(appointment.patientId) }).unwrap();
        router.push({
          pathname: '/chat',
          params: {
            conversationId: String(result.id),
            patientName: appointment.patientName || appointment.animalName || t('doctorMessages.fallback.patient'),
            animalImage: appointment.animalImage || '',
            theirAvatar: appointment.patientAvatar,
            appointmentId: String(appointment.id),
            animalId:
              appointment.animalId != null ? String(appointment.animalId) : undefined,
            animalName: appointment.animalName,
            appointmentTime: appointment.startAt,
          },
        });
      } catch {
        Alert.alert(t('chat.alerts.error'), t('chat.alerts.startFailed'));
      } finally {
        setCreatingId(null);
      }
    },
    [createConversation, router, t, ringCall]
  );

  if (!isDoctor) return null;

  return (
    <ErrorBoundary>
      <SafeAreaView style={styles.container}>
      <View style={styles.bgPattern} pointerEvents="none">
        <SvgXml width="100%" height="100%" xml={bgPatternSvg} />
      </View>

      <View style={styles.header}>
        {searchOpen ? (
          <View style={styles.searchField}>
            <Ionicons name="search" size={18} color="#9E9E9E" />
            <TextInput
              ref={searchInputRef}
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('doctorMessages.searchPlaceholder')}
              placeholderTextColor="#9E9E9E"
              returnKeyType="search"
              autoCorrect={false}
              autoFocus
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close-circle" size={18} color="#9E9E9E" />
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <Text style={styles.headerTitle}>{t('doctorMessages.title')}</Text>
        )}
        <TouchableOpacity
          style={styles.searchBtn}
          activeOpacity={0.7}
          onPress={searchOpen ? closeSearch : openSearch}
          accessibilityLabel={searchOpen ? 'Close search' : 'Search chats'}
        >
          <Ionicons
            name={searchOpen ? 'close' : 'search-outline'}
            size={23}
            color="#1A1A1A"
          />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {nextAppointment && !searchQuery && (
          <TouchableOpacity
            style={styles.upcomingCard}
            activeOpacity={0.9}
            onPress={() => handleJoinAppointment(nextAppointment)}
          >
            <Text style={styles.upcomingLabel}>{t('doctorMessages.upcomingAppointment')}</Text>
            <View style={styles.upcomingContent}>
              <View style={styles.upcomingPetAvatar}>
                {nextAppointment.animalImage ? (
                  <Image source={{ uri: nextAppointment.animalImage }} style={styles.upcomingPetAvatarImage} />
                ) : (
                  <PatientAvatar
                    name={nextAppointment.animalName || nextAppointment.patientName}
                    image={nextAppointment.patientAvatar}
                    size={72}
                    radius={16}
                  />
                )}
              </View>
              <View style={styles.upcomingMiddle}>
                <View style={styles.upcomingTopRow}>
                  <View style={styles.upcomingTitleBlock}>
                    <Text style={styles.upcomingTime}>
                      {formatAppointmentTime(nextAppointment.startAt)} · {t('doctorMessages.today')}
                    </Text>
                    <Text style={styles.upcomingPetName} numberOfLines={1}>
                      {nextAppointment.animalName || t('doctorMessages.fallback.pet')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.joinBtn}
                    activeOpacity={0.85}
                    onPress={() => handleJoinAppointment(nextAppointment)}
                  >
                    <Text style={styles.joinBtnText}>{t('doctorMessages.join')}</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.upcomingMetaRow}>
                  <View style={styles.upcomingMetaCol}>
                    <Text style={styles.upcomingMetaLabel}>Starts in</Text>
                    <Text style={styles.upcomingMetaValue}>
                      {formatStartsIn(nextAppointment.startAt)}
                    </Text>
                  </View>
                  <View style={styles.upcomingMetaOwnerCol}>
                    <Text style={styles.upcomingMetaLabel}>{t('doctorMessages.owner')}</Text>
                    <Text style={styles.upcomingOwner} numberOfLines={1}>
                      {nextAppointment.patientName ||
                        nextAppointment.patientPhone ||
                        t('doctorMessages.fallback.patient')}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </TouchableOpacity>
        )}

        <View style={styles.recentCard}>
          <Text style={styles.sectionTitle}>{t('doctorMessages.recentChats')}</Text>

          {searchQuery && filteredChats.length === 0 ? (
            <EmptyState
              title={t('doctorMessages.empty.title')}
              description={t('doctorMessages.empty.desc')}
            />
          ) : (
            filteredChats.map((chat, index) => {
              const isLast = index === filteredChats.length - 1;
              return (
                <TouchableOpacity
                  key={chat.id}
                  style={[styles.chatItem, isLast && styles.chatItemLast]}
                  activeOpacity={0.7}
                  onPress={() => handleChatPress(chat)}
                  disabled={creatingId === chat.patientId}
                >
                  <PatientAvatar
                    name={chat.name}
                    image={chat.animalImage || chat.patientAvatar}
                    size={48}
                    radius={24}
                    style={styles.chatAvatarSpacing}
                  />
                  <View style={styles.chatInfo}>
                    <View style={styles.chatTopRow}>
                      <Text style={styles.chatName} numberOfLines={1}>{chat.name}</Text>
                      <Text style={styles.chatTime}>{chat.time}</Text>
                    </View>
                    <View style={styles.chatBottomRow}>
                      {creatingId === chat.patientId ? (
                        <ActivityIndicator size="small" color="#B85A28" />
                      ) : chat.isPending ? (
                        <Text style={styles.chatLastMessage} numberOfLines={1}>
                          <Text style={styles.pendingPrefix}>Pending: </Text>
                          {chat.lastMessage || t('doctorMessages.tapToChat')}
                        </Text>
                      ) : (
                        <Text style={styles.chatLastMessage} numberOfLines={1}>{chat.lastMessage}</Text>
                      )}
                      {chat.unreadCount > 0 && (
                        <View
                          style={[
                            styles.unreadBadge,
                            chat.isPending && styles.unreadBadgePending,
                          ]}
                        >
                          <Text style={styles.unreadText}>{chat.unreadCount}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAF8F5' },
  bgPattern: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: '#1A1A1A' },
  searchField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    marginRight: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EFECE8',
  },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '500', color: '#1A1A1A', paddingVertical: 0 },
  searchBtn: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  scrollContainer: { paddingHorizontal: 16, paddingBottom: 100 },
  upcomingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EFECE8',
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  upcomingLabel: { fontSize: 17, fontWeight: '700', color: '#B85A28', marginBottom: 12 },
  upcomingContent: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  upcomingPetAvatar: { width: 72, height: 72, borderRadius: 16, backgroundColor: '#F9EFEA', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  upcomingPetAvatarImage: { width: 72, height: 72, borderRadius: 16 },
  upcomingMiddle: { flex: 1, minWidth: 0 },
  upcomingTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  upcomingTitleBlock: { flex: 1, minWidth: 0 },
  upcomingTime: { fontSize: 12, fontWeight: '600', color: '#B85A28', marginBottom: 2 },
  upcomingPetName: { fontSize: 17, fontWeight: '800', color: '#1A1A1A' },
  upcomingMetaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 18, marginTop: 8 },
  upcomingMetaCol: {},
  upcomingMetaOwnerCol: { flex: 1, minWidth: 0 },
  upcomingMetaLabel: { fontSize: 11, fontWeight: '600', color: '#B85A28', marginBottom: 1 },
  upcomingMetaValue: { fontSize: 13, fontWeight: '600', color: '#1A1A1A' },
  upcomingOwner: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  joinBtn: {
    backgroundColor: '#B85A28',
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 10,
    shadowColor: '#B85A28',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  joinBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  recentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EFECE8',
    padding: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  sectionTitle: { fontSize: 14, fontWeight: '500', color: '#6B7280', marginBottom: 8 },
  chatItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F0EC' },
  chatItemLast: { borderBottomWidth: 0, paddingBottom: 4 },
  chatAvatarSpacing: { marginRight: 12 },
  chatInfo: { flex: 1, minWidth: 0 },
  chatTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 8 },
  chatName: { fontSize: 16, fontWeight: '700', color: '#1A1A1A', flex: 1 },
  chatTime: { fontSize: 12, fontWeight: '500', color: '#6B7280' },
  chatBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  chatLastMessage: { fontSize: 13, fontWeight: '500', color: '#6B7280', flex: 1 },
  pendingPrefix: { fontSize: 13, fontWeight: '600', color: '#E53935' },
  unreadBadge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: '#B85A28', justifyContent: 'center', alignItems: 'center' },
  unreadBadgePending: { backgroundColor: '#E53935' },
  unreadText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
});
