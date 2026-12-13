import React, { useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SvgXml } from "react-native-svg";
import { useUpdateTaskMutation } from "@/store/tasksApi";
import { apiErrorMessage } from "@/utils/api-error";
import {
  backButtonSvg,
  cowShedSvg,
  goatShedSvg,
  poultryShedSvg,
  addTaskFeedingSvg,
  addTaskWaterSupplySvg,
  addTaskHygieneSvg,
  addTaskCleaningSvg,
  addTaskVaccinationSvg,
  addTaskHealthCheckSvg,
  addTaskMicrophoneSvg,
} from "@/components/icons/svg-icon-sources";
import { SetTimePanel } from "@/components/ui/set-time-panel";
import {
  type TimeOfDay,
  parseTime12,
  toMinutes24,
  fromMinutes24,
  formatTime,
  dateKeyFromIso,
  dateFromDateKey,
  snapDuration,
} from "@/utils/time";
import { useTranslation } from "@/hooks/use-translation";

const SHEDS = [
  {
    id: "cow",
    name: "Cow Shed",
    nameKey: "editTask.sheds.cow",
    icon: cowShedSvg,
  },
  {
    id: "goat",
    name: "Goat Shed",
    nameKey: "editTask.sheds.goat",
    icon: goatShedSvg,
  },
  {
    id: "poultry",
    name: "Poultry Shed",
    nameKey: "editTask.sheds.poultry",
    icon: poultryShedSvg,
  },
];

const TASK_TYPES = [
  {
    id: "feeding",
    name: "Feeding",
    nameKey: "editTask.types.feeding",
    icon: addTaskFeedingSvg,
  },
  {
    id: "water",
    name: "Water Supply",
    nameKey: "editTask.types.water",
    icon: addTaskWaterSupplySvg,
  },
  {
    id: "hygiene",
    name: "Hygiene",
    nameKey: "editTask.types.hygiene",
    icon: addTaskHygieneSvg,
  },
  {
    id: "cleaning",
    name: "Cleaning",
    nameKey: "editTask.types.cleaning",
    icon: addTaskCleaningSvg,
  },
  {
    id: "vaccination",
    name: "Vaccination",
    nameKey: "editTask.types.vaccination",
    icon: addTaskVaccinationSvg,
  },
  {
    id: "health",
    name: "Health Check",
    nameKey: "editTask.types.health",
    icon: addTaskHealthCheckSvg,
  },
];

function parseExistingTask(title?: string, detail?: string) {
  let shedId = "cow";
  let typeId = "hygiene";
  let customName = title || "";
  let repeat: "none" | "daily" | "weekly" = "none";
  let instruction = "";
  let start = "07:00 PM";
  let end = "08:00 PM";

  if (detail) {
    const farmMatch = detail.match(/^(.+?)\s*•/);

    if (farmMatch) {
      const farmName = farmMatch[1].trim();
      const found = SHEDS.find((s) => s.name === farmName);
      if (found) shedId = found.id;
    }

    const timeMatch = detail.match(
      /•\s*(\d{1,2}:\d{2}\s*(?:AM|PM))\s*-\s*(\d{1,2}:\d{2}\s*(?:AM|PM))/i,
    );

    if (timeMatch) {
      start = timeMatch[1].trim();
      end = timeMatch[2].trim();
    }

    const repeatMatch = detail.match(/Repeat:\s*(Daily|Weekly)/i);

    if (repeatMatch) {
      repeat = repeatMatch[1].toLowerCase() as "daily" | "weekly";
    }

    const instrMatch = detail.match(/Instruction:\s*(.+)$/i);

    if (instrMatch) {
      instruction = instrMatch[1].trim();
    }
  }

  if (title) {
    const typeMatch = TASK_TYPES.find((t) => title.startsWith(t.name));

    if (typeMatch && title.includes(" - ")) {
      typeId = typeMatch.id;
      customName = "";
    }
  }

  return { shedId, typeId, customName, repeat, instruction, start, end };
}

export default function EditTaskScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const params = useLocalSearchParams<{
    id?: string;
    title?: string;
    detail?: string;
    scheduledTime?: string;
  }>();

  const [updateTask, { isLoading: isSubmitting }] =
    useUpdateTaskMutation();

  const parsed = parseExistingTask(params.title, params.detail);
  const initialStart = parseTime12(parsed.start);
  const initialEnd = parseTime12(parsed.end);

  const [selectedShed, setSelectedShed] = useState(parsed.shedId);
  const [selectedType, setSelectedType] = useState(parsed.typeId);
  const [customTask, setCustomTask] = useState(parsed.customName);
  const [repeat, setRepeat] = useState<"none" | "daily" | "weekly">(
    parsed.repeat,
  );
  const [instruction, setInstruction] = useState(parsed.instruction);
  const [start, setStart] = useState<TimeOfDay>(initialStart);
  const [durationMins, setDurationMins] = useState(() =>
    snapDuration(initialStart, initialEnd),
  );
  const [selectedDate, setSelectedDate] = useState(() =>
    dateKeyFromIso(params.scheduledTime),
  );
  const [dateTouched, setDateTouched] = useState(false);
  const [timeTouched, setTimeTouched] = useState(false);

  const startMinutes = toMinutes24(start);
  const endTime = fromMinutes24(startMinutes + durationMins);

  async function handleUpdate() {
    if (!params.id) {
      Alert.alert(
        t("editTask.alerts.updateFailed"),
        t("editTask.alerts.missingId"),
      );
      return;
    }

    const taskId = Number(params.id);

    if (!Number.isFinite(taskId) || taskId <= 0) {
      Alert.alert(
        t("editTask.alerts.updateFailed"),
        t("editTask.alerts.invalidId"),
      );
      return;
    }

    const typeObj = TASK_TYPES.find((type) => type.id === selectedType);
    const shedObj = SHEDS.find((shed) => shed.id === selectedShed);

    const title =
      customTask.trim() ||
      `${typeObj?.name || "Task"} - ${shedObj?.name || "Farm"}`;

    const timeText = `${formatTime(start)} - ${formatTime(endTime)}`;
    const detailParts = [`${shedObj?.name || "Farm"} • ${timeText}`];

    if (repeat !== "none") {
      detailParts.push(
        `Repeat: ${repeat.charAt(0).toUpperCase() + repeat.slice(1)}`,
      );
    }

    if (instruction.trim()) {
      detailParts.push(`Instruction: ${instruction.trim()}`);
    }

    let scheduledTime = params.scheduledTime || new Date().toISOString();

    if (dateTouched || timeTouched) {
      const scheduledDate = dateFromDateKey(selectedDate);
      scheduledDate.setHours(
        Math.floor(startMinutes / 60),
        start.minute,
        0,
        0,
      );
      scheduledTime = scheduledDate.toISOString();
    }

    try {
      await updateTask({
        id: taskId,
        title,
        detail: detailParts.join(" | "),
        scheduledTime,
      }).unwrap();

      router.back();
    } catch (err) {
      console.log("Error updating task:", err);

      Alert.alert(
        t("editTask.alerts.updateFailed"),
        apiErrorMessage(err, t("editTask.alerts.tryAgain")),
      );
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.headerSquareBtn}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <SvgXml width={20} height={20} xml={backButtonSvg} />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>
            {t("editTask.header")}
          </Text>
        </View>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Card Form */}
        <View style={styles.formCard}>
          {/* Select Farm */}
          <Text style={styles.sectionHeading}>
            {t("editTask.selectFarm")}
          </Text>

          <View style={styles.shedsList}>
            {SHEDS.map((s) => {
              const isSel = s.id === selectedShed;

              return (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.shedRow, isSel && styles.shedRowSelected]}
                  onPress={() => setSelectedShed(s.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.shedRowLeft}>
                    <View style={styles.shedIconCircle}>
                      <SvgXml width={24} height={24} xml={s.icon} />
                    </View>

                    <Text
                      style={[
                        styles.shedName,
                        isSel && styles.shedNameSelected,
                      ]}
                    >
                      {t(s.nameKey)}
                    </Text>
                  </View>

                  <Ionicons
                    name={isSel ? "radio-button-on" : "radio-button-off"}
                    size={22}
                    color={isSel ? "#BD632F" : "#7C7672"}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Select Task Type */}
          <Text style={styles.sectionHeading}>
            {t("editTask.selectType")}
          </Text>

          <View style={styles.typesGrid}>
            {TASK_TYPES.map((type) => {
              const isSel = type.id === selectedType;

              return (
                <TouchableOpacity
                  key={type.id}
                  style={[styles.typeCard, isSel && styles.typeCardSelected]}
                  onPress={() => setSelectedType(type.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.typeRadioPos}>
                    <Ionicons
                      name={isSel ? "radio-button-on" : "radio-button-off"}
                      size={18}
                      color={isSel ? "#BD632F" : "#7C7672"}
                    />
                  </View>

                  <View
                    style={[
                      styles.typeIconCircle,
                      isSel && styles.typeIconCircleSelected,
                    ]}
                  >
                    <SvgXml width={24} height={24} xml={type.icon} />
                  </View>

                  <Text
                    style={[
                      styles.typeName,
                      isSel && styles.typeNameSelected,
                    ]}
                  >
                    {t(type.nameKey)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Custom Task Input */}
          <View style={styles.customTaskWrapper}>
            <TextInput
              style={styles.customTaskInput}
              placeholder={t("editTask.customTaskPlaceholder")}
              placeholderTextColor="#A39E99"
              value={customTask}
              onChangeText={setCustomTask}
            />

            <TouchableOpacity
              style={styles.micBtn}
              onPress={() =>
                Alert.alert(
                  t("editTask.alerts.voiceInput"),
                  t("editTask.alerts.voiceInputSoon"),
                )
              }
              activeOpacity={0.7}
            >
              <SvgXml width={24} height={24} xml={addTaskMicrophoneSvg} />
            </TouchableOpacity>
          </View>

          {/* Set Time */}
          <SetTimePanel
            i18nPrefix="editTask"
            dateKey={selectedDate}
            onDateChange={(key) => {
              setSelectedDate(key);
              setDateTouched(true);
            }}
            time={start}
            onTimeChange={(next) => {
              setStart(next);
              setTimeTouched(true);
            }}
            durationMins={durationMins}
            onDurationChange={setDurationMins}
          />

          {/* Repeat */}
          <View style={styles.repeatRowCard}>
            <Text style={styles.repeatRowLabel}>
              {t("editTask.repeatTask")}
            </Text>

            <View style={styles.repeatChips}>
              {(["daily", "weekly"] as const).map((opt) => {
                const isSel = repeat === opt;

                return (
                  <TouchableOpacity
                    key={opt}
                    style={[
                      styles.repeatChip,
                      isSel && styles.repeatChipSelected,
                    ]}
                    onPress={() => setRepeat(isSel ? "none" : opt)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.repeatChipText,
                        isSel && styles.repeatChipTextSelected,
                      ]}
                    >
                      {t(`editTask.repeatOptions.${opt}`)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Add Instruction */}
          <Text style={styles.sectionHeading}>
            {t("editTask.instructionLabel")}
          </Text>

          <TextInput
            style={styles.instructionTextarea}
            placeholder={t("editTask.instructionPlaceholder")}
            placeholderTextColor="#A39E99"
            value={instruction}
            onChangeText={setInstruction}
            multiline
            textAlignVertical="top"
          />
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={[
            styles.submitBtn,
            isSubmitting && { opacity: 0.6 },
          ]}
          onPress={handleUpdate}
          disabled={isSubmitting}
          activeOpacity={0.85}
        >
          <Text style={styles.submitBtnText}>
            {t("editTask.submit")}
          </Text>
        </TouchableOpacity>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9F6",
  },
  scrollContainer: {
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 12,
    marginBottom: 20,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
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
    fontSize: 22,
    fontWeight: "700",
    color: "#1A1817",
  },
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    padding: 20,
    marginBottom: 24,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: "600",
    color: "#171717",
    marginBottom: 14,
    marginTop: 6,
  },
  shedsList: {
    gap: 12,
    marginBottom: 20,
  },
  shedRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 0.5,
    borderColor: "#E8E1D8",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  shedRowSelected: {
    borderColor: "#E8E1D8",
    backgroundColor: "#FAFAFA",
    borderWidth: 0.5,
  },
  shedRowLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  shedIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFF2EB",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  shedName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#171717",
  },
  shedNameSelected: {
    color: "#C0612B",
    fontWeight: "600",
  },
  typesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 20,
  },
  typeCard: {
    width: "31%",
    backgroundColor: "transparent",
    borderWidth: 0.5,
    borderColor: "#F3EFEA",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    position: "relative",
  },
  typeCardSelected: {
    borderColor: "#C0612B",
    backgroundColor: "#FFFFFF",
    borderWidth: 0.5,
  },
  typeRadioPos: {
    position: "absolute",
    top: 8,
    right: 8,
  },
  typeIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F8F9FB",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
    marginTop: 4,
  },
  typeIconCircleSelected: {
    backgroundColor: "#F9EFEA",
  },
  typeName: {
    fontSize: 12,
    fontWeight: "600",
    color: "#7C7672",
    textAlign: "center",
  },
  typeNameSelected: {
    color: "#BD632F",
    fontWeight: "700",
  },
  customTaskWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8F9FB",
    borderWidth: 1,
    borderColor: "#F1F4F8",
    borderRadius: 14,
    height: 48,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  customTaskInput: {
    flex: 1,
    height: "100%",
    fontSize: 14,
    color: "#525252",
  },
  micBtn: {
    padding: 4,
  },
  repeatRowCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 0.5,
    borderColor: "#E8E1D8",
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
  },
  repeatRowLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#171717",
  },
  repeatChips: {
    flexDirection: "row",
    gap: 8,
  },
  repeatChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: "#F3EFEA",
    backgroundColor: "#FFFFFF",
  },
  repeatChipSelected: {
    borderColor: "#BD632F",
    backgroundColor: "#FFF8F4",
    borderWidth: 1,
  },
  repeatChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#7C7672",
  },
  repeatChipTextSelected: {
    color: "#BD632F",
    fontWeight: "700",
  },
  instructionTextarea: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E1DC",
    borderRadius: 14,
    height: 110,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    fontSize: 14,
    color: "#525252",
    marginBottom: 20,
    textAlignVertical: "top",
  },
  submitBtn: {
    backgroundColor: "#BD632F",
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#BD632F",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
});