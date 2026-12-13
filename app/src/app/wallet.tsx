import React, { useMemo } from 'react';
import { useRequireDoctor } from '@/hooks/use-require-doctor';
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
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import { useGetBalanceQuery, useGetTransactionsQuery } from '@/store/walletApi';
import { useTranslation } from 'react-i18next';
import { RegistrationBackground } from '@/components/registration-background';
import {
  backButtonSvg,
  paymentBkashSvg,
  paymentMastercardSvg,
  paymentVisaSvg,
  walletArrowUpSvg,
  walletTxCheckupSvg,
  walletTxConsultSvg,
  walletTxVaccineSvg,
} from '@/components/icons/svg-icon-sources';

const MAX_BAR_HEIGHT = 154;

const MOCK_WEEKLY_DATA = [
  { day: 'MON', labelKey: 'wallet.days.mon', value: 0.44 },
  { day: 'TUE', labelKey: 'wallet.days.tue', value: 0.67 },
  { day: 'WED', labelKey: 'wallet.days.wed', value: 0.33 },
  { day: 'THU', labelKey: 'wallet.days.thu', value: 0.89 },
  { day: 'FRI', labelKey: 'wallet.days.fri', value: 0.56 },
  { day: 'SAT', labelKey: 'wallet.days.sat', value: 1.0 },
  { day: 'SUN', labelKey: 'wallet.days.sun', value: 0.78 },
];

