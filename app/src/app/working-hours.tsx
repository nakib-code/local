import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRequireDoctor } from '@/hooks/use-require-doctor';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SvgXml } from 'react-native-svg';
import { backButtonSvg, bgPatternSvg } from '@/components/icons/svg-icon-sources';
import {
  useGetMyDoctorProfileQuery,
  useGetAvailabilityQuery,
  useSetAvailabilityMutation,
} from '@/store/doctorPortalApi';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store/store';

const DAY_ORDER_KEYS = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const DAY_OF_WEEK: Record<string, number> = {
  saturday: 6,
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
};
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const WHEEL_ITEM_HEIGHT = 36;
const WHEEL_BOX_HEIGHT = 80;
const WHEEL_PADDING = (WHEEL_BOX_HEIGHT - WHEEL_ITEM_HEIGHT) / 2;

interface DaySchedule {
  day: string;
  dayOfWeek: number;
  enabled: boolean;
  startTime: string;
  endTime: string;
  availabilityId?: number;
}

function formatTime12h(time24: string): string {
  const [h, m] = time24.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
}

function time12to24(time12: string): string {
  const match = time12.match(/(\d{2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return '09:00';
  let [, h, m, ampm] = match;
  let hour = parseInt(h, 10);
  if (ampm.toUpperCase() === 'PM' && hour !== 12) hour += 12;
  if (ampm.toUpperCase() === 'AM' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${m}`;
}

function buildEmptySchedule(): DaySchedule[] {
  return DAY_ORDER_KEYS.map((day) => ({
    day,
    dayOfWeek: DAY_OF_WEEK[day],
    enabled: false,
    startTime: '09:00 AM',
    endTime: '05:00 PM',
  }));
}

function WheelColumn({
  values,
  index,
  onChange,
}: {
  values: string[];
  index: number;
  onChange: (i: number) => void;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const initialized = useRef(false);

  const settle = useCallback(
    (offsetY: number) => {
      let i = Math.round(offsetY / WHEEL_ITEM_HEIGHT);
      if (i < 0) i = 0;
      if (i > values.length - 1) i = values.length - 1;
      if (i !== index) onChange(i);
    },
    [index, values.length, onChange],
  );

  const handleContentSizeChange = useCallback(() => {
    if (initialized.current) return;
    initialized.current = true;
    scrollRef.current?.scrollTo({ y: index * WHEEL_ITEM_HEIGHT, animated: false });
  }, [index]);

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.wheelColumn}
      contentContainerStyle={styles.wheelColumnContent}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
      snapToInterval={WHEEL_ITEM_HEIGHT}
      decelerationRate="fast"
      onContentSizeChange={handleContentSizeChange}
      onScrollEndDrag={(e) => settle(e.nativeEvent.contentOffset.y)}
      onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
    >
      {values.map((value, i) => (
        <View key={value} style={styles.wheelItem}>
          <Text style={[styles.wheelText, i === index && styles.wheelTextActive]}>{value}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

export default function WorkingHoursScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const isDoctor = useRequireDoctor();
  const user = useSelector((state: RootState) => state.auth.user);

  const { data: profile } = useGetMyDoctorProfileQuery(undefined, { skip: !isDoctor });
  const doctorId = profile?.id;
  const { data: availability, isLoading: loadingAvailability } = useGetAvailabilityQuery(doctorId!, { skip: !doctorId || !isDoctor });
  const [setAvailability, { isLoading: saving }] = useSetAvailabilityMutation();

  const [schedule, setSchedule] = useState<DaySchedule[]>(buildEmptySchedule());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const lastDoctorIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!user || lastDoctorIdRef.current !== doctorId) {
      lastDoctorIdRef.current = doctorId ?? null;
      setSchedule(buildEmptySchedule());
      setHasChanges(false);
    }
  }, [user, doctorId]);

  useEffect(() => {
    if (availability !== undefined && doctorId) {
      const mapped: DaySchedule[] = DAY_ORDER_KEYS.map((day) => {
        const idx = DAY_OF_WEEK[day];
        const entry = availability.find((a) => a.dayOfWeek === idx);
        if (entry) {
          return {
            day,
            dayOfWeek: idx,
            enabled: entry.isActive,
            startTime: formatTime12h(entry.startTime),
            endTime: formatTime12h(entry.endTime),
            availabilityId: entry.id,
          };
        }
        return { day, dayOfWeek: idx, enabled: false, startTime: '09:00 AM', endTime: '05:00 PM' };
      });
      setSchedule(mapped); // eslint-disable-line react-hooks/set-state-in-effect
    }
  }, [availability, doctorId]);

  if (!isDoctor) return null;

  const toggleDay = (index: number) => {
    setSchedule((prev) =>
      prev.map((item, i) => (i === index ? { ...item, enabled: !item.enabled } : item))
    );
    setHasChanges(true);
  };

  // Tapping the day name / time range (anywhere except the switch on the
  // right) opens that day's time-setting page.
  const handleDayPress = (day: string) => {
    setSelectedDay(day);
  };

  const toggleAmPm = (dayIndex: number, field: 'startTime' | 'endTime', ampm: 'AM' | 'PM') => {
    const current12 = schedule[dayIndex][field];
    const timePart = current12.split(' ')[0];
    const currentAmPm = current12.includes('AM') ? 'AM' : 'PM';
    if (currentAmPm === ampm) return;
    const newTime12 = `${timePart} ${ampm}`;
    setSchedule((prev) =>
      prev.map((item, i) => (i === dayIndex ? { ...item, [field]: newTime12 } : item))
    );
    setHasChanges(true);
  };

  const handleSaveAll = async (override?: DaySchedule[]): Promise<boolean> => {
    const source = override ?? schedule;
    if (!doctorId) return false;
    // Same-day windows must be chronological — reject end <= start before
    // hitting the API (backend re-validates).
    const invalidDay = source.find(
      (s) => s.enabled && time12to24(s.endTime) <= time12to24(s.startTime),
    );
    if (invalidDay) {
      Alert.alert(
        t('workingHours.alerts.invalidRangeTitle'),
        t('workingHours.alerts.invalidRange', {
          day: t(`workingHours.days.${invalidDay.day}`),
        }),
      );
      return false;
    }
    const entries = source
      .filter((s) => s.enabled)
      .map((s) => ({
        dayOfWeek: s.dayOfWeek,
        startTime: time12to24(s.startTime),
        endTime: time12to24(s.endTime),
      }));
    try {
      await setAvailability({ doctorId, entries }).unwrap();
      setHasChanges(false);
      Alert.alert(t('workingHours.alerts.savedTitle'), t('workingHours.alerts.savedMsg'));
      return true;
    } catch {
      Alert.alert(t('workingHours.alerts.errorTitle'), t('workingHours.alerts.saveFailedMsg'));
      return false;
    }
  };

  const updateDayTime = (
    dayIndex: number,
    field: 'startTime' | 'endTime',
    hour12?: number,
    minute?: number,
  ) => {
    setSchedule((prev) =>
      prev.map((item, i) => {
        if (i !== dayIndex) return item;
        const raw = item[field];
        const apm = raw.includes('AM') ? 'AM' : 'PM';
        const currentHour12 = parseInt(raw.split(':')[0], 10);
        const currentMinute = parseInt(raw.split(':')[1], 10);
        const h = hour12 ?? currentHour12;
        const m = minute ?? currentMinute;
        return { ...item, [field]: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${apm}` };
      }),
    );
    setHasChanges(true);
  };

  const handleSaveDay = async () => {
    const dayIndex = schedule.findIndex((d) => d.day === selectedDay);
    if (dayIndex < 0) return;
    // Saving from the per-day picker means the doctor just set his own
    // availability window for that day — treat it as enabled. Send the whole
    // schedule so days edited earlier aren't dropped by the replace-style API.
    const updated = schedule.map((d, i) => (i === dayIndex ? { ...d, enabled: true } : d));
    setSchedule(updated);
    const ok = await handleSaveAll(updated);
    if (ok) setSelectedDay(null);
  };

  if (selectedDay) {
    const dayIndex = schedule.findIndex((d) => d.day === selectedDay);
    const dayData = schedule[dayIndex];
    const hourToIndex = (v: string) => Math.max(0, parseInt(v.split(':')[0], 10) - 1);
    const minuteToIndex = (v: string) => Math.max(0, parseInt(v.split(':')[1], 10));
    const startIsAM = dayData.startTime.includes('AM');
    const endIsAM = dayData.endTime.includes('AM');

    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.bgPattern} pointerEvents="none">
          <SvgXml width="100%" height="100%" xml={bgPatternSvg} />
        </View>

        <View style={styles.editorHeader}>
          <TouchableOpacity
            onPress={() => setSelectedDay(null)}
            style={styles.backBtn}
            activeOpacity={0.7}
          >
            <SvgXml width={20} height={20} xml={backButtonSvg} />
          </TouchableOpacity>
          <Text style={styles.editorTitle} numberOfLines={1}>
            {t(`workingHours.days.${selectedDay}`)}
          </Text>
        </View>

        <View style={styles.editorContent}>
          <Text style={styles.timeLabel}>{t('workingHours.start')}</Text>
          <View style={styles.timeRow}>
            <View style={styles.timeBox}>
              <WheelColumn
                values={HOURS}
                index={hourToIndex(dayData.startTime)}
                onChange={(i) => updateDayTime(dayIndex, 'startTime', i + 1)}
              />
              <Text style={styles.wheelColon}>:</Text>
              <WheelColumn
                values={MINUTES}
                index={minuteToIndex(dayData.startTime)}
                onChange={(i) => updateDayTime(dayIndex, 'startTime', undefined, i)}
              />
            </View>
            <View style={styles.ampmRow}>
              <TouchableOpacity
                style={[styles.ampmBtn, startIsAM && styles.ampmBtnActive]}
                activeOpacity={0.8}
                onPress={() => toggleAmPm(dayIndex, 'startTime', 'AM')}
              >
                <Text style={[styles.ampmText, startIsAM && styles.ampmTextActive]}>am</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.ampmBtn, !startIsAM && styles.ampmBtnActive]}
                activeOpacity={0.8}
                onPress={() => toggleAmPm(dayIndex, 'startTime', 'PM')}
              >
                <Text style={[styles.ampmText, !startIsAM && styles.ampmTextActive]}>pm</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={[styles.timeLabel, styles.timeLabelSpacing]}>{t('workingHours.end')}</Text>
          <View style={styles.timeRow}>
            <View style={styles.timeBox}>
              <WheelColumn
                values={HOURS}
                index={hourToIndex(dayData.endTime)}
                onChange={(i) => updateDayTime(dayIndex, 'endTime', i + 1)}
              />
              <Text style={styles.wheelColon}>:</Text>
              <WheelColumn
                values={MINUTES}
                index={minuteToIndex(dayData.endTime)}
                onChange={(i) => updateDayTime(dayIndex, 'endTime', undefined, i)}
              />
            </View>
            <View style={styles.ampmRow}>
              <TouchableOpacity
                style={[styles.ampmBtn, endIsAM && styles.ampmBtnActive]}
                activeOpacity={0.8}
                onPress={() => toggleAmPm(dayIndex, 'endTime', 'AM')}
              >
                <Text style={[styles.ampmText, endIsAM && styles.ampmTextActive]}>am</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.ampmBtn, !endIsAM && styles.ampmBtnActive]}
                activeOpacity={0.8}
                onPress={() => toggleAmPm(dayIndex, 'endTime', 'PM')}
              >
                <Text style={[styles.ampmText, !endIsAM && styles.ampmTextActive]}>pm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
            onPress={handleSaveDay}
            activeOpacity={0.85}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveBtnText}>{t('workingHours.save')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (loadingAvailability) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
            <SvgXml width={20} height={20} xml={backButtonSvg} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('workingHours.title')}</Text>
          <View style={{ width: 44 }} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#BD632F" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <SvgXml width={20} height={20} xml={backButtonSvg} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('workingHours.title')}</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.listContent}>
        {schedule.map((item, index) => (
          <View key={item.day} style={styles.dayRow}>
            <TouchableOpacity
              style={styles.dayPressable}
              onPress={() => handleDayPress(item.day)}
              activeOpacity={0.6}
            >
              <Text style={styles.dayLabel}>{t(`workingHours.days.${item.day}`)}</Text>
              <Text style={styles.timeRange}>{`${item.startTime} - ${item.endTime}`}</Text>
            </TouchableOpacity>
            <Switch
              value={item.enabled}
              onValueChange={() => toggleDay(index)}
              trackColor={{ true: '#BD632F', false: '#E6E1DC' }}
              thumbColor="#FFFFFF"
            />
          </View>
        ))}
      </ScrollView>

      <View style={styles.bottomBarSolid}>
        <TouchableOpacity
          style={[styles.saveBtn, (!hasChanges || saving) && styles.saveBtnDisabled]}
          onPress={() => handleSaveAll()}
          activeOpacity={0.85}
          disabled={!hasChanges || saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>{t('workingHours.save')}</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAF9F6" },
  bgPattern: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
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
  headerTitle: { fontSize: 20, fontWeight: "700", color: "#1A1817" },
  editorHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
    position: "relative",
    zIndex: 1,
  },
  editorTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 20,
    fontWeight: "800",
    color: "#1A1817",
  },
  listContent: { paddingHorizontal: 20, paddingBottom: 100 },
  dayRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: "#E6E1DC",
  },
  dayPressable: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 14,
  },
  dayLabel: { flex: 1, fontSize: 15, fontWeight: "600", color: "#1A1817" },
  timeRange: { fontSize: 13, fontWeight: "500", color: "#7C7672" },
  // --- Per-day editor (Figma: Working hours - <Day>) ---
  editorContent: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    position: "relative",
    zIndex: 1,
  },
  timeLabel: {
    fontSize: 16,
    fontWeight: "400",
    color: "#171717",
    marginBottom: 12,
  },
  timeLabelSpacing: { marginTop: 26 },
  timeRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  timeBox: {
    flex: 1,
    height: WHEEL_BOX_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8E1D8",
    overflow: "hidden",
  },
  wheelColumn: { height: WHEEL_BOX_HEIGHT, width: 52 },
  wheelColumnContent: { paddingVertical: WHEEL_PADDING },
  wheelItem: {
    height: WHEEL_ITEM_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  wheelText: { fontSize: 15, fontWeight: "600", color: "#B4AEA8" },
  wheelTextActive: { fontSize: 24, fontWeight: "600", color: "#C0612B" },
  wheelColon: { fontSize: 18, fontWeight: "800", color: "#BD632F" },
  ampmRow: { flexDirection: "row", gap: 8 },
  ampmBtn: {
    width: 54,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  ampmBtnActive: { backgroundColor: "#BD632F", borderColor: "#BD632F" },
  ampmText: { fontSize: 15, fontWeight: "700", color: "#7C7672" },
  ampmTextActive: { color: "#FFFFFF" },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 30,
    zIndex: 2,
  },
  bottomBarSolid: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FAF9F6",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 30,
  },
  saveBtn: {
    backgroundColor: "#BD632F",
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#BD632F",
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  saveBtnDisabled: { backgroundColor: "#E6E1DC", elevation: 0 },
  saveBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
});
