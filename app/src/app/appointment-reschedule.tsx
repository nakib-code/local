import React, { useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  useGetBookingByIdQuery,
  useGetDoctorBookingsQuery,
  useRescheduleBookingMutation,
} from "@/store/doctorPortalApi";
import { useGetSlotsQuery } from "@/store/doctorsApi";
import { apiErrorMessage } from "@/utils/api-error";
import { formatAnimalDetails } from "@/utils/appointment";
import { RegistrationBackground } from "@/components/registration-background";
import { useTranslation } from "react-i18next";

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatTimeRange(start: string, end: string): string {
  const s = new Date(start);
  const e = new Date(end);
  const fmt = (d: Date) =>
    d.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  return `${fmt(s)} - ${fmt(e)}`;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const MONTH_NAMES = [
  "appointmentReschedule.months.january",
  "appointmentReschedule.months.february",
  "appointmentReschedule.months.march",
  "appointmentReschedule.months.april",
  "appointmentReschedule.months.may",
  "appointmentReschedule.months.june",
  "appointmentReschedule.months.july",
  "appointmentReschedule.months.august",
  "appointmentReschedule.months.september",
  "appointmentReschedule.months.october",
  "appointmentReschedule.months.november",
  "appointmentReschedule.months.december",
];

const DAY_LETTERS = [
  "appointmentReschedule.dayShort.sun",
  "appointmentReschedule.dayShort.mon",
  "appointmentReschedule.dayShort.tue",
  "appointmentReschedule.dayShort.wed",
  "appointmentReschedule.dayShort.thu",
  "appointmentReschedule.dayShort.fri",
  "appointmentReschedule.dayShort.sat",
];

function ScreenHeader({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  return (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.backBtn}
        onPress={onBack}
        activeOpacity={0.7}
      >
        <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>{title}</Text>
      <View style={styles.headerSpacer} />
    </View>
  );
}

export default function AppointmentRescheduleScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: fetchedAppointment, isLoading: idLoading } =
    useGetBookingByIdQuery(String(id ?? ""), { skip: !id });
  const { data: bookings = [], isLoading: listLoading } =
    useGetDoctorBookingsQuery();
  const [rescheduleBooking, { isLoading }] = useRescheduleBookingMutation();

  const appointment =
    fetchedAppointment ?? bookings.find((b) => String(b.id) === id);

  const [selectedDate, setSelectedDate] = useState<Date | null>(() => {
    if (appointment) {
      const start = new Date(appointment.startAt);
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      if (start >= todayStart) return start;
    }
    return new Date();
  });
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const doctorId = appointment ? String(appointment.doctorId) : "";
  const selectedDateStr = selectedDate ? formatDateKey(selectedDate) : "";

  const { currentData: slotsData, isFetching: slotsLoading } = useGetSlotsQuery(
    { doctorId, date: selectedDateStr },
    { skip: !doctorId || !selectedDateStr },
  );
  const timeSlots = slotsData ?? [];

  if (!appointment && (idLoading || listLoading)) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenHeader
          title={t("appointmentReschedule.title")}
          onBack={() => router.back()}
        />
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="small" color="#BD632F" />
        </View>
      </SafeAreaView>
    );
  }

  if (!appointment) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenHeader
          title={t("appointmentReschedule.title")}
          onBack={() => router.back()}
        />
        <View style={styles.emptyContainer}>
          <Ionicons name="calendar-outline" size={48} color="#E6E1DC" />
          <Text style={styles.emptyText}>
            {t("appointmentReschedule.notFound")}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const displayName =
    appointment.animalName ||
    appointment.patientName ||
    t("appointmentReschedule.patient");
  const animalDetails = formatAnimalDetails(appointment);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const blanks = Array.from({ length: firstDay }, (_, i) => i);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const isSameSlot =
    !!selectedDate &&
    !!selectedTime &&
    formatDateKey(selectedDate) ===
      formatDateKey(new Date(appointment.startAt)) &&
    new Date(appointment.startAt).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }) === selectedTime;

  const goToPreviousMonth = () => {
    setCurrentMonth(new Date(year, month - 1, 1));
  };

  const goToNextMonth = () => {
    setCurrentMonth(new Date(year, month + 1, 1));
  };

  const handleReschedule = async () => {
    if (!selectedDate || !selectedTime) {
      Alert.alert(
        t("appointmentReschedule.alerts.required"),
        t("appointmentReschedule.alerts.selectDateTime"),
      );
      return;
    }
    if (isSameSlot) {
      Alert.alert(
        t("appointmentReschedule.alerts.sameSlotTitle"),
        t("appointmentReschedule.alerts.sameSlot"),
      );
      return;
    }
    try {
      const dateStr = formatDateKey(selectedDate);
      const updated = await rescheduleBooking({
        id: String(appointment.id),
        date: dateStr,
        time: selectedTime,
      }).unwrap();
      Alert.alert(
        t("appointmentReschedule.alerts.successTitle"),
        t("appointmentReschedule.alerts.rescheduled"),
      );
      const detailsRoute = {
        pathname: "/appointment-details",
        params: { id: String(updated.id) },
      } as const;
      try {
        router.dismissAll();
        router.navigate(detailsRoute);
      } catch {
        router.replace(detailsRoute);
      }
    } catch (err) {
      Alert.alert(
        t("appointmentReschedule.alerts.errorTitle"),
        apiErrorMessage(
          err,
          t("appointmentReschedule.alerts.rescheduleFailed"),
        ),
      );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <RegistrationBackground />
      <ScreenHeader
        title={t("appointmentReschedule.title")}
        onBack={() => router.back()}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.cardRow}>
          {appointment.animalImage ? (
            <Image
              source={{ uri: appointment.animalImage }}
              style={styles.avatar}
            />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Ionicons name="paw" size={24} color="#BD632F" />
            </View>
          )}
          <View style={styles.cardInfo}>
            <Text style={styles.cardName}>{displayName}</Text>
            {animalDetails && (
              <Text style={styles.cardDetail}>{animalDetails}</Text>
            )}

            <View style={styles.timeAndDateCard}>
              {appointment.patientName && (
                <View style={styles.ownerBlock}>
                  <Text style={styles.ownerLabel}>
                    {t("appointmentReschedule.ownerLabel")}
                  </Text>
                  <Text style={styles.ownerName}>
                    {appointment.patientName}
                  </Text>
                </View>
              )}

              <View style={styles.cardColum}>
                <Text style={styles.dateText}>
                  {formatDate(appointment.startAt)}
                </Text>
                <View style={styles.timeRow}>
                  <Text style={styles.timeText}>
                    {formatTimeRange(appointment.startAt, appointment.endAt)}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>
          {t("appointmentReschedule.selectDate")}
        </Text>
        <View style={styles.calendarContainer}>
          <View style={styles.calendarHeader}>
            <TouchableOpacity
              onPress={goToPreviousMonth}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="chevron-back" size={20} color="#1A1817" />
            </TouchableOpacity>
            <Text style={styles.monthTitle}>
              {t(MONTH_NAMES[month])} {year}
            </Text>
            <TouchableOpacity
              onPress={goToNextMonth}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="chevron-forward" size={20} color="#1A1817" />
            </TouchableOpacity>
          </View>

          <View style={styles.dayHeaderRow}>
            {DAY_LETTERS.map((d, i) => (
              <Text key={i} style={styles.dayHeaderText}>
                {t(d)}
              </Text>
            ))}
          </View>

          <View style={styles.daysGrid}>
            {blanks.map((b) => (
              <View key={`blank-${b}`} style={styles.dayCell} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1;
              const date = new Date(year, month, day);
              const isPastDate = date < startOfToday;
              const isTodayDate = isSameDay(date, new Date());
              const isSelected = selectedDate && isSameDay(date, selectedDate);

              return (
                <TouchableOpacity
                  key={day}
                  style={[styles.dayCell, isPastDate && styles.dayCellDisabled]}
                  onPress={
                    isPastDate
                      ? undefined
                      : () => {
                          setSelectedDate(date);
                          setSelectedTime(null);
                        }
                  }
                  disabled={isPastDate}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.dayNumber,
                      isTodayDate && styles.dayNumberToday,
                      isSelected && styles.dayNumberSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumberText,
                        isTodayDate && !isSelected && styles.dayNumberTextToday,
                        isSelected && styles.dayNumberTextSelected,
                        isPastDate &&
                          !isSelected &&
                          styles.dayNumberTextDisabled,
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

        <Text style={styles.sectionTitle}>
          {t("appointmentReschedule.selectTime")}
        </Text>
        {slotsLoading ? (
          <ActivityIndicator
            size="small"
            color="#BD632F"
            style={styles.slotsLoader}
          />
        ) : timeSlots.length === 0 ? (
          <Text style={styles.emptyText}>
            {t("appointmentReschedule.noSlots")}
          </Text>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.timeSlotsRow}
          >
            {timeSlots.map((slot) => (
              <TouchableOpacity
                key={slot}
                style={[
                  styles.timeSlot,
                  selectedTime === slot && styles.timeSlotActive,
                ]}
                onPress={() => setSelectedTime(slot)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.timeSlotText,
                    selectedTime === slot && styles.timeSlotTextActive,
                  ]}
                >
                  {slot}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </ScrollView>

      <View style={styles.bottomContainer}>
        <TouchableOpacity
          style={[
            styles.rescheduleBtn,
            (isLoading || isSameSlot || !selectedTime) &&
              styles.rescheduleBtnDisabled,
          ]}
          onPress={handleReschedule}
          activeOpacity={0.8}
          disabled={isLoading || isSameSlot || !selectedTime}
        >
          <Text style={styles.rescheduleBtnText}>
            {isLoading
              ? t("appointmentReschedule.rescheduling")
              : t("appointmentReschedule.reschedule")}
          </Text>
        </TouchableOpacity>
      </View>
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
    paddingTop: 6,
    paddingBottom: 14,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#C0612B",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: { fontSize: 20, fontWeight: "700", color: "#171717" },
  headerSpacer: { width: 40 },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 28 },

  cardColum: {
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 2,
  },
  dateText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#737373",
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  timeText: { fontSize: 12, fontWeight: "600", color: "#1A1817" },

  cardRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8E1D8",
    backgroundColor: "#F3EFEA",
    marginTop: 8,
  },
  avatar: { width: 72, height: 72, borderRadius: 12 },
  avatarPlaceholder: {
    backgroundColor: "#FFF2EB",
    justifyContent: "center",
    alignItems: "center",
  },
  cardInfo: { flex: 1, justifyContent: "center", gap: 3 },
  cardName: { fontSize: 17, fontWeight: "700", color: "#171717" },
  cardDetail: { fontSize: 12, fontWeight: "500", color: "#6E6862" },
  timeAndDateCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 4,
    gap: 8,
  },
  ownerBlock: { gap: 1 },
  ownerLabel: { fontSize: 11, fontWeight: "600", color: "#BD632F" },
  ownerName: { fontSize: 12.5, fontWeight: "600", color: "#1A1817" },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1817",
    marginTop: 20,
    marginBottom: 10,
  },
  calendarContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  calendarHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  monthTitle: { fontSize: 15.5, fontWeight: "700", color: "#1A1817" },
  dayHeaderRow: { flexDirection: "row", marginBottom: 6 },
  dayHeaderText: {
    flex: 1,
    textAlign: "center",
    fontSize: 12.5,
    fontWeight: "600",
    color: "#BD632F",
  },
  daysGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 2 },
  dayCell: {
    width: `${100 / 7}%`,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 3,
  },
  dayNumber: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
  },
  dayNumberToday: { backgroundColor: "#FFF2EB" },
  dayNumberSelected: { backgroundColor: "#BD632F" },
  dayNumberText: { fontSize: 13.5, fontWeight: "500", color: "#1A1817" },
  dayNumberTextToday: { color: "#BD632F", fontWeight: "700" },
  dayNumberTextSelected: { color: "#FFFFFF", fontWeight: "700" },
  dayNumberTextDisabled: { color: "#9C9690" },
  dayCellDisabled: { opacity: 0.55 },
  slotsLoader: { marginTop: 12, alignSelf: "flex-start" },
  timeSlotsRow: {
    flexDirection: "row",
    gap: 10,
    paddingRight: 20,
    paddingVertical: 2,
  },
  timeSlot: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    backgroundColor: "#FFFFFF",
  },
  timeSlotActive: {
    backgroundColor: "#FFF8F4",
    borderColor: "#BD632F",
  },
  timeSlotText: { fontSize: 13, fontWeight: "600", color: "#7C7672" },
  timeSlotTextActive: { color: "#BD632F", fontWeight: "700" },
  emptyContainer: { alignItems: "center", marginTop: 60, gap: 12 },
  emptyText: { fontSize: 14.5, fontWeight: "500", color: "#9C9690" },
  bottomContainer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
    backgroundColor: "#FAF9F6",
  },
  rescheduleBtn: {
    backgroundColor: "#BD632F",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
  },
  rescheduleBtnDisabled: { opacity: 0.6 },
  rescheduleBtnText: { fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
});