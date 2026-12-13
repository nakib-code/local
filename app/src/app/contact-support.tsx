import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SvgXml } from 'react-native-svg';
import {
  openSupportEmail,
  openSupportPhone,
  SUPPORT_EMAIL,
  SUPPORT_PHONE,
} from '@/lib/contact';
import {
  backButtonSvg,
  contactSupportMailSvg,
  contactSupportPhoneSvg,
} from '@/components/icons/svg-icon-sources';
import { RegistrationBackground } from '@/components/registration-background';

export default function ContactSupportScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container}>
    <RegistrationBackground/>      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <SvgXml width={20} height={20} xml={backButtonSvg} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('contactSupport.title')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        {/* Email Card */}
        <TouchableOpacity
          style={styles.contactCard}
          activeOpacity={0.8}
          onPress={openSupportEmail}
        >
          <View style={styles.contactIcon}>
            <SvgXml width={22} height={22} xml={contactSupportMailSvg} />
          </View>
          <View style={styles.contactInfo}>
            <Text style={styles.contactLabel}>{t('contactSupport.email')}</Text>
            <Text style={styles.contactValue}>{SUPPORT_EMAIL}</Text>
          </View>
        </TouchableOpacity>

        {/* Phone Card */}
        <TouchableOpacity
          style={styles.contactCard}
          activeOpacity={0.8}
          onPress={openSupportPhone}
        >
          <View style={styles.contactIcon}>
            <SvgXml width={22} height={22} xml={contactSupportPhoneSvg} />
          </View>
          <View style={styles.contactInfo}>
            <Text style={styles.contactLabel}>{t('contactSupport.customerService')}</Text>
            <Text style={styles.contactValue}>{SUPPORT_PHONE}</Text>
          </View>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAF9F6' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#BD632F', justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  headerTitle: { fontSize: 24, fontWeight: '600', color: '#171717', marginLeft: 4 },
  content: { paddingHorizontal: 20, paddingTop: 20 },
  contactCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E6E1DC', padding: 16, marginBottom: 12, gap: 14 },
  contactIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFF2EB', justifyContent: 'center', alignItems: 'center' },
  contactInfo: { flex: 1 },
  contactLabel: { fontSize: 12, fontWeight: '500', color: '#9C9690', marginBottom: 2 },
  contactValue: { fontSize: 15, fontWeight: '700', color: '#1A1817' },
});
