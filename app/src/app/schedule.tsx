import React, { useState, useMemo, useCallback } from "react";
import { useRequireDoctor } from "@/hooks/use-require-doctor";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SvgXml } from "react-native-svg";
import { useTranslation } from "react-i18next";
import {
  useGetDoctorBookingsQuery,
  type DoctorAppointment,
} from "@/store/doctorPortalApi";
import { PatientAvatar } from "@/components/patient-avatar";
import {
  backButtonSvg,
  doctorScheduleFilterSvg,
  doctorScheduleVideoSvg,
  bgPatternSvg,
} from "@/components/icons/svg-icon-sources";

type ViewMode = "calendar" | "list";
type CalendarGranularity = "yearly" | "monthly";

type FilterStatus = "all" | "upcoming" | "completed" | "cancelled";
type FilterConsultation = "all" | "video" | "voice" | "chat" | "physical";

const STATUS_FILTER_OPTIONS: { value: FilterStatus; labelKey: string }[] = [
  { value: "all", labelKey: "schedule.filters.status.all" },
  { value: "upcoming", labelKey: "schedule.filters.status.upcoming" },
  { value: "completed", labelKey: "schedule.filters.status.completed" },
  { value: "cancelled", labelKey: "schedule.filters.status.cancelled" },
];

const CONSULTATION_FILTER_OPTIONS: {
  value: FilterConsultation;
  labelKey: string;
}[] = [
  { value: "all", labelKey: "schedule.filters.consultation.all" },
  { value: "video", labelKey: "schedule.filters.consultation.video" },
  { value: "voice", labelKey: "schedule.filters.consultation.voice" },
  { value: "chat", labelKey: "schedule.filters.consultation.chat" },
  { value: "physical", labelKey: "schedule.filters.consultation.physical" },
];

const CONSULTATION_TYPE_VALUE: Record<
  Exclude<FilterConsultation, "all">,
  string
> = {
  video: "online_video",
  voice: "online_voice",
  chat: "online_chat",
  physical: "physical",
};

const UPCOMING_STATUSES = ["PENDING", "CONFIRMED", "RESCHEDULED"];

const MONTH_NAMES = [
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
const DAY_LETTERS = [
  "schedule.dayLetters.sun",
  "schedule.dayLetters.mon",
  "schedule.dayLetters.tue",
  "schedule.dayLetters.wed",
  "schedule.dayLetters.thu",
  "schedule.dayLetters.fri",
  "schedule.dayLetters.sat",
];
const DAY_SHORT = [
  "schedule.dayShort.sun",
  "schedule.dayShort.mon",
  "schedule.dayShort.tue",
  "schedule.dayShort.wed",
  "schedule.dayShort.thu",
  "schedule.dayShort.fri",
  "schedule.dayShort.sat",
];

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

function getWeekDays(anchorDate: Date): Date[] {
  const start = new Date(anchorDate);
  start.setDate(anchorDate.getDate() - anchorDate.getDay());
  start.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(start);
    d.setDate(start.getDate() + idx);
    return d;
  });
}

function formatTimeShort(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const h = d.getHours();
  const m = d.getMinutes();
  const ampm = h < 12 ? "AM" : "PM";
  const hour = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${String(hour).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
}

function formatFullDayHeading(date: Date, monthLabel: string): string {
  const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
  return `${weekday}, ${date.getDate()} ${monthLabel}`;
}

function MonthGrid({
  year,
  month,
  appointmentDates,
  selectedDate,
  onSelectDate,
}: {
  year: number;
  month: number;
  appointmentDates: Set<string>;
  selectedDate: Date;
  onSelectDate: (d: Date) => void;
}) {
  const { t } = useTranslation();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const blanks = Array.from({ length: firstDay }, (_, i) => i);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  return (
    <View style={styles.monthGrid}>
      <Text style={styles.monthTitle}>
        {t(MONTH_NAMES[month])} {year}
      </Text>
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
          const key = formatDateKey(date);
          const hasAppointment = appointmentDates.has(key);
          const isSelected = isSameDay(date, selectedDate);
          const isToday = isSameDay(date, todayStart);
          const isPast = date < todayStart;
          const isHighlighted = isSelected || hasAppointment;

          return (
            <TouchableOpacity
              key={day}
              style={styles.dayCell}
              onPress={() => onSelectDate(date)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.dayNumber,
                  isHighlighted && styles.dayNumberActive,
                ]}
              >
                <Text
                  style={[
                    styles.dayNumberText,
                    isPast && !isHighlighted && styles.dayNumberTextPast,
                    isHighlighted && styles.dayNumberTextActive,
                    !isHighlighted && isToday && styles.dayNumberTextToday,
                  ]}
                >
                  {day}
                </Text>
              </View>
              {isToday && <View style={styles.todayDot} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function TimelineAppointmentCard({
  appointment,
}: {
  appointment: DoctorAppointment;
}) {
  const { t } = useTranslation();
  const router = useRouter();

  const metaParts = [
    appointment.animalSpecies || appointment.animalBreed,
    appointment.animalAge,
  ].filter((v): v is string => Boolean(v));

  const symptomsText = Array.isArray(appointment.symptoms)
    ? appointment.symptoms.join(", ").trim()
    : appointment.symptoms
      ? String(appointment.symptoms).trim()
      : "";

  return (
    <TouchableOpacity
      style={styles.timelineCard}
      activeOpacity={0.82}
      onPress={() =>
        router.push({
          pathname: "/appointment-details",
          params: { id: String(appointment.id) },
        })
      }
    >
      <View style={styles.timelineAvatarWrap}>
        <PatientAvatar
          name={
            appointment.animalName ||
            appointment.patientName ||
            t("schedule.patient")
          }
          image={appointment.animalImage || appointment.patientAvatar}
          size={62}
        />
        <View style={styles.cardVideoBadge}>
          <SvgXml width={11} height={11} xml={doctorScheduleVideoSvg} />
        </View>
      </View>

      <View style={styles.timelineCardContent}>
        <Text style={styles.timelinePatientName} numberOfLines={1}>
          {appointment.animalName ||
            appointment.patientName ||
            t("schedule.patient")}
        </Text>
        {metaParts.length > 0 && (
          <Text style={styles.timelineMetaText} numberOfLines={1}>
            {metaParts.join(" · ")}
          </Text>
        )}
        {symptomsText ? (
          <Text style={styles.timelineSymptomsText} numberOfLines={1}>
            {symptomsText}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

function DayView({
  selectedDate,
  onSelectDate,
  appointments,
}: {
  selectedDate: Date;
  onSelectDate: (d: Date) => void;
  appointments: DoctorAppointment[];
}) {
  const { t } = useTranslation();
  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);

  const dayAppointments = useMemo(() => {
    const targetKey = formatDateKey(selectedDate);
    return appointments
      .filter((a) => formatDateKey(new Date(a.startAt)) === targetKey)
      .sort(
        (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
      );
  }, [appointments, selectedDate]);

  const now = new Date();
  const isViewingToday = isSameDay(selectedDate, now);
  const currentTimeStr = formatTimeShort(now);

  const { earlierOrCurrent, upcoming } = useMemo(() => {
    const nowMs = now.getTime();
    const pastOrNow: DoctorAppointment[] = [];
    const future: DoctorAppointment[] = [];

    dayAppointments.forEach((appt) => {
      const startMs = new Date(appt.startAt).getTime();
      if (isViewingToday && startMs > nowMs) {
        future.push(appt);
      } else {
        pastOrNow.push(appt);
      }
    });

    return { earlierOrCurrent: pastOrNow, upcoming: future };
  }, [dayAppointments, isViewingToday, now]);

  const activeMonthLabel = t(MONTH_NAMES[selectedDate.getMonth()]);

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.dayViewScroll}
    >
      <Text style={styles.dayViewMonthHeading}>
        {activeMonthLabel} {selectedDate.getFullYear()}
      </Text>

      <View style={styles.weekPillRow}>
        {weekDays.map((dayDate) => {
          const isSelected = isSameDay(dayDate, selectedDate);
          return (
            <TouchableOpacity
              key={formatDateKey(dayDate)}
              style={[
                styles.weekPillItem,
                isSelected && styles.weekPillItemActive,
              ]}
              onPress={() => onSelectDate(dayDate)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.weekPillDayLetter,
                  isSelected && styles.weekPillTextActive,
                ]}
              >
                {t(DAY_LETTERS[dayDate.getDay()])}
              </Text>
              <Text
                style={[
                  styles.weekPillDayNum,
                  isSelected && styles.weekPillTextActive,
                ]}
              >
                {dayDate.getDate()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.daySheetCard}>
        <View style={styles.daySheetHeader}>
          <Text style={styles.daySheetTitle}>
            {formatFullDayHeading(selectedDate, activeMonthLabel)}
          </Text>
          <Text style={styles.daySheetCount}>
            {t("schedule.appointmentCount", {
              count: dayAppointments.length,
              defaultValue: `${dayAppointments.length} Appointments`,
            })}
          </Text>
        </View>

        {dayAppointments.length === 0 ? (
          <View style={styles.dayEmptyBox}>
            <Ionicons name="calendar-outline" size={40} color="#D8D1C9" />
            <Text style={styles.emptyText}>{t("schedule.empty.day")}</Text>
          </View>
        ) : (
          <View style={styles.timelineContainer}>
            {earlierOrCurrent.map((appt, idx) => {
              const showNowLine =
                isViewingToday && idx === earlierOrCurrent.length - 1;
              return (
                <View key={appt.id} style={styles.timelineBlock}>
                  <Text style={styles.timelineSlotLabel}>
                    {formatTimeShort(appt.startAt)}
                  </Text>
                  <View style={styles.timelineSlotBody}>
                    <TimelineAppointmentCard appointment={appt} />
                    {showNowLine && (
                      <View
                        style={styles.nowIndicatorOverlay}
                        pointerEvents="none"
                      >
                        <View style={styles.nowTimeBadge}>
                          <Text style={styles.nowTimeText}>
                            {currentTimeStr}
                          </Text>
                          <Ionicons
                            name="caret-forward"
                            size={12}
                            color="#3B82F6"
                          />
                        </View>
                        <View style={styles.nowLineRule} />
                      </View>
                    )}
                  </View>
                </View>
              );
            })}

            {upcoming.length > 0 && (
              <>
                <Text style={styles.upcomingSectionLabel}>
                  {t("schedule.upcoming", { defaultValue: "Upcoming" })}
                </Text>
                {upcoming.map((appt) => (
                  <View key={appt.id} style={styles.timelineBlock}>
                    <Text style={styles.timelineSlotLabel}>
                      {formatTimeShort(appt.startAt)}
                    </Text>
                    <View style={styles.timelineSlotBody}>
                      <TimelineAppointmentCard appointment={appt} />
                    </View>
                  </View>
                ))}
              </>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function ListView({ appointments }: { appointments: DoctorAppointment[] }) {
  const { t } = useTranslation();
  const grouped = useMemo(() => {
    const map = new Map<string, DoctorAppointment[]>();
    appointments.forEach((a) => {
      const key = formatDateKey(new Date(a.startAt));
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    });
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [appointments]);

  const totalCount = appointments.length;
  const firstGroupDate =
    grouped.length > 0 ? new Date(grouped[0][0] + "T12:00:00") : new Date();
  const currentMonth = firstGroupDate.getMonth();
  const currentYear = firstGroupDate.getFullYear();

  if (grouped.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Ionicons name="calendar-outline" size={48} color="#E6E1DC" />
        <Text style={styles.emptyText}>{t("schedule.empty.list")}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.listScrollContainer}
    >
      <View style={styles.listMonthHeader}>
        <Text style={styles.listMonthTitle}>
          {t(MONTH_NAMES[currentMonth])} {currentYear}
        </Text>
        <Text style={styles.listMonthCount}>
          {t("schedule.appointmentCount", { count: totalCount })}
        </Text>
      </View>

      {grouped.map(([dateKey, appts]) => {
        const date = new Date(dateKey + "T12:00:00");
        return (
          <View key={dateKey} style={styles.listDateGroup}>
            <View style={styles.listDateSide}>
              <Text style={styles.listDateDayName}>
                {t(DAY_SHORT[date.getDay()])}
              </Text>
              <Text style={styles.listDateDayNumber}>{date.getDate()}</Text>
            </View>
            <View style={styles.listDateCards}>
              {appts.map((appt) => (
                <ListAppointmentCard key={appt.id} appointment={appt} />
              ))}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

function ListAppointmentCard({
  appointment,
}: {
  appointment: DoctorAppointment;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const startDate = new Date(appointment.startAt);

  const metaParts = [
    appointment.animalSpecies || appointment.animalBreed,
    appointment.animalAge,
  ].filter((v): v is string => Boolean(v));

  const symptomsText = Array.isArray(appointment.symptoms)
    ? appointment.symptoms.join(", ").trim()
    : appointment.symptoms
      ? String(appointment.symptoms).trim()
      : "";

  return (
    <TouchableOpacity
      style={styles.listAppointmentCard}
      activeOpacity={0.8}
      onPress={() =>
        router.push({
          pathname: "/appointment-details",
          params: { id: String(appointment.id) },
        })
      }
    >
      <View style={styles.listAppointmentDateBadge}>
        <Ionicons name="time-outline" size={14} color="#FFFFFF" />
        <Text style={styles.listAppointmentDateBadgeText}>
          {t(DAY_SHORT[startDate.getDay()])}{" "}
          {t(MONTH_NAMES[startDate.getMonth()])} {startDate.getDate()} ·{" "}
          {formatTimeShort(appointment.startAt)} -{" "}
          {formatTimeShort(appointment.endAt)}
        </Text>
      </View>
      <View style={styles.listAppointmentCardBody}>
        <View style={styles.listAppointmentAvatar}>
          <PatientAvatar
            name={
              appointment.animalName ||
              appointment.patientName ||
              t("schedule.patient")
            }
            image={appointment.animalImage || appointment.patientAvatar}
            size={52}
          />
          <View style={styles.greenDot}>
            <SvgXml width={11} height={11} xml={doctorScheduleVideoSvg} />
          </View>
        </View>
        <View style={styles.listAppointmentInfo}>
          <Text style={styles.listAppointmentName} numberOfLines={1}>
            {appointment.animalName ||
              appointment.patientName ||
              t("schedule.patient")}
          </Text>
          {metaParts.length > 0 && (
            <Text style={styles.listAppointmentDetail} numberOfLines={1}>
              {metaParts.join(" • ")}
            </Text>
          )}
          {symptomsText ? (
            <Text style={styles.listAppointmentSymptoms} numberOfLines={1}>
              {symptomsText}
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function ScheduleScreen() {
  const isDoctor = useRequireDoctor();
  const router = useRouter();
  const { t } = useTranslation();

  const [viewMode, setViewMode] = useState<ViewMode>("calendar");
  const [granularity, setGranularity] = useState<CalendarGranularity>("yearly");
  const [dayViewActive, setDayViewActive] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [showFilter, setShowFilter] = useState(false);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
  const [filterConsultation, setFilterConsultation] =
    useState<FilterConsultation>("all");

  const { data: bookings = [], isLoading } = useGetDoctorBookingsQuery(
    undefined,
    {
      refetchOnFocus: true,
      refetchOnReconnect: true,
    },
  );

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const statusOk =
        filterStatus === "all" ||
        (filterStatus === "upcoming" && UPCOMING_STATUSES.includes(b.status)) ||
        (filterStatus === "completed" && b.status === "COMPLETED") ||
        (filterStatus === "cancelled" && b.status === "CANCELLED");
      const consultationOk =
        filterConsultation === "all" ||
        b.consultationType === CONSULTATION_TYPE_VALUE[filterConsultation];
      return statusOk && consultationOk;
    });
  }, [bookings, filterStatus, filterConsultation]);

  const activeFilterCount =
    (filterStatus !== "all" ? 1 : 0) + (filterConsultation !== "all" ? 1 : 0);

  const clearFilters = useCallback(() => {
    setFilterStatus("all");
    setFilterConsultation("all");
  }, []);

  const appointmentDates = useMemo(() => {
    const dates = new Set<string>();
    filteredBookings.forEach((b) => {
      dates.add(formatDateKey(new Date(b.startAt)));
    });
    return dates;
  }, [filteredBookings]);

  const handleSelectDateFromCalendar = useCallback((date: Date) => {
    setSelectedDate(date);
    setCurrentMonth(date.getMonth());
    setCurrentYear(date.getFullYear());
    setShowFilter(false);
    setDayViewActive(true);
  }, []);

  const handleSelectDateInDayView = useCallback((date: Date) => {
    setSelectedDate(date);
    setCurrentMonth(date.getMonth());
    setCurrentYear(date.getFullYear());
  }, []);

  const handleBackPress = useCallback(() => {
    if (viewMode === "calendar" && dayViewActive) {
      setDayViewActive(false);
      return;
    }
    router.back();
  }, [viewMode, dayViewActive, router]);

  const navigateMonth = useCallback((direction: number) => {
    setCurrentMonth((prev) => {
      let next = prev + direction;
      if (next < 0) {
        setCurrentYear((y) => y - 1);
        return 11;
      }
      if (next > 11) {
        setCurrentYear((y) => y + 1);
        return 0;
      }
      return next;
    });
  }, []);

  if (!isDoctor) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color="#C0612B" style={styles.loader} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.bgPattern} pointerEvents="none">
        <SvgXml width="100%" height="100%" xml={bgPatternSvg} />
      </View>

      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBackPress}
          style={styles.backBtn}
          activeOpacity={0.7}
        >
          <SvgXml width={20} height={20} xml={backButtonSvg} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {t("schedule.title")}
        </Text>
      </View>

      <View style={styles.viewToggle}>
        <TouchableOpacity
          style={[
            styles.viewToggleButton,
            viewMode === "calendar" && styles.viewToggleButtonActive,
          ]}
          onPress={() => {
            setViewMode("calendar");
            setDayViewActive(false);
          }}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.viewToggleText,
              viewMode === "calendar" && styles.viewToggleTextActive,
            ]}
          >
            {t("schedule.fullCalendar")}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.viewToggleButton,
            viewMode === "list" && styles.viewToggleButtonActive,
          ]}
          onPress={() => {
            setViewMode("list");
            setShowFilter(false);
          }}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.viewToggleText,
              viewMode === "list" && styles.viewToggleTextActive,
            ]}
          >
            {t("schedule.listView")}
          </Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#C0612B" style={styles.loader} />
      ) : viewMode === "list" ? (
        <ListView appointments={filteredBookings} />
      ) : dayViewActive ? (
        <DayView
          selectedDate={selectedDate}
          onSelectDate={handleSelectDateInDayView}
          appointments={filteredBookings}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.calendarScroll}
        >
          <View style={styles.filterRow}>
            <TouchableOpacity
              style={[
                styles.filterBtn,
                activeFilterCount > 0 && styles.filterBtnActive,
              ]}
              onPress={() => setShowFilter(!showFilter)}
              activeOpacity={0.8}
            >
              <SvgXml width={16} height={16} xml={doctorScheduleFilterSvg} />
              <Text style={styles.filterBtnText}>
                {t("schedule.filter")}
                {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </Text>
            </TouchableOpacity>
            <View style={styles.granularityToggle}>
              <TouchableOpacity
                style={[
                  styles.granularityBtn,
                  granularity === "yearly" && styles.granularityBtnActive,
                ]}
                onPress={() => setGranularity("yearly")}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.granularityText,
                    granularity === "yearly" && styles.granularityTextActive,
                  ]}
                >
                  {t("schedule.yearly")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.granularityBtn,
                  granularity === "monthly" && styles.granularityBtnActive,
                ]}
                onPress={() => setGranularity("monthly")}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.granularityText,
                    granularity === "monthly" && styles.granularityTextActive,
                  ]}
                >
                  {t("schedule.monthly")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {showFilter && (
            <View style={styles.filterPanel}>
              <View style={styles.filterPanelHeader}>
                <Text style={styles.filterPanelTitle}>
                  {t("schedule.filterPanelTitle")}
                </Text>
                <TouchableOpacity onPress={clearFilters} activeOpacity={0.7}>
                  <Text style={styles.clearFilterText}>
                    {t("schedule.clear")}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.filterGroupLabel}>
                {t("schedule.statusLabel")}
              </Text>
              <View style={styles.filterChipRow}>
                {STATUS_FILTER_OPTIONS.map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.filterChip,
                      filterStatus === opt.value && styles.filterChipActive,
                    ]}
                    onPress={() => setFilterStatus(opt.value)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filterStatus === opt.value &&
                          styles.filterChipTextActive,
                      ]}
                    >
                      {t(opt.labelKey)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.filterGroupLabel}>
                {t("schedule.consultationTypeLabel")}
              </Text>
              <View style={styles.filterChipRow}>
                {CONSULTATION_FILTER_OPTIONS.map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.filterChip,
                      filterConsultation === opt.value &&
                        styles.filterChipActive,
                    ]}
                    onPress={() => setFilterConsultation(opt.value)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filterConsultation === opt.value &&
                          styles.filterChipTextActive,
                      ]}
                    >
                      {t(opt.labelKey)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {granularity === "yearly" ? (
            <>
              {Array.from({ length: 12 }, (_, i) => (
                <MonthGrid
                  key={i}
                  year={currentYear}
                  month={i}
                  appointmentDates={appointmentDates}
                  selectedDate={selectedDate}
                  onSelectDate={handleSelectDateFromCalendar}
                />
              ))}
            </>
          ) : (
            <>
              <View style={styles.monthNavigation}>
                <TouchableOpacity
                  onPress={() => navigateMonth(-1)}
                  style={styles.navBtn}
                  activeOpacity={0.7}
                >
                  <Ionicons name="chevron-back" size={18} color="#C0612B" />
                </TouchableOpacity>
                <Text style={styles.monthNavTitle}>
                  {t(MONTH_NAMES[currentMonth])} {currentYear}
                </Text>
                <TouchableOpacity
                  onPress={() => navigateMonth(1)}
                  style={styles.navBtn}
                  activeOpacity={0.7}
                >
                  <Ionicons name="chevron-forward" size={18} color="#C0612B" />
                </TouchableOpacity>
              </View>
              <MonthGrid
                year={currentYear}
                month={currentMonth}
                appointmentDates={appointmentDates}
                selectedDate={selectedDate}
                onSelectDate={handleSelectDateFromCalendar}
              />
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9F6",
  },
  bgPattern: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  loader: {
    marginTop: 40,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#C0612B",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 20,
    fontWeight: "800",
    color: "#1A1817",
  },
  viewToggle: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: "#FFF2EB",
    borderRadius: 40,
    padding: 4,
  },
  viewToggleButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 40,
  },
  viewToggleButtonActive: {
    backgroundColor: "#FFFFFF",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  viewToggleText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#6F6863",
  },
  viewToggleTextActive: {
    color: "#171717",
    fontWeight: "700",
  },
  calendarScroll: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  filterBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1A1817",
  },
  filterBtnActive: {
    borderColor: "#C0612B",
    backgroundColor: "#FDF2EA",
  },
  filterPanel: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    padding: 14,
    marginBottom: 16,
  },
  filterPanelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  filterPanelTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1A1817",
  },
  clearFilterText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#C0612B",
  },
  filterGroupLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#7C7672",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  filterChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    backgroundColor: "#FAF9F6",
  },
  filterChipActive: {
    backgroundColor: "#C0612B",
    borderColor: "#C0612B",
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#7C7672",
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  granularityToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "transparent",
  },
  granularityBtn: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D9D1C7",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  granularityBtnActive: {
    backgroundColor: "#C0612B",
    borderColor: "#C0612B",
  },
  granularityText: {
    fontSize: 14,
    fontWeight: "400",
    color: "#525252",
  },
  granularityTextActive: {
    color: "#FFFFFF",
    fontWeight: "600",
  },
  monthNavigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    gap: 16,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FFF2EB",
    justifyContent: "center",
    alignItems: "center",
  },
  monthNavTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1817",
  },
  monthGrid: {
    marginBottom: 18,
  },
  monthTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1817",
    marginBottom: 8,
  },
  dayHeaderRow: {
    flexDirection: "row",
    marginBottom: 0,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#C0612B",
  },
  dayHeaderText: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: "#C0612B",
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
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
    marginVertical: 2,
  },
  dayNumberActive: {
    backgroundColor: "#C0612B",
  },
  dayNumberText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#1A1817",
  },
  dayNumberTextPast: {
    color: "#9C9690",
  },
  dayNumberTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  dayNumberTextToday: {
    color: "#C0612B",
    fontWeight: "700",
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#C0612B",
    marginTop: 2,
  },

  /* Day View styles */
  dayViewScroll: {
    paddingBottom: 110,
  },
  dayViewMonthHeading: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1817",
    paddingHorizontal: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  weekPillRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 18,
    gap: 6,
  },
  weekPillItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 40,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EFEAE4",
  },
  weekPillItemActive: {
    backgroundColor: "#C0612B",
    borderColor: "#C0612B",
  },
  weekPillDayLetter: {
    fontSize: 12,
    fontWeight: "600",
    color: "#C0612B",
  },
  weekPillDayNum: {
    fontSize: 14,
    fontWeight: "700",
    color: "#4A4643",
  },
  weekPillTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  daySheetCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 22,
    paddingHorizontal: 18,
    paddingBottom: 28,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  daySheetHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 18,
    gap: 8,
  },
  daySheetTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1817",
    flexShrink: 1,
  },
  daySheetCount: {
    fontSize: 14,
    fontWeight: "600",
    color: "#4B5563",
  },
  dayEmptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    gap: 10,
  },
  timelineContainer: {
    gap: 14,
  },
  timelineBlock: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  timelineSlotLabel: {
    width: 64,
    fontSize: 12,
    fontWeight: "600",
    color: "#7C7672",
    paddingTop: 6,
  },
  timelineSlotBody: {
    flex: 1,
    position: "relative",
  },
  timelineCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EEF3F8",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 14,
  },
  timelineAvatarWrap: {
    position: "relative",
    width: 62,
    height: 62,
    borderRadius: 14,
    overflow: "visible",
  },
  cardVideoBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#16A34A",
    borderWidth: 2,
    borderColor: "#EEF3F8",
    justifyContent: "center",
    alignItems: "center",
  },
  timelineCardContent: {
    flex: 1,
    gap: 3,
  },
  timelinePatientName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1817",
  },
  timelineMetaText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#4B5563",
  },
  timelineSymptomsText: {
    fontSize: 12.5,
    fontWeight: "400",
    color: "#6B7280",
  },
  upcomingSectionLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1817",
    marginTop: 6,
    marginBottom: 2,
  },
  nowIndicatorOverlay: {
    position: "absolute",
    left: -74,
    right: -6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    zIndex: 10,
  },
  nowTimeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "#FFFFFF",
    paddingRight: 2,
  },
  nowTimeText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#3B82F6",
  },
  nowLineRule: {
    flex: 1,
    height: 2,
    backgroundColor: "#3B82F6",
  },

  /* List View styles */
  greenDot: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#4CAF50",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  listScrollContainer: {
    paddingHorizontal: 12,
    paddingBottom: 100,
  },
  listMonthHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  listMonthTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1817",
  },
  listMonthCount: {
    fontSize: 14,
    fontWeight: "600",
    color: "#C0612B",
  },
  listDateGroup: {
    flexDirection: "row",
    marginBottom: 20,
  },
  listDateSide: {
    width: 50,
    alignItems: "center",
    marginRight: 12,
  },
  listDateDayName: {
    fontSize: 12,
    fontWeight: "400",
    color: "#737373",
    textTransform: "uppercase",
  },
  listDateDayNumber: {
    fontSize: 34,
    fontWeight: "800",
    color: "#1A1817",
  },
  listDateCards: {
    flex: 1,
  },
  listAppointmentCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    marginBottom: 10,
    overflow: "hidden",
  },
  listAppointmentDateBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#C0612B",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  listAppointmentDateBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  listAppointmentCardBody: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  listAppointmentAvatar: {
    width: 64,
    height: 64,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  listAppointmentInfo: {
    flex: 1,
    gap: 4,
  },
  listAppointmentName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#171717",
    includeFontPadding: false,
  },
  listAppointmentDetail: {
    fontSize: 12,
    color: "#525252",
    fontWeight: "400",
    includeFontPadding: false,
  },
  listAppointmentSymptoms: {
    fontSize: 12,
    color: "#9C9690",
    fontWeight: "500",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    color: "#9C9690",
    fontWeight: "500",
  },
});