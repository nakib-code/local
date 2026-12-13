import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";

import { useGetDoctorBookingsQuery } from "@/store/doctorPortalApi";
import { useGetTasksQuery } from "@/store/tasksApi";
import { DoctorAvatar } from "@/components/doctor-avatar";
import { formatTime12h } from "@/utils/date";

/* ---------------- Constants ---------------- */

const MONTH_KEYS = [
  "schedule.months.january",
  "schedule.months.february",
  "schedule.months.march",
  "schedule.months.april",
  "schedule.months.may",
  "schedule.months.june",
  "schedule.months.july",
  "schedule.months.august",
  "schedule.months.september",
  "schedule.months.october",
  "schedule.months.november",
  "schedule.months.december",
];

const DAY_LETTER_KEYS = [
  "schedule.dayLetters.sun",
  "schedule.dayLetters.mon",
  "schedule.dayLetters.tue",
  "schedule.dayLetters.wed",
  "schedule.dayLetters.thu",
  "schedule.dayLetters.fri",
  "schedule.dayLetters.sat",
];

/* ---------------- Helpers ---------------- */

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

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

/* ---------------- Screen ---------------- */

export default function MyScheduleScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());

  const { data: bookings = [], isLoading: isBookingsLoading } =
    useGetDoctorBookingsQuery(undefined, {
      refetchOnFocus: true,
      refetchOnReconnect: true,
    });

  const selectedKey = formatDateKey(selectedDate);

  const { data: tasks = [], isLoading: isTasksLoading } = useGetTasksQuery(
    selectedKey,
    {
      refetchOnFocus: true,
      refetchOnReconnect: true,
    },
  );

  /* Active (non-cancelled) appointments */
  const activeBookings = useMemo(
    () => bookings.filter((b) => b.status !== "CANCELLED"),
    [bookings],
  );

  /* Dates that have an appointment (for the calendar dots) */
  const appointmentDates = useMemo(() => {
    const set = new Set<string>();
    activeBookings.forEach((b) => set.add(formatDateKey(new Date(b.startAt))));
    return set;
  }, [activeBookings]);

  /* Appointments of the selected day, sorted by time */
  const dayAppointments = useMemo(
    () =>
      activeBookings
        .filter((b) => formatDateKey(new Date(b.startAt)) === selectedKey)
        .sort(
          (a, b) =>
            new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
        ),
    [activeBookings, selectedKey],
  );

  const navigateMonth = useCallback(
    (direction: number) => {
      let nextMonth = currentMonth + direction;
      let nextYear = currentYear;
      if (nextMonth < 0) {
        nextMonth = 11;
        nextYear -= 1;
      } else if (nextMonth > 11) {
        nextMonth = 0;
        nextYear += 1;
      }
      setCurrentMonth(nextMonth);
      setCurrentYear(nextYear);
    },
    [currentMonth, currentYear],
  );

  const goToToday = useCallback(() => {
    setSelectedDate(today);
    setCurrentMonth(today.getMonth());
    setCurrentYear(today.getFullYear());
  }, [today]);

  /* Calendar cells */
  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDay = getFirstDayOfMonth(currentYear, currentMonth);
  const blanks = Array.from({ length: firstDay }, (_, i) => i);

  const monthLabel = t(MONTH_KEYS[selectedDate.getMonth()]);
  const selectedHeading = `${selectedDate.toLocaleDateString("en-US", {
    weekday: "long",
  })}, ${selectedDate.getDate()} ${monthLabel}`;

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerSquareBtn}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {t("mySchedule.title", { defaultValue: "My Schedule" })}
        </Text>

        <TouchableOpacity
          style={styles.todayBtn}
          onPress={goToToday}
          activeOpacity={0.8}
        >
          <Text style={styles.todayBtnText}>
            {t("mySchedule.today", { defaultValue: "Today" })}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
      >
        {/* Calendar card */}
        <View style={styles.calendarCard}>
          <View style={styles.monthNavigation}>
            <TouchableOpacity
              onPress={() => navigateMonth(-1)}
              style={styles.navBtn}
              activeOpacity={0.7}
            >
              <Ionicons name="chevron-back" size={18} color="#BD632F" />
            </TouchableOpacity>

            <Text style={styles.monthNavTitle}>
              {t(MONTH_KEYS[currentMonth])} {currentYear}
            </Text>

            <TouchableOpacity
              onPress={() => navigateMonth(1)}
              style={styles.navBtn}
              activeOpacity={0.7}
            >
              <Ionicons name="chevron-forward" size={18} color="#BD632F" />
            </TouchableOpacity>
          </View>

          <View style={styles.dayHeaderRow}>
            {DAY_LETTER_KEYS.map((key, i) => (
              <Text key={i} style={styles.dayHeaderText}>
                {t(key)}
              </Text>
            ))}
          </View>

          <View style={styles.daysGrid}>
            {blanks.map((b) => (
              <View key={`blank-${b}`} style={styles.dayCell} />
            ))}

            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1;
              const date = new Date(currentYear, currentMonth, day);
              const key = formatDateKey(date);
              const hasAppointment = appointmentDates.has(key);
              const isSelected = isSameDay(date, selectedDate);
              const isToday = isSameDay(date, today);
              const isPast = date < today;

              return (
                <TouchableOpacity
                  key={day}
                  style={styles.dayCell}
                  onPress={() => setSelectedDate(date)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.dayNumber,
                      isSelected && styles.dayNumberSelected,
                      !isSelected && isToday && styles.dayNumberToday,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumberText,
                        isPast && !isSelected && styles.dayNumberTextPast,
                        isToday && !isSelected && styles.dayNumberTextToday,
                        isSelected && styles.dayNumberTextSelected,
                      ]}
                    >
                      {day}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.eventDot,
                      hasAppointment && styles.eventDotVisible,
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Selected day heading */}
        <View style={styles.daySheetHeader}>
          <Text style={styles.daySheetTitle} numberOfLines={1}>
            {selectedHeading}
          </Text>
        </View>

        {/* Appointments */}
        <Text style={styles.sectionLabel}>
          {t("mySchedule.appointments", { defaultValue: "Appointments" })} (
          {dayAppointments.length})
        </Text>

        <View style={styles.sectionCard}>
          {isBookingsLoading ? (
            <ActivityIndicator color="#BD632F" style={styles.loader} />
          ) : dayAppointments.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="calendar-outline" size={32} color="#D8D1C9" />
              <Text style={styles.emptyText}>
                {t("mySchedule.noAppointments", {
                  defaultValue: "No appointments on this day",
                })}
              </Text>
            </View>
          ) : (
            dayAppointments.map((appt, index) => {
              const online =
                !!appt.consultationType &&
                (appt.consultationType.startsWith("online_") ||
                  appt.consultationType === "online");
              const doctorName =
                appt.doctorName || t("mySchedule.doctor", { defaultValue: "Doctor" });

              return (
                <TouchableOpacity
                  key={appt.id}
                  style={[
                    styles.appointmentRow,
                    index < dayAppointments.length - 1 && styles.rowDivider,
                  ]}
                  activeOpacity={0.75}
                  onPress={() =>
                    router.push({
                      pathname: "/appointment-details",
                      params: { id: String(appt.id) },
                    })
                  }
                >
                  <DoctorAvatar
                    name={doctorName}
                    avatar={appt.doctorAvatar}
                    size={48}
                    radius={14}
                    style={styles.appointmentAvatar}
                  />

                  <View style={styles.appointmentInfo}>
                    <Text style={styles.appointmentName} numberOfLines={1}>
                      {doctorName}
                    </Text>
                    <Text style={styles.appointmentMeta} numberOfLines={1}>
                      {appt.animalName ||
                        t("mySchedule.consultation", {
                          defaultValue: "Consultation",
                        })}
                      {" · "}
                      {online
                        ? t("myTreatment.online", { defaultValue: "Online" })
                        : t("myTreatment.physical", { defaultValue: "Physical" })}
                    </Text>
                  </View>

                  <View style={styles.timePill}>
                    <Text style={styles.timePillText}>
                      {formatTime12h(appt.startAt)}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {/* Tasks */}
        <Text style={styles.sectionLabel}>
          {t("mySchedule.tasks", { defaultValue: "Tasks" })} ({tasks.length})
        </Text>

        <View style={styles.sectionCard}>
          {isTasksLoading ? (
            <ActivityIndicator color="#BD632F" style={styles.loader} />
          ) : tasks.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="checkbox-outline" size={32} color="#D8D1C9" />
              <Text style={styles.emptyText}>
                {t("mySchedule.noTasks", {
                  defaultValue: "No tasks on this day",
                })}
              </Text>
            </View>
          ) : (
            tasks.map((task, index) => (
              <View
                key={task.id ?? index}
                style={[
                  styles.taskRow,
                  index < tasks.length - 1 && styles.rowDivider,
                ]}
              >
                <View style={styles.taskTextCol}>
                  <Text style={styles.taskTitle} numberOfLines={1}>
                    {task.title}
                  </Text>
                  {!!task.detail && (
                    <Text style={styles.taskDetail} numberOfLines={1}>
                      {task.detail}
                    </Text>
                  )}
                </View>

                <Text style={styles.taskTime}>
                  {formatTime12h(task.scheduledTime)}
                </Text>

                <View
                  style={[
                    styles.checkCircle,
                    task.isDone ? styles.checkDone : styles.checkPending,
                  ]}
                >
                  {task.isDone && (
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  )}
                </View>
              </View>
            ))
          )}

          <TouchableOpacity
            style={styles.addTaskBtn}
            activeOpacity={0.85}
            onPress={() => router.push("/add-task")}
          >
            <Text style={styles.addTaskBtnText}>
              {t("home.tasks.add", { defaultValue: "Add Task" })}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ---------------- Styles ---------------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9F6",
  },
  scrollContainer: {
    paddingHorizontal: 24,
    paddingBottom: 100,
  },
  loader: {
    paddingVertical: 24,
  },

  /* Header */
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 16,
    marginBottom: 20,
  },
  headerSquareBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#BD632F",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#BD632F",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  headerTitle: {
    flex: 1,
    marginLeft: 12,
    fontSize: 20,
    fontWeight: "700",
    color: "#1A1817",
  },
  todayBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFF2EB",
  },
  todayBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#BD632F",
  },

  /* Calendar */
  calendarCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#EFEBE6",
    padding: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  monthNavigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#FFF2EB",
    justifyContent: "center",
    alignItems: "center",
  },
  monthNavTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1817",
  },
  dayHeaderRow: {
    flexDirection: "row",
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#F0E3DA",
  },
  dayHeaderText: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: "#BD632F",
  },
  daysGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 4,
  },
  dayCell: {
    width: `${100 / 7}%`,
    alignItems: "center",
    paddingVertical: 2,
  },
  dayNumber: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  dayNumberSelected: {
    backgroundColor: "#BD632F",
  },
  dayNumberToday: {
    borderWidth: 1.5,
    borderColor: "#BD632F",
  },
  dayNumberText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#1A1817",
  },
  dayNumberTextPast: {
    color: "#9C9690",
  },
  dayNumberTextToday: {
    color: "#BD632F",
    fontWeight: "700",
  },
  dayNumberTextSelected: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  eventDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 2,
    backgroundColor: "transparent",
  },
  eventDotVisible: {
    backgroundColor: "#4CAF50",
  },

  /* Day sheet */
  daySheetHeader: {
    marginTop: 24,
    marginBottom: 4,
  },
  daySheetTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#171717",
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#7C7672",
    marginTop: 14,
    marginBottom: 10,
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#EFECE6",
    paddingHorizontal: 16,
    paddingVertical: 6,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: "#E6E1DC",
    borderStyle: "dashed",
  },
  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 28,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: "#9C9690",
    fontWeight: "500",
  },

  /* Appointment row */
  appointmentRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 12,
  },
  appointmentAvatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
  },
  appointmentInfo: {
    flex: 1,
    minWidth: 0,
  },
  appointmentName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#171717",
  },
  appointmentMeta: {
    fontSize: 12,
    color: "#7A7F98",
    marginTop: 3,
  },
  timePill: {
    backgroundColor: "#FCF1D9",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  timePillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#D4A04A",
  },

  /* Task row */
  taskRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 10,
  },
  taskTextCol: {
    flex: 1,
    minWidth: 0,
  },
  taskTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#171717",
  },
  taskDetail: {
    fontSize: 12,
    color: "#545963",
    marginTop: 3,
  },
  taskTime: {
    fontSize: 12,
    fontWeight: "600",
    color: "#171717",
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  checkDone: {
    backgroundColor: "#4CAF50",
    borderColor: "#4CAF50",
  },
  checkPending: {
    backgroundColor: "#F9EFEA",
    borderColor: "#F9EFEA",
  },
  addTaskBtn: {
    backgroundColor: "#B85D27",
    height: 46,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 4,
    marginBottom: 10,
  },
  addTaskBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
});