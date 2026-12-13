import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import {
  backButtonSvg,
  notifItemCheckSvg,
  notifItemReminderSvg,
  notifPrefCalendarSvg,
  notifPrefHygieneSvg,
  notifPrefMessageSvg,
  notifPrefSpeakerSvg,
  notificationSettingsSvg,
} from '@/components/icons/svg-icon-sources';
import { RegistrationBackground } from '@/components/registration-background';
import { useGetNotificationsQuery, useMarkNotificationReadMutation } from '@/store/notificationsApi';
import type { Notification } from '@/store/notificationsApi';
import { formatNotificationTime } from '@/utils/date';
import { useTranslation } from 'react-i18next';

type FilterTab = 'all' | 'appointments' | 'patients' | 'messages';

const TYPE_CONFIG: Record<string, { svg: string; iconBg: string }> = {
  booking: { svg: notifPrefCalendarSvg, iconBg: '#EBF5FF' },
  message: { svg: notifPrefMessageSvg, iconBg: '#F9EFEA' },
  payment: { svg: notifItemCheckSvg, iconBg: '#F3F4F6' },
  reminder: { svg: notifItemReminderSvg, iconBg: '#FEECE2' },
  prescription_ready: { svg: notifPrefHygieneSvg, iconBg: '#F3F4F6' },
  system: { svg: notifPrefSpeakerSvg, iconBg: '#F3F4F6' },
  order: { svg: notifItemCheckSvg, iconBg: '#F3F4F6' },
  delivery: { svg: notifItemCheckSvg, iconBg: '#F3F4F6' },
  ai_ready: { svg: notifItemReminderSvg, iconBg: '#FEECE2' },
  promotion: { svg: notifItemReminderSvg, iconBg: '#FEECE2' },
  referral: { svg: notifItemCheckSvg, iconBg: '#F3F4F6' },
};

const TAB_FILTER_MAP: Record<FilterTab, string[]> = {
  all: [],
  appointments: ['booking', 'reminder'],
  patients: ['message', 'prescription_ready'],
  messages: ['message'],
};

function isToday(dateStr: string): boolean {
  const date = new Date(dateStr);
  const now = new Date();
  return date.toDateString() === now.toDateString();
}

function isThisWeek(dateStr: string): boolean {
  const date = new Date(dateStr);
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  return date >= weekAgo && !isToday(dateStr);
}

