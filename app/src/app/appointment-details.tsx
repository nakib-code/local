import React from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import {
  useGetBookingByIdQuery,
  useGetDoctorBookingsQuery,
} from "@/store/doctorPortalApi";
import { useCallSignalingContext } from "@/components/IncomingCallProvider";
import { formatAnimalDetails } from "@/utils/appointment";
import { RegistrationBackground } from "@/components/registration-background";

const ONLINE_CONSULTATION_TYPES = [
  "online_video",
  "online_voice",
  "online_chat",
];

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

function getStatusStyle(status: string) {
  switch (status) {
    case "CONFIRMED":
      return {
        bg: "#E8F5E9",
        text: "#2E7D32",
        labelKey: "appointmentDetails.status.confirmed",
      };
    case "COMPLETED":
      return {
        bg: "#E3F2FD",
        text: "#1565C0",
        labelKey: "appointmentDetails.status.completed",
      };
    case "CANCELLED":
      return {
        bg: "#FFEBEE",
        text: "#C62828",
        labelKey: "appointmentDetails.status.cancelled",
      };
    case "RESCHEDULED":
      return {
        bg: "#FFF3E0",
        text: "#E65100",
        labelKey: "appointmentDetails.status.rescheduled",
      };
    default:
      return { bg: "#FFF3E0", text: "#E65100", labelKey: status };
  }
}

function consultationTypeLabel(value?: string): string | null {
  switch (value) {
    case "online_video":
      return "appointmentDetails.consultation.video";
    case "online_voice":
      return "appointmentDetails.consultation.voice";
    case "online_chat":
      return "appointmentDetails.consultation.chat";
    case "physical":
      return "appointmentDetails.consultation.inPerson";
    case undefined:
    case null:
    case "":
      return null;
    default:
      return value;
  }
}

function formatSymptoms(symptoms?: string | string[]): string | null {
  if (!symptoms) return null;
  const text = Array.isArray(symptoms)
    ? symptoms.filter(Boolean).join(", ")
    : symptoms;
  return text.trim() ? text.trim() : null;
}

function paymentStatusStyle(status?: string): {
  labelKey: string;
  color: string;
} {
  switch (status) {
    case "paid":
      return { labelKey: "appointmentDetails.payment.paid", color: "#4CAF50" };
    case "pending":
      return {
        labelKey: "appointmentDetails.payment.pending",
        color: "#E65100",
      };
    case "failed":
      return {
        labelKey: "appointmentDetails.payment.failed",
        color: "#C62828",
      };
    case "refunded":
      return {
        labelKey: "appointmentDetails.payment.refunded",
        color: "#1565C0",
      };
    default:
      return { labelKey: "—", color: "#9C9690" };
  }
}

