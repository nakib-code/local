import React, { useState, useMemo, useCallback, useEffect } from "react";

import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { SvgXml } from "react-native-svg";

import {
  useGetDoctorBookingsQuery,
  type DoctorAppointment,
} from "@/store/doctorPortalApi";

import { useRequireDoctor } from "@/hooks/use-require-doctor";

import {
  backButtonSvg,
  appointmentsFilterSvg,
  appointmentsSearchSvg,
  appointmentsConsultationCardChatSvg,
} from "@/components/icons/svg-icon-sources";

import { RegistrationBackground } from "@/components/registration-background";

type Tab = "today" | "previous";

type FilterParamKey = "filterDate" | "filterStatus" | "filterConsultationType";

type Translate = ReturnType<typeof useTranslation>["t"];

const ACTIVE_STATUSES = ["PENDING", "CONFIRMED", "RESCHEDULED"];

const FILTER_LABEL_KEYS: Record<FilterParamKey, Record<string, string>> = {
  filterDate: {
    today: "appointments.filters.date.today",
    tomorrow: "appointments.filters.date.tomorrow",
    this_week: "appointments.filters.date.thisWeek",
  },

  filterStatus: {
    PENDING: "appointments.status.pending",
    CONFIRMED: "appointments.status.confirmed",
    RESCHEDULED: "appointments.status.rescheduled",
    UPCOMING: "appointments.filters.status.upcoming",
    COMPLETED: "appointments.status.completed",
    CANCELLED: "appointments.status.cancelled",
  },

  filterConsultationType: {
    video: "appointments.filters.type.video",
    voice: "appointments.filters.type.voice",
    chat: "appointments.filters.type.chat",
    physical: "appointments.filters.type.physical",
  },
};

const STATUS_LABEL_KEYS: Record<string, string> = {
  PENDING: "appointments.status.pending",
  CONFIRMED: "appointments.status.confirmed",
  RESCHEDULED: "appointments.status.rescheduled",
  CANCELLED: "appointments.status.cancelled",
  COMPLETED: "appointments.status.completed",
};

const CONSULTATION_TYPE_MAP: Record<string, string> = {
  video: "online_video",
  voice: "online_voice",
  chat: "online_chat",
  physical: "physical",
};

const CONSULTATION_TYPE_LABEL_KEYS: Record<string, string> = {
  online_video: "appointments.filters.type.video",
  online_voice: "appointments.filters.type.voice",
  online_chat: "appointments.filters.type.chat",
  physical: "appointments.filters.type.physical",
};

const STATUS_TEXT_TONES: Record<string, string> = {
  COMPLETED: "#4CAF50",
  CANCELLED: "#E53935",
  RESCHEDULED: "#E65100",
  PENDING: "#F59E0B",
  CONFIRMED: "#4CAF50",
};

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function isToday(date: Date): boolean {
  return isSameDay(date, new Date());
}

function isYesterday(date: Date): boolean {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return isSameDay(date, yesterday);
}

function formatTimeRange(start: string, end: string): string {
  const startDate = new Date(start);
  const endDate = new Date(end);

  const format = (date: Date) =>
    date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

  return `${format(startDate)} - ${format(endDate)}`;
}

