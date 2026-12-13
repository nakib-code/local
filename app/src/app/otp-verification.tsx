import React, { useState, useEffect, useRef } from "react";
import { useRequireDoctor } from "@/hooks/use-require-doctor";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { SvgXml } from "react-native-svg";
import { useTranslation } from "react-i18next";
import { useVerifyPaymentMethodOtpMutation } from "@/store/paymentMethodsApi";
import { RegistrationBackground } from "@/components/registration-background";
import {
  backButtonSvg,
  otpLinkedCheckSvg,
  paymentBkashSvg,
  paymentVerifiedBadgeSvg,
  plusWhiteSvg,
} from "@/components/icons/svg-icon-sources";

type OtpStep = "input" | "success";

const RESEND_COUNTDOWN_SECONDS = 30;

export default function OtpVerificationScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const { paymentMethodId, phone, provider } = useLocalSearchParams<{
    paymentMethodId: string;
    phone: string;
    provider: string;
  }>();

  const isDoctor = useRequireDoctor();

  const [step, setStep] = useState<OtpStep>("input");
  const [otp, setOtp] = useState(["", "", "", ""]);
  const [timer, setTimer] = useState(RESEND_COUNTDOWN_SECONDS);
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRefs = useRef<(TextInput | null)[]>([]);

  const [verifyOtp, { isLoading: isVerifying }] =
    useVerifyPaymentMethodOtpMutation();

  const isTimerActive = timer > 0;

  useEffect(() => {
    if (step !== "input" || !isTimerActive) return;

    const interval = setInterval(() => {
      setTimer((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(interval);
  }, [step, isTimerActive]);

  const handleResend = () => {
    if (timer > 0) return;
    setTimer(RESEND_COUNTDOWN_SECONDS);
  };

  if (!isDoctor) return null;

  const handleOtpChange = (text: string, index: number) => {
    if (text.length > 1) text = text.slice(-1);

    const newOtp = [...otp];
    newOtp[index] = text;
    setOtp(newOtp);

    if (text && index < 3) {
      setActiveIndex(index + 1);
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === "Backspace" && !otp[index] && index > 0) {
      setActiveIndex(index - 1);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    if (!paymentMethodId) {
      Alert.alert(
        t("otpVerification.alerts.error"),
        t("otpVerification.alerts.idNotFound"),
      );
      return;
    }

    try {
      await verifyOtp({
        id: parseInt(paymentMethodId, 10),
        code: otp.join(""),
      }).unwrap();

      setStep("success");
    } catch {
      Alert.alert(
        t("otpVerification.alerts.error"),
        t("otpVerification.alerts.invalidOtp"),
      );
    }
  };

  if (step === "success") {
    const lastFourDigits = phone ? phone.replace(/\D/g, "").slice(-4) : "••••";

    const maskedPhone = `•••• •••• ${lastFourDigits}`;

    const providerName = provider || t("otpVerification.defaultProvider");
    const providerInitial = providerName.charAt(0).toLowerCase();

    const providerIconBgs: Record<string, string> = {
      bKash: "rgba(234,29,37,0.12)",
      Nagad: "rgba(247,148,29,0.12)",
      Upay: "rgba(251,213,1,0.11)",
    };

    const providerIconBg =
      providerIconBgs[providerName] || "rgba(192,97,43,0.12)";

    return (
      <SafeAreaView style={styles.container}>
        <RegistrationBackground />

        <ScrollView
          contentContainerStyle={styles.successContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.successTopBlock}>
            <View style={styles.successCheckCircle}>
              <SvgXml xml={otpLinkedCheckSvg} width={64} height={64} />
            </View>

            <View style={styles.successBadge}>
              <Text style={styles.successBadgeText}>
                {t("otpVerification.linkedBadge", {
                  provider: providerName,
                })}
              </Text>
            </View>

            <View style={styles.successTextBlock}>
              <Text style={styles.successTitle}>
                {t("otpVerification.accountLinked")}
              </Text>

              <Text style={styles.successDesc}>
                {t("otpVerification.successDesc", {
                  provider: providerName,
                  lastDigits: lastFourDigits,
                })}
              </Text>
            </View>
          </View>

          <View style={styles.linkedCard}>
            <View style={styles.linkedLeft}>
              <View
                style={[styles.linkedIcon, { backgroundColor: providerIconBg }]}
              >
                {providerName === "bKash" ? (
                  <SvgXml xml={paymentBkashSvg} width={18} height={18} />
                ) : providerName === "Nagad" ? (
                  <Image
                    source={require("@/assets/images/payment_nagad.png")}
                    style={styles.providerLogo18}
                    contentFit="contain"
                  />
                ) : providerName === "Upay" ? (
                  <Image
                    source={require("@/assets/images/payment_upay.png")}
                    style={styles.providerLogoUpay}
                    contentFit="contain"
                  />
                ) : (
                  <Text style={styles.linkedIconText}>{providerInitial}</Text>
                )}
              </View>

              <View style={styles.linkedTextCol}>
                <Text style={styles.linkedType}>{providerName}</Text>

                <Text style={styles.linkedDetail}>
                  {t("otpVerification.verifiedDetail", {
                    phone: maskedPhone,
                  })}
                </Text>
              </View>
            </View>

            <View style={styles.verifiedBadgeCircle}>
              <SvgXml
                xml={paymentVerifiedBadgeSvg}
                width={14.4}
                height={14.4}
              />
            </View>
          </View>

          <TouchableOpacity
            style={styles.addAnotherBtn}
            activeOpacity={0.85}
            onPress={() => router.push("/add-payment-method")}
          >
            <SvgXml xml={plusWhiteSvg} width={16} height={16} />

            <Text style={styles.addAnotherBtnText}>
              {t("otpVerification.addAnotherMethod")}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const isOtpReady = !otp.some((d) => !d) && !isVerifying;

  return (
    <SafeAreaView style={styles.container}>
      <RegistrationBackground />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          activeOpacity={0.7}
        >
          <SvgXml xml={backButtonSvg} width={22} height={22} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>{t("otpVerification.title")}</Text>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Illustration */}
        <View style={styles.illustrationContainer}>
          <Image
            source={require("@/assets/images/otp_verification_illustration.png")}
            style={styles.illustrationImage}
            contentFit="contain"
          />
        </View>

        <Text style={styles.instructionText}>
          {t("otpVerification.instruction")}
        </Text>

        {/* OTP Input */}
        <View style={styles.otpRow}>
          {otp.map((digit, index) => (
            <TextInput
              key={index}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              style={[
                styles.otpBox,
                activeIndex === index && styles.otpBoxActive,
              ]}
              value={digit}
              onChangeText={(text) => handleOtpChange(text, index)}
              onFocus={() => setActiveIndex(index)}
              onKeyPress={({ nativeEvent }) =>
                handleKeyPress(nativeEvent.key, index)
              }
              keyboardType="number-pad"
              maxLength={1}
              autoFocus={index === 0}
              textAlign="center"
            />
          ))}
        </View>

        {/* Resend */}
        <View style={styles.resendBlock}>
          <Text style={styles.timerText}>
            {timer > 0
              ? t("otpVerification.resendIn", { seconds: timer })
              : t("otpVerification.resendQuestion")}
          </Text>

          <TouchableOpacity
            activeOpacity={0.7}
            disabled={timer > 0}
            onPress={handleResend}
          >
            <Text
              style={[
                styles.resendText,
                timer > 0 && styles.resendTextDisabled,
              ]}
            >
              {t("otpVerification.resendOtp")}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Verify */}
        <TouchableOpacity
          style={[styles.verifyBtn, !isOtpReady && styles.verifyBtnDisabled]}
          activeOpacity={0.85}
          onPress={handleVerify}
          disabled={!isOtpReady}
        >
          {isVerifying ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text
              style={[
                styles.verifyBtnText,
                !isOtpReady && styles.verifyBtnTextDisabled,
              ]}
            >
              {t("otpVerification.verify")}
            </Text>
          )}
        </TouchableOpacity>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF8F5",
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },

  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#C0612B",
    borderWidth: 1.8,
    borderColor: "#F3EFEA",
    justifyContent: "center",
    alignItems: "center",
  },

  headerTitle: {
    fontSize: 24,
    fontWeight: "600",
    color: "#171717",
  },

  scrollContainer: {
    paddingBottom: 40,
  },

  // Illustration
  illustrationContainer: {
    width: "100%",
    height: 253,
    marginTop: 4,
    marginBottom: 24,
  },

  illustrationImage: {
    width: "100%",
    height: "100%",
  },

  instructionText: {
    fontSize: 18,
    fontWeight: "500",
    lineHeight: 25,
    color: "#C0612B",
    textAlign: "center",
    paddingHorizontal: 47,
    marginBottom: 28,
  },

  // OTP Input
  otpRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 11,
    marginBottom: 72,
  },

  otpBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F3EFEA",
    backgroundColor: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
    color: "#171717",
    shadowColor: "#3B1A09",
    shadowOffset: { width: 1, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 3,
  },

  otpBoxActive: {
    borderColor: "#C0612B",
  },

  resendBlock: {
    alignItems: "center",
    gap: 4,
    marginBottom: 16,
  },

  timerText: {
    fontSize: 14,
    fontWeight: "400",
    color: "#171717",
    textAlign: "center",
  },

  resendText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#C0612B",
    textAlign: "center",
    textDecorationLine: "underline",
  },

  resendTextDisabled: {
    color: "#A3A3A3",
  },

  verifyBtn: {
    backgroundColor: "#C0612B",
    borderRadius: 32,
    height: 50,
    marginHorizontal: 24,
    justifyContent: "center",
    alignItems: "center",
  },

  verifyBtnDisabled: {
    backgroundColor: "#E5E5E5",
  },

  verifyBtnText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "600",
  },

  verifyBtnTextDisabled: {
    color: "#525252",
  },

  // Success
  successContent: {
    paddingHorizontal: 15,
    paddingTop: 24,
    paddingBottom: 40,
    alignItems: "center",
  },

  successTopBlock: {
    width: "100%",
    alignItems: "center",
    gap: 17,
    marginBottom: 40,
  },

  successCheckCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#6D9F3B",
    borderWidth: 12,
    borderColor: "#F1F8E8",
    justifyContent: "center",
    alignItems: "center",
  },

  successBadge: {
    backgroundColor: "#E6EFEB",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },

  successBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#006336",
    lineHeight: 18,
  },

  successTextBlock: {
    width: "100%",
    alignItems: "center",
    gap: 8,
  },

  successTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111111",
    lineHeight: 24,
  },

  successDesc: {
    fontSize: 16,
    fontWeight: "400",
    color: "#747474",
    textAlign: "center",
    lineHeight: 24,
  },

  linkedCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F9EFEA",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#C0612B",
    padding: 16,
    minHeight: 70,
    width: "100%",
    marginBottom: 16,
  },

  linkedLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },

  linkedIcon: {
    width: 38,
    height: 38,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },

  providerLogo18: {
    width: 18,
    height: 18,
  },

  providerLogoUpay: {
    width: 24,
    height: 22,
  },

  linkedIconText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#C0612B",
  },

  linkedTextCol: {
    flex: 1,
  },

  linkedType: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111111",
    lineHeight: 24,
  },

  linkedDetail: {
    fontSize: 12,
    fontWeight: "400",
    color: "#747474",
  },

  verifiedBadgeCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    justifyContent: "center",
    alignItems: "center",
  },

  addAnotherBtn: {
    flexDirection: "row",
    backgroundColor: "#C0612B",
    borderRadius: 16,
    height: 40,
    paddingHorizontal: 24,
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },

  addAnotherBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
});