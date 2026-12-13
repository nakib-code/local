import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { bgPatternSvg } from '@/components/icons/svg-icon-sources';
import {
  useGetForAppointmentQuery,
  consultationStartedAt,
} from '@/store/consultationsApi';
import { useGetByAppointmentQuery } from '@/store/prescriptionsApi';
import { useGetConversationsQuery } from '@/store/chatApi';
import { ErrorBoundary, RouteErrorBoundary } from '@/components/error-boundary';

export { RouteErrorBoundary as ErrorBoundary };

const CONSULTATION_DURATION_SECONDS = 30 * 60;

function formatTimeRemaining(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ConsultationEndedScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const {
    patientName = '',
    peerName = '',
    startedAt = '',
    conversationId = '',
    animalId = '',
    appointmentId = '',
    fromScreen = '',
    remainingSeconds = '',
  } = useLocalSearchParams<{
    patientName?: string;
    peerName?: string;
    consultationId?: string;
    startedAt?: string;
    conversationId?: string;
    animalId?: string;
    appointmentId?: string;
    fromScreen?: string;
    remainingSeconds?: string;
  }>();

  const resolvedPatientName = patientName || t('consultationEnded.patient');
  const displayName = peerName || resolvedPatientName;

  // Fallback when the caller (video-call screen) could not pass startedAt —
  // re-derive it so Start time / Remaining time bullets still render.
  const { data: consultation } = useGetForAppointmentQuery(appointmentId, {
    skip: !appointmentId,
  });
  const { data: existingPrescription } = useGetByAppointmentQuery(appointmentId, {
    skip: !appointmentId,
  });
  const resolvedStartedAt =
    startedAt || (consultation ? consultationStartedAt(consultation) : '');

  const { data: conversations } = useGetConversationsQuery();
  const ownerEmail =
    conversations?.find((c) => String(c.id) === String(conversationId))
      ?.patientEmail || '';

  const parsedRemaining = remainingSeconds ? parseInt(remainingSeconds, 10) : NaN;
  const [remaining, setRemaining] = useState(() => {
    if (!Number.isNaN(parsedRemaining)) return Math.max(0, parsedRemaining);
    if (!resolvedStartedAt) return CONSULTATION_DURATION_SECONDS;
    const elapsed = Math.floor(
      (Date.now() - new Date(resolvedStartedAt).getTime()) / 1000,
    );
    return Math.max(0, CONSULTATION_DURATION_SECONDS - elapsed);
  });

  // Tick only while the consultation is still live; completed sessions freeze
  // the value shown at entry.
  useEffect(() => {
    if (!Number.isNaN(parsedRemaining)) return;
    if (!resolvedStartedAt || consultation?.status === 'COMPLETED') return;
    const interval = setInterval(() => {
      const elapsed = Math.floor(
        (Date.now() - new Date(resolvedStartedAt).getTime()) / 1000,
      );
      setRemaining(Math.max(0, CONSULTATION_DURATION_SECONDS - elapsed));
    }, 1000);
    return () => clearInterval(interval);
  }, [resolvedStartedAt, consultation?.status, parsedRemaining]);

  const startTimeStr = resolvedStartedAt
    ? new Date(resolvedStartedAt).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : '';

  const chatParams = {
    conversationId,
    patientName: resolvedPatientName,
    peerName: displayName,
    appointmentId,
    animalId,
  };

  const handleBackToChat = () => {
    if (fromScreen === 'chat' && router.canGoBack()) {
      router.back();
    } else {
      router.replace({ pathname: '/chat', params: chatParams });
    }
  };

  return (
    <ErrorBoundary>
    <SafeAreaView style={styles.container}>
      <View style={styles.bgPattern} pointerEvents="none">
        <SvgXml width="100%" height="100%" xml={bgPatternSvg} />
      </View>

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {t('consultationEnded.title')}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mainCard}>
          <View style={styles.iconContainer}>
            <View style={styles.checkHalo}>
              <View style={styles.checkCircle}>
                <Ionicons name="checkmark" size={44} color="#FFFFFF" />
              </View>
            </View>
          </View>
          <Text style={styles.title}>{t('consultationEnded.heading')}</Text>
          <Text style={styles.subtitle}>
            {t('consultationEnded.subtitle', { name: displayName })}
          </Text>

          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>{t('consultationEnded.title')}</Text>
            <Text style={styles.summaryDesc}>
              {t('consultationEnded.summaryDesc', { name: displayName })}
            </Text>
            {startTimeStr ? (
              <Text style={styles.summaryBullet}>{t('consultationEnded.startTime', { time: startTimeStr })}</Text>
            ) : null}
            <Text style={styles.summaryBullet}>{t('consultationEnded.maxDuration')}</Text>
            <Text style={styles.summaryRemaining}>
              {t('consultationEnded.remainingTime', { time: formatTimeRemaining(remaining) })}
            </Text>
          </View>

          <View style={styles.nextStepCard}>
            <Text style={styles.nextStepTitle}>{t('consultationEnded.nextStep')}</Text>
            <View style={styles.nextStepOption}>
              {existingPrescription ? (
                <Ionicons name="checkmark-circle-outline" size={20} color="#669933" />
              ) : (
                <View style={styles.radioOuter}>
                  <View style={styles.radioInner} />
                </View>
              )}
              <Text style={styles.nextStepText}>{t('consultationEnded.nextStepOption')}</Text>
            </View>
          </View>

          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.85}
              onPress={() => {
                router.push({
                  pathname: '/send-prescription',
                  params: {
                    appointmentId,
                    conversationId,
                    animalId,
                    patientName: resolvedPatientName,
                    userEmail: ownerEmail,
                  },
                });
              }}
            >
              <Text style={styles.primaryBtnText}>{t('consultationEnded.sendPrescription')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryBtn}
              activeOpacity={0.85}
              onPress={handleBackToChat}
            >
              <Text style={styles.secondaryBtnText}>{t('consultationEnded.backToChat')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF8F5',
  },
  bgPattern: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
    backgroundColor: 'transparent',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#B85A28',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    color: '#1A1A1A',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  mainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#EFECE8',
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  iconContainer: {
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 18,
  },
  checkHalo: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: '#EAF5E4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#669933',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#1A1A1A',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 22,
    lineHeight: 20,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EFECE8',
    padding: 16,
    marginBottom: 14,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 6,
  },
  summaryDesc: {
    fontSize: 13,
    fontWeight: '500',
    color: '#6B7280',
    marginBottom: 8,
    lineHeight: 19,
  },
  summaryBullet: {
    fontSize: 13,
    fontWeight: '500',
    color: '#1A1A1A',
    lineHeight: 22,
  },
  summaryRemaining: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B85A28',
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
  },
  nextStepCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EFECE8',
    padding: 16,
    marginBottom: 20,
  },
  nextStepTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 10,
  },
  nextStepOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nextStepText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#6B7280',
    flex: 1,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#9E9E9E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'transparent',
  },
  footer: {
    gap: 12,
  },
  primaryBtn: {
    backgroundColor: '#B85A28',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    shadowColor: '#B85A28',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    backgroundColor: '#9E9E9E',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  secondaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