export default function AppointmentDetailsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ringCall } = useCallSignalingContext();
  const { data: fetchedAppointment, isLoading: idLoading } =
    useGetBookingByIdQuery(String(id ?? ""), { skip: !id });
  const { data: bookings = [], isLoading: listLoading } =
    useGetDoctorBookingsQuery();

  const appointment =
    fetchedAppointment ?? bookings.find((b) => String(b.id) === id);

  if (!appointment && (idLoading || listLoading)) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {t("appointmentDetails.title")}
          </Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.emptyContainer}>
          <ActivityIndicator size="small" color="#BD632F" />
        </View>
      </SafeAreaView>
    );
  }

  if (!appointment) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {t("appointmentDetails.title")}
          </Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons name="calendar-outline" size={48} color="#E6E1DC" />
          <Text style={styles.emptyText}>
            {t("appointmentDetails.notFound")}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const statusStyle = getStatusStyle(appointment.status);
  const displayName =
    appointment.animalName ||
    appointment.patientName ||
    t("appointmentDetails.patient");
  const consultationType = consultationTypeLabel(appointment.consultationType);
  const reason = (appointment.reasonForConsultation ?? "").trim();
  const symptoms = formatSymptoms(appointment.symptoms);
  const payment = paymentStatusStyle(appointment.paymentStatus);
  const animalDetails = formatAnimalDetails(appointment);
  const canJoin =
    ONLINE_CONSULTATION_TYPES.includes(appointment.consultationType ?? "") &&
    (appointment.status === "CONFIRMED" ||
      appointment.status === "RESCHEDULED");

  const handleJoin = () => {
    if (appointment.consultationType === "online_chat") {
      router.push({
        pathname: "/chat",
        params: { appointmentId: String(appointment.id) },
      });
      return;
    }
    const callType =
      appointment.consultationType === "online_voice" ? "audio" : "video";
    // Ring the patient first — without the callStarted signal they never get
    // the incoming-call prompt and the session stalls on "waiting participant".
    ringCall(Number(appointment.id), callType);
    router.push({
      pathname: "/video-call",
      params: {
        appointmentId: String(appointment.id),
        callType,
        patientName: appointment.patientName ?? "",
        animalImage: appointment.animalImage ?? "",
        animalId:
          appointment.animalId != null ? String(appointment.animalId) : "",
      },
    });
  };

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
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {t("appointmentDetails.title")}
          </Text>
        </View>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <Text style={styles.dateText}>{formatDate(appointment.startAt)}</Text>
        <View style={styles.timeRow}>
          <Text style={styles.timeText}>
            {formatTimeRange(appointment.startAt, appointment.endAt)}
          </Text>
          <View
            style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}
          >
            <Text style={[styles.statusText, { color: statusStyle.text }]}>
              {t(statusStyle.labelKey)}
            </Text>
          </View>
        </View>

        <View style={styles.infoCard}>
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
              {appointment.patientName && (
                <View style={styles.ownerBlock}>
                  <Text style={styles.ownerLabel}>
                    {t("appointmentDetails.ownerLabel")}
                  </Text>
                  <Text style={styles.ownerName}>
                    {appointment.patientName}
                  </Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.divider} />

          {consultationType && (
            <View style={styles.detailcolumn}>
              <View style={styles.consultationInfo}>
                <Text style={styles.detailLabel}>
                  {t("appointmentDetails.consultationType")}
                </Text>
                <Text style={styles.consultationValue}>
                  {t(consultationType)}
                </Text>
              </View>
              {canJoin && (
                <TouchableOpacity
                  style={styles.joinBtn}
                  onPress={handleJoin}
                  activeOpacity={0.8}
                >
                  <Text style={styles.joinBtnText}>
                    {t("appointmentDetails.join")}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {reason && (
            <>
              <View style={styles.divider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>
                  {t("appointmentDetails.reason")}
                </Text>
                <Text style={styles.detailValue}>{reason}</Text>
              </View>
            </>
          )}

          {symptoms && (
            <>
              <View style={styles.divider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>
                  {t("appointmentDetails.symptoms")}
                </Text>
                <Text style={styles.detailValue}>{symptoms}</Text>
              </View>
            </>
          )}

          <View style={styles.divider} />
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>
              {t("appointmentDetails.paymentLabel")}
            </Text>
            <Text style={[styles.detailValue, { color: payment.color }]}>
              {t(payment.labelKey)}
            </Text>
          </View>
        </View>
      </ScrollView>

      {appointment.status !== "CANCELLED" &&
        appointment.status !== "COMPLETED" && (
          <View style={styles.bottomContainer}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() =>
                router.push({
                  pathname: "/appointment-cancel",
                  params: { id: String(appointment.id) },
                })
              }
              activeOpacity={0.8}
            >
              <Text style={styles.cancelBtnText}>
                {t("appointmentDetails.cancel")}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.rescheduleBtn}
              onPress={() =>
                router.push({
                  pathname: "/appointment-reschedule",
                  params: { id: String(appointment.id) },
                })
              }
              activeOpacity={0.8}
            >
              <Text style={styles.rescheduleBtnText}>
                {t("appointmentDetails.reschedule")}
              </Text>
            </TouchableOpacity>
          </View>
        )}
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
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#C0612B",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: { fontSize: 20, fontWeight: "600", color: "#171717" },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 100 },
  dateText: {
    fontSize: 13,
    fontWeight: "400",
    color: "#737373",
    marginTop: 4,
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  timeText: { fontSize: 15, fontWeight: "600", color: "#000000" },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10 },
  statusText: { fontSize: 13, fontWeight: "600" },
  infoCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F3EFEA",
    padding: 10,
  },
  cardRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#F3EFEA",
    backgroundColor: "#FFFFFF",
  },
  avatar: { width: 80, height: 80, borderRadius: 10 },
  avatarPlaceholder: {
    backgroundColor: "#F3EFEA",
    justifyContent: "center",
    alignItems: "center",
  },
  cardInfo: { flex: 1, justifyContent: "center" },
  cardName: {
    fontSize: 18,
    fontWeight: "600",
    color: "#171717",
  },
  cardDetail: {
    fontSize: 12,
    fontWeight: "500",
    color: "#525252",
  },
  ownerBlock: { marginTop: 2 },
  ownerLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#BD632F",
  },
  ownerName: { fontSize: 13, fontWeight: "600", color: "#1A1817" },
  divider: {
    height: 1,
    borderBottomWidth: 1,
    borderStyle: "dashed",
    borderColor: "#F0EAE1",
    marginVertical: 12,
  },
  detailcolumn: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  detailRow: { flexDirection: "column", alignItems: "flex-start" },
  detailLabel: { fontSize: 13, fontWeight: "400", color: "#171717" },
  detailValue: { fontSize: 15, fontWeight: "600", color: "#171717" },
  consultationInfo: { flex: 1 },
  consultationValue: {
    fontSize: 15,
    fontWeight: "600",
    color: "#171717",
    marginTop: 2,
  },
  joinBtn: {
    backgroundColor: "#BD632F",
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 10,
    marginLeft: 12,
  },
  joinBtnText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  emptyContainer: { alignItems: "center", marginTop: 60, gap: 12 },
  emptyText: { fontSize: 15, fontWeight: "500", color: "#9C9690" },
  bottomContainer: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#D84A3A",
    alignItems: "center",
  },
  cancelBtnText: { fontSize: 15, fontWeight: "700", color: "#E74C3C" },
  rescheduleBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "#C0612B",
    alignItems: "center",
  },
  rescheduleBtnText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
});
