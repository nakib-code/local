import React, { useState } from "react";
import { useRequireDoctor } from "@/hooks/use-require-doctor";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import { SvgXml } from "react-native-svg";

import { useGetMyPatientsQuery } from "@/store/discountsApi";
import { useGetDoctorBookingsQuery } from "@/store/doctorPortalApi";
import { getLastAppointmentText } from "@/utils/last-appointment";
import { PatientAvatar } from "@/components/patient-avatar";
import { RegistrationBackground } from "@/components/registration-background";

import {
  backButtonSvg,
  discountDetailsMessageSvg,
  searchSvg,
} from "@/components/icons/svg-icon-sources";

type TabType = "all" | "discountGiven";

export default function ApplyDiscountScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isDoctor = useRequireDoctor();

  const [activeTab, setActiveTab] = useState<TabType>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const { data: allPatients, isLoading } = useGetMyPatientsQuery({
    search: searchQuery || undefined,
  });

  const { data: discountPatients } = useGetMyPatientsQuery({
    search: searchQuery || undefined,
    discountGiven: "true",
  });

  const { data: bookings = [], isLoading: bookingsLoading } =
    useGetDoctorBookingsQuery(undefined, {
      refetchOnFocus: true,
      refetchOnReconnect: true,
    });

  if (!isDoctor) return null;

  const isDataLoading = isLoading || bookingsLoading;

  const allCount = (allPatients || []).filter(
    (patient) => !patient.ownerOnly,
  ).length;

  const discountGivenCount = (discountPatients || []).filter(
    (patient) => !patient.ownerOnly,
  ).length;

  const filteredPatients = (
    (activeTab === "discountGiven" ? discountPatients : allPatients) || []
  ).filter((patient) => !patient.ownerOnly);

  return (
    <SafeAreaView style={styles.container}>
      <RegistrationBackground />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          activeOpacity={0.7}
        >
          <SvgXml width={20} height={20} xml={backButtonSvg} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          {t("applyDiscount.title")}
        </Text>
      </View>

      <KeyboardAwareScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.searchContainer}>
          <SvgXml width={18} height={18} xml={searchSvg} />

          <TextInput
            style={styles.searchInput}
            placeholder={t("applyDiscount.searchPlaceholder")}
            placeholderTextColor="#A39E99"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        <View style={styles.infoBanner}>
          <Ionicons
            name="information-circle-outline"
            size={20}
            color="#BD632F"
          />

          <Text style={styles.infoText}>
            {t("applyDiscount.info")}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>
          {t("applyDiscount.recentPatients")}
        </Text>

        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tab, activeTab === "all" && styles.tabActive]}
            onPress={() => setActiveTab("all")}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === "all" && styles.tabTextActive,
              ]}
            >
              {t("applyDiscount.allTab", { count: allCount })}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tab,
              activeTab === "discountGiven" && styles.tabActive,
            ]}
            onPress={() => setActiveTab("discountGiven")}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === "discountGiven" && styles.tabTextActive,
              ]}
            >
              {t("applyDiscount.discountGivenTab", {
                count: discountGivenCount,
              })}
            </Text>
          </TouchableOpacity>
        </View>

        {isDataLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#BD632F" />
          </View>
        ) : (
          filteredPatients.map((patient) => {
            const lastAppointment = getLastAppointmentText(
              bookings,
              patient.id,
              patient.userId,
            );

            return (
              <TouchableOpacity
                key={patient.id}
                style={styles.patientCard}
                onPress={() =>
                  router.push({
                    pathname: "/discount",
                    params: {
                      patientId: patient.id.toString(),
                      ownerId: patient.userId?.toString() || "",
                      patientName: patient.name,
                      ownerName: patient.ownerName || "",
                      patientImage: patient.image || "",
                      existingDiscount:
                        patient.discount?.percent?.toString() || "0",
                    },
                  })
                }
                activeOpacity={0.7}
              >
                <View style={styles.patientRow}>
                  <View style={styles.patientAvatarWrap}>
                    <PatientAvatar
                      name={patient.name}
                      image={patient.image}
                      size={56}
                      radius={16}
                    />

                    <View style={styles.patientAvatarBadge}>
                      <SvgXml
                        width={24}
                        height={24}
                        xml={discountDetailsMessageSvg}
                      />
                    </View>
                  </View>

                  <View style={styles.patientInfo}>
                    <Text style={styles.patientName} numberOfLines={1}>
                      {patient.name}
                    </Text>

                    <View style={styles.patientOwner}>
                      <Text style={styles.patientOwnerLabel}>
                        {t("applyDiscount.ownerLabel")}
                        {": "}
                      </Text>

                      <Text style={styles.patientOwnerName} numberOfLines={1}>
                        {patient.ownerName || "N/A"}
                      </Text>
                    </View>

                    {/* Keep the same layout space, but hide text if no appointment */}
                    <Text
                      style={[
                        styles.patientPhone,
                        !lastAppointment && styles.hiddenAppointment,
                      ]}
                      numberOfLines={1}
                    >
                      {lastAppointment
                        ? t("applyDiscount.lastAppointment", {
                            date: lastAppointment,
                          })
                        : " "}
                    </Text>
                  </View>

                  <View style={styles.patientActions}>
                    {patient.discount?.percent ? (
                      <View style={styles.discountBadge}>
                        <Text style={styles.discountBadgeText}>
                          {patient.discount.percent}%
                        </Text>
                      </View>
                    ) : null}

                    <Ionicons
                      name="chevron-forward"
                      size={24}
                      color="#000000"
                    />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </KeyboardAwareScrollView>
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
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 12,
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
    flex: 1,
    minWidth: 0,
    fontSize: 24,
    fontWeight: "700",
    color: "#1E1F20",
  },
  scrollContainer: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    paddingHorizontal: 14,
    height: 48,
    marginBottom: 16,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#1A1817",
  },
  infoBanner: {
    flexDirection: "row",
    backgroundColor: "#FDECEA",
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
    gap: 8,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
    color: "#7C7672",
    lineHeight: 18,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1E1F20",
    marginBottom: 12,
  },
  tabsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  tab: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E1DC",
  },
  tabActive: {
    backgroundColor: "#C0612B",
    borderColor: "#D7CEC2",
  },
  tabText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#171717",
  },
  tabTextActive: {
    color: "#FFFFFF",
  },

  patientCard: {
    flexDirection: "column",
    width: "100%",
    minHeight: 100,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6E1DC",
    padding: 12,
    marginBottom: 12,
    justifyContent: "center",
  },
  patientRow: {
    flexDirection: "row",
    width: "100%",
    minHeight: 60,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  patientAvatarWrap: {
    width: 54,
    height: 54,
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  patientAvatarBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  patientInfo: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  patientName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1E1F20",
  },
  patientOwner: {
    flexDirection: "row",
    alignItems: "center",
  },
  patientOwnerLabel: {
    fontSize: 13,
    fontWeight: "400",
    color: "#1E1F20",
  },
  patientOwnerName: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: "#1A1817",
  },
  patientPhone: {
    fontSize: 12,
    fontWeight: "500",
    color: "#9C9690",
  },
  hiddenAppointment: {
    opacity: 0,
  },
  patientActions: {
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    width: 54,
    flexShrink: 0,
  },
  discountBadge: {
    width: 54,
    height: 22,
    borderRadius: 24,
    backgroundColor: "#F9EFEA",
    justifyContent: "center",
    alignItems: "center",
  },
  discountBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#C0612B",
    includeFontPadding: false,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 40,
  },
});