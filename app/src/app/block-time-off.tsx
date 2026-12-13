import React, { useState, useMemo, useCallback } from "react";
import { useRequireDoctor } from "@/hooks/use-require-doctor";
import {
  StyleSheet,
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  ActivityIndicator,
  Alert,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useGetMyDoctorProfileQuery } from "@/store/doctorPortalApi";
import {
  useGetBlockTimesQuery,
  useCreateBlockTimeMutation,
} from "@/store/blockTimesApi";
import type {
  BlockTime,
  BlockTimeBilling,
  BlockTimeConflict,
  BlockTimeConflictPayload,
} from "@/store/blockTimesApi";
import { useTranslation } from "@/hooks/use-translation";
import i18n from "@/i18n";

const REASONS = [
  "vacation",
  "sick_leave",
  "conference_training",
  "emergency",
  "other",
];

function makeBillingRef(doctorId: number): string {
  const n = Math.floor(Math.abs(Math.sin(doctorId || 1) * 8999) + 1000);
  return `PCT${n}F199`;
}

type Step = "form" | "warning" | "confirmation" | "confirmed";

function parseConflictPayload(err: any): BlockTimeConflictPayload | null {
  const payload = err?.data?.conflicts
    ? err.data
    : err?.data?.message?.conflicts
      ? err.data.message
      : null;
  return payload?.conflicts ? payload : null;
}

function errorMessage(err: any): string | null {
  const raw = err?.data?.message;
  if (typeof raw === "string" && raw) return raw;
  if (Array.isArray(raw) && raw.length > 0) return String(raw[0]);
  return null;
}

const MONTH_KEYS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