function formatDateLabel(date: Date, t: Translate): string {
  if (isToday(date)) {
    return t("appointments.dates.today");
  }

  if (isYesterday(date)) {
    return t("appointments.dates.yesterday");
  }

  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function getDateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function isActiveStatus(status: string): boolean {
  return ACTIVE_STATUSES.includes(status);
}

function isInProgress(appointment: DoctorAppointment, now: number): boolean {
  const start = new Date(appointment.startAt).getTime();
  const end = new Date(appointment.endAt).getTime();

  return appointment.status === "CONFIRMED" && start <= now && end > now;
}

function isUpcoming(appointment: DoctorAppointment, now: number): boolean {
  const start = new Date(appointment.startAt).getTime();
  const end = new Date(appointment.endAt).getTime();

  return isActiveStatus(appointment.status) && start > now && end > now;
}

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, "0")} mins left`;
}

interface AppointmentCardProps {
  appointment: DoctorAppointment;
  onPress: () => void;
  variant?: "today" | "previous";
  statusLabelOverride?: string;
}

function AppointmentCard({
  appointment,
  onPress,
  variant = "today",
  statusLabelOverride,
}: AppointmentCardProps) {
  const { t } = useTranslation();
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  const startAt = new Date(appointment.startAt).getTime();
  const endAt = new Date(appointment.endAt).getTime();

  useEffect(() => {
    if (variant === "previous" || appointment.status !== "CONFIRMED") {
      return;
    }

    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, [appointment.status, variant]);

  const ongoing =
    !statusLabelOverride &&
    variant === "today" &&
    appointment.status === "CONFIRMED" &&
    startAt <= currentTime &&
    endAt > currentTime;

  const remainingSeconds = Math.max(0, Math.ceil((endAt - currentTime) / 1000));

  const displayName =
    appointment.animalName ||
    appointment.patientName ||
    t("appointments.fallback.patient");

  const typeLabelKey = appointment.consultationType
    ? CONSULTATION_TYPE_LABEL_KEYS[appointment.consultationType]
    : undefined;

  const typeLabel = typeLabelKey ? t(typeLabelKey) : t("appointments.liveChat");

  const statusKey = STATUS_LABEL_KEYS[appointment.status];

  const statusLabel = statusLabelOverride
    ? statusLabelOverride
    : statusKey
      ? t(statusKey)
      : appointment.status;

  const statusColor = statusLabelOverride
    ? "#3582FF"
    : (STATUS_TEXT_TONES[appointment.status] ?? "#7C7672");

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.7} onPress={onPress}>
      <View style={styles.cardMainRow}>
        <View style={styles.cardImageContainer}>
          {appointment.animalImage ? (
            <Image
              source={{ uri: appointment.animalImage }}
              style={styles.cardImage}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.cardImage, styles.cardImagePlaceholder]}>
              <Ionicons name="paw" size={22} color="#BD632F" />
            </View>
          )}

          <View style={styles.cardImageOverlay}>
            <SvgXml
              width={20}
              height={20}
              xml={appointmentsConsultationCardChatSvg}
            />
          </View>
        </View>

        <View style={styles.cardContent}>
          <View style={styles.cardMetaRow}>
            <Text style={styles.cardType} numberOfLines={1}>
              {typeLabel}
            </Text>

            <Text style={styles.dot}>·</Text>

            {ongoing ? (
              <Text style={styles.progressLabel} numberOfLines={1}>
                {t("appointments.stillInProgress")}
              </Text>
            ) : (
              <Text
                style={[styles.cardStatus, { color: statusColor }]}
                numberOfLines={1}
              >
                {statusLabel}
              </Text>
            )}
          </View>

          <Text style={styles.cardName} numberOfLines={1}>
            {displayName}
          </Text>

          {appointment.animalSpecies && (
            <Text style={styles.cardSpecies} numberOfLines={1}>
              {appointment.animalSpecies}
              {appointment.animalAge ? ` · ${appointment.animalAge}` : ""}
              {appointment.animalBreed ? ` · ${appointment.animalBreed}` : ""}
            </Text>
          )}

          {appointment.patientName && (
            <View style={styles.ownerRow}>
              <Text style={styles.ownerLabel}>
                {t("appointments.ownerLabel")}{" "}
                <Text style={styles.ownerColon}>:</Text>
              </Text>

              <Text style={styles.ownerName} numberOfLines={1}>
                {appointment.patientName}
              </Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.cardUpperRightMeta}>
        {ongoing ? (
          <View style={styles.countdownRow}>
            <View style={styles.countdownDot} />

            <Text style={styles.timeRemaining} numberOfLines={1}>
              {formatCountdown(remainingSeconds)}
            </Text>
          </View>
        ) : (
          <Text style={styles.cardTimeRange} numberOfLines={1}>
            {formatTimeRange(appointment.startAt, appointment.endAt)}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

export default function AppointmentsScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const params = useLocalSearchParams<{
    filterDate?: string;
    filterStatus?: string;
    filterConsultationType?: string;
  }>();

  const isDoctor = useRequireDoctor();

  const [activeTab, setActiveTab] = useState<Tab>("today");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 15000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const hasActiveFilters =
    Boolean(params.filterDate && params.filterDate !== "all") ||
    Boolean(params.filterStatus && params.filterStatus !== "all") ||
    Boolean(
      params.filterConsultationType && params.filterConsultationType !== "all",
    );

  const isUpcomingFilter =
    String(params.filterStatus ?? "")
      .trim()
      .toUpperCase() === "UPCOMING";

  const apiFilter = useMemo(() => {
    if (params.filterStatus === "COMPLETED") {
      return "completed";
    }

    if (params.filterStatus === "CANCELLED") {
      return "cancelled";
    }

    return undefined;
  }, [params.filterStatus]);

  const apiConsultationType = useMemo(() => {
    if (
      params.filterConsultationType &&
      params.filterConsultationType !== "all"
    ) {
      return (
        CONSULTATION_TYPE_MAP[params.filterConsultationType] ??
        params.filterConsultationType
      );
    }

    return undefined;
  }, [params.filterConsultationType]);

  const activeFilters = useMemo(() => {
    const filters: {
      key: FilterParamKey;
      label: string;
    }[] = [];

    if (params.filterDate && params.filterDate !== "all") {
      const labelKey = FILTER_LABEL_KEYS.filterDate[params.filterDate];

      filters.push({
        key: "filterDate",
        label: labelKey ? t(labelKey) : params.filterDate,
      });
    }

    if (params.filterStatus && params.filterStatus !== "all") {
      const normalizedStatus = params.filterStatus.trim().toUpperCase();
      const labelKey = FILTER_LABEL_KEYS.filterStatus[normalizedStatus];

      filters.push({
        key: "filterStatus",
        label: labelKey ? t(labelKey) : params.filterStatus,
      });
    }

    if (
      params.filterConsultationType &&
      params.filterConsultationType !== "all"
    ) {
      const labelKey =
        FILTER_LABEL_KEYS.filterConsultationType[params.filterConsultationType];

      filters.push({
        key: "filterConsultationType",
        label: labelKey ? t(labelKey) : params.filterConsultationType,
      });
    }

    return filters;
  }, [
    params.filterDate,
    params.filterStatus,
    params.filterConsultationType,
    t,
  ]);

  const clearFilter = (key: FilterParamKey) => {
    router.setParams({
      [key]: "",
    });
  };

  const clearAllFilters = () => {
    router.setParams({
      filterDate: "",
      filterStatus: "",
      filterConsultationType: "",
    });
  };

  const { data: bookings = [] } = useGetDoctorBookingsQuery({
    filter: apiFilter,
    consultationType: apiConsultationType,
    search: debouncedSearch.trim() || undefined,
  });

  const filteredBookings = useMemo(() => {
    let result = [...bookings];

    const now = new Date(currentTime);

    if (params.filterDate === "today") {
      result = result.filter((booking) =>
        isSameDay(new Date(booking.startAt), now),
      );
    } else if (params.filterDate === "tomorrow") {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);

      result = result.filter((booking) =>
        isSameDay(new Date(booking.startAt), tomorrow),
      );
    } else if (params.filterDate === "this_week") {
      const startOfWeek = new Date(now);

      startOfWeek.setDate(now.getDate() - now.getDay());
      startOfWeek.setHours(0, 0, 0, 0);

      const endOfWeek = new Date(startOfWeek);

      endOfWeek.setDate(startOfWeek.getDate() + 6);
      endOfWeek.setHours(23, 59, 59, 999);

      result = result.filter((booking) => {
        const date = new Date(booking.startAt);

        return date >= startOfWeek && date <= endOfWeek;
      });
    }

    if (isUpcomingFilter) {
      result = result.filter((booking) => isUpcoming(booking, currentTime));
    } else if (
      [
        "PENDING",
        "CONFIRMED",
        "RESCHEDULED",
        "COMPLETED",
        "CANCELLED",
      ].includes(params.filterStatus ?? "")
    ) {
      result = result.filter(
        (booking) => booking.status === params.filterStatus,
      );
    }

    if (
      params.filterConsultationType &&
      params.filterConsultationType !== "all"
    ) {
      const selectedType =
        CONSULTATION_TYPE_MAP[params.filterConsultationType] ??
        params.filterConsultationType;

      result = result.filter(
        (booking) => booking.consultationType === selectedType,
      );
    }

    result.sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
    );

    return result;
  }, [
    bookings,
    currentTime,
    params.filterDate,
    params.filterStatus,
    params.filterConsultationType,
    isUpcomingFilter,
  ]);

  const groupedFilteredBookings = useMemo(() => {
    const map = new Map<string, DoctorAppointment[]>();

    filteredBookings.forEach((booking) => {
      const date = new Date(booking.startAt);
      const key = getDateKey(date);

      if (!map.has(key)) {
        map.set(key, []);
      }

      map.get(key)!.push(booking);
    });

    return Array.from(map.entries()).map(([key, data]) => {
      const [year, month, day] = key.split("-").map(Number);
      const date = new Date(year, month, day);

      return {
        label: formatDateLabel(date, t),
        data,
      };
    });
  }, [filteredBookings, t]);

  // Includes today's active appointments AND future scheduled active appointments
  const { todayAppointments, previousAppointments } = useMemo(() => {
    const today: DoctorAppointment[] = [];
    const previous: DoctorAppointment[] = [];

    const now = new Date(currentTime);

    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();

    bookings.forEach((booking) => {
      const startAt = new Date(booking.startAt);
      const endAt = new Date(booking.endAt);

      const startTime = startAt.getTime();
      const endTime = endAt.getTime();

      const hasEnded = endTime <= currentTime;
      const isPastDate = startTime < startOfToday;

      const isHistoryStatus =
        booking.status === "COMPLETED" || booking.status === "CANCELLED";

      if (isPastDate || hasEnded || isHistoryStatus) {
        previous.push(booking);
        return;
      }

      // Today or future active appointments stay under the active/today tab
      if (startTime >= startOfToday && isActiveStatus(booking.status)) {
        today.push(booking);
      }
    });

    today.sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
    );

    previous.sort(
      (a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime(),
    );

    return {
      todayAppointments: today,
      previousAppointments: previous,
    };
  }, [bookings, currentTime]);

  const groupedPrevious = useMemo(() => {
    const map = new Map<string, DoctorAppointment[]>();

    previousAppointments.forEach((booking) => {
      const date = new Date(booking.startAt);
      const key = getDateKey(date);

      if (!map.has(key)) {
        map.set(key, []);
      }

      map.get(key)!.push(booking);
    });

    return Array.from(map.entries()).map(([key, data]) => {
      const [year, month, day] = key.split("-").map(Number);
      const date = new Date(year, month, day);

      return {
        label: formatDateLabel(date, t),
        data,
      };
    });
  }, [previousAppointments, t]);

  const inProgressAppointments = useMemo(
    () =>
      todayAppointments.filter((booking) => isInProgress(booking, currentTime)),
    [todayAppointments, currentTime],
  );

  // Future appointments (future dates or future slots)
  const futureScheduledAppointments = useMemo(
    () =>
      todayAppointments.filter(
        (booking) =>
          !isInProgress(booking, currentTime) &&
          !isToday(new Date(booking.startAt)),
      ),
    [todayAppointments, currentTime],
  );

  // Remaining today's upcoming appointments
  const todayUpcomingAppointments = useMemo(
    () =>
      todayAppointments.filter(
        (booking) =>
          isUpcoming(booking, currentTime) &&
          !isInProgress(booking, currentTime) &&
          isToday(new Date(booking.startAt)),
      ),
    [todayAppointments, currentTime],
  );

  const inProgressCount = inProgressAppointments.length;
  const todayUpcomingCount = todayUpcomingAppointments.length;
  const futureScheduledCount = futureScheduledAppointments.length;

  const handleAppointmentPress = useCallback(
    (appointment: DoctorAppointment) => {
      router.push({
        pathname: "/appointment-details",
        params: {
          id: String(appointment.id),
        },
      });
    },
    [router],
  );

  if (!isDoctor) {
    return null;
  }

  return (
    <SafeAreaView style={styles.container}>
      <RegistrationBackground />

      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <SvgXml width={20} height={20} xml={backButtonSvg} />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>{t("appointments.title")}</Text>
        </View>

        <TouchableOpacity
          style={styles.filterBtn}
          onPress={() => router.push("/appointment-filter")}
          activeOpacity={0.7}
        >
          <SvgXml width={20} height={20} xml={appointmentsFilterSvg} />
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <SvgXml width={18} height={18} xml={appointmentsSearchSvg} />

        <TextInput
          style={styles.searchInput}
          placeholder={t("appointments.searchPlaceholder")}
          placeholderTextColor="#9C9690"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {hasActiveFilters && (
        <View style={styles.activeFilterRow}>
          {activeFilters.map((filter) => (
            <TouchableOpacity
              key={filter.key}
              style={styles.activeFilterChip}
              onPress={() => clearFilter(filter.key)}
              activeOpacity={0.7}
            >
              <Text style={styles.activeFilterChipText}>{filter.label}</Text>

              <Ionicons name="close" size={14} color="#BD632F" />
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={styles.clearAllChip}
            onPress={clearAllFilters}
            activeOpacity={0.7}
          >
            <Text style={styles.clearAllChipText}>
              {t("appointments.filters.clear")}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {!hasActiveFilters && (
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === "today" && styles.tabActive]}
            onPress={() => setActiveTab("today")}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === "today" && styles.tabTextActive,
              ]}
            >
              {t("appointments.tabs.today")}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === "previous" && styles.tabActive]}
            onPress={() => setActiveTab("previous")}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === "previous" && styles.tabTextActive,
              ]}
            >
              {t("appointments.tabs.previous")}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {hasActiveFilters ? (
          filteredBookings.length > 0 ? (
            groupedFilteredBookings.map((group, groupIndex) => (
              <View key={group.label}>
                <Text
                  style={[
                    styles.dateHeader,
                    groupIndex === 0 && styles.dateHeaderFirst,
                  ]}
                >
                  {group.label}
                </Text>

                {group.data.map((appointment) => (
                  <AppointmentCard
                    key={appointment.id}
                    appointment={appointment}
                    statusLabelOverride={
                      isUpcomingFilter
                        ? t("appointments.filters.status.upcoming")
                        : undefined
                    }
                    onPress={() => handleAppointmentPress(appointment)}
                  />
                ))}
              </View>
            ))
          ) : (
            <View style={styles.emptyContainer}>
              <Ionicons name="calendar-outline" size={48} color="#E6E1DC" />

              <Text style={styles.emptyText}>
                {t("appointments.empty.noMatch")}
              </Text>

              <TouchableOpacity
                style={styles.clearFiltersBtn}
                onPress={clearAllFilters}
                activeOpacity={0.7}
              >
                <Text style={styles.clearFiltersText}>
                  {t("appointments.empty.clearFilters")}
                </Text>
              </TouchableOpacity>
            </View>
          )
        ) : (
          <>
            {activeTab === "today" ? (
              <>
                {inProgressCount > 0 && (
                  <>
                    <Text style={styles.sectionTitle}>
                      {t("appointments.sections.inProgress")}
                    </Text>

                    {inProgressAppointments.map((appointment) => (
                      <AppointmentCard
                        key={appointment.id}
                        appointment={appointment}
                        onPress={() => handleAppointmentPress(appointment)}
                      />
                    ))}
                  </>
                )}

                {todayUpcomingCount > 0 && (
                  <>
                    <Text style={styles.sectionTitle}>
                      {t("appointments.sections.nextConsults", {
                        upcomingCount: todayUpcomingCount,
                      })}
                    </Text>

                    {todayUpcomingAppointments.map((appointment) => (
                      <AppointmentCard
                        key={appointment.id}
                        appointment={appointment}
                        onPress={() => handleAppointmentPress(appointment)}
                      />
                    ))}
                  </>
                )}

                {futureScheduledCount > 0 && (
                  <>
                    <Text style={styles.sectionTitle}>
                      {t("appointments.sections.upcoming", {
                        defaultValue: `Upcoming (${futureScheduledCount})`,
                        count: futureScheduledCount,
                      })}
                    </Text>

                    {futureScheduledAppointments.map((appointment) => (
                      <AppointmentCard
                        key={appointment.id}
                        appointment={appointment}
                        onPress={() => handleAppointmentPress(appointment)}
                      />
                    ))}
                  </>
                )}

                {todayAppointments.length === 0 && (
                  <View style={styles.emptyContainer}>
                    <Ionicons
                      name="calendar-outline"
                      size={48}
                      color="#E6E1DC"
                    />

                    <Text style={styles.emptyText}>
                      {t("appointments.empty.today")}
                    </Text>
                  </View>
                )}
              </>
            ) : (
              <>
                {groupedPrevious.length > 0 ? (
                  groupedPrevious.map((group, groupIndex) => (
                    <View key={group.label}>
                      <Text
                        style={[
                          styles.dateHeader,
                          groupIndex === 0 && styles.dateHeaderFirst,
                        ]}
                      >
                        {group.label}
                      </Text>

                      {group.data.map((appointment) => (
                        <AppointmentCard
                          key={appointment.id}
                          appointment={appointment}
                          variant="previous"
                          onPress={() => handleAppointmentPress(appointment)}
                        />
                      ))}
                    </View>
                  ))
                ) : (
                  <View style={styles.emptyContainer}>
                    <Ionicons
                      name="calendar-outline"
                      size={48}
                      color="#E6E1DC"
                    />

                    <Text style={styles.emptyText}>
                      {t("appointments.empty.previous")}
                    </Text>
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9F6",
  },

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

  headerTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#1A1817",
    flexShrink: 1,
    textAlign: "center",
  },

  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#FFF2EB",
    justifyContent: "center",
    alignItems: "center",
  },

  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    marginBottom: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    paddingHorizontal: 16,
    height: 44,
  },

  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: "#737373",
    marginLeft: 10,
    paddingVertical: 0,
  },

  tabBar: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginBottom: 16,
    backgroundColor: "#FFF2EB",
    borderRadius: 40,
    padding: 2,
    height: 48,
  },

  tab: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 40,
    paddingHorizontal: 6,
  },

  tabActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#EB5C0A",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },

  tabText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#9C9690",
    textAlign: "center",
  },

  tabTextActive: {
    color: "#1A1817",
    fontWeight: "700",
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
    flexGrow: 1,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1817",
    marginBottom: 12,
    marginTop: 8,
  },

  dateHeader: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1817",
    marginTop: 16,
    marginBottom: 10,
  },

  dateHeaderFirst: {
    marginTop: 4,
  },

  card: {
    width: "100%",
    minHeight: 106,
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    padding: 20,
    marginBottom: 10,
  },

  cardMainRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  cardImageContainer: {
    position: "relative",
    flexShrink: 0,
  },

  cardImage: {
    width: 56,
    height: 56,
    borderRadius: 14,
  },

  cardImagePlaceholder: {
    backgroundColor: "#FFF2EB",
    justifyContent: "center",
    alignItems: "center",
  },

  cardImageOverlay: {
    position: "absolute",
    bottom: -3,
    right: -3,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 1,
  },

  cardContent: {
    flex: 1,
    minWidth: 0,
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
  },

  cardUpperRightMeta: {
    position: "absolute",
    top: 10,
    right: 18,
    zIndex: 1,
  },

  cardMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 4,
    minWidth: 0,
  },

  cardType: {
    fontSize: 12.5,
    fontWeight: "400",
    color: "#A3A3A3",
    flexShrink: 0,
  },

  dot: {
    fontSize: 13,
    color: "#9393AA",
    flexShrink: 0,
  },

  cardStatus: {
    fontSize: 12.5,
    fontWeight: "400",
    flexShrink: 1,
  },

  progressLabel: {
    fontSize: 12.5,
    fontWeight: "400",
    color: "#3582FF",
    flexShrink: 1,
  },

  countdownRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 0,
  },

  countdownDot: {
    width: 5,
    height: 5,
    borderRadius: 4,
    borderWidth: 0.94,
    borderColor: "#F5F5F5",
    backgroundColor: "#3CFF06",
    flexShrink: 0,
  },

  timeRemaining: {
    fontSize: 10,
    fontWeight: "400",
    color: "#7C7672",
    flexShrink: 0,
  },

  cardTimeRange: {
    fontSize: 10,
    fontWeight: "400",
    color: "#525252",
    flexShrink: 0,
  },

  cardName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1E1F20",
  },

  cardSpecies: {
    fontSize: 13,
    fontWeight: "500",
    color: "#7C7672",
  },

  ownerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },

  ownerLabel: {
    fontSize: 13,
    fontWeight: "400",
    color: "#1E1F20",
    flexShrink: 0,
  },

  ownerColon: {
    fontSize: 13,
    fontWeight: "400",
    color: "#1E1F20",
    flexShrink: 0,
  },

  ownerName: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E1F20",
    flexShrink: 1,
  },

  emptyContainer: {
    alignItems: "center",
    marginTop: 60,
    gap: 12,
  },

  emptyText: {
    fontSize: 15,
    fontWeight: "500",
    color: "#9C9690",
    textAlign: "center",
  },

  activeFilterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginHorizontal: 20,
    marginBottom: 12,
  },

  activeFilterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFF2EB",
    borderColor: "#BD632F",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    maxWidth: "100%",
  },

  activeFilterChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#BD632F",
    flexShrink: 1,
  },

  clearAllChip: {
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },

  clearAllChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#BD632F",
  },

  clearFiltersBtn: {
    marginTop: 4,
    backgroundColor: "#FFF2EB",
    borderColor: "#BD632F",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },

  clearFiltersText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#BD632F",
  },
});