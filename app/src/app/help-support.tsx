import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import {
  backButtonSvg,
  helpSupportFaqsSvg,
  helpSupportContactSupportSvg,
  helpSupportReportIssuesSvg,
  profileArrowRightSvg,
  tintSvg,
} from '@/components/icons/svg-icon-sources';
import { RegistrationBackground } from '@/components/registration-background';

export default function HelpSupportScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const options = [
    { id: 'faqs', titleKey: 'helpSupport.faqs.title', subtitleKey: 'helpSupport.faqs.subtitle', icon: 'help-circle-outline' as const, svg: helpSupportFaqsSvg, route: '/faqs' },
    { id: 'contact', titleKey: 'helpSupport.contact.title', subtitleKey: 'helpSupport.contact.subtitle', icon: 'chatbubble-ellipses-outline' as const, svg: helpSupportContactSupportSvg, route: '/contact-support' },
    { id: 'report', titleKey: 'helpSupport.report.title', subtitleKey: 'helpSupport.report.subtitle', icon: 'flag-outline' as const, svg: helpSupportReportIssuesSvg, route: '/report-issues' },
    // { id: 'my-reports', titleKey: 'helpSupport.myReports.title', subtitleKey: 'helpSupport.myReports.subtitle', icon: 'document-text-outline' as const, svg: null, route: '/my-reports' },
  ];

  return (
    <SafeAreaView style={styles.container}>
    <RegistrationBackground/>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <SvgXml width={22} height={22} xml={backButtonSvg} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('helpSupport.title')}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {options.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.menuCard}
            onPress={() => item.route && router.push(item.route as any)}
            activeOpacity={0.7}
          >
            <View style={styles.menuLeft}>
              <View style={styles.menuIcon}>
                {item.svg ? (
                  <SvgXml width={24} height={24} xml={item.svg} />
                ) : (
                  <Ionicons name={item.icon} size={24} color="#171717" />
                )}
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>{t(item.titleKey)}</Text>
                <Text style={styles.menuSubtitle}>{t(item.subtitleKey)}</Text>
              </View>
            </View>
            <SvgXml width={10} height={18} xml={tintSvg(profileArrowRightSvg, '#171717', '#171717')} />
          </TouchableOpacity>
        ))}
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
  headerTitle: { fontSize: 24, fontWeight: '600', color: '#171717' },
  scrollContainer: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 40, gap: 16 },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: '#E8E1D8',
    padding: 12,
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 16, flex: 1 },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E4EAF2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuTextCol: { flex: 1, gap: 2 },
  menuTitle: { fontSize: 14, fontWeight: '600', color: '#171717', lineHeight: 20 },
  menuSubtitle: { fontSize: 12, fontWeight: '400', color: '#737373', lineHeight: 16 },
});
