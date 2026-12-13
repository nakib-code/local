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
import { SvgXml } from 'react-native-svg';
import { LANGUAGES } from '@/constants/languages';
import { getFontFamily } from '@/constants/fonts';
import { useLanguage } from '@/hooks/use-language';
import { useTranslation } from '@/hooks/use-translation';
import {
  backButtonSvg,
  languageActiveSpeakerSvg,
  languageSelectionMicrophoneSvg,
  languageUnactiveSpeakerSvg,
} from '@/components/icons/svg-icon-sources';
import { RegistrationBackground } from '@/components/registration-background';

export default function SelectLanguageScreen() {
  const router = useRouter();
  const { language, setLanguage } = useLanguage();
  const { t } = useTranslation();
  const fontFamily = getFontFamily(language);

  return (
    <SafeAreaView style={styles.container}>
      <RegistrationBackground />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <SvgXml width={22} height={22} xml={backButtonSvg} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { fontFamily }]}>{t('selectLanguage.title')}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {/* Language Row */}
        <View style={styles.languageRow}>
          {LANGUAGES.map((lang) => {
            const isSelected = language === lang.id;
            const subtitle = lang.id === 'en' ? 'English' : lang.nativeName;
            return (
              <TouchableOpacity
                key={lang.id}
                style={[styles.languageCard, isSelected && styles.languageCardActive]}
                onPress={() => setLanguage(lang.id)}
                activeOpacity={0.8}
              >
                <View style={styles.languageInfo}>
                  <Text style={[styles.languageName, isSelected && styles.languageNameActive, { fontFamily }]}>
                    {lang.name}
                  </Text>
                  <Text style={[styles.languageNative, isSelected && styles.languageNativeActive, { fontFamily }]}>
                    {subtitle}
                  </Text>
                </View>
                <View style={[styles.speakerBadge, isSelected && styles.speakerBadgeActive]}>
                  <SvgXml
                    width={16}
                    height={16}
                    xml={isSelected ? languageActiveSpeakerSvg : languageUnactiveSpeakerSvg}
                  />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Voice Selection Mode */}
        <TouchableOpacity style={styles.voiceCard} activeOpacity={0.8}>
          <Text style={[styles.voiceText, { fontFamily }]}>{t('selectLanguage.voiceMode')}</Text>
          <View style={styles.voiceBadge}>
            <SvgXml width={24} height={24} xml={languageSelectionMicrophoneSvg} />
          </View>
        </TouchableOpacity>
      </ScrollView>

      {/* Save Button */}
      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.saveBtn} activeOpacity={0.85} onPress={() => router.back()}>
          <Text style={[styles.saveBtnText, { fontFamily }]}>{t('selectLanguage.save')}</Text>
        </TouchableOpacity>
      </View>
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
  scrollContainer: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 120, gap: 24 },
  languageRow: {
    flexDirection: 'row',
    gap: 16,
  },
  languageCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: '#E8E1D8',
    padding: 12,
  },
  languageCardActive: {
    borderColor: '#C0612B',
    backgroundColor: '#F9EFEA',
  },
  languageInfo: { flex: 1, gap: 4 },
  languageName: { fontSize: 14, fontWeight: '600', color: '#737373', lineHeight: 20 },
  languageNameActive: { color: '#171717' },
  languageNative: { fontSize: 12, fontWeight: '400', color: '#A3A3A3', lineHeight: 16 },
  languageNativeActive: { color: '#171717' },
  speakerBadge: {
    padding: 8,
    borderRadius: 24,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  speakerBadgeActive: {
    backgroundColor: '#C0612B',
  },
  voiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: '#E8E1D8',
    padding: 12,
  },
  voiceText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#171717',
    lineHeight: 20,
  },
  voiceBadge: {
    padding: 4,
    borderRadius: 24,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 24,
    paddingBottom: 34,
  },
  saveBtn: {
    backgroundColor: '#C0612B',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', lineHeight: 24 },
});
