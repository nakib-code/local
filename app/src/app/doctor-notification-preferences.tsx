import React, { useState, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import {
  backButtonSvg,
  notifPrefBellSvg,
  notifPrefCalendarSvg,
  notifPrefHygieneSvg,
  notifPrefMessageSvg,
  notifPrefSpeakerSvg,
} from '@/components/icons/svg-icon-sources';
import { RegistrationBackground } from '@/components/registration-background';
import {
  useGetPreferencesQuery,
  useUpdatePreferencesMutation,
} from '@/store/notificationPreferencesApi';
import type { NotificationPreference } from '@/store/notificationPreferencesApi';

type FilterTab = 'all' | 'appointments' | 'patients' | 'messages';

interface PreferenceItem {
  key: keyof Pick<NotificationPreference, 'appointmentReminders' | 'chatMessages' | 'systemUpdates' | 'weatherAlerts' | 'taskReminders'>;
  titleKey: string;
  descriptionKey: string;
  svg: string;
  iconSize: number;
  iconBg: string;
  tab: FilterTab;
}

const PREFERENCES: PreferenceItem[] = [
  { key: 'appointmentReminders', titleKey: 'doctorNotificationPreferences.items.appointmentReminders.title', descriptionKey: 'doctorNotificationPreferences.items.appointmentReminders.description', svg: notifPrefCalendarSvg, iconSize: 24, iconBg: '#EBF5FF', tab: 'appointments' },
  { key: 'chatMessages', titleKey: 'doctorNotificationPreferences.items.chatMessages.title', descriptionKey: 'doctorNotificationPreferences.items.chatMessages.description', svg: notifPrefMessageSvg, iconSize: 24, iconBg: '#F9EFEA', tab: 'messages' },
  { key: 'taskReminders', titleKey: 'doctorNotificationPreferences.items.taskReminders.title', descriptionKey: 'doctorNotificationPreferences.items.taskReminders.description', svg: notifPrefBellSvg, iconSize: 24, iconBg: '#EADDFF', tab: 'appointments' },
  { key: 'weatherAlerts', titleKey: 'doctorNotificationPreferences.items.weatherAlerts.title', descriptionKey: 'doctorNotificationPreferences.items.weatherAlerts.description', svg: notifPrefHygieneSvg, iconSize: 20, iconBg: 'rgba(73,186,97,0.26)', tab: 'patients' },
  { key: 'systemUpdates', titleKey: 'doctorNotificationPreferences.items.systemUpdates.title', descriptionKey: 'doctorNotificationPreferences.items.systemUpdates.description', svg: notifPrefSpeakerSvg, iconSize: 16, iconBg: '#F3F4F6', tab: 'all' },
];

export default function DoctorNotificationPreferencesScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const { data: preferences, isLoading, isError, refetch } = useGetPreferencesQuery();
  const [updatePreferences, { isLoading: isUpdating }] = useUpdatePreferencesMutation();

  const filteredPreferences = useMemo(() => {
    if (activeTab === 'all') return PREFERENCES;
    return PREFERENCES.filter((p) => p.tab === activeTab);
  }, [activeTab]);

  const handleToggle = useCallback(
    async (pref: PreferenceItem) => {
      if (!preferences) return;
      try {
        await updatePreferences({ [pref.key]: !preferences[pref.key] }).unwrap();
      } catch {
        Alert.alert(t('doctorNotificationPreferences.alerts.error'), t('doctorNotificationPreferences.alerts.updateFailed'));
      }
    },
    [preferences, updatePreferences, t]
  );

  const renderHeader = () => (
    <View style={styles.header}>
      <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
        <SvgXml width={22} height={22} xml={backButtonSvg} />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1}>
        {t('doctorNotificationPreferences.title')}
      </Text>
    </View>
  );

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
          <Text style={styles.errorText}>{t('doctorNotificationPreferences.loadError')}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()} activeOpacity={0.8}>
            <Text style={styles.retryBtnText}>{t('doctorNotificationPreferences.tryAgain')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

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
              {t(`doctorNotificationPreferences.tabs.${tab}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {filteredPreferences.map((pref) => {
          const isOn = preferences ? preferences[pref.key] : false;
          return (
            <View key={pref.key} style={styles.prefCard}>
              <View style={styles.prefLeft}>
                <View style={[styles.prefIcon, { backgroundColor: pref.iconBg }]}>
                  <SvgXml width={pref.iconSize} height={pref.iconSize} xml={pref.svg} />
                </View>
                <View style={styles.prefInfo}>
                  <Text style={styles.prefTitle}>{t(pref.titleKey)}</Text>
                  <Text style={styles.prefDesc}>{t(pref.descriptionKey)}</Text>
                </View>
              </View>
              <TouchableOpacity
                accessibilityRole="switch"
                accessibilityState={{ checked: isOn, disabled: isUpdating }}
                style={[styles.toggleTrack, isOn && styles.toggleTrackActive]}
                onPress={() => handleToggle(pref)}
                disabled={isUpdating}
                activeOpacity={0.8}
              >
                <View style={styles.toggleThumb} />
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAF8F5' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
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
  scrollContainer: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40, gap: 12 },
  prefCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: '#E8E1D8',
    padding: 12,
  },
  prefLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  prefIcon: {
    padding: 8,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  prefInfo: { flex: 1, gap: 4 },
  prefTitle: { fontSize: 14, fontWeight: '600', color: '#171717', lineHeight: 20 },
  prefDesc: { fontSize: 12, fontWeight: '400', color: '#737373', lineHeight: 16 },
  toggleTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E4EAF2',
    padding: 2,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  toggleTrackActive: {
    backgroundColor: '#C0612B',
    alignItems: 'flex-end',
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  errorText: { fontSize: 14, fontWeight: '500', color: '#737373' },
  retryBtn: { marginTop: 8, backgroundColor: '#C0612B', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 },
  retryBtnText: { fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
});