function formatDateISO(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function formatDateDisplay(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${d} ${i18n.t(`blockTime.months.${MONTH_KEYS[m - 1]}`)}, ${y}`;
}

function isDateInRange(dateStr: string, start: string, end: string): boolean {
  return dateStr >= start && dateStr <= end;
}

function isPastDate(year: number, month: number, day: number): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const date = new Date(year, month, day);
  return date < today;
}

function getBlockedDatesForMonth(
  blockTimes: BlockTime[],
  year: number,
  month: number,
): Set<string> {
  const blocked = new Set<string>();
  const monthStart = formatDateISO(year, month, 1);
  const monthEnd = formatDateISO(year, month, getDaysInMonth(year, month));

  for (const bt of blockTimes) {
    const btStart = bt.startDate < monthStart ? monthStart : bt.startDate;
    const btEnd = bt.endDate > monthEnd ? monthEnd : bt.endDate;

    if (btStart <= btEnd) {
      const startParts = btStart.split("-").map(Number);
      const endParts = btEnd.split("-").map(Number);
      const startDay = startParts[2];
      const endDay = endParts[2];

      for (let d = startDay; d <= endDay; d++) {
        blocked.add(formatDateISO(year, month, d));
      }
    }
  }
  return blocked;
}

export default function BlockTimeOffScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isDoctor = useRequireDoctor();

  const { data: profile } = useGetMyDoctorProfileQuery();
  const doctorId = profile?.id;

  const { data: blockTimes = [] } = useGetBlockTimesQuery(String(doctorId), {
    skip: !doctorId,
  });

  const [createBlockTime, { isLoading: creating }] =
    useCreateBlockTimeMutation();

  const [step, setStep] = useState<Step>("form");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedReason, setSelectedReason] = useState("");
  const [note, setNote] = useState("");
  const [showStartCalendar, setShowStartCalendar] = useState(false);
  const [showEndCalendar, setShowEndCalendar] = useState(false);
  const [conflicts, setConflicts] = useState<BlockTimeConflict[]>([]);
  const [estimatedDeduction, setEstimatedDeduction] = useState(0);
  const [billing, setBilling] = useState<BlockTimeBilling | null>(null);
  const [billingRef, setBillingRef] = useState("");
  const [showBilling, setShowBilling] = useState(false);

  const today = useMemo(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, []);

  const [startCalMonth, setStartCalMonth] = useState(today.month);
  const [startCalYear, setStartCalYear] = useState(today.year);
  const [endCalMonth, setEndCalMonth] = useState(today.month);
  const [endCalYear, setEndCalYear] = useState(today.year);

  const startCalBlocked = useMemo(
    () => getBlockedDatesForMonth(blockTimes, startCalYear, startCalMonth),
    [blockTimes, startCalYear, startCalMonth],
  );

  const endCalBlocked = useMemo(
    () => getBlockedDatesForMonth(blockTimes, endCalYear, endCalMonth),
    [blockTimes, endCalYear, endCalMonth],
  );

  const navigateMonth = useCallback(
    (direction: "prev" | "next", target: "start" | "end") => {
      const setter =
        target === "start"
          ? { month: setStartCalMonth, year: setStartCalYear }
          : { month: setEndCalMonth, year: setEndCalYear };
      const getMonth = target === "start" ? startCalMonth : endCalMonth;
      const getYear = target === "start" ? startCalYear : endCalYear;

      if (direction === "next") {
        if (getMonth === 11) {
          setter.month(0);
          setter.year(getYear + 1);
        } else {
          setter.month(getMonth + 1);
        }
      } else {
        if (getMonth === today.month && getYear === today.year) return;
        if (getMonth === 0) {
          setter.month(11);
          setter.year(getYear - 1);
        } else {
          setter.month(getMonth - 1);
        }
      }
    },
    [startCalMonth, startCalYear, endCalMonth, endCalYear, today],
  );

  const canNavigatePrev =
    startCalMonth !== today.month || startCalYear !== today.year;

  const billingBars = useMemo(() => {
    const arr: number[] = [];
    let acc = 0;
    const src = billingRef || "PCT0000F199";
    for (const ch of src) {
      acc = (acc * 31 + ch.charCodeAt(0)) % 4;
      arr.push(2 + Math.floor(acc));
      acc = (acc + ch.charCodeAt(0)) % 3;
    }
    return arr.slice(0, 44);
  }, [billingRef]);

  if (!isDoctor) return null;

  const renderCalendar = (
    calYear: number,
    calMonth: number,
    blockedDates: Set<string>,
    target: "start" | "end",
    showCalendar: boolean,
  ) => {
    if (!showCalendar) return null;

    const daysInMonth = getDaysInMonth(calYear, calMonth);
    const firstDay = getFirstDayOfWeek(calYear, calMonth);

    return (
      <View style={styles.miniCalendar}>
        <View style={styles.calHeader}>
          <TouchableOpacity
            onPress={() => navigateMonth("prev", target)}
            activeOpacity={0.7}
            disabled={target === "start" && !canNavigatePrev}
          >
            <Ionicons
              name="chevron-back"
              size={18}
              color={
                target === "start" && !canNavigatePrev ? "#dee6dc" : "#BD632F"
              }
            />
          </TouchableOpacity>
          <Text style={styles.calMonth}>
            {t(`blockTime.months.${MONTH_KEYS[calMonth]}`)} {calYear}
          </Text>
          <TouchableOpacity
            onPress={() => navigateMonth("next", target)}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-forward" size={18} color="#BD632F" />
          </TouchableOpacity>
        </View>
        <View style={styles.calDayHeader}>
          {DAY_KEYS.map((d) => (
            <Text key={d} style={styles.calDayText}>
              {t(`blockTime.weekdays.${d}`)}
            </Text>
          ))}
        </View>
        <View style={styles.calDays}>
          {Array.from({ length: firstDay }, (_, i) => (
            <View key={`empty-${i}`} style={styles.calDay} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const day = i + 1;
            const dateStr = formatDateISO(calYear, calMonth, day);
            const blocked = blockedDates.has(dateStr);
            const past = isPastDate(calYear, calMonth, day);
            const selected = dateStr === startDate || dateStr === endDate;
            const inRange =
              startDate && endDate
                ? isDateInRange(dateStr, startDate, endDate)
                : false;

            return (
              <TouchableOpacity
                key={day}
                style={[
                  styles.calDay,
                  past && styles.calDayDisabled,
                  inRange && !selected && styles.calDayInRange,
                ]}
                onPress={() => {
                  if (past || blocked) return;
                  if (target === "start") {
                    setStartDate(dateStr);
                    setShowStartCalendar(false);
                    if (endDate && dateStr > endDate) setEndDate("");
                  } else {
                    if (startDate && dateStr < startDate) return;
                    setEndDate(dateStr);
                    setShowEndCalendar(false);
                  }
                }}
                activeOpacity={past || blocked ? 1 : 0.7}
                disabled={past || blocked}
              >
                <View
                  style={[
                    styles.calDayBadge,
                    blocked && styles.calDayBlocked,
                    selected && styles.calDaySelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.calDayNumber,
                      blocked && styles.calDayNumberBlocked,
                      selected && styles.calDayNumberSelected,
                      past && styles.calDayNumberDisabled,
                    ]}
                  >
                    {day}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  };

  const applyConflictPayload = (payload: BlockTimeConflictPayload) => {
    setConflicts(payload.conflicts);
    setEstimatedDeduction(payload.estimatedWalletDeduction ?? 0);
    setBilling(payload.billing ?? null);
    setBillingRef(makeBillingRef(doctorId || 0));
    setShowBilling(false);
  };

  const handleContinue = async () => {
    if (!doctorId || !startDate || !endDate || !selectedReason) return;

    try {
      await createBlockTime({
        id: doctorId,
        data: {
          startDate,
          endDate,
          reason: selectedReason as any,
          note: note || undefined,
          force: false,
        },
      }).unwrap();
      setStep("confirmed");
    } catch (err: any) {
      const payload409 = parseConflictPayload(err);
      if (err?.status === 409 && payload409) {
        applyConflictPayload(payload409);
        setStep("warning");
      } else if (err?.status === 409) {
        Alert.alert(
          t("blockTime.alerts.conflictTitle"),
          t("blockTime.alerts.conflictMsg"),
        );
      } else {
        Alert.alert(
          t("blockTime.title"),
          errorMessage(err) || t("blockTime.errors.generic"),
        );
      }
    }
  };

  const handleWarningConfirm = () => {
    setStep("confirmation");
  };

  const handleFinalConfirm = async () => {
    if (!doctorId || !startDate || !endDate || !selectedReason) return;

    try {
      await createBlockTime({
        id: doctorId,
        data: {
          startDate,
          endDate,
          reason: selectedReason as any,
          note: note || undefined,
          force: true,
        },
      }).unwrap();
      setBillingRef(makeBillingRef(doctorId || 0));
      setStep("confirmed");
    } catch (err: any) {
      const payload409 = parseConflictPayload(err);
      if (err?.status === 409 && payload409) {
        applyConflictPayload(payload409);
        setStep("warning");
      } else {
        Alert.alert(
          t("blockTime.title"),
          errorMessage(err) || t("blockTime.errors.generic"),
        );
      }
    }
  };

  if (step === "confirmed") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backBtn}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {t("blockTime.confirmed.header")}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.confirmedContent}>
          <View style={styles.confirmedCircle}>
            <Ionicons name="checkmark" size={48} color="#FFFFFF" />
          </View>
          <Text style={styles.confirmedTitle}>
            {t("blockTime.confirmed.title")}
          </Text>
          <Text style={styles.confirmedDate}>
            {formatDateDisplay(startDate)} - {formatDateDisplay(endDate)}
          </Text>
          <Text style={styles.confirmedSubtitle}>
            {t("blockTime.confirmed.subtitle")}
          </Text>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.viewCalendarBtn}
            onPress={() => {
              router.dismissAll();
              router.navigate("/doctor-bookings");
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.viewCalendarBtnText}>
              {t("blockTime.actions.viewCalendar")}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.doneBtn}
            onPress={() => router.back()}
            activeOpacity={0.85}
          >
            <Text style={styles.doneBtnText}>
              {t("blockTime.actions.done")}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (step === "confirmation") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => setStep("form")}
            style={styles.backBtn}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t("blockTime.title")}</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContainer}>
          <View style={styles.scrollContainerBody}>
            <Text style={styles.sectionTitle}>
              {t("blockTime.cancelled.title")}
            </Text>

            {conflicts.map((appt) => {
              const apptDate = new Date(appt.startAt);
              const dateStr = apptDate.toLocaleDateString("en-US", {
                day: "numeric",
                month: "short",
                year: "numeric",
              });
              const timeStr = apptDate.toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              });
              const conflictImageUrl =
                (
                  appt as BlockTimeConflict & {
                    imageUrl?: string;
                    avatarUrl?: string;
                  }
                ).imageUrl ;
              return (
                <View key={appt.id} style={styles.cancelledCard}>
                  <View style={styles.cancelledAvatar}>
                    {conflictImageUrl ? (
                      <Image
                        source={{ uri: conflictImageUrl }}
                        style={styles.cancelledAvatarImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <Ionicons name="paw" size={20} color="#BD632F" />
                    )}
                  </View>
                  <View style={styles.cancelledInfo}>
                    <Text style={styles.cancelledName}>
                      {appt.animalName ||
                        t("blockTime.cancelled.appointmentFallback", {
                          id: appt.id,
                        })}
                    </Text>
                    {appt.ownerName ? (
                      <Text style={styles.cancelledOwner}>
                        {t("blockTime.cancelled.owner", {
                          name: appt.ownerName,
                        })}
                      </Text>
                    ) : null}
                    <View style={styles.cancelledWhenRow}>
                      <Ionicons
                        name="calendar-outline"
                        size={13}
                        color="#9C9690"
                      />
                      <Text style={styles.cancelledWhenText}>{dateStr}</Text>
                      <Ionicons name="time-outline" size={13} color="#9C9690" />
                      <Text style={styles.cancelledWhenText}>{timeStr}</Text>
                    </View>
                  </View>
                  <View style={styles.cancelledBadge}>
                    <Text style={styles.cancelledBadgeText}>
                      {t("blockTime.cancelled.badge")}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>

          <TouchableOpacity
            style={styles.walletSection}
            onPress={() => setShowBilling((v) => !v)}
            activeOpacity={0.8}
          >
            <View style={styles.walletHeader}>
              <Ionicons name="wallet-outline" size={18} color="#BD632F" />
              <Text style={styles.walletLabel}>
                {t("blockTime.billing.walletDeduction")}
              </Text>
            </View>
            <View style={styles.walletRight}>
              <Text style={styles.walletAmount}>
                ৳ {estimatedDeduction.toFixed(2)}
              </Text>
              <Ionicons
                name={showBilling ? "chevron-up" : "chevron-down"}
                size={16}
                color="#7C7672"
              />
            </View>
          </TouchableOpacity>

          {showBilling && billing && (
            <View style={styles.billingSection}>
              <Text style={styles.billingTitle}>
                {t("blockTime.billing.title")}
              </Text>
              <View style={styles.billingRow}>
                <Text style={styles.billingLabel}>
                  {t("blockTime.billing.bookingTimeOff")}
                </Text>
                <Text style={styles.billingValue}>
                  {formatDateDisplay(startDate)} - {formatDateDisplay(endDate)}
                </Text>
              </View>
              <View style={styles.billingRow}>
                <Text style={styles.billingLabel}>
                  {t("blockTime.billing.reason")}
                </Text>
                <Text style={styles.billingValue}>
                  {t(`blockTime.reasons.${selectedReason}`, {
                    defaultValue: selectedReason,
                  })}
                </Text>
              </View>
              <View style={styles.billingDivider} />
              <Text style={styles.feesTitle}>
                {t("blockTime.billing.feesTitle")}
              </Text>
              <View style={styles.billingRow}>
                <Text style={styles.billingLabel}>
                  {t("blockTime.billing.appointmentsFee")}
                </Text>
                <Text style={styles.billingValue}>
                  ৳ {billing.appointmentsFeeTotal.toFixed(2)}
                </Text>
              </View>
              <View style={styles.billingRow}>
                <Text style={styles.billingLabel}>
                  {t("blockTime.billing.cancellationFee")}
                </Text>
                <Text style={styles.billingValue}>
                  ৳ {billing.cancellationFeesTotal.toFixed(2)}
                </Text>
              </View>
              <View style={styles.billingDivider} />
              <View style={styles.billingRow}>
                <Text style={styles.totalLabel}>
                  {t("blockTime.billing.totalFees")}
                </Text>
                <Text style={styles.totalValue}>
                  ৳ {billing.totalFee.toFixed(2)}
                </Text>
              </View>
              <View style={styles.billingRow}>
                <Text style={styles.billingLabel}>
                  {t("blockTime.billing.status")}
                </Text>
                <Text
                  style={
                    billing.status === "Paid"
                      ? styles.paidText
                      : styles.pendingText
                  }
                >
                  {billing.status}
                </Text>
              </View>
              <View style={styles.barcodeWrap}>
                <View style={styles.barcodeRow}>
                  {billingBars.map((w, i) => (
                    <View key={i} style={[styles.barcodeBar, { width: w }]} />
                  ))}
                </View>
                <Text style={styles.barcodeRef}>{billingRef}</Text>
              </View>
            </View>
          )}

          <View style={styles.infoBanner}>
            <Ionicons
              name="information-circle-outline"
              size={20}
              color="#BD632F"
            />
            <View style={styles.infoBody}>
              <Text style={styles.infoTitle}>{t("blockTime.pleaseNote")}</Text>
              <Text style={styles.infoText}>
                {t("blockTime.confirmation.info")}
              </Text>
            </View>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.confirmBtn}
            onPress={handleFinalConfirm}
            activeOpacity={0.85}
          >
            {creating ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.confirmBtnText}>
                {t("blockTime.actions.confirm")}
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.backBtnBottom}
            onPress={() => setStep("form")}
            activeOpacity={0.85}
          >
            <Text style={styles.backBtnText}>
              {t("blockTime.actions.back")}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t("blockTime.title")}</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.fieldLabel}>{t("blockTime.fields.startDate")}</Text>
        <TouchableOpacity
          style={styles.dateDropdown}
          onPress={() => setShowStartCalendar(!showStartCalendar)}
          activeOpacity={0.7}
        >
          <Text style={[styles.dateText, !startDate && styles.datePlaceholder]}>
            {startDate
              ? formatDateDisplay(startDate)
              : t("blockTime.selectDate")}
          </Text>
          <Ionicons name="chevron-down" size={18} color="#9C9690" />
        </TouchableOpacity>

        {renderCalendar(
          startCalYear,
          startCalMonth,
          startCalBlocked,
          "start",
          showStartCalendar,
        )}

        <Text style={[styles.fieldLabel, { marginTop: 20 }]}>
          {t("blockTime.fields.endDate")}
        </Text>
        <TouchableOpacity
          style={styles.dateDropdown}
          onPress={() => setShowEndCalendar(!showEndCalendar)}
          activeOpacity={0.7}
        >
          <Text style={[styles.dateText, !endDate && styles.datePlaceholder]}>
            {endDate ? formatDateDisplay(endDate) : t("blockTime.selectDate")}
          </Text>
          <Ionicons name="chevron-down" size={18} color="#9C9690" />
        </TouchableOpacity>

        {renderCalendar(
          endCalYear,
          endCalMonth,
          endCalBlocked,
          "end",
          showEndCalendar,
        )}

        <Text style={[styles.fieldLabel, { marginTop: 20 }]}>
          {t("blockTime.fields.reason")}{" "}
          <Text style={styles.required}>{t("blockTime.required")}</Text>
        </Text>
        <View style={styles.reasonsGroup}>
          {REASONS.map((reason) => (
            <TouchableOpacity
              key={reason}
              style={styles.reasonRow}
              onPress={() => setSelectedReason(reason)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.radio,
                  selectedReason === reason && styles.radioSelected,
                ]}
              >
                {selectedReason === reason && <View style={styles.radioDot} />}
              </View>
              <Text style={styles.reasonText}>
                {t(`blockTime.reasons.${reason}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.fieldLabel, { marginTop: 20 }]}>
          {t("blockTime.fields.note")}{" "}
          <Text style={styles.optional}>{t("blockTime.optional")}</Text>
        </Text>
        <TextInput
          style={styles.noteInput}
          placeholder=""
          placeholderTextColor="#A39E99"
          value={note}
          onChangeText={setNote}
          multiline
        />

        <View style={styles.infoBanner}>
          <Ionicons
            name="information-circle-outline"
            size={20}
            color="#BD632F"
          />
          <View style={styles.infoBody}>
            <Text style={styles.infoTitle}>{t("blockTime.pleaseNote")}</Text>
            <Text style={styles.infoText}>{t("blockTime.formInfo")}</Text>
          </View>
        </View>
      </KeyboardAwareScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[
            styles.continueBtn,
            !(startDate && endDate && selectedReason) &&
              styles.continueBtnDisabled,
          ]}
          onPress={handleContinue}
          activeOpacity={0.85}
          disabled={!startDate || !endDate || !selectedReason}
        >
          <Text style={styles.continueBtnText}>
            {t("blockTime.actions.continue")}
          </Text>
        </TouchableOpacity>
      </View>

      <Modal
        transparent
        animationType="fade"
        visible={step === "warning"}
        onRequestClose={() => setStep("form")}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setStep("form")}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={25} color="#7C7672" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {t("blockTime.warning.title")}
            </Text>
            <Text style={styles.modalDescription}>
              {t("blockTime.warning.description", { count: conflicts.length })}
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalBackBtn}
                onPress={() => setStep("form")}
                activeOpacity={0.85}
              >
                <Text style={styles.modalBackBtnText}>
                  {t("blockTime.actions.back")}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleWarningConfirm}
                activeOpacity={0.85}
              >
                <Text style={styles.modalConfirmBtnText}>
                  {t("blockTime.actions.confirm")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAF9F6" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#BD632F",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: { fontSize: 24, fontWeight: "800", color: "#1A1817" },
  scrollContainer: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  scrollContainerBody: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#171717",
    marginBottom: 8,
  },
  required: { fontSize: 14, color: "#737373", fontWeight: "400" },
  optional: { fontWeight: "400", color: "#9C9690" },
  dateDropdown: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    paddingHorizontal: 16,
    height: 52,
  },
  dateText: { fontSize: 14, fontWeight: "500", color: "#1A1817" },
  datePlaceholder: { color: "#A39E99" },
  miniCalendar: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    padding: 14,
    marginTop: 8,
  },
  calHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  calMonth: { fontSize: 15, fontWeight: "700", color: "#1A1817" },
  calDayHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  calDayText: {
    width: `${100 / 7}%`,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "400",
    color: "#C0612B",
    paddingVertical: 8,
  },
  calDays: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  calDay: {
    width: `${100 / 7}%`,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  calDayBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  calDaySelected: {
    backgroundColor: "#BD632F",
  },
  calDayInRange: {
    backgroundColor: "#FFF2EB",
  },
  calDayBlocked: {
    backgroundColor: "#C0612B",
  },
  calDayDisabled: { opacity: 1 },

  calDayNumber: {
    fontSize: 13,
    fontWeight: "500",
    color: "#1A1817",
    textAlign: "center",
    includeFontPadding: false,
  },
  calDayNumberSelected: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  calDayNumberBlocked: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  calDayNumberDisabled: {
    fontSize: 13,
    color: "#A3A3A3",
  },
  reasonsGroup: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    gap: 12,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    justifyContent: "center",
    alignItems: "center",
  },
  radioSelected: { backgroundColor: "#BD632F" },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 6,
    backgroundColor: "#f5f5f5",
  },
  reasonText: { fontSize: 15, fontWeight: "500", color: "#1A1817" },
  noteInput: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 90,
    textAlignVertical: "top",
    fontSize: 14,
    color: "#1A1817",
  },
  infoBanner: {
    flexDirection: "row",
    backgroundColor: "#FDECEA",
    borderRadius: 12,
    padding: 14,
    gap: 10,
    marginTop: 20,
  },
  infoBody: { flex: 1 },
  infoTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1817",
    marginBottom: 4,
  },
  infoText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#7C7672",
    lineHeight: 18,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FAF9F6",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 30,
    gap: 10,
  },
  continueBtn: {
    backgroundColor: "#BD632F",
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
  },
  continueBtnDisabled: { backgroundColor: "#E6E1DC" },
  continueBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 30,
  },
  modalContainer: {
    backgroundColor: "#FBE5E2",
    borderRadius: 16,
    padding: 20,
    width: "100%",
  },
  modalCloseBtn: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#292929",
    marginBottom: 10,
    paddingRight: 28,
  },
  modalDescription: {
    fontSize: 13,
    fontWeight: "500",
    color: "#7C7672",
    lineHeight: 19,
    marginBottom: 20,
  },
  modalButtons: { flexDirection: "row", gap: 10 },
  modalBackBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#A3A3A3",
    backgroundColor: "#A3A3A3",
    justifyContent: "center",
    alignItems: "center",
  },
  modalBackBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  modalConfirmBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: "#C0612B",
    borderWidth: 1,
    borderColor: "#F3EFEA",
    justifyContent: "center",
    alignItems: "center",
  },
  modalConfirmBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "400",
    color: "#737373",
    marginBottom: 12,
  },
  cancelledCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderTopWidth: 0.5,
    borderColor: "#F3EFEA",
    padding: 14,
    marginBottom: 10,
    gap: 12,
  },
  cancelledAvatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#FFF2EB",
    justifyContent: "center",
    alignItems: "center",
  },
  cancelledAvatarImage: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  cancelledInfo: { flex: 1 },
  cancelledName: { fontSize: 14, fontWeight: "700", color: "#1A1817" },
  cancelledOwner: { fontSize: 12, color: "#7C7672", fontWeight: "500" },
  cancelledWhenRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 3,
  },
  cancelledWhenText: { fontSize: 12, color: "#9C9690", fontWeight: "500" },
  cancelledBadge: {
    backgroundColor: "#FFEBEE",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  cancelledBadgeText: { fontSize: 11, fontWeight: "600", color: "#C62828" },
  walletSection: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    padding: 14,
    marginTop: 6,
  },
  walletHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  walletLabel: { fontSize: 14, fontWeight: "600", color: "#1A1817" },
  walletRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  walletAmount: { fontSize: 15, fontWeight: "700", color: "#BD632F" },
  billingSection: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    padding: 14,
    marginTop: 10,
    gap: 8,
  },
  billingTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1817",
    marginBottom: 4,
  },
  billingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  billingLabel: { fontSize: 13, color: "#7C7672", fontWeight: "500" },
  billingValue: { fontSize: 13, color: "#1A1817", fontWeight: "600" },
  billingDivider: { height: 1, backgroundColor: "#E6E1DC", marginVertical: 4 },
  feesTitle: { fontSize: 13, fontWeight: "700", color: "#1A1817" },
  totalLabel: { fontSize: 14, fontWeight: "700", color: "#1A1817" },
  totalValue: { fontSize: 14, fontWeight: "700", color: "#BD632F" },
  paidText: { fontSize: 13, fontWeight: "700", color: "#2E7D32" },
  pendingText: { fontSize: 13, fontWeight: "700", color: "#C62828" },
  barcodeWrap: { alignItems: "center", marginTop: 8, gap: 4 },
  barcodeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    height: 28,
  },
  barcodeBar: { height: "100%", backgroundColor: "#1A1817" },
  barcodeRef: {
    fontSize: 11,
    color: "#7C7672",
    fontWeight: "600",
    letterSpacing: 1,
  },
  confirmBtn: {
    backgroundColor: "#BD632F",
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
  },
  confirmBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  backBtnBottom: {
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  backBtnText: { color: "#1A1817", fontSize: 15, fontWeight: "600" },
  confirmedContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingBottom: 120,
  },
  confirmedCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "#BD632F",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  confirmedTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1A1817",
    marginBottom: 8,
  },
  confirmedDate: {
    fontSize: 15,
    fontWeight: "600",
    color: "#BD632F",
    marginBottom: 8,
  },
  confirmedSubtitle: {
    fontSize: 14,
    color: "#7C7672",
    textAlign: "center",
    lineHeight: 20,
  },
  viewCalendarBtn: {
    backgroundColor: "#BD632F",
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
  },
  viewCalendarBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  doneBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E1DC",
    justifyContent: "center",
    alignItems: "center",
  },
  doneBtnText: { color: "#1A1817", fontSize: 15, fontWeight: "600" },
});