function formatDate(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getTransactionSvg(type?: string): string {
  const lower = (type ?? '').toLowerCase();
  if (lower.includes('vaccin')) return walletTxVaccineSvg;
  if (lower.includes('checkup')) return walletTxCheckupSvg;
  return walletTxConsultSvg;
}

export default function WalletScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isDoctor = useRequireDoctor();

  const {
    data: balanceData,
    isLoading: balanceLoading,
    isError: balanceError,
    refetch: refetchBalance,
  } = useGetBalanceQuery();
  const {
    data: transactionsData,
    isLoading: txLoading,
    isError: txError,
    refetch: refetchTransactions,
  } = useGetTransactionsQuery({ page: '1', limit: '10' });

  const totalEarnings = balanceData?.balance ?? 0;
  const thisMonthEarnings = useMemo(() => {
    if (!transactionsData) return 0;
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return transactionsData
      .filter((tx) => new Date(tx.createdAt) >= startOfMonth && tx.type === 'credit')
      .reduce((sum, tx) => sum + tx.amount, 0);
  }, [transactionsData]);

  const lastTransactionAmount = useMemo(() => {
    if (!transactionsData || transactionsData.length === 0) return 0;
    return transactionsData[0].amount;
  }, [transactionsData]);

  if (!isDoctor) return null;

  const renderHeader = () => (
    <View style={styles.header}>
      <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
        <SvgXml xml={backButtonSvg} width={22} height={22} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>{t('wallet.title')}</Text>
    </View>
  );

  if (balanceLoading || txLoading) {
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

  if (balanceError || txError) {
    return (
      <SafeAreaView style={styles.container}>
        <RegistrationBackground />
        {renderHeader()}
        <View style={styles.loadingContainer}>
          <Ionicons name="alert-circle-outline" size={48} color="#DC2626" />
          <Text style={styles.errorText}>{t('wallet.loadError')}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            activeOpacity={0.8}
            onPress={() => {
              if (balanceError) refetchBalance();
              if (txError) refetchTransactions();
            }}
          >
            <Text style={styles.retryBtnText}>{t('wallet.retry')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const visibleTransactions = transactionsData?.slice(0, 5) ?? [];

  return (
    <SafeAreaView style={styles.container}>
      <RegistrationBackground />
      {renderHeader()}

      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {/* Earnings Card */}
        <View style={styles.earningsCard}>
          <View style={styles.earningsTop}>
            <Text style={styles.totalLabel}>{t('wallet.totalEarnings')}</Text>
            <Text style={styles.totalAmount}>${totalEarnings.toFixed(2)}</Text>
          </View>

          <View style={styles.earningsRow}>
            <View style={styles.earningsCol}>
              <Text style={styles.earningsLabel}>{t('wallet.thisMonth')}</Text>
              <View style={styles.earningsValue}>
                <SvgXml xml={walletArrowUpSvg} width={16} height={15} />
                <Text style={styles.earningsGreen}>${thisMonthEarnings.toFixed(2)}</Text>
              </View>
            </View>
            <View style={styles.earningsCol}>
              <Text style={styles.earningsLabel}>{t('wallet.lastTransactions')}</Text>
              <Text style={styles.earningsValueText}>${lastTransactionAmount.toFixed(2)}</Text>
            </View>
          </View>
        </View>

        {/* Payment Method */}
        <TouchableOpacity
          style={styles.paymentMethodRow}
          onPress={() => router.push('/payment-methods')}
          activeOpacity={0.8}
        >
          <Text style={styles.paymentMethodLabel}>{t('wallet.paymentMethod')}</Text>
          <View style={styles.paymentIcons}>
            <View style={[styles.paymentIcon, styles.paymentIconOverlap, { backgroundColor: 'rgba(234,29,37,0.12)' }]}>
              <SvgXml xml={paymentBkashSvg} width={14} height={16} />
            </View>
            <View style={[styles.paymentIcon, styles.paymentIconOverlap, { backgroundColor: 'rgba(247,148,29,0.12)' }]}>
              <Image source={require('@/assets/images/payment_nagad.png')} style={styles.nagadIcon} contentFit="contain" />
            </View>
            <View style={[styles.paymentIcon, styles.paymentIconOverlap, { backgroundColor: 'rgba(37,85,255,0.12)' }]}>
              <SvgXml xml={paymentVisaSvg} width={24} height={24} />
            </View>
            <View style={[styles.paymentIcon, { backgroundColor: 'rgba(255,90,0,0.12)' }]}>
              <SvgXml xml={paymentMastercardSvg} width={24} height={24} />
            </View>
          </View>
        </TouchableOpacity>

        {/* 7 Days Performance */}
        <View style={styles.performanceCard}>
          <View style={styles.performanceHeader}>
            <Text style={styles.performanceTitle}>{t('wallet.performance')}</Text>
            <View style={styles.weeklyBadge}>
              <Text style={styles.weeklyText}>{t('wallet.weekly')}</Text>
            </View>
          </View>

          <View style={styles.chartArea}>
            {MOCK_WEEKLY_DATA.map((item, index) => {
              const barColor =
                index === 6
                  ? '#954419'
                  : index === 5
                    ? 'rgba(149,68,25,0.8)'
                    : 'rgba(149,68,25,0.4)';
              return (
                <View key={item.day} style={styles.barColumn}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: Math.max(item.value * MAX_BAR_HEIGHT, 4),
                        backgroundColor: barColor,
                      },
                    ]}
                  />
                </View>
              );
            })}
          </View>

          <View style={styles.labelsRow}>
            {MOCK_WEEKLY_DATA.map((item) => (
              <Text key={item.day} style={styles.barLabel}>
                {t(item.labelKey)}
              </Text>
            ))}
          </View>
        </View>

        {/* Recent Transactions */}
        <Text style={styles.sectionTitle}>{t('wallet.recentTransactions')}</Text>
        {visibleTransactions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="receipt-outline" size={48} color="#9C9690" />
            <Text style={styles.emptyText}>{t('wallet.empty')}</Text>
          </View>
        ) : (
          <View style={styles.transactionsCard}>
            {visibleTransactions.map((tx, idx) => (
              <View
                key={tx.id}
                style={[styles.transactionRow, idx < visibleTransactions.length - 1 && styles.transactionRowBorder]}
              >
                <View style={styles.transactionLeft}>
                  <View style={styles.transactionAvatar}>
                    <SvgXml xml={getTransactionSvg(tx.description || tx.type)} width={20} height={20} />
                  </View>
                  <View style={styles.transactionTextCol}>
                    <Text style={styles.transactionName} numberOfLines={1}>
                      {tx.description || tx.type}
                    </Text>
                    <Text style={styles.transactionDate}>{formatDate(tx.createdAt)}</Text>
                  </View>
                </View>
                <Text style={[styles.transactionAmount, tx.type === 'debit' && styles.transactionAmountDebit]}>
                  {tx.type === 'debit' ? '-' : '+'}${tx.amount.toFixed(2)}
                </Text>
              </View>
            ))}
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
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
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
  scrollContainer: { paddingHorizontal: 15, paddingBottom: 100 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  errorText: { fontSize: 14, fontWeight: '500', color: '#DC2626', marginTop: 8 },
  retryBtn: { backgroundColor: '#C0612B', paddingVertical: 12, paddingHorizontal: 28, borderRadius: 24, marginTop: 8 },
  retryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  earningsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 15,
    marginBottom: 16,
  },
  earningsTop: {
    borderBottomWidth: 1,
    borderBottomColor: '#F3F1EF',
    paddingBottom: 12,
    gap: 12,
  },
  totalLabel: { fontSize: 12, fontWeight: '400', color: '#737373' },
  totalAmount: { fontSize: 36, fontWeight: '600', color: '#C0612B' },
  earningsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  earningsCol: { gap: 6 },
  earningsLabel: { fontSize: 12, fontWeight: '400', color: '#737373' },
  earningsValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  earningsGreen: { fontSize: 16, fontWeight: '600', color: '#6D9F3B' },
  earningsValueText: { fontSize: 16, fontWeight: '600', color: '#525252' },

  paymentMethodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  paymentMethodLabel: { fontSize: 16, fontWeight: '600', color: '#171717' },
  paymentIcons: { flexDirection: 'row', alignItems: 'center' },
  paymentIcon: { width: 24, height: 24, borderRadius: 12, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  paymentIconOverlap: { marginRight: -10 },
  nagadIcon: { width: 16, height: 16 },

  performanceCard: {
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    padding: 20,
    marginBottom: 28,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  performanceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  performanceTitle: { fontSize: 16, fontWeight: '600', color: '#121C2A', lineHeight: 28 },
  weeklyBadge: {
    backgroundColor: 'rgba(180,92,47,0.2)',
    borderRadius: 9999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  weeklyText: { fontSize: 12, fontWeight: '500', color: '#954419', letterSpacing: 0.55 },
  chartArea: {
    height: 179,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 9,
    borderBottomWidth: 1,
    borderLeftWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingHorizontal: 10,
  },
  barLabel: { fontSize: 12, fontWeight: '500', color: '#55433B', letterSpacing: 0.55 },

  sectionTitle: { fontSize: 16, fontWeight: '600', color: '#121C2A', lineHeight: 28, marginBottom: 12 },
  transactionsCard: {
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  transactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  transactionRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F3F1EF',
  },
  transactionLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  transactionAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E6EEFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  transactionTextCol: { flex: 1 },
  transactionName: { fontSize: 16, fontWeight: '500', color: '#121C2A', lineHeight: 24 },
  transactionDate: { fontSize: 12, fontWeight: '500', color: '#55433B', lineHeight: 14 },
  transactionAmount: { fontSize: 20, fontWeight: '600', color: '#954419', lineHeight: 28 },
  transactionAmountDebit: { color: '#DC2626' },
  emptyContainer: { alignItems: 'center', paddingVertical: 40, gap: 12 },
  emptyText: { fontSize: 14, fontWeight: '500', color: '#9C9690' },
});
