import React, { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";

import { localDateKey } from "@/utils/date";
import {
  DURATION_OPTIONS,
  type TimeOfDay,
  dateFromDateKey,
} from "@/utils/time";
import { useTranslation } from "@/hooks/use-translation";

// Wheel configuration
const WHEEL_ITEM_HEIGHT = 36;
const WHEEL_WIDTH = 148;
const LOOP_CYCLES = 5;
const CENTER_CYCLE = Math.floor(LOOP_CYCLES / 2);

const HOUR_VALUES = Array.from({ length: 12 }, (_, i) => String(i + 1));

const MINUTE_VALUES = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);

const PERIOD_VALUES = ["AM", "PM"];

const DURATION_NAME_KEYS: Record<number, string> = {
  30: "durations.thirtyMin",
  60: "durations.oneHour",
  120: "durations.twoHours",
  180: "durations.threeHour",
};

//inner wheel column for hours, minutes and am/pm
function WheelColumn({
  values,
  selectedIndex,
  onSelect,
}: {
  values: string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const initializedRef = useRef(false);
  const momentumRef = useRef(false);

  const endDragTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalItems = values.length * LOOP_CYCLES;

  const normalizeIndex = (index: number) =>
    ((index % values.length) + values.length) % values.length;

  const getMiddleIndex = (index: number) =>
    CENTER_CYCLE * values.length + normalizeIndex(index);

  const scrollToMiddle = (index: number) => {
    scrollRef.current?.scrollTo({
      y: getMiddleIndex(index) * WHEEL_ITEM_HEIGHT,
      animated: false,
    });
  };

  const handleScrollEnd = (offsetY: number) => {
    const physicalIndex = Math.round(offsetY / WHEEL_ITEM_HEIGHT);

    const logicalIndex = normalizeIndex(physicalIndex);

    // Recenter the wheel without changing its selected value.
    scrollToMiddle(logicalIndex);

    onSelect(logicalIndex);
  };

  // Keep wheel synchronized with external time changes.
  useEffect(() => {
    if (!initializedRef.current) return;

    scrollToMiddle(selectedIndex);
  }, [selectedIndex]);

  // Clean up pending timers.
  useEffect(() => {
    return () => {
      if (endDragTimer.current) {
        clearTimeout(endDragTimer.current);
      }
    };
  }, []);

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.wheelColumn}
      contentContainerStyle={styles.wheelColumnContent}
      showsVerticalScrollIndicator={false}
      snapToInterval={WHEEL_ITEM_HEIGHT}
      snapToAlignment="start"
      decelerationRate="fast"
      nestedScrollEnabled={true}
      scrollEnabled={true}
      bounces={false}
      overScrollMode="never"
      scrollEventThrottle={16}
      onContentSizeChange={() => {
        if (initializedRef.current) return;

        initializedRef.current = true;

        requestAnimationFrame(() => {
          scrollToMiddle(selectedIndex);
        });
      }}
      onScrollBeginDrag={() => {
        if (endDragTimer.current) {
          clearTimeout(endDragTimer.current);
        }
      }}
      onScrollEndDrag={(event) => {
        const offsetY = event.nativeEvent.contentOffset.y;

        if (endDragTimer.current) {
          clearTimeout(endDragTimer.current);
        }

        endDragTimer.current = setTimeout(() => {
          if (!momentumRef.current) {
            handleScrollEnd(offsetY);
          }
        }, 250);
      }}
      onMomentumScrollBegin={() => {
        momentumRef.current = true;

        if (endDragTimer.current) {
          clearTimeout(endDragTimer.current);
        }
      }}
      onMomentumScrollEnd={(event) => {
        momentumRef.current = false;

        if (endDragTimer.current) {
          clearTimeout(endDragTimer.current);
        }

        handleScrollEnd(event.nativeEvent.contentOffset.y);
      }}
    >
      {Array.from({ length: totalItems }, (_, index) => {
        const logicalIndex = index % values.length;
        const value = values[logicalIndex];

        const isSelected = logicalIndex === selectedIndex;

        return (
          <View key={index} style={styles.wheelItem}>
            <Text
              numberOfLines={1}
              style={[
                styles.wheelItemText,
                isSelected && styles.wheelItemTextActive,
              ]}
            >
              {value}
            </Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

export function SetTimePanel({
  i18nPrefix,
  dateKey,
  onDateChange,
  time,
  onTimeChange,
  durationMins,
  onDurationChange,
}: {
  i18nPrefix: "editTask" | "addTask";
  dateKey: string;
  onDateChange: (key: string) => void;
  time: TimeOfDay;
  onTimeChange: (time: TimeOfDay) => void;
  durationMins: number;
  onDurationChange: (mins: number) => void;
}) {
  const { t } = useTranslation();

  const [showDatePicker, setShowDatePicker] = useState(false);

  const todayKey = localDateKey();

  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);

  const tomorrowKey = localDateKey(tomorrowDate);

  const isToday = dateKey === todayKey;
  const isTomorrow = dateKey === tomorrowKey;

  function handleDateChange(event: DateTimePickerEvent, date?: Date) {
    if (Platform.OS !== "ios") {
      setShowDatePicker(false);
    }

    if (event.type === "dismissed" || !date) return;

    onDateChange(localDateKey(date));

    if (Platform.OS === "ios") {
      setShowDatePicker(false);
    }
  }

  return (
    <>
      <Text style={styles.sectionHeading}>{t(`${i18nPrefix}.setTime`)}</Text>

      <View style={styles.timePanel}>
        <Text style={styles.timePanelLabel}>{t(`${i18nPrefix}.whenToDo`)}</Text>

        {/* Date Selection */}
        <View style={styles.dateRow}>
          <TouchableOpacity
            style={[styles.datePill, isToday && styles.datePillSelected]}
            onPress={() => onDateChange(todayKey)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.datePillText,
                isToday && styles.datePillTextSelected,
              ]}
            >
              {t(`${i18nPrefix}.today`)}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.datePill, isTomorrow && styles.datePillSelected]}
            onPress={() => onDateChange(tomorrowKey)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.datePillText,
                isTomorrow && styles.datePillTextSelected,
              ]}
            >
              {t(`${i18nPrefix}.tomorrow`)}
            </Text>
          </TouchableOpacity>

          <View style={styles.dateRowSpacer} />

          <TouchableOpacity
            style={styles.calendarBtn}
            onPress={() => setShowDatePicker(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="calendar-outline" size={18} color="#7C7672" />
          </TouchableOpacity>
        </View>

        {/* Duration Selection */}
        <View style={styles.durationRow}>
          {DURATION_OPTIONS.map((mins) => {
            const isSel = durationMins === mins;

            return (
              <TouchableOpacity
                key={mins}
                style={[
                  styles.durationPill,
                  isSel && styles.durationPillSelected,
                ]}
                onPress={() => onDurationChange(mins)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.durationPillText,
                    isSel && styles.durationPillTextSelected,
                  ]}
                >
                  {t(`${i18nPrefix}.${DURATION_NAME_KEYS[mins]}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* infinite time wheel */}
      <View style={styles.timeWheelContainer}>
        <View style={styles.wheelWrapper}>
          <View style={styles.wheelHighlight} pointerEvents="none" />

          <View style={styles.wheelRow}>
            {/* Hour */}
            <WheelColumn
              values={HOUR_VALUES}
              selectedIndex={HOUR_VALUES.indexOf(String(time.hour))}
              onSelect={(index) =>
                onTimeChange({
                  ...time,
                  hour: index + 1,
                })
              }
            />

            {/* Minute */}
            <WheelColumn
              values={MINUTE_VALUES}
              selectedIndex={time.minute}
              onSelect={(index) =>
                onTimeChange({
                  ...time,
                  minute: index,
                })
              }
            />

            {/* AM / PM */}
            <WheelColumn
              values={PERIOD_VALUES}
              selectedIndex={PERIOD_VALUES.indexOf(time.period)}
              onSelect={(index) =>
                onTimeChange({
                  ...time,
                  period: PERIOD_VALUES[index] as "AM" | "PM",
                })
              }
            />
          </View>
        </View>
      </View>

      {/* Date Picker */}
      {showDatePicker && (
        <DateTimePicker
          value={dateFromDateKey(dateKey)}
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={handleDateChange}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeading: {
    fontSize: 16,
    fontWeight: "600",
    color: "#171717",
    marginBottom: 14,
    marginTop: 6,
  },

  timePanel: {
    borderWidth: 1,
    borderColor: "#E6E1DC",
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    padding: 14,
    marginBottom: 10,
  },

  timePanelLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1817",
    marginBottom: 12,
  },

  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },

  dateRowSpacer: {
    flex: 1,
  },

  datePill: {
    paddingHorizontal: 25,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: .5 ,
    borderColor: "#F3EFEA",
    backgroundColor: "#FFFFFF",
  },

  datePillSelected: {
    borderColor: "#C0612B",
    backgroundColor: "#F9EFEA",
    color: "#171717",
    fontWeight: "600",
    borderWidth: .5,
  },

  datePillText: {
    fontSize: 12,
    fontWeight: "400",
    color: "#7C7672",
    letterSpacing: .5,
  },

  datePillTextSelected: {
    color: "#171717",
    fontWeight: "600",
    letterSpacing: .5,
  },

  calendarBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F4F8",
    justifyContent: "center",
    alignItems: "center",
  },

  durationRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },

  durationPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: .5,
    borderColor: "#F3EFEA",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },

  durationPillSelected: {
    borderColor: "#C0612B",
    backgroundColor: "#F9EFEA",
    borderWidth: .5,
  },

  durationPillText: {
    fontSize: 12,
    fontWeight: "400",
    color: "#7C7672",
  },

  durationPillTextSelected: {
    color: "#BD632F",
    fontWeight: "600",
  },
  timeWheelContainer: {
    width: "100%",
    height: 132,
    borderWidth: 0.5,
    borderColor: "#F1F4F8",
    backgroundColor: "#F8F9FB",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  wheelWrapper: {
    width: WHEEL_WIDTH,
    height: WHEEL_ITEM_HEIGHT * 3,
    alignSelf: "center",
    position: "relative",
    overflow: "hidden",
  },

  // Selected inner box: 148 x 36
  wheelHighlight: {
    position: "absolute",
    top: WHEEL_ITEM_HEIGHT,
    left: 0,
    width: WHEEL_WIDTH,
    height: WHEEL_ITEM_HEIGHT,
    borderRadius: 8,
    backgroundColor: "#F9EFEA",
    zIndex: 0,
  },

  wheelRow: {
    width: WHEEL_WIDTH,
    height: WHEEL_ITEM_HEIGHT * 3,
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "center",
    zIndex: 1,
  },

  // All three columns share the 148px width.
  wheelColumn: {
    flex: 1,
    height: WHEEL_ITEM_HEIGHT * 3,
  },

  wheelColumnContent: {
    paddingVertical: WHEEL_ITEM_HEIGHT,
  },

  wheelItem: {
    height: WHEEL_ITEM_HEIGHT,
    justifyContent: "center",
    alignItems: "center",
  },

  wheelItemText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#737373",
    opacity: 0.6,
    textAlign: "center",
  },

  wheelItemTextActive: {
    color: "#C0612B",
    opacity: 1,
    fontWeight: "600",
  },
});