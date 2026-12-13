import { useEffect, useMemo, useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Share,
  Alert,
  ImageBackground,
  StatusBar,
  Animated,
  Easing,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import Svg, { Path, SvgXml } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";

import { useGetAnimalsQuery } from "@/store/animalsApi";
import { useGetTasksQuery, useToggleTaskMutation } from "@/store/tasksApi";
import { useGetDoctorBookingsQuery } from "@/store/doctorPortalApi";
import { useGetWeatherQuery } from "@/store/weatherApi";
import { useGetMyReferralQuery } from "@/store/referralsApi";

import { useLanguage } from "@/hooks/use-language";
import { useLocation } from "@/hooks/use-location";
import { useTranslation } from "@/hooks/use-translation";
// NOTE: check this path in your project (use-greeting OR use-current-greeting)
import { useCurrentGreeting } from "@/hooks/use-greeting";

import LanguageBottomSheet from "@/components/LanguageBottomSheet";
import { EmptyState } from "@/components/ui/empty-state";
import { RowSkeleton, SkeletonBox } from "@/components/ui/skeleton";
import { DoctorAvatar } from "@/components/doctor-avatar";

import {
  languageGlobeSvg,
  notificationBellSvg,
  homeLocationSvg,
  farmWeatherCardSvg,
  farmerHomeArrowDownSvg,
  farmerHomeReferFriendSvg,
  addTaskFeedingSvg,
  addTaskWaterSupplySvg,
  addTaskHygieneSvg,
  addTaskCleaningSvg,
  addTaskVaccinationSvg,
  addTaskHealthCheckSvg,
  cowShedSvg,
  goatShedSvg,
  poultryShedSvg,
  profileMyTaskSvg,
} from "@/components/icons/svg-icon-sources";

import { localDateKey, formatTime12h } from "@/utils/date";

/* ---------------- Helpers ---------------- */

function todayDateKey(): string {
  return localDateKey();
}

function formatFullDate(locale: string): string {
  return new Date().toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTaskTime(time: string): string {
  return formatTime12h(time);
}

function timeToMinutes(time?: string, fallback = 0): number {
  if (!time) return fallback;

  const match = time.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);

  if (!match) return fallback;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3]?.toUpperCase();

  if (minutes > 59) return fallback;

  if (period) {
    if (hours < 1 || hours > 12) return fallback;
    if (period === "AM") {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
  } else if (hours > 23) {
    return fallback;
  }

  return hours * 60 + minutes;
}

function getTaskIcon(title?: string, detail?: string): string {
  const text = `${title ?? ""} ${detail ?? ""}`.toLowerCase();

  if (text.includes("water")) return addTaskWaterSupplySvg;
  if (text.includes("feed")) return addTaskFeedingSvg;
  if (text.includes("hygiene")) return addTaskHygieneSvg;
  if (text.includes("clean")) return addTaskCleaningSvg;
  if (text.includes("vaccin")) return addTaskVaccinationSvg;
  if (text.includes("health") || text.includes("check")) {
    return addTaskHealthCheckSvg;
  }
  if (text.includes("goat")) return goatShedSvg;
  if (text.includes("poultry") || text.includes("chicken")) {
    return poultryShedSvg;
  }
  if (
    text.includes("cow") ||
    text.includes("shed") ||
    text.includes("animal")
  ) {
    return cowShedSvg;
  }

  return profileMyTaskSvg;
}

function getTaskIconBg(title?: string, detail?: string): string {
  const text = `${title ?? ""} ${detail ?? ""}`.toLowerCase();

  if (text.includes("water")) return "#EAF2FF";
  if (text.includes("feed")) return "#FFF2EB";
  if (text.includes("clean") || text.includes("hygiene")) return "#E8F5E9";
  if (text.includes("vaccin") || text.includes("health")) return "#EDE7F6";

  return "#F3EFEA";
}

function animalImage(breed?: string | null) {
  return breed?.toLowerCase().includes("buffalo")
    ? require("@/assets/images/albino_buffalo.webp")
    : require("@/assets/images/bangladeshi_cow.webp");
}

/* ---------------- Sun arc geometry ----------------
   The SVG path is: M 68 48 Q 160 -8 252 48   (viewBox 320 x 60)
   x is linear in t, y follows the real quadratic curve,
   so the sun sits exactly on the arc.
*/
const ARC_STEPS = 10;
const SUN_Y_OFFSET = 9; // sun wrapper offset so the sun centers on the line

const SUN_INPUT_RANGE = Array.from(
  { length: ARC_STEPS + 1 },
  (_, i) => i / ARC_STEPS,
);

const SUN_LEFT_OUTPUT = SUN_INPUT_RANGE.map((t) => {
  const x = 68 + (252 - 68) * t;
  return `${(x / 320) * 100}%`;
});

const SUN_Y_OUTPUT = SUN_INPUT_RANGE.map((t) => {
  const u = 1 - t;
  const y = u * u * 48 + 2 * u * t * -8 + t * t * 48;
  return y - SUN_Y_OFFSET;
});

/* ---------------- Screen ---------------- */

export default function HomeDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { data: allAnimals, isLoading: isAnimalsLoading } =
    useGetAnimalsQuery();

  const { data: tasks = [], isLoading: isTasksLoading } = useGetTasksQuery(
    todayDateKey(),
    {
      refetchOnFocus: true,
      refetchOnReconnect: true,
    },
  );

  const { location } = useLocation();

  const zila = useMemo(() => {
    return (location ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .pop();
  }, [location]);

  const { data: weather, isLoading: isWeatherLoading } = useGetWeatherQuery(
    zila,
    { skip: !zila },
  );

  const { data: referral } = useGetMyReferralQuery();
  const { data: allBookings = [] } = useGetDoctorBookingsQuery();

  const { language, setLanguage } = useLanguage();
  const { t } = useTranslation();
  const currentGreeting = useCurrentGreeting();

  const [showLangSheet, setShowLangSheet] = useState(false);
  const [toggleTaskMutation] = useToggleTaskMutation();

  const animals = (allAnimals ?? []).slice(0, 3);

  const sunriseTime = weather?.sunriseTime || "5:25 am";
  const sunsetTime = weather?.sunsetTime || "6:53 pm";

  /* Upcoming appointments (refreshes every minute) */
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  const upcomingAppointments = useMemo(() => {
    return allBookings
      .filter((booking) => {
        const start = new Date(booking.startAt).getTime();
        return booking.status !== "CANCELLED" && start >= currentTime;
      })
      .sort(
        (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
      )
      .slice(0, 3);
  }, [allBookings, currentTime]);

  /* Sun animation */
  const [sunProgress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let animation: Animated.CompositeAnimation | undefined;

    const sunriseMinutes = timeToMinutes(sunriseTime, 5 * 60 + 25);
    const sunsetMinutes = timeToMinutes(sunsetTime, 18 * 60 + 53);

    const updateSunPosition = (animate: boolean) => {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const dayDuration = sunsetMinutes - sunriseMinutes;

      let progress = 0;

      if (dayDuration <= 0 || currentMinutes <= sunriseMinutes) {
        progress = 0;
      } else if (currentMinutes >= sunsetMinutes) {
        progress = 1;
      } else {
        progress = (currentMinutes - sunriseMinutes) / dayDuration;
      }

      progress = Math.max(0, Math.min(1, progress));

      animation?.stop();

      if (!animate) {
        sunProgress.setValue(progress);
        return;
      }

      animation = Animated.timing(sunProgress, {
        toValue: progress,
        duration: 60 * 1000,
        easing: Easing.linear,
        useNativeDriver: false, // `left` (%) can't use the native driver
      });

      animation.start();
    };

    updateSunPosition(false);

    const interval = setInterval(() => {
      updateSunPosition(true);
    }, 60 * 1000);

    return () => {
      clearInterval(interval);
      animation?.stop();
    };
  }, [sunProgress, sunriseTime, sunsetTime]);

  const sunLeft = sunProgress.interpolate({
    inputRange: SUN_INPUT_RANGE,
    outputRange: SUN_LEFT_OUTPUT,
  });

  const sunTranslateY = sunProgress.interpolate({
    inputRange: SUN_INPUT_RANGE,
    outputRange: SUN_Y_OUTPUT,
  });

  /* Actions */
  async function shareReferral() {
    if (!referral) {
      Alert.alert(t("home.referral.title"), t("home.referral.perReferral"));
      return;
    }

    try {
      await Share.share({
        message: t("home.referral.shareMsg", {
          code: referral.referralCode,
          link: referral.shareLink,
        }),
      });
    } catch (error) {
      console.log("Error sharing referral:", error);
    }
  }

  async function toggleTask(id: number) {
    try {
      await toggleTaskMutation(String(id)).unwrap();
      Alert.alert(t("home.tasks.markedTitle"), t("home.tasks.markedMsg"));
    } catch {
      Alert.alert(
        t("home.tasks.markFailedTitle"),
        t("home.tasks.markFailedMsg"),
      );
    }
  }

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#BD632F"
        translucent
      />

      <KeyboardAwareScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.headerWrapper}>
          <ImageBackground
            source={require("@/assets/Top BG.webp")}
            style={[styles.header, { paddingTop: insets.top + 16 }]}
            resizeMode="cover"
          >
            <View style={styles.headerTextContainer}>
              <View>
                <Text style={styles.greetingTitle}>{currentGreeting}</Text>

                <TouchableOpacity
                  style={styles.dateSelector}
                  activeOpacity={0.7}
                  onPress={() => router.push("/my-schedule")}
                >
                  <Text
                    style={styles.dateText}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  >
                    {formatFullDate(language === "bn" ? "bn-BD" : "en-US")}
                  </Text>

                  <View style={styles.dateIconWrapper}>
                    <SvgXml
                      width={10}
                      height={6}
                      xml={farmerHomeArrowDownSvg}
                    />
                  </View>
                </TouchableOpacity>
              </View>
              <View style={styles.headerRightControls}>
                <TouchableOpacity
                  style={styles.langBadgeHeader}
                  activeOpacity={0.8}
                  onPress={() => setShowLangSheet(true)}
                >
                  <SvgXml width={20} height={20} xml={languageGlobeSvg} />
                  <Text style={styles.langTextHeader}>
                    {language.toUpperCase()}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.notifBtnHeader}
                  activeOpacity={0.8}
                  onPress={() => router.push("/notifications")}
                >
                  <SvgXml width={20} height={20} xml={notificationBellSvg} />
                </TouchableOpacity>
              </View>
            </View>
          </ImageBackground>
        </View>

        {/* Weather Card */}
        <View style={styles.weatherCard}>
          <View style={styles.weatherCardHeader}>
            <View style={styles.weatherLocationRow}>
              <SvgXml width={20} height={20} xml={homeLocationSvg} />

              <Text style={styles.weatherLocation} numberOfLines={1}>
                {weather?.location
                  ? t("home.weather.title", { place: weather.location })
                  : t("home.weather.titleOnly")}
              </Text>
            </View>

            <SvgXml
              width={90}
              height={76}
              xml={farmWeatherCardSvg}
              style={styles.barnImage}
            />
          </View>

          {isWeatherLoading ? (
            <View style={styles.weatherLoading}>
              <SkeletonBox width={120} height={44} />

              <SkeletonBox
                width="100%"
                height={1}
                style={styles.weatherSkeletonDivider}
              />

              <View style={styles.metricsGrid}>
                {[0, 1, 2, 3].map((item) => (
                  <View key={item} style={styles.metricItem}>
                    <SkeletonBox width={50} height={11} />
                    <SkeletonBox
                      width={36}
                      height={14}
                      style={styles.metricSkeletonValue}
                    />
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <>
              <View style={styles.tempRow}>
                <View style={styles.tempMainContainer}>
                  <Text style={styles.tempPlus}>+</Text>
                  <Text style={styles.tempText}>
                    {weather ? Math.round(weather.temperature) : "35"}
                  </Text>
                  <Text style={styles.tempUnit}>°C</Text>
                </View>

                <View style={styles.hiLowContainer}>
                  <Text style={styles.hiLowText}>
                    {t("home.weather.high")}{" "}
                    <Text style={styles.hiText}>
                      {weather ? Math.round(weather.highTemp) : "35"}°C
                    </Text>
                  </Text>

                  <Text style={styles.lowHighText}>
                    {t("home.weather.low")}{" "}
                    <Text style={styles.lowText}>
                      {weather ? Math.round(weather.lowTemp) : "15"}°C
                    </Text>
                  </Text>
                </View>
              </View>

              <View style={styles.weatherDivider} />

              <View style={styles.metricsGrid}>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>
                    {t("home.weather.humidity")}
                  </Text>
                  <Text style={styles.metricValue}>
                    {weather ? `${weather.humidityPercentage}%` : "40%"}
                  </Text>
                </View>

                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>
                    {t("home.weather.precipitation")}
                  </Text>
                  <Text style={styles.metricValue}>
                    {weather ? `${weather.precipitationMl} ml` : "--"}
                  </Text>
                </View>

                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>
                    {t("home.weather.pressure")}
                  </Text>
                  <Text style={styles.metricValue}>
                    {weather ? `${weather.pressureHpa} hpa` : "--"}
                  </Text>
                </View>

                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>
                    {t("home.weather.wind")}
                  </Text>
                  <Text style={styles.metricValue}>
                    {weather ? `${weather.windMps} m/s` : "--"}
                  </Text>
                </View>
              </View>

              {/* Sunrise / Sunset */}
              <View style={styles.arcContainer}>
                <View style={styles.arcCanvas}>
                  <Svg
                    width="100%"
                    height="60"
                    viewBox="0 0 320 60"
                    preserveAspectRatio="none"
                  >
                    <Path
                      d="M 68 48 Q 160 -8 252 48"
                      fill="none"
                      stroke="#C3B8AA"
                      strokeWidth={2}
                      strokeDasharray="8 8"
                      strokeLinecap="round"
                    />
                  </Svg>

                  <Animated.View
                    style={[
                      styles.sunIconWrapper,
                      {
                        left: sunLeft,
                        transform: [{ translateY: sunTranslateY }],
                      },
                    ]}
                  >
                    <Text style={styles.sunIcon}>☀️</Text>
                  </Animated.View>

                  <View style={styles.sunriseLabel}>
                    <Text style={styles.arcTime}>{sunriseTime}</Text>
                    <Text style={styles.arcTypeSunrise}>
                      {t("home.weather.sunrise")}
                    </Text>
                  </View>

                  <View style={styles.sunsetLabel}>
                    <Text style={styles.arcTime}>{sunsetTime}</Text>
                    <Text style={styles.arcTypeSunset}>
                      {t("home.weather.sunset")}
                    </Text>
                  </View>
                </View>
              </View>
            </>
          )}
        </View>

        {/* My Animals */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {t("home.sections.myAnimals")}
          </Text>

          <TouchableOpacity onPress={() => router.push("/(tabs)/animals")}>
            <Text style={styles.viewAllText}>{t("home.sections.viewAll")}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.listCard}>
          {isAnimalsLoading ? (
            <>
              <RowSkeleton />
              <RowSkeleton />
            </>
          ) : animals.length === 0 ? (
            <EmptyState
              compact
              title={t("home.animals.empty")}
              actionLabel={t("home.animals.addFirst")}
              onAction={() => router.push("/(tabs)/animals")}
            />
          ) : (
            animals.map((item, index) => (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.listItem,
                  index < animals.length - 1 && styles.listItemBorderDashed,
                ]}
                activeOpacity={0.7}
                onPress={() =>
                  router.push({
                    pathname: "/my-animal-detail",
                    params: { id: String(item.id) },
                  })
                }
              >
                <View style={styles.listItemLeft}>
                  <Image
                    source={
                      item.image ? { uri: item.image } : animalImage(item.breed)
                    }
                    style={styles.checkeredIcon}
                    contentFit="cover"
                  />

                  <View style={styles.listItemText}>
                    <Text style={styles.animalName}>{item.name}</Text>
                    <Text style={styles.animalBreed}>{item.breed}</Text>
                  </View>
                </View>

                <Text style={styles.arrowIcon}>→</Text>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* My Appointments */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {t("home.sections.myAppointments")}
          </Text>

          <TouchableOpacity onPress={() => router.push("/my-appointments")}>
            <Text style={styles.viewAllText}>{t("home.sections.viewAll")}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.listCard}>
          {upcomingAppointments.length === 0 ? (
            <EmptyState
              compact
              title={t("home.appointments.empty")}
              actionLabel={t("home.appointments.bookConsult")}
              onAction={() => router.push("/(tabs)/doctors")}
            />
          ) : (
            upcomingAppointments.map((appointment, index) => (
              <TouchableOpacity
                key={appointment.id}
                style={[
                  styles.listItem,
                  index < upcomingAppointments.length - 1 &&
                    styles.listItemBorderDashed,
                ]}
                activeOpacity={0.7}
                onPress={() =>
                  router.push({
                    pathname: "/appointment-details",
                    params: { id: String(appointment.id) },
                  })
                }
              >
                <View style={styles.listItemLeft}>
                  <DoctorAvatar
                    name={
                      appointment.doctorName || t("home.appointments.doctor")
                    }
                    avatar={appointment.doctorAvatar}
                    size={44}
                    radius={22}
                    style={styles.checkeredIcon}
                  />

                  <View style={styles.listItemText}>
                    <Text style={styles.animalName}>
                      {appointment.doctorName || t("home.appointments.doctor")}
                    </Text>

                    <Text style={styles.animalBreed}>
                      {appointment.animalName ||
                        t("home.appointments.consultation")}{" "}
                      ·{" "}
                      {new Date(appointment.startAt).toLocaleDateString(
                        language === "bn" ? "bn-BD" : "en-US",
                        { month: "short", day: "numeric" },
                      )}
                    </Text>
                  </View>
                </View>

                <Text style={styles.arrowIcon}>→</Text>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Today's Tasks */}
        <Text style={styles.taskSectionTitle}>
          {t("home.sections.todaysTask")}
        </Text>

        <View style={styles.listCard}>
          {isTasksLoading ? (
            <>
              <RowSkeleton />
              <RowSkeleton />
            </>
          ) : tasks.length === 0 ? (
            <EmptyState compact title={t("home.tasks.empty")} />
          ) : (
            tasks.map((task, index) => (
              <View key={task.id ?? index} style={styles.taskItem}>
                <View style={styles.taskItemLeft}>
                  <View
                    style={[
                      styles.taskImagePlaceholder,
                      {
                        backgroundColor: getTaskIconBg(task.title, task.detail),
                      },
                    ]}
                  >
                    <SvgXml
                      width={24}
                      height={24}
                      xml={getTaskIcon(task.title, task.detail)}
                    />
                  </View>

                  <View style={styles.taskTextCol}>
                    <Text style={styles.taskTitle} numberOfLines={1}>
                      {task.title}
                    </Text>

                    {!!task.detail && (
                      <Text
                        style={styles.taskDetail}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        {task.detail}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={styles.taskItemRight}>
                  <Text style={styles.taskTime}>
                    {formatTaskTime(task.scheduledTime)}
                  </Text>

                  <TouchableOpacity
                    onPress={() => toggleTask(task.id)}
                    activeOpacity={0.7}
                    style={[
                      styles.checkbox,
                      task.isDone
                        ? styles.checkboxChecked
                        : styles.checkboxUnchecked,
                    ]}
                  >
                    <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}

          <View style={styles.taskDivider} />

          <View style={styles.taskActionsRow}>
            <TouchableOpacity
              style={styles.addTaskBtn}
              activeOpacity={0.85}
              onPress={() => router.push("/add-task")}
            >
              <Text style={styles.addTaskBtnText}>{t("home.tasks.add")}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.viewAllTaskBtn}
              activeOpacity={0.85}
              onPress={() => router.push("/my-task")}
            >
              <Text style={styles.viewAllTaskBtnText}>
                {t("home.tasks.viewAll")}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Referral Banner */}
        <View style={styles.referBanner}>
          <View style={styles.referLeft}>
            <Text style={styles.referTitle}>{t("home.referral.title")}</Text>

            <Text style={styles.referSub}>
              {referral && referral.totalEarned > 0
                ? t("home.referral.earned", {
                    amount: referral.totalEarned,
                    count: referral.referralCount,
                  })
                : t("home.referral.perReferral")}
            </Text>

            <TouchableOpacity
              style={styles.referBtn}
              activeOpacity={0.8}
              onPress={shareReferral}
            >
              <Text style={styles.referBtnText}>
                {t("home.referral.referNow")}
              </Text>
            </TouchableOpacity>
          </View>

          <SvgXml width={80} height={75} xml={farmerHomeReferFriendSvg} />
        </View>
      </KeyboardAwareScrollView>

      <LanguageBottomSheet
        visible={showLangSheet}
        selectedLanguage={language}
        onClose={() => setShowLangSheet(false)}
        onSave={setLanguage}
      />
    </View>
  );
}

/* ---------------- Styles ---------------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9F6",
  },

  // Header
  headerWrapper: {
    backgroundColor: "#BD632F",
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: "hidden",
  },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 100,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerTextContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",

    flex: 1,},
  greetingTitle: {
    fontSize: 24,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  dateSelector: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
  },
  dateText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "400",
    flexShrink: 1,
  },
  dateIconWrapper: {
    marginLeft: 6,
    flexShrink: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  headerRightControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  langBadgeHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    height: 38,
    gap: 6,
  },
  langTextHeader: {
    fontSize: 18,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  notifBtnHeader: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },

  // Weather
  weatherCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    marginHorizontal: 24,
    marginTop: -80,
    padding: 20,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  weatherCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  weatherLocationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flex: 1,
    minWidth: 0,
  },
  weatherLocation: {
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    color: "#C0612B",
  },
  barnImage: {
    width: 90,
    height: 76,
    marginTop: -10,
  },
  weatherLoading: {
    paddingVertical: 8,
  },
  weatherSkeletonDivider: {
    marginTop: 16,
    marginBottom: 12,
  },
  metricSkeletonValue: {
    marginTop: 6,
  },
  tempRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: -16,
    marginBottom: 14,
  },
  tempMainContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  tempPlus: {
    fontSize: 48,
    fontWeight: "400",
    color: "#171717",
    marginRight: 2,
    lineHeight: 52,
  },
  tempText: {
    fontSize: 48,
    fontWeight: "400",
    color: "#171717",
    lineHeight: 56,
  },
  tempUnit: {
    fontSize: 22,
    fontWeight: "400",
    color: "#1A1817",
    marginTop: 4,
    marginLeft: 2,
  },
  hiLowContainer: {
    marginLeft: 16,
    justifyContent: "center",
  },
  hiLowText: {
    fontSize: 14,
    color: "#A84F22",
    fontWeight: "700",
    lineHeight: 18,
  },
  lowHighText: {
    fontSize: 14,
    color: "#6E82A4",
    fontWeight: "700",
    lineHeight: 18,
  },
  hiText: {
    fontSize: 14,
    color: "#3B1A09",
    fontWeight: "700",
  },
  lowText: {
    color: "#4F6381",
    fontSize: 14,
    fontWeight: "700",
  },
  weatherDivider: {
    height: 1,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    borderStyle: "dashed",
    marginVertical: 12,
  },
  metricsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  metricItem: {
    alignItems: "flex-start",
  },
  metricLabel: {
    fontSize: 13,
    color: "#CD8155",
    fontWeight: "500",
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#525252",
  },

  // Sun arc
  arcContainer: {
    marginTop: 0,
    width: "100%",
    height: 78,
    position: "relative",
  },
  arcCanvas: {
    width: "100%",
    height: 78,
    position: "relative",
  },
  sunIconWrapper: {
    position: "absolute",
    top: -10,
    width: 28,
    height: 28,
    marginLeft: -9,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  sunIcon: {
    fontSize: 20,
  },
  sunriseLabel: {
    position: "absolute",
    left: 0,
    top: 42,
    alignItems: "flex-start",
  },
  sunsetLabel: {
    position: "absolute",
    right: 0,
    top: 42,
    alignItems: "flex-end",
  },
  arcTime: {
    fontSize: 13,
    color: "#525252",
    fontWeight: "500",
  },
  arcTypeSunrise: {
    fontSize: 14,
    color: "#C0612B",
    fontWeight: "600",
    marginTop: 2,
  },
  arcTypeSunset: {
    fontSize: 14,
    color: "#6E82A4",
    fontWeight: "600",
    marginTop: 2,
  },

  // Section headings
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: 24,
    marginTop: 24,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#171717",
  },
  viewAllText: {
    fontSize: 14,
    color: "#C0612B",
    fontWeight: "600",
  },

  // List cards
  listCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    marginHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 6,
    borderWidth: 1,
    borderColor: "#EFECE6",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },
  listItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  listItemBorderDashed: {
    borderBottomWidth: 1,
    borderBottomColor: "#E3E5E8",
    borderStyle: "dashed",
  },
  listItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
  },
  listItemText: {
    flex: 1,
    minWidth: 0,
  },
  checkeredIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F3EFE9",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
    overflow: "hidden",
  },
  animalName: {
    fontSize: 12,
    fontWeight: "600",
    color: "#171717",
  },
  animalBreed: {
    fontSize: 12,
    fontWeight: "400",
    color: "#525252",
    marginTop: 2,
  },
  arrowIcon: {
    fontSize: 24,
    fontWeight: "700",
    color: "#D7CEC2",
    marginLeft: 8,
  },

  // Today's tasks
  taskSectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#171717",
    marginTop: 24,
    marginBottom: 16,
    marginLeft: 24,
  },
  taskItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  taskItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
    marginRight: 12,
  },
  taskImagePlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F3EFEA",
    marginRight: 12,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  taskTextCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  taskTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#171717",
    letterSpacing: 0.3,
    marginBottom: 4,
    flexShrink: 1,
  },
  taskDetail: {
    fontSize: 12,
    fontWeight: "400",
    color: "#545963",
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  taskItemRight: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  taskTime: {
    fontSize: 12,
    fontWeight: "600",
    color: "#171717",
    letterSpacing: 0.3,
    marginRight: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  checkboxChecked: {
    backgroundColor: "#4CAF50",
    borderColor: "#4CAF50",
  },
  checkboxUnchecked: {
    backgroundColor: "#F9EFEA",
    borderColor: "#F9EFEA",
  },
  taskDivider: {
    height: 1,
    marginHorizontal: 18,
    marginTop: 8,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E6E1DC",
    borderStyle: "dashed",
  },
  taskActionsRow: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 12,
  },
  addTaskBtn: {
    flex: 1,
    backgroundColor: "#B85D27",
    height: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  addTaskBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  viewAllTaskBtn: {
    flex: 1,
    backgroundColor: "#F2F4F7",
    height: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  viewAllTaskBtnText: {
    color: "#111111",
    fontSize: 16,
    fontWeight: "500",
  },

  // Referral
  referBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    padding: 20,
    marginHorizontal: 24,
    marginTop: 24,
    justifyContent: "space-between",
  },
  referLeft: {
    flex: 1,
    minWidth: 0,
  },
  referTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1817",
    marginBottom: 4,
  },
  referSub: {
    fontSize: 12,
    color: "#7C7672",
    marginBottom: 12,
  },
  referBtn: {
    backgroundColor: "#FFF0EA",
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 8,
    alignSelf: "flex-start",
  },
  referBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#BD632F",
  },
});
