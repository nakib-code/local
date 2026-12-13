import React, { useState } from 'react';
import { useRequireDoctor } from '@/hooks/use-require-doctor';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { SvgXml } from 'react-native-svg';
import { useCreatePaymentMethodMutation } from '@/store/paymentMethodsApi';
import { useTranslation } from '@/hooks/use-translation';
import { RegistrationBackground } from '@/components/registration-background';
import {
  backButtonSvg,
  paymentBkashSvg,
  plusGreenSvg,
  paymentDownArrowSvg,
  paymentEyeOffSvg,
  paymentSecurityShield32Svg,
  paymentOptionMobileSvg,
  paymentOptionCardSvg,
  paymentOptionBankSvg,
  paymentOptionChevronSvg,
  paymentSecurityShield24Svg,
} from '@/components/icons/svg-icon-sources';

type Step = 'select' | 'mobile_banking' | 'debit_card' | 'credit_card' | 'bank_account';

interface PaymentOption {
  id: string;
  title: string;
  subtitle: string;
  svg: string;
}

const PAYMENT_OPTIONS: PaymentOption[] = [
  { id: 'mobile', title: 'addPayment.options.mobile.title', subtitle: 'addPayment.options.mobile.subtitle', svg: paymentOptionMobileSvg },
  { id: 'debit', title: 'addPayment.options.debit.title', subtitle: 'addPayment.options.debit.subtitle', svg: paymentOptionCardSvg },
  { id: 'credit', title: 'addPayment.options.credit.title', subtitle: 'addPayment.options.credit.subtitle', svg: paymentOptionCardSvg },
  { id: 'bank', title: 'addPayment.options.bank.title', subtitle: 'addPayment.options.bank.subtitle', svg: paymentOptionBankSvg },
];

interface Provider {
  id: string;
  name: string;
  labelKey?: string;
  iconBg: string;
}

const PROVIDERS: Provider[] = [
  { id: 'bkash', name: 'bKash', iconBg: 'rgba(234,29,37,0.12)' },
  { id: 'nagad', name: 'Nagad', iconBg: 'rgba(247,148,29,0.12)' },
  { id: 'upay', name: 'Upay', iconBg: 'rgba(251,213,1,0.11)' },
  { id: 'more', name: 'More', labelKey: 'addPayment.providers.more', iconBg: '#E6EFEB' },
];

