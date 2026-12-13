import React, { useMemo, useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SvgXml } from "react-native-svg";

import {
  backButtonSvg,
  doctorNotificationSvg,
  doctorsFilterSvg,
  doctorCardBookSlotSvg,
  doctorCardDetailsSvg,
  doctorCardLocationSvg,
  doctorCardStarSvg,
  locationChevronSvg,
  locationPinSvg,
  searchSvg,
  tintSvg,
} from "@/components/icons/svg-icon-sources";
import { useGetDoctorsQuery } from "@/store/doctorsApi";
import { EmptyState } from "@/components/ui/empty-state";
import { MediaCardSkeleton } from "@/components/ui/skeleton";
import { useLocation } from "@/hooks/use-location";
import LocationBottomSheet from "@/components/LocationBottomSheet";
import { DoctorAvatar } from "@/components/doctor-avatar";
import { useTranslation } from "react-i18next";
import { matchesDoctorLocation } from "@/utils/location";
import { matchesDoctorCategory } from "@/utils/doctor-category";
import { RegistrationBackground } from "@/components/registration-background";

const SPECIALTY_OPTIONS: { value: string; labelKey: string }[] = [
  { value: "All", labelKey: "allDoctors.specialties.all" },
  { value: "Medicine", labelKey: "allDoctors.specialties.medicine" },
  { value: "Gynaecology", labelKey: "allDoctors.specialties.gynaecology" },
  { value: "Surgery", labelKey: "allDoctors.specialties.surgery" },
  { value: "Dermatology", labelKey: "allDoctors.specialties.dermatology" },
];

interface DoctorView {
  id: number;
  name: string;
  specialty: string;
  location: string;
  rating: number;
  reviews: number;
  avatar: string;
}