export default function DoctorNotificationsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const { data: notifications, isLoading, isError } = useGetNotificationsQuery();
  const [markAsRead] = useMarkNotificationReadMutation();

  const filteredNotifications = useMemo(() => {
    if (!notifications) return { today: [], thisWeek: [], older: [] };

    let filtered = notifications;
    const tabTypes = TAB_FILTER_MAP[activeTab];
    if (tabTypes.length > 0) {
      filtered = notifications.filter((n) => tabTypes.includes(n.type));
    }

    const today: Notification[] = [];
    const thisWeek: Notification[] = [];
    const older: Notification[] = [];

    for (const notif of filtered) {
      if (isToday(notif.createdAt)) {
        today.push(notif);
      } else if (isThisWeek(notif.createdAt)) {
        thisWeek.push(notif);
      } else {
        older.push(notif);
      }
    }

    return { today, thisWeek, older };
  }, [notifications, activeTab]);

  const handlePress = (notif: Notification) => {
    if (!notif.isRead) {
      markAsRead(notif.id);
    }
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <SvgXml width={22} height={22} xml={backButtonSvg} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {t('doctorNotifications.title')}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.settingsBtn}
        onPress={() => router.push('/doctor-notification-preferences')}
        activeOpacity={0.7}
      >
        <SvgXml width={24} height={24} xml={notificationSettingsSvg} />
      </TouchableOpacity>
    </View>
  );

  const renderNotification = (item: Notification) => {
    const config = TYPE_CONFIG[item.type] || TYPE_CONFIG.system;
    return (
      <TouchableOpacity
        key={item.id}
        style={[styles.notificationCard, !item.isRead && styles.notificationCardUnread]}
        onPress={() => handlePress(item)}
        activeOpacity={0.7}
      >
        <View style={styles.cardBody}>
          <View style={styles.titleRow}>
            <View style={[styles.notifIcon, { backgroundColor: config.iconBg }]}>
              <SvgXml width={20} height={20} xml={config.svg} />
            </View>
            <Text style={styles.notifTitle} numberOfLines={2}>
              {item.title}
            </Text>
            {!item.isRead && <View style={styles.unreadDot} />}
          </View>
          <Text style={styles.notifDesc}>{item.body}</Text>
        </View>
        <Text style={styles.notifTime}>{formatNotificationTime(item.createdAt)}</Text>
      </TouchableOpacity>
    );
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <RegistrationBackground />
        {renderHeader()}
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#C0612B" />
        </View>
      </SafeAreaView>
    );
  }

  if (isError) {
    return (
      <SafeAreaView style={styles.container}>
        <RegistrationBackground />
        {renderHeader()}
        <View style={styles.loadingContainer}>
          <Ionicons name="cloud-offline-outline" size={48} color="#9C9690" />
          <Text style={styles.errorText}>{t('doctorNotifications.loadFailed')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const hasNotifications = filteredNotifications.today.length > 0 || filteredNotifications.thisWeek.length > 0 || filteredNotifications.older.length > 0;

  return (
    <SafeAreaView style={styles.container}>
      <RegistrationBackground />
      {renderHeader()}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabScroll}
        contentContainerStyle={styles.tabRow}
      >
        {(['all', 'appointments', 'patients', 'messages'] as FilterTab[]).map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
            activeOpacity={0.7}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {t(`doctorNotifications.tabs.${tab}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {!hasNotifications && (
          <View style={styles.emptyContainer}>
            <Ionicons name="notifications-off-outline" size={48} color="#9C9690" />
            <Text style={styles.emptyText}>{t('doctorNotifications.empty')}</Text>
          </View>
        )}

        {filteredNotifications.today.length > 0 && (
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>{t('doctorNotifications.today')}</Text>
            <View style={styles.listContainer}>
              {filteredNotifications.today.map(renderNotification)}
            </View>
          </View>
        )}

        {filteredNotifications.thisWeek.length > 0 && (
          <View style={[styles.sectionBlock, filteredNotifications.today.length > 0 && styles.sectionBlockSpaced]}>
            <Text style={styles.sectionTitle}>{t('doctorNotifications.thisWeek')}</Text>
            <View style={styles.listContainer}>
              {filteredNotifications.thisWeek.map(renderNotification)}
            </View>
          </View>
        )}

        {filteredNotifications.older.length > 0 && (
          <View
            style={[
              styles.sectionBlock,
              (filteredNotifications.today.length > 0 || filteredNotifications.thisWeek.length > 0) &&
                styles.sectionBlockSpaced,
            ]}
          >
            <Text style={styles.sectionTitle}>{t('doctorNotifications.earlier')}</Text>
            <View style={styles.listContainer}>
              {filteredNotifications.older.map(renderNotification)}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAF8F5' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 16, flex: 1 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#C0612B',
    borderWidth: 1.8,
    borderColor: '#F3EFEA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { flex: 1, fontSize: 24, fontWeight: '600', color: '#171717' },
  settingsBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#C0612B',
    borderWidth: 1.8,
    borderColor: '#F3EFEA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabScroll: { flexGrow: 0, marginTop: 4 },
  tabRow: { paddingHorizontal: 16, paddingBottom: 8, gap: 16, alignItems: 'center' },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  tabActive: {
    backgroundColor: '#F9EFEA',
    borderWidth: 1,
    borderColor: '#C0612B',
  },
  tabText: { fontSize: 12, fontWeight: '400', color: '#737373', lineHeight: 16 },
  tabTextActive: { fontWeight: '600', color: '#171717' },
  scrollContainer: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40 },
  sectionBlock: { gap: 12 },
  sectionBlockSpaced: { marginTop: 20 },
  listContainer: { gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: '#171717', lineHeight: 24 },
  notificationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: '#E8E1D8',
    padding: 12,
    gap: 12,
  },
  notificationCardUnread: { borderColor: '#C0612B' },
  cardBody: { gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notifIcon: {
    padding: 8,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: '#171717', lineHeight: 20 },
  notifDesc: { fontSize: 14, fontWeight: '400', color: '#737373', lineHeight: 20 },
  notifTime: { fontSize: 12, fontWeight: '400', color: '#525252', lineHeight: 16 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#C0612B' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  errorText: { fontSize: 14, fontWeight: '500', color: '#737373' },
  emptyContainer: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  emptyText: { fontSize: 14, fontWeight: '500', color: '#737373' },
});