export default function AddPaymentMethodScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isDoctor = useRequireDoctor();
  const [step, setStep] = useState<Step>('select');
  const [selectedProvider, setSelectedProvider] = useState('bkash');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  // Card form state
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [cvv, setCvv] = useState('');
  const [showCvv, setShowCvv] = useState(false);

  // Bank account form state
  const [accountNumber, setAccountNumber] = useState('');
  const [routingNumber, setRoutingNumber] = useState('');
  const [bankName, setBankName] = useState('');

  const [createPaymentMethod, { isLoading }] = useCreatePaymentMethodMutation();

  if (!isDoctor) return null;

  const handleContinue = async () => {
    if (!phoneNumber.trim()) {
      Alert.alert(t('addPayment.alerts.error'), t('addPayment.alerts.enterPhone'));
      return;
    }

    const providerName = PROVIDERS.find((p) => p.id === selectedProvider)?.name || selectedProvider;

    try {
      const result = await createPaymentMethod({
        type: 'mobile_banking',
        provider: providerName,
        maskedNumber: phoneNumber.replace(/(\d{2})\d+(\d{2})/, '$1•••••$2'),
      }).unwrap();

      router.push({
        pathname: '/otp-verification',
        params: {
          paymentMethodId: result.id.toString(),
          phone: phoneNumber,
          provider: providerName,
        },
      });
    } catch {
      Alert.alert(t('addPayment.alerts.error'), t('addPayment.alerts.methodFailed'));
    }
  };

  const handleCardSubmit = async (cardType: 'debit' | 'credit') => {
    if (!cardNumber.trim() || !cardHolder.trim() || !expiryDate.trim() || !cvv.trim()) {
      Alert.alert(t('addPayment.alerts.error'), t('addPayment.alerts.fillCard'));
      return;
    }

    const maskedCard = cardNumber.replace(/\d(?=\d{4})/g, '•');
    const providerName = cardType === 'debit' ? 'Visa' : 'Mastercard';

    try {
      await createPaymentMethod({
        type: 'card',
        provider: providerName,
        maskedNumber: maskedCard,
      }).unwrap();

      Alert.alert(
        t('addPayment.alerts.success'),
        cardType === 'debit' ? t('addPayment.alerts.cardAddedDebit') : t('addPayment.alerts.cardAddedCredit'),
        [{ text: t('addPayment.alerts.ok'), onPress: () => router.back() }],
      );
    } catch {
      Alert.alert(t('addPayment.alerts.error'), t('addPayment.alerts.cardFailed'));
    }
  };

  const handleBankAccountSubmit = async () => {
    if (!accountNumber.trim() || !routingNumber.trim() || !bankName.trim()) {
      Alert.alert(t('addPayment.alerts.error'), t('addPayment.alerts.fillBank'));
      return;
    }

    const maskedAccount = accountNumber.replace(/\d(?=\d{4})/g, '•');

    try {
      await createPaymentMethod({
        type: 'cash',
        provider: bankName,
        maskedNumber: maskedAccount,
      }).unwrap();

      Alert.alert(t('addPayment.alerts.success'), t('addPayment.alerts.bankAdded'), [
        { text: t('addPayment.alerts.ok'), onPress: () => router.back() },
      ]);
    } catch {
      Alert.alert(t('addPayment.alerts.error'), t('addPayment.alerts.bankFailed'));
    }
  };

  if (step === 'mobile_banking') {
    const canContinue = Boolean(phoneNumber.trim()) && !isLoading;
    return (
      <SafeAreaView style={styles.container}>
        <RegistrationBackground />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setStep('select')} style={styles.backBtn} activeOpacity={0.7}>
            <SvgXml xml={backButtonSvg} width={22} height={22} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('addPayment.header')}</Text>
        </View>

        <KeyboardAwareScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.providerRow}>
            {PROVIDERS.map((p) => {
              const isActive = selectedProvider === p.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.providerItem, isActive && styles.providerItemActive]}
                  onPress={() => setSelectedProvider(p.id)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.providerIcon, { backgroundColor: p.iconBg }]}>
                    {p.id === 'bkash' ? (
                      <SvgXml xml={paymentBkashSvg} width={18} height={18} />
                    ) : p.id === 'nagad' ? (
                      <Image source={require('@/assets/images/payment_nagad.png')} style={styles.providerImg18} contentFit="contain" />
                    ) : p.id === 'upay' ? (
                      <Image source={require('@/assets/images/payment_upay.png')} style={styles.providerImgUpay} contentFit="contain" />
                    ) : (
                      <SvgXml xml={plusGreenSvg} width={16} height={16} />
                    )}
                  </View>
                  <Text style={styles.providerName}>
                    {p.labelKey ? t(p.labelKey) : p.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>{t('addPayment.phoneLabel')}</Text>
          <View style={styles.phoneRow}>
            <View style={styles.countryCode}>
              <Text style={styles.flagText}>🇧🇩</Text>
              <Text style={styles.codeText}>+88</Text>
              <SvgXml xml={paymentDownArrowSvg} width={20} height={20} />
              <View style={styles.phoneSeparator} />
            </View>
            <TextInput
              style={styles.phoneInput}
              placeholder={t('addPayment.phonePlaceholder')}
              placeholderTextColor="#A3A3A3"
              keyboardType="phone-pad"
              value={phoneNumber}
              onChangeText={setPhoneNumber}
            />
          </View>

          <Text style={styles.fieldLabel}>{t('addPayment.pinLabel')}</Text>
          <View style={styles.pinRow}>
            <TextInput
              style={styles.pinInput}
              placeholder={t('addPayment.pinPlaceholder')}
              placeholderTextColor="#A3A3A3"
              secureTextEntry={!showPin}
              value={pin}
              onChangeText={setPin}
            />
            <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPin(!showPin)} activeOpacity={0.7}>
              {showPin ? (
                <Ionicons name="eye-outline" size={22} color="#A3A3A3" />
              ) : (
                <SvgXml xml={paymentEyeOffSvg} width={24} height={24} />
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.securityNotice}>
            <SvgXml xml={paymentSecurityShield32Svg} width={32} height={32} />
            <Text style={styles.securityTextNotice}>
              {t('addPayment.security.pin')}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.continueBtn, !canContinue && styles.continueBtnDisabled]}
            activeOpacity={0.85}
            onPress={handleContinue}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={[styles.continueBtnText, !canContinue && styles.continueBtnTextDisabled]}>
                {t('addPayment.continue')}
              </Text>
            )}
          </TouchableOpacity>
        </KeyboardAwareScrollView>
      </SafeAreaView>
    );
  }

  if (step === 'debit_card' || step === 'credit_card') {
    const isDebit = step === 'debit_card';
    return (
      <SafeAreaView style={styles.container}>
        <RegistrationBackground />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setStep('select')} style={styles.backBtn} activeOpacity={0.7}>
            <SvgXml xml={backButtonSvg} width={22} height={22} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {isDebit ? t('addPayment.addDebitCard') : t('addPayment.addCreditCard')}
          </Text>
        </View>

        <KeyboardAwareScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Text style={styles.fieldLabel}>{t('addPayment.cardNumberLabel')}</Text>
          <TextInput
            style={styles.textInput}
            placeholder="1234 5678 9012 3456"
            placeholderTextColor="#A3A3A3"
            keyboardType="numeric"
            value={cardNumber}
            onChangeText={(text) => setCardNumber(text.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim())}
            maxLength={19}
          />

          <Text style={styles.fieldLabel}>{t('addPayment.cardHolderLabel')}</Text>
          <TextInput
            style={styles.textInput}
            placeholder={t('addPayment.cardHolderPlaceholder')}
            placeholderTextColor="#A3A3A3"
            value={cardHolder}
            onChangeText={setCardHolder}
          />

          <View style={styles.row}>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>{t('addPayment.expiryLabel')}</Text>
              <TextInput
                style={styles.textInput}
                placeholder="MM/YY"
                placeholderTextColor="#A3A3A3"
                keyboardType="numeric"
                value={expiryDate}
                onChangeText={(text) => {
                  const cleaned = text.replace(/\D/g, '');
                  if (cleaned.length >= 2) {
                    setExpiryDate(cleaned.slice(0, 2) + '/' + cleaned.slice(2, 4));
                  } else {
                    setExpiryDate(cleaned);
                  }
                }}
                maxLength={5}
              />
            </View>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>{t('addPayment.cvvLabel')}</Text>
              <View style={styles.pinRow}>
                <TextInput
                  style={styles.pinInput}
                  placeholder="•••"
                  placeholderTextColor="#A3A3A3"
                  secureTextEntry={!showCvv}
                  keyboardType="numeric"
                  value={cvv}
                  onChangeText={setCvv}
                  maxLength={4}
                />
                <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowCvv(!showCvv)} activeOpacity={0.7}>
                  {showCvv ? (
                    <Ionicons name="eye-outline" size={22} color="#A3A3A3" />
                  ) : (
                    <SvgXml xml={paymentEyeOffSvg} width={24} height={24} />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.securityNotice}>
            <SvgXml xml={paymentSecurityShield32Svg} width={32} height={32} />
            <Text style={styles.securityTextNotice}>
              {t('addPayment.security.card')}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.continueBtn, isLoading && styles.continueBtnDisabled]}
            activeOpacity={0.85}
            onPress={() => handleCardSubmit(isDebit ? 'debit' : 'credit')}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.continueBtnText}>{t('addPayment.addCard')}</Text>
            )}
          </TouchableOpacity>
        </KeyboardAwareScrollView>
      </SafeAreaView>
    );
  }

  if (step === 'bank_account') {
    return (
      <SafeAreaView style={styles.container}>
        <RegistrationBackground />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setStep('select')} style={styles.backBtn} activeOpacity={0.7}>
            <SvgXml xml={backButtonSvg} width={22} height={22} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('addPayment.addBankAccount')}</Text>
        </View>

        <KeyboardAwareScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Text style={styles.fieldLabel}>{t('addPayment.bankNameLabel')}</Text>
          <TextInput
            style={styles.textInput}
            placeholder={t('addPayment.bankNamePlaceholder')}
            placeholderTextColor="#A3A3A3"
            value={bankName}
            onChangeText={setBankName}
          />

          <Text style={styles.fieldLabel}>{t('addPayment.accountNumberLabel')}</Text>
          <TextInput
            style={styles.textInput}
            placeholder={t('addPayment.accountNumberPlaceholder')}
            placeholderTextColor="#A3A3A3"
            keyboardType="numeric"
            value={accountNumber}
            onChangeText={setAccountNumber}
          />

          <Text style={styles.fieldLabel}>{t('addPayment.routingLabel')}</Text>
          <TextInput
            style={styles.textInput}
            placeholder={t('addPayment.routingPlaceholder')}
            placeholderTextColor="#A3A3A3"
            keyboardType="numeric"
            value={routingNumber}
            onChangeText={setRoutingNumber}
          />

          <View style={styles.securityNotice}>
            <SvgXml xml={paymentSecurityShield32Svg} width={32} height={32} />
            <Text style={styles.securityTextNotice}>
              {t('addPayment.security.bank')}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.continueBtn, isLoading && styles.continueBtnDisabled]}
            activeOpacity={0.85}
            onPress={handleBankAccountSubmit}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.continueBtnText}>{t('addPayment.addBankAccount')}</Text>
            )}
          </TouchableOpacity>
        </KeyboardAwareScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <RegistrationBackground />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <SvgXml xml={backButtonSvg} width={22} height={22} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('addPayment.header')}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        <View style={styles.optionsList}>
          {PAYMENT_OPTIONS.map((option) => {
            const isHighlighted = option.id === 'mobile';
            return (
              <TouchableOpacity
                key={option.id}
                style={[styles.optionCard, isHighlighted && styles.optionCardHighlighted]}
                onPress={() => {
                  if (option.id === 'mobile') setStep('mobile_banking');
                  else if (option.id === 'debit') setStep('debit_card');
                  else if (option.id === 'credit') setStep('credit_card');
                  else if (option.id === 'bank') setStep('bank_account');
                }}
                activeOpacity={0.7}
              >
                <View style={styles.optionLeft}>
                  <View style={styles.optionIcon}>
                    <SvgXml xml={option.svg} width={24} height={24} />
                  </View>
                  <View style={styles.optionTextCol}>
                    <Text style={styles.optionTitle}>{t(option.title)}</Text>
                    <Text style={styles.optionSubtitle}>{t(option.subtitle)}</Text>
                  </View>
                </View>
                <View style={styles.chevronCircle}>
                  <SvgXml xml={paymentOptionChevronSvg} width={16} height={16} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.securityNoticeBottom}>
          <SvgXml xml={paymentSecurityShield24Svg} width={24} height={24} />
          <Text style={styles.securityText}>
            {t('addPayment.security.payment')}
          </Text>
        </View>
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
  scrollContainer: { paddingHorizontal: 15, paddingBottom: 40 },
  optionsList: { gap: 8 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E2E2',
    padding: 16,
    minHeight: 72,
  },
  optionCardHighlighted: {
    backgroundColor: 'transparent',
    borderRadius: 8,
    borderColor: '#C0612B',
  },
  optionLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionTextCol: { flex: 1 },
  optionTitle: { fontSize: 16, fontWeight: '600', color: '#111111', lineHeight: 24 },
  optionSubtitle: { fontSize: 12, fontWeight: '400', color: '#747474', lineHeight: 16 },
  chevronCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEFEFE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  securityNoticeBottom: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, paddingHorizontal: 1 },
  securityText: { flex: 1, fontSize: 12, fontWeight: '400', color: '#C0612B', lineHeight: 18 },
  providerRow: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  providerItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(235,235,235,0.92)',
  },
  providerItemActive: { borderColor: '#C0612B', backgroundColor: '#F9EFEA' },
  providerIcon: { width: 38, height: 38, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  providerImg18: { width: 18, height: 18 },
  providerImgUpay: { width: 24, height: 22 },
  providerName: { fontSize: 16, fontWeight: '600', color: '#111111', lineHeight: 24 },
  fieldLabel: { fontSize: 16, fontWeight: '400', color: '#111111', marginBottom: 8 },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E8E1D8',
    paddingHorizontal: 16,
    height: 40,
    gap: 12,
    marginBottom: 16,
  },
  countryCode: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flagText: { fontSize: 16 },
  codeText: { fontSize: 16, fontWeight: '400', color: '#171717' },
  phoneSeparator: { width: 1, height: 20, backgroundColor: '#E8E1D8', marginLeft: 4 },
  phoneInput: { flex: 1, fontSize: 16, color: '#171717', paddingVertical: 0, height: '100%' },
  pinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E8E1D8',
    paddingHorizontal: 16,
    height: 40,
    gap: 12,
    marginBottom: 8,
  },
  pinInput: { flex: 1, fontSize: 16, color: '#171717', paddingVertical: 0, height: '100%' },
  eyeBtn: { padding: 2 },
  securityNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F9EFEA',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 4,
    marginBottom: 16,
  },
  securityTextNotice: { flex: 1, fontSize: 12, fontWeight: '400', color: '#803A16', lineHeight: 18 },
  continueBtn: {
    backgroundColor: '#C0612B',
    borderRadius: 32,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  continueBtnDisabled: { backgroundColor: '#E5E5E5' },
  continueBtnText: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  continueBtnTextDisabled: { color: '#525252' },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E8E1D8',
    paddingHorizontal: 16,
    fontSize: 16,
    color: '#171717',
    height: 40,
    marginBottom: 16,
  },
  row: { flexDirection: 'row', gap: 12 },
  halfField: { flex: 1 },
});