export default function AllDoctorsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [activeFilter, setActiveFilter] = useState("All");
  const [searchText, setSearchText] = useState("");
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [selectedSpecialties, setSelectedSpecialties] = useState<string[]>([]);
  const { location, setLocation } = useLocation();
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const { data: doctorList = [], isLoading } = useGetDoctorsQuery();

  const doctors: DoctorView[] = useMemo(() => {
    let filtered = doctorList
      .filter((d) => matchesDoctorLocation(d.location, location))
      .map((d) => ({
        id: d.id,
        name: d.name,
        specialty: d.specialty,
        location: d.location || "",
        rating: d.rating,
        reviews: d.reviewCount ?? 0,
        avatar: d.avatar ?? "",
      }));

    if (activeFilter !== "All") {
      filtered = filtered.filter((d) =>
        matchesDoctorCategory(d.specialty, activeFilter),
      );
    }

    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      filtered = filtered.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.specialty.toLowerCase().includes(q),
      );
    }

    return filtered;
  }, [doctorList, activeFilter, searchText, location]);

  const totalCount = doctorList.length;
  const medicineCount = doctorList.filter((d) =>
    matchesDoctorCategory(d.specialty, "Medicine"),
  ).length;
  const gynaeCount = doctorList.filter((d) =>
    matchesDoctorCategory(d.specialty, "Gynaecology"),
  ).length;

  const filterOptions: {
    labelKey: string;
    value: string;
    icon: "options-outline" | null;
    count?: number;
  }[] = [
    {
      labelKey: "allDoctors.filters.settings",
      value: "filter",
      icon: "options-outline",
    },
    {
      labelKey: "allDoctors.filters.all",
      value: "All",
      icon: null,
      count: totalCount,
    },
    {
      labelKey: "allDoctors.filters.medicine",
      value: "Medicine",
      icon: null,
      count: medicineCount,
    },
    {
      labelKey: "allDoctors.filters.gynaecology",
      value: "Gynaecology",
      icon: null,
      count: gynaeCount,
    },
  ];

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <RegistrationBackground />

      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <SvgXml width={20} height={20} xml={backButtonSvg} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t("allDoctors.title")}</Text>
        </View>

        <TouchableOpacity style={styles.circleButton} activeOpacity={0.8}>
          <SvgXml width={20} height={20} xml={doctorNotificationSvg} />
        </TouchableOpacity>
      </View>

      {/* Location bar */}
      <View style={styles.locationContainer}>
        <TouchableOpacity
          style={styles.locationSelector}
          activeOpacity={0.7}
          onPress={() => setLocationSheetOpen(true)}
        >
          <SvgXml
            width={14}
            height={16}
            xml={locationPinSvg}
            style={styles.pinIcon}
          />
          <Text style={styles.locationText}>{location}</Text>
          <SvgXml
            width={14}
            height={14}
            xml={tintSvg(locationChevronSvg, "#C0612B", "#7C7672")}
          />
        </TouchableOpacity>
      </View>

      <LocationBottomSheet
        visible={locationSheetOpen}
        selectedLocation={location}
        onClose={() => setLocationSheetOpen(false)}
        onSave={setLocation}
      />

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <SvgXml
          width={18}
          height={18}
          xml={searchSvg}
          style={styles.searchIcon}
        />
        <TextInput
          style={styles.searchInput}
          placeholder={t("allDoctors.searchPlaceholder")}
          placeholderTextColor="#A39E99"
          value={searchText}
          onChangeText={setSearchText}
        />
      </View>

      {/* Filter Chips Row */}
      <View style={styles.filterOuterContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipsRow}
        >
          {filterOptions.map((opt) => {
            const isActive = opt.value === activeFilter;
            return (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.filterChip,
                  isActive && styles.filterChipActive,
                  opt.value === "filter" && styles.filterSettingsChip,
                ]}
                onPress={() => {
                  if (opt.value === "filter") {
                    setFilterModalVisible(true);
                  } else {
                    setActiveFilter(opt.value);
                  }
                }}
                activeOpacity={0.7}
              >
                {opt.icon && (
                  <SvgXml
                    width={14}
                    height={14}
                    xml={tintSvg(
                      doctorsFilterSvg,
                      "#525252",
                      isActive ? "#FFFFFF" : "#7C7672",
                    )}
                    style={styles.filterChipIcon}
                  />
                )}
                <Text
                  style={[
                    styles.filterChipText,
                    isActive && styles.filterChipTextActive,
                  ]}
                >
                  {opt.count != null
                    ? t(opt.labelKey, { count: opt.count })
                    : t(opt.labelKey)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Doctor Cards Scroll List */}
      <ScrollView
        contentContainerStyle={styles.cardsScroll}
        showsVerticalScrollIndicator={false}
      >
        {isLoading ? (
          <>
            <MediaCardSkeleton imageSize={80} />
            <MediaCardSkeleton imageSize={80} />
            <MediaCardSkeleton imageSize={80} />
          </>
        ) : doctors.length === 0 ? (
          <EmptyState
            title={t("allDoctors.empty.title")}
            description={t("allDoctors.empty.description")}
          />
        ) : (
          doctors.map((doc) => (
            <View key={doc.id} style={styles.doctorCard}>
              <DoctorAvatar
                name={doc.name}
                avatar={doc.avatar}
                size={100}
                radius={18}
                style={styles.doctorPortrait}
              />

              <View style={styles.doctorDetails}>
                <Text style={styles.doctorName} numberOfLines={1}>
                  {doc.name}
                </Text>

                <View style={styles.doctorCardDivider} />

                <Text style={styles.doctorSpecialty} numberOfLines={1}>
                  {doc.specialty}
                </Text>

                {doc.location ? (
                  <View style={styles.ratingLocationRow}>
                    <SvgXml
                      width={12}
                      height={12}
                      xml={doctorCardLocationSvg}
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.locationTextMeta} numberOfLines={1}>
                      {doc.location}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.ratingRow}>
                  <SvgXml
                    width={12}
                    height={12}
                    xml={doctorCardStarSvg}
                    style={{ marginRight: 4 }}
                  />
                  <Text style={styles.ratingValue}>{doc.rating}</Text>
                  {doc.reviews > 0 && (
                    <Text style={styles.reviewsText}>
                      | {t("allDoctors.reviews", { count: doc.reviews })}
                    </Text>
                  )}
                </View>

                <View style={styles.doctorCardButtons}>
                  <TouchableOpacity
                    style={styles.bookButton}
                    onPress={() =>
                      router.push({
                        pathname: "/book-slot",
                        params: { id: doc.id },
                      })
                    }
                    activeOpacity={0.8}
                  >
                    <View style={styles.bookButtonContent}>
                      <SvgXml
                        width={14}
                        height={14}
                        xml={doctorCardBookSlotSvg}
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.bookButtonText}>
                        {t("allDoctors.bookSlot")}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.detailsButton}
                    onPress={() =>
                      router.push({
                        pathname: "/doctor-detail",
                        params: { id: doc.id },
                      })
                    }
                    activeOpacity={0.8}
                  >
                    <View style={styles.bookButtonContent}>
                      <SvgXml
                        width={14}
                        height={14}
                        xml={doctorCardDetailsSvg}
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.detailsButtonText}>
                        {t("allDoctors.details")}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Filter Modal */}
      <Modal
        visible={filterModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => setFilterModalVisible(false)}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={24} color="#1A1817" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>{t("allDoctors.modal.title")}</Text>
            <TouchableOpacity
              onPress={() => {
                setSelectedSpecialties([]);
                setActiveFilter("All");
                setFilterModalVisible(false);
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.modalClearBtn}>
                {t("allDoctors.modal.reset")}
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.modalBody}
            contentContainerStyle={styles.modalBodyContent}
          >
            <Text style={styles.modalSectionTitle}>
              {t("allDoctors.modal.specialty")}
            </Text>
            <View style={styles.modalChipRow}>
              {SPECIALTY_OPTIONS.map(({ value: spec, labelKey }) => {
                const isActive =
                  activeFilter === spec || selectedSpecialties.includes(spec);
                return (
                  <TouchableOpacity
                    key={spec}
                    style={[
                      styles.modalChip,
                      isActive && styles.modalChipActive,
                    ]}
                    onPress={() => {
                      if (spec === "All") {
                        setActiveFilter("All");
                        setSelectedSpecialties([]);
                      } else {
                        setActiveFilter(spec);
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.modalChipText,
                        isActive && styles.modalChipTextActive,
                      ]}
                    >
                      {t(labelKey)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={styles.modalApplyBtn}
              onPress={() => setFilterModalVisible(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.modalApplyBtnText}>
                {t("allDoctors.modal.apply")}
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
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
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 16,
    marginBottom: 12,
  },
  circleButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#C0612B",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "600",
    color: "#1A1817",
  },
  locationContainer: {
    paddingHorizontal: 24,
    marginBottom: 16,
  },
  locationSelector: {
    flexDirection: "row",
    alignItems: "center",
  },
  pinIcon: {
    marginRight: 6,
  },
  locationText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#171717",
    marginRight: 4,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E1DC",
    borderRadius: 14,
    height: 52,
    marginHorizontal: 24,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    height: "100%",
    fontSize: 15,
    color: "#171717",
  },
  filterOuterContainer: {
    marginBottom: 20,
  },
  filterChipsRow: {
    paddingHorizontal: 24,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E1DC",
    justifyContent: "center",
    alignItems: "center",
  },
  filterSettingsChip: {
    backgroundColor: "#FFFFFF",
  },
  filterChipActive: {
    backgroundColor: "#C0612B",
    borderColor: "#C0612B",
  },
  filterChipText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#7C7672",
    includeFontPadding: false,
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  filterChipIcon: {
    marginRight: 4,
  },
  cardsScroll: {
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  doctorCard: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: "#D9A08040",
  },
  doctorPortrait: {
    width: 126,
    height: 126,
    borderRadius: 12,
    marginRight: 14,
  },
  doctorDetails: {
    flex: 1,
    justifyContent: "space-between",
    minWidth: 0,
  },
  doctorName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#171717",
  },
  doctorCardDivider: {
    height: 1,
    borderWidth: 1,
    borderColor: "#E8E1D8",
    marginVertical: 4,
  },
  doctorSpecialty: {
    fontSize: 12,
    color: "#525252",
    marginTop: 2,
  },
  ratingLocationRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  locationTextMeta: {
    fontSize: 11,
    color: "#737373",
    flexShrink: 1,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  ratingValue: {
    fontSize: 12,
    fontWeight: "400",
    color: "#525252",
    marginRight: 6,
  },
  reviewsText: {
    fontSize: 11,
    color: "#9C9690",
  },
  doctorCardButtons: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  bookButton: {
    flex: 1,
    backgroundColor: "#BD632F",
    height: 36,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  bookButtonContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  bookButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  detailsButton: {
    flex: 1,
    backgroundColor: "#FFF8F5",
    borderWidth: 1,
    borderColor: "#BD632F",
    height: 36,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  detailsButtonText: {
    color: "#BD632F",
    fontSize: 12,
    fontWeight: "600",
  },
  modalContainer: {
    flex: 1,
    backgroundColor: "#FAF9F6",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E6E1DC",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1817",
  },
  modalClearBtn: {
    fontSize: 14,
    fontWeight: "600",
    color: "#C0612B",
  },
  modalBody: {
    flex: 1,
  },
  modalBodyContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
  },
  modalSectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1817",
    marginBottom: 12,
  },
  modalChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  modalChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E1DC",
  },
  modalChipActive: {
    backgroundColor: "#C0612B",
    borderColor: "#C0612B",
  },
  modalChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#7C7672",
  },
  modalChipTextActive: {
    color: "#FFFFFF",
  },
  modalFooter: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: "#E6E1DC",
  },
  modalApplyBtn: {
    backgroundColor: "#BD632F",
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
  },
  modalApplyBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
});
