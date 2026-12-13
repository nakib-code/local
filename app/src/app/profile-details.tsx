import React, { useState, useMemo, useEffect, useRef } from "react";
import { useRequireDoctor } from "@/hooks/use-require-doctor";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SvgXml } from "react-native-svg";
import {
  backButtonSvg,
  doctorProfileCardStarSvg,
  editProfileLocationSvg,
  editProfileNumberCheckSvg,
  languageSelectionMicrophoneSvg,
  locationPinSvg,
  profileAddMorePhotoSvg,
  profileExpBuildingSvg,
  profileFieldChevronSvg,
  profileSectionDeleteSvg,
  profileSectionEditSvg,
  profileSectionPlusSvg,
  profileSpecAddSvg,
  profileSpecMedicineSvg,
  profileSpecNutritionSvg,
  profileSpecSurgerySvg,
  profileUploadPhoto80Svg,
  treatmentCalendarSvg,
} from "@/components/icons/svg-icon-sources";
import { RegistrationBackground } from "@/components/registration-background";
import * as ImagePicker from "expo-image-picker";
import {
  countUniqueBookedPatients,
  useGetDoctorBookingsQuery,
  useGetMyDoctorProfileQuery,
  useUpdateQualificationsMutation,
  useUploadCredentialDocumentMutation,
  useUpdateCredentialDocumentsMutation,
  useUpdateProfileMutation,
} from "@/store/doctorPortalApi";
import { useGetMyProfileQuery } from "@/store/usersApi";
import { useGetAddressesQuery } from "@/store/addressesApi";
import { useGetReviewsQuery } from "@/store/reviewsApi";
import { compressImageForUpload } from "@/utils/compress-image";
import { DoctorAvatar } from "@/components/doctor-avatar";
import { MonthYearPickerModal } from "@/components/month-year-picker";
import { useTranslation } from "@/hooks/use-translation";
import { useSelector } from "react-redux";
import type { RootState } from "@/store/store";

type Tab = "about" | "experience" | "credentials";

function getSpecializationSvg(label: string): string {
  const lower = label.toLowerCase();
  if (lower.includes("surg") || lower.includes("inject"))
    return profileSpecSurgerySvg;
  if (
    lower.includes("nutri") ||
    lower.includes("feed") ||
    lower.includes("diet")
  ) {
    return profileSpecNutritionSvg;
  }
  return profileSpecMedicineSvg;
}

export default function ProfileDetailsScreen() {
  // Doctor data
  const { t } = useTranslation();
  const router = useRouter();
  const isDoctor = useRequireDoctor();
  const user = useSelector((state: RootState) => state.auth.user);
  const currentUserId = user?.id;
  const [activeTab, setActiveTab] = useState<Tab>("about");
  const [aboutExpanded, setAboutExpanded] = useState(false);
  const [expandedExp, setExpandedExp] = useState<Record<number, boolean>>({});

  const { data: doctorProfile } = useGetMyDoctorProfileQuery(undefined, {
    skip: !isDoctor,
  });
  const { data: doctorBookings = [] } = useGetDoctorBookingsQuery(undefined, {
    skip: !isDoctor,
  });
  const { data: userProfile } = useGetMyProfileQuery(undefined, {
    skip: !isDoctor,
  });
  const { data: reviews = [] } = useGetReviewsQuery(
    { targetType: "doctor", targetId: doctorProfile?.id ?? 0 },
    { skip: !isDoctor || !doctorProfile?.id },
  );

  const [updateQualifications] = useUpdateQualificationsMutation();
  const [uploadCredentialDocument] = useUploadCredentialDocumentMutation();
  const [updateCredentialDocuments] = useUpdateCredentialDocumentsMutation();
  const [updateProfile] = useUpdateProfileMutation();
  const { data: addresses = [] } = useGetAddressesQuery(undefined, {
    skip: !isDoctor,
  });

  const doctorPhone = userProfile?.phone || t("profileDetails.notProvided");

  const [isCurrentlyStudying, setIsCurrentlyStudying] = useState(false);
  const [startMonth, setStartMonth] = useState("August");
  const [startYear, setStartYear] = useState("2024");
  const [endMonth, setEndMonth] = useState("August");
  const [endYear, setEndYear] = useState("2026");
  const [pickerTarget, setPickerTarget] = useState<"start" | "end" | null>(
    null,
  );
  const lastUserIdRef = useRef<number | null>(null);
  const lastDoctorIdRef = useRef<number | null>(null);
  const [pendingFiles, setPendingFiles] = useState<
    { uri: string; name: string }[]
  >([]);
  const [isSavingDocs, setIsSavingDocs] = useState(false);

  // When user logs out or switches accounts, immediately wipe all account-specific credentials state
  useEffect(() => {
    if (!user || lastUserIdRef.current !== currentUserId) {
      lastUserIdRef.current = currentUserId ?? null;
      lastDoctorIdRef.current = null;
      setStartMonth("August");
      setStartYear("2024");
      setEndMonth("August");
      setEndYear("2026");
      setIsCurrentlyStudying(false);
      setPendingFiles([]);
    }
  }, [user, currentUserId]);

  // Fill the credential period once per doctor account. Tracking by doctorProfile.id
  // ensures account switching resets and loads the new doctor's credentials cleanly.
  useEffect(() => {
    if (!doctorProfile || !user) return;
    if (lastDoctorIdRef.current !== doctorProfile.id) {
      lastDoctorIdRef.current = doctorProfile.id;
      const period = doctorProfile.credentialPeriod;
      if (period) {
        if (period.startMonth) setStartMonth(period.startMonth);
        if (period.startYear) setStartYear(period.startYear);
        if (period.endMonth) setEndMonth(period.endMonth);
        if (period.endYear) setEndYear(period.endYear);
        setIsCurrentlyStudying(!!period.isCurrentlyStudying);
      } else {
        setStartMonth("August");
        setStartYear("2024");
        setEndMonth("August");
        setEndYear("2026");
        setIsCurrentlyStudying(false);
      }
      setPendingFiles([]);
    }
  }, [doctorProfile, user]);

  const defaultAddress = useMemo(
    () => addresses.find((a) => a.isDefault) ?? addresses[0],
    [addresses],
  );
  const hasLocation = !!defaultAddress;
  const locationText = defaultAddress
    ? [defaultAddress.upazila, defaultAddress.district]
        .filter(Boolean)
        .join(", ")
    : t("profileDetails.noData");
  const locationStyle = !hasLocation
    ? [styles.fieldText, styles.noDataText]
    : styles.fieldText;

  const savedDocuments = doctorProfile?.credentialDocuments ?? [];
  const displayDocumentUri =
    pendingFiles.length > 0
      ? pendingFiles[pendingFiles.length - 1].uri
      : savedDocuments.length > 0
        ? savedDocuments[savedDocuments.length - 1]
        : undefined;

  // qualifications[0]/[1] back the Certifications / Institute Name fields and may
  // be left blank — hide empty slots from the full list.
  const displayQualifications = (doctorProfile?.qualifications ?? []).filter(
    (q) => q && q.trim(),
  );

  const MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const monthLabel = (value: string) =>
    t(`profileDetails.months.${value}`, { defaultValue: value });
  const YEARS = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 14 }, (_, i) => String(currentYear - 10 + i));
  }, []);

  const handleDeleteCredentials = () => {
    Alert.alert(
      t("profileDetails.alerts.deleteCredentialsTitle"),
      t("profileDetails.alerts.deleteCredentialsMsg"),
      [
        { text: t("profileDetails.actions.cancel"), style: "cancel" },
        {
          text: t("profileDetails.actions.delete"),
          style: "destructive",
          onPress: async () => {
            try {
              await updateQualifications([]).unwrap();
              // Specializations are edited/saved in their own section —
              // deleting credential documents must not silently wipe them.
              await updateCredentialDocuments([]).unwrap();
              setPendingFiles([]);
              Alert.alert(
                t("profileDetails.alerts.successTitle"),
                t("profileDetails.alerts.credentialsDeletedMsg"),
              );
            } catch {
              Alert.alert(
                t("profileDetails.alerts.errorTitle"),
                t("profileDetails.alerts.deleteCredentialsFailedMsg"),
              );
            }
          },
        },
      ],
    );
  };

  const handleUploadDocument = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        t("profileDetails.alerts.permissionTitle"),
        t("profileDetails.alerts.permissionMsg"),
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });

    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setPendingFiles((prev) => [
      ...prev,
      { uri: asset.uri, name: asset.fileName || `document-${Date.now()}.jpg` },
    ]);
  };

  const handleSaveDocuments = async () => {
    if (pendingFiles.length === 0 || isSavingDocs) return;
    setIsSavingDocs(true);
    try {
      for (const file of [...pendingFiles]) {
        const compressed = await compressImageForUpload(file.uri, {
          fileName: `credential-${Date.now()}.jpg`,
          mimeType: "image/jpeg",
        });
        const formData = new FormData();
        formData.append("file", {
          uri: compressed.uri,
          name: compressed.name,
          type: compressed.type,
        } as any);
        await uploadCredentialDocument(formData).unwrap();
        setPendingFiles((prev) => prev.filter((f) => f !== file));
      }
      Alert.alert(
        t("profileDetails.alerts.successTitle"),
        t("profileDetails.alerts.credentialSavedMsg"),
      );
    } catch (err: any) {
      Alert.alert(
        t("profileDetails.alerts.saveFailedTitle"),
        err?.status === 413
          ? t("profileDetails.alerts.photoTooLarge")
          : err?.data?.message ||
              err?.message ||
              t("profileDetails.alerts.savePhotoFailedMsg"),
      );
    } finally {
      setIsSavingDocs(false);
    }
  };

  const savePeriod = async (period: {
    startMonth: string;
    startYear: string;
    endMonth: string;
    endYear: string;
    isCurrentlyStudying: boolean;
  }) => {
    try {
      await updateProfile({ credentialPeriod: period }).unwrap();
    } catch {
      Alert.alert(
        t("profileDetails.alerts.errorTitle"),
        t("profileDetails.alerts.datesFailedMsg"),
      );
    }
  };

  const confirmPeriodPicker = (month: string, year: string) => {
    if (pickerTarget === "start") {
      setStartMonth(month);
      setStartYear(year);
      void savePeriod({
        startMonth: month,
        startYear: year,
        endMonth,
        endYear,
        isCurrentlyStudying,
      });
    } else if (pickerTarget === "end") {
      setEndMonth(month);
      setEndYear(year);
      void savePeriod({
        startMonth,
        startYear,
        endMonth: month,
        endYear: year,
        isCurrentlyStudying,
      });
    }
    setPickerTarget(null);
  };

  const toggleCurrentlyStudying = () => {
    const next = !isCurrentlyStudying;
    setIsCurrentlyStudying(next);
    void savePeriod({
      startMonth,
      startYear,
      endMonth,
      endYear,
      isCurrentlyStudying: next,
    });
  };

  const uniquePatients = useMemo(
    () => countUniqueBookedPatients(doctorBookings),
    [doctorBookings],
  );

  const completedConsultations = useMemo(() => {
    return doctorBookings.filter((b) => b.status === "COMPLETED").length;
  }, [doctorBookings]);

  if (!isDoctor) return null;

  const doctorName = doctorProfile?.name || t("profileDetails.doctorFallback");
  const cardLocation = hasLocation ? locationText : doctorProfile?.location;
  const bioText = doctorProfile?.bio?.trim() ?? "";
  const showReadMoreBio = bioText.length > 150;
  const displayedBio =
    showReadMoreBio && !aboutExpanded ? `${bioText.slice(0, 150)}…` : bioText;

  return (
    <SafeAreaView style={styles.container}>
      <RegistrationBackground />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          activeOpacity={0.7}
        >
          <SvgXml width={22} height={22} xml={backButtonSvg} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t("profileDetails.title")}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Header Card + White Tab Shelf */}
        <View style={styles.profileTopSection}>
          <View style={styles.tabShelfBg} />

          {/* Doctor Card */}
          <View style={styles.doctorCard}>
            <View style={styles.doctorInfoRow}>
              <View style={styles.avatarContainer}>
                <DoctorAvatar
                  name={doctorProfile?.name || doctorName}
                  avatar={doctorProfile?.avatar}
                  size={88}
                  radius={44}
                  style={styles.avatarPlaceholder}
                />
                <View style={styles.onlineDotWrapper}>
                  <View style={styles.onlineDot} />
                </View>
              </View>
              <View style={styles.doctorDetails}>
                <Text style={styles.doctorName}>{`Dr. ${doctorName}`}</Text>
                <Text style={styles.doctorSpecialty}>
                  {doctorProfile?.specialty || t("profileDetails.noData")}
                </Text>
                <View style={styles.ratingRow}>
                  <SvgXml
                    width={14}
                    height={14}
                    xml={doctorProfileCardStarSvg}
                  />
                  <Text style={styles.ratingScore}>
                    {doctorProfile?.rating ?? "0.0"}
                  </Text>
                  <Text style={styles.ratingCount}>
                    ({t("profileDetails.reviews", { count: reviews.length })})
                  </Text>
                </View>
                <Text
                  style={[
                    styles.doctorLocation,
                    !cardLocation && styles.noDataText,
                  ]}
                  numberOfLines={1}
                >
                  {cardLocation || t("profileDetails.noLocationAdded")}
                </Text>
              </View>
            </View>

            <View style={styles.statsContainer}>
              <View style={styles.statsDividerTop} />
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>
                    {t("profileDetails.stats.patients")}
                  </Text>
                  <Text style={styles.statNumber}>{uniquePatients}</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>
                    {t("profileDetails.stats.consultations")}
                  </Text>
                  <Text style={styles.statNumber}>
                    {completedConsultations}
                  </Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel} numberOfLines={1}>
                    {t("profileDetails.stats.yearsExperience")}
                  </Text>
                  <Text style={styles.statNumber}>
                    {doctorProfile?.experience
                      ? `${doctorProfile.experience} yrs`
                      : "0 yrs"}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Horizontal Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabRow}
          >
            {(["about", "experience", "credentials"] as Tab[]).map((tab) => (
              <TouchableOpacity
                key={tab}
                style={styles.tab}
                onPress={() => setActiveTab(tab)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.tabText,
                    activeTab === tab && styles.tabTextActive,
                  ]}
                >
                  {tab === "about"
                    ? t("profileDetails.tabs.about")
                    : tab === "experience"
                      ? t("profileDetails.tabs.experience")
                      : t("profileDetails.tabs.credentials")}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* About Tab */}
        {activeTab === "about" && (
          <View style={styles.tabContent}>
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  {t("profileDetails.sections.personalInfo")}
                </Text>
                <TouchableOpacity
                  onPress={() => router.push("/profile-edit" as any)}
                  activeOpacity={0.7}
                >
                  <SvgXml width={22} height={22} xml={profileSectionEditSvg} />
                </TouchableOpacity>
              </View>

              <View style={styles.detailsGroup}>
                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>
                    {t("profileDetails.fields.name")}
                  </Text>
                  <View style={styles.fieldInput}>
                    <Text
                      style={[
                        styles.fieldText,
                        !doctorProfile?.name && styles.noDataText,
                      ]}
                    >
                      {doctorProfile?.name || t("profileDetails.noData")}
                    </Text>
                    <SvgXml
                      width={24}
                      height={24}
                      xml={languageSelectionMicrophoneSvg}
                    />
                  </View>
                </View>

                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>
                    {t("profileDetails.fields.mobileNumber")}
                  </Text>
                  <View style={styles.fieldInput}>
                    <Text style={styles.fieldText}>{doctorPhone}</Text>
                    <SvgXml
                      width={20}
                      height={20}
                      xml={editProfileNumberCheckSvg}
                    />
                  </View>
                </View>

                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>
                    {t("profileDetails.fields.location")}
                  </Text>
                  <View style={styles.fieldInput}>
                    <Text style={locationStyle} numberOfLines={1}>
                      {locationText}
                    </Text>
                    <SvgXml
                      width={24}
                      height={24}
                      xml={editProfileLocationSvg}
                    />
                  </View>
                </View>

                <View style={styles.aboutBlock}>
                  <Text style={styles.aboutLabel}>
                    {t("profileDetails.sections.about")}
                  </Text>
                  <View style={styles.aboutBox}>
                    {bioText ? (
                      <Text style={styles.aboutText}>
                        {displayedBio}
                        {showReadMoreBio && (
                          <Text
                            style={styles.readMore}
                            onPress={() => setAboutExpanded((prev) => !prev)}
                          >
                            {aboutExpanded ? " Read Less" : " Read More"}
                          </Text>
                        )}
                      </Text>
                    ) : (
                      <Text style={[styles.aboutText, styles.noDataText]}>
                        {t("profileDetails.noData")}
                      </Text>
                    )}
                  </View>
                </View>
              </View>
            </View>

            {/* Patient Reviews */}
            <View style={styles.reviewsSection}>
              <View style={styles.reviewsTitleRow}>
                <Text style={styles.reviewsHeading}>
                  {t("profileDetails.sections.patientReviews")}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() =>
                    router.push({
                      pathname: "/all-reviews",
                      params: {
                        doctorId: String(doctorProfile?.id),
                        doctorName: doctorProfile?.name ?? "",
                      },
                    })
                  }
                >
                  <Text style={styles.seeAllText}>
                    {t("profileDetails.actions.seeAll")}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.reviewsRatingRow}>
                <SvgXml width={17} height={16} xml={doctorProfileCardStarSvg} />
                <Text style={styles.reviewsScore}>
                  {doctorProfile?.rating ?? "0.0"}
                </Text>
                <Text style={styles.reviewsCount}>
                  ({t("profileDetails.reviewsCount", { count: reviews.length })}
                  )
                </Text>
              </View>

              {reviews.length > 0 ? (
                reviews.map((review) => (
                  <View key={review.id} style={styles.reviewCard}>
                    <View style={styles.reviewHeader}>
                      <View style={styles.reviewLeft}>
                        <View style={styles.reviewAvatar}>
                          {review.user?.avatar ? (
                            <Image
                              source={{ uri: review.user.avatar }}
                              style={{
                                width: 40,
                                height: 40,
                                borderRadius: 20,
                              }}
                            />
                          ) : (
                            <Ionicons
                              name="person-outline"
                              size={18}
                              color="#737373"
                            />
                          )}
                        </View>
                        <View style={styles.reviewInfo}>
                          <Text style={styles.reviewName}>
                            {review.user?.name ||
                              t("profileDetails.reviewer.anonymous")}
                          </Text>
                          <View style={styles.reviewStars}>
                            {Array.from({ length: review.rating }).map(
                              (_, si) => (
                                <Ionicons
                                  key={si}
                                  name="star"
                                  size={12}
                                  color="#C0612B"
                                />
                              ),
                            )}
                          </View>
                        </View>
                      </View>
                      <Text style={styles.reviewTime}>
                        {new Date(review.createdAt).toLocaleDateString()}
                      </Text>
                    </View>
                    <Text style={styles.reviewText}>{review.text}</Text>
                  </View>
                ))
              ) : (
                <View style={styles.reviewCard}>
                  <Text style={styles.reviewText}>
                    {t("profileDetails.empty.reviews")}
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Experience Tab */}
        {activeTab === "experience" && (
          <View style={styles.tabContent}>
            {/* Experiences Card */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  {t("profileDetails.sections.experiences")}
                </Text>
                <View style={styles.sectionActions}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      router.push({
                        pathname: "/profile-edit",
                        params: { tab: "experience" },
                      } as any)
                    }
                  >
                    <SvgXml
                      width={20}
                      height={20}
                      xml={profileSectionPlusSvg}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      router.push({
                        pathname: "/profile-edit",
                        params: { tab: "experience" },
                      } as any)
                    }
                  >
                    <SvgXml
                      width={22}
                      height={22}
                      xml={profileSectionEditSvg}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {doctorProfile?.experiences &&
              doctorProfile.experiences.length > 0 ? (
                doctorProfile.experiences.map((exp, i) => {
                  const desc = exp.description?.trim() ?? "";
                  const isLong = desc.length > 140;
                  const isExpOpen = !!expandedExp[i];
                  const isCurrent =
                    !!exp.isCurrent ||
                    exp.duration?.toLowerCase().includes("present");
                  return (
                    <View
                      key={i}
                      style={[styles.expItemRow, i > 0 && styles.expItemSpaced]}
                    >
                      <View style={styles.expTimelineRail}>
                        <View style={styles.expTimelineDot} />
                        <View style={styles.expTimelineLine} />
                        <View style={styles.expTimelineDot} />
                      </View>
                      <View style={styles.expContentRow}>
                        <View style={styles.expIcon}>
                          <SvgXml
                            width={20}
                            height={22}
                            xml={profileExpBuildingSvg}
                          />
                        </View>
                        <View style={styles.expTextContainer}>
                          <View style={styles.expJobInfo}>
                            <View style={styles.expClinicBlock}>
                              <Text style={styles.expTitle}>
                                {exp.organization}
                              </Text>
                              <Text style={styles.expRole}>{exp.title}</Text>
                            </View>
                            <View style={styles.expDurationRow}>
                              <View
                                style={[
                                  styles.expDateGroup,
                                  isCurrent && styles.expDateGroupBorder,
                                ]}
                              >
                                <SvgXml
                                  width={18}
                                  height={18}
                                  xml={treatmentCalendarSvg}
                                />
                                <Text style={styles.expDateText}>
                                  {exp.duration}
                                </Text>
                              </View>
                              {isCurrent && (
                                <Text style={styles.expCurrent}>
                                  {t("profileEdit.fields.currentlyWorking")}
                                </Text>
                              )}
                            </View>
                            {cardLocation ? (
                              <View style={styles.expLocationRow}>
                                <SvgXml
                                  width={14}
                                  height={16}
                                  xml={locationPinSvg}
                                />
                                <Text style={styles.expLocationText}>
                                  {cardLocation}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                          {desc ? (
                            <Text style={styles.expDescription}>
                              {isLong && !isExpOpen
                                ? `${desc.slice(0, 140)}…`
                                : desc}
                              {isLong && (
                                <Text
                                  style={styles.readMore}
                                  onPress={() =>
                                    setExpandedExp((prev) => ({
                                      ...prev,
                                      [i]: !prev[i],
                                    }))
                                  }
                                >
                                  {isExpOpen ? " Read Less" : " Read More"}
                                </Text>
                              )}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={[styles.expDescription, styles.noDataText]}>
                  {t("profileDetails.empty.experiences")}
                </Text>
              )}
            </View>

            {/* Qualifications Card */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  {t("profileDetails.sections.qualifications")}
                </Text>
                <View style={styles.sectionActions}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      router.push({
                        pathname: "/profile-edit",
                        params: {
                          tab: "credentials",
                          section: "qualifications",
                        },
                      } as any)
                    }
                  >
                    <SvgXml
                      width={20}
                      height={20}
                      xml={profileSectionPlusSvg}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      router.push({
                        pathname: "/profile-edit",
                        params: {
                          tab: "credentials",
                          section: "qualifications",
                        },
                      } as any)
                    }
                  >
                    <SvgXml
                      width={22}
                      height={22}
                      xml={profileSectionEditSvg}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {displayQualifications.length > 0 ? (
                displayQualifications.map((qual, i) => (
                  <View
                    key={i}
                    style={[styles.qualHeader, i > 0 && { marginTop: 8 }]}
                  >
                    <View style={styles.qualLogo}>
                      <Ionicons
                        name="school-outline"
                        size={26}
                        color="#C0612B"
                      />
                    </View>
                    <View style={styles.qualTextCol}>
                      <Text style={styles.qualSchool}>{qual}</Text>
                      {doctorProfile?.credentialPeriod?.endYear ? (
                        <Text style={styles.qualYear}>
                          {doctorProfile.credentialPeriod.endYear}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.qualHeader}>
                  <View style={styles.qualLogo}>
                    <Ionicons name="school-outline" size={26} color="#C0612B" />
                  </View>
                  <View style={styles.qualTextCol}>
                    <Text style={[styles.qualSchool, styles.noDataText]}>
                      {t("profileDetails.empty.qualifications")}
                    </Text>
                  </View>
                </View>
              )}

              {displayDocumentUri ? (
                <Image
                  source={{ uri: displayDocumentUri }}
                  style={styles.qualCertImage}
                  resizeMode="cover"
                />
              ) : null}
            </View>

            {/* Specialization Card */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  {t("profileDetails.sections.specialization")}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() =>
                    router.push({
                      pathname: "/profile-edit",
                      params: { tab: "credentials" },
                    } as any)
                  }
                >
                  <SvgXml width={22} height={22} xml={profileSectionEditSvg} />
                </TouchableOpacity>
              </View>

              <View style={styles.tagsContainer}>
                {doctorProfile?.specializations &&
                doctorProfile.specializations.length > 0 ? (
                  doctorProfile.specializations.map((tag) => (
                    <View key={tag} style={styles.tagItem}>
                      <SvgXml
                        width={28}
                        height={28}
                        xml={getSpecializationSvg(tag)}
                      />
                      <Text style={styles.tagText}>{tag}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={[styles.tagText, styles.noDataText]}>
                    {t("profileDetails.empty.specializations")}
                  </Text>
                )}
                <TouchableOpacity
                  style={styles.tagItem}
                  activeOpacity={0.8}
                  onPress={() =>
                    router.push({
                      pathname: "/profile-edit",
                      params: { tab: "credentials" },
                    } as any)
                  }
                >
                  <SvgXml width={32} height={32} xml={profileSpecAddSvg} />
                  <Text style={styles.tagText}>
                    {t("profileDetails.actions.addMore")}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* Credentials Tab */}
        {activeTab === "credentials" && (
          <View style={styles.tabContent}>
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  {t("profileDetails.sections.credentials")}
                </Text>
                <View style={styles.sectionActions}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={handleDeleteCredentials}
                  >
                    <SvgXml
                      width={24}
                      height={24}
                      xml={profileSectionDeleteSvg}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      router.push({
                        pathname: "/profile-edit",
                        params: { tab: "credentials" },
                      } as any)
                    }
                  >
                    <SvgXml
                      width={22}
                      height={22}
                      xml={profileSectionEditSvg}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.detailsGroup}>
                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>
                    {t("profileDetails.fields.certifications")}
                  </Text>
                  <View style={styles.fieldInput}>
                    <Text
                      style={[
                        styles.fieldText,
                        doctorProfile?.qualifications?.[0]
                          ? undefined
                          : styles.noDataText,
                      ]}
                    >
                      {doctorProfile?.qualifications?.[0] ||
                        t("profileDetails.noData")}
                    </Text>
                    <SvgXml
                      width={24}
                      height={24}
                      xml={languageSelectionMicrophoneSvg}
                    />
                  </View>
                </View>

                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>
                    {t("profileDetails.fields.instituteName")}
                  </Text>
                  <View style={styles.fieldInput}>
                    <Text
                      style={[
                        styles.fieldText,
                        doctorProfile?.qualifications?.[1]
                          ? undefined
                          : styles.noDataText,
                      ]}
                    >
                      {doctorProfile?.qualifications?.[1] ||
                        t("profileDetails.noData")}
                    </Text>
                    <SvgXml
                      width={20}
                      height={20}
                      xml={editProfileNumberCheckSvg}
                    />
                  </View>
                </View>

                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>
                    {t("profileDetails.fields.location")}
                  </Text>
                  <View style={styles.fieldInput}>
                    <Text style={locationStyle} numberOfLines={1}>
                      {locationText}
                    </Text>
                    <SvgXml
                      width={24}
                      height={24}
                      xml={editProfileLocationSvg}
                    />
                  </View>
                </View>

                <View style={styles.halfRow}>
                  <View style={styles.halfField}>
                    <Text style={styles.periodLabel}>
                      {t("profileDetails.fields.startDate")}
                    </Text>
                    <TouchableOpacity
                      style={styles.dropdownField}
                      onPress={() => setPickerTarget("start")}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.periodText} numberOfLines={1}>
                        {`${monthLabel(startMonth)} ${startYear}`}
                      </Text>
                      <SvgXml
                        width={24}
                        height={24}
                        xml={profileFieldChevronSvg}
                      />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.halfField}>
                    <Text style={styles.periodLabel}>
                      {t("profileDetails.fields.endDate")}
                    </Text>
                    <TouchableOpacity
                      style={[
                        styles.dropdownField,
                        isCurrentlyStudying && styles.dropdownFieldDisabled,
                      ]}
                      onPress={() => {
                        if (!isCurrentlyStudying) setPickerTarget("end");
                      }}
                      disabled={isCurrentlyStudying}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.periodText} numberOfLines={1}>
                        {isCurrentlyStudying
                          ? t("profileDetails.present")
                          : `${monthLabel(endMonth)} ${endYear}`}
                      </Text>
                      {!isCurrentlyStudying && (
                        <SvgXml
                          width={24}
                          height={24}
                          xml={profileFieldChevronSvg}
                        />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.checkboxRow}
                  activeOpacity={0.7}
                  onPress={toggleCurrentlyStudying}
                >
                  <View
                    style={[
                      styles.checkbox,
                      isCurrentlyStudying && styles.checkboxChecked,
                    ]}
                  >
                    {isCurrentlyStudying && (
                      <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                    )}
                  </View>
                  <Text style={styles.checkboxLabel}>
                    {t("profileDetails.currentlyStudying")}
                  </Text>
                </TouchableOpacity>

                <View style={styles.academicSection}>
                  <Text style={styles.academicLabel}>
                    {t("profileDetails.fields.academicCredentialsRequired")}
                  </Text>
                  <TouchableOpacity
                    style={[
                      styles.uploadArea,
                      displayDocumentUri && styles.uploadAreaFilled,
                    ]}
                    activeOpacity={0.7}
                    onPress={handleUploadDocument}
                  >
                    {displayDocumentUri ? (
                      <Image
                        source={{ uri: displayDocumentUri }}
                        style={styles.uploadedPhoto}
                        resizeMode="cover"
                      />
                    ) : (
                      <>
                        <SvgXml
                          width={80}
                          height={80}
                          xml={profileUploadPhoto80Svg}
                        />
                        <Text style={styles.uploadText}>
                          {t("profileDetails.actions.tapToUpload")}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.addMoreBtn}
                    activeOpacity={0.8}
                    onPress={handleUploadDocument}
                  >
                    <SvgXml
                      width={24}
                      height={24}
                      xml={profileAddMorePhotoSvg}
                    />
                    <Text style={styles.addMoreBtnText}>
                      {t("profileDetails.actions.addMore")}
                    </Text>
                  </TouchableOpacity>
                </View>

                {pendingFiles.length > 0 && (
                  <TouchableOpacity
                    style={[styles.saveBtn, isSavingDocs && { opacity: 0.6 }]}
                    activeOpacity={0.8}
                    onPress={handleSaveDocuments}
                    disabled={isSavingDocs}
                  >
                    {isSavingDocs ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={18}
                          color="#FFFFFF"
                        />
                        <Text style={styles.saveBtnText}>
                          {t("profileDetails.actions.savePhoto")}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      <MonthYearPickerModal
        visible={pickerTarget !== null}
        title={
          pickerTarget === "start"
            ? t("profileDetails.fields.startDate")
            : t("profileDetails.fields.endDate")
        }
        month={monthLabel(pickerTarget === "start" ? startMonth : endMonth)}
        year={pickerTarget === "start" ? startYear : endYear}
        months={MONTHS.map((m) => monthLabel(m))}
        years={YEARS}
        onConfirm={(monthValue, yearValue) => {
          const englishMonth =
            MONTHS.find((m) => monthLabel(m) === monthValue) ?? monthValue;
          confirmPeriodPicker(englishMonth, yearValue);
        }}
        onClose={() => setPickerTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FAF8F5" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#C0612B",
    borderWidth: 1.8,
    borderColor: "#F3EFEA",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: { fontSize: 24, fontWeight: "600", color: "#171717" },
  scrollContainer: { paddingBottom: 40 },

  // Profile Top Card + Overlapping White Tab Shelf
  profileTopSection: {
    position: "relative",
    paddingTop: 16,
  },
  tabShelfBg: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 117,
    backgroundColor: "#FFFFFF",
  },
  doctorCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F9EFEA",
    marginHorizontal: 15,
    paddingTop: 24,
    paddingBottom: 6,
    shadowColor: "#004080",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },
  doctorInfoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 25,
    gap: 16,
    marginBottom: 12,
  },
  avatarContainer: { position: "relative" },
  avatarPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#FFF2EB",
    overflow: "hidden",
  },
  onlineDotWrapper: {
    position: "absolute",
    top: 8,
    right: 0,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#00D65B",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 2,
  },
  onlineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#00D65B",
  },
  doctorDetails: { flex: 1, gap: 8 },
  doctorName: { fontSize: 16, fontWeight: "600", color: "#171717" },
  doctorSpecialty: { fontSize: 12, fontWeight: "600", color: "#525252" },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  ratingScore: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E1F20",
    lineHeight: 16,
  },
  ratingCount: {
    fontSize: 13,
    fontWeight: "400",
    color: "#9393AA",
    lineHeight: 16,
  },
  doctorLocation: { fontSize: 14, fontWeight: "400", color: "#737373" },
  statsContainer: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  statsDividerTop: { height: 1, backgroundColor: "#FAFAFA", width: "100%" },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statItem: { flex: 1, alignItems: "center", gap: 2 },
  statLabel: {
    fontSize: 12,
    fontWeight: "400",
    color: "#9393AA",
    lineHeight: 14,
    textAlign: "center",
  },
  statNumber: {
    fontSize: 17,
    fontWeight: "400",
    color: "#1E1F20",
    textAlign: "center",
  },

  // Tabs
  tabRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
  },
  tab: { paddingVertical: 2 },
  tabText: { fontSize: 16, fontWeight: "400", color: "#737373" },
  tabTextActive: {
    fontWeight: "600",
    color: "#171717",
    textDecorationLine: "underline",
  },

  // Tab Body & Cards
  tabContent: { paddingTop: 20, gap: 20 },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 15,
    gap: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { fontSize: 16, fontWeight: "500", color: "#000000" },
  sectionActions: { flexDirection: "row", alignItems: "center", gap: 8 },

  // Fields
  detailsGroup: { gap: 12 },
  fieldBlock: { gap: 0 },
  fieldLabel: {
    fontSize: 14,
    fontWeight: "400",
    color: "#737373",
    lineHeight: 20,
    padding: 4,
  },
  fieldInput: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E8E1D8",
    paddingHorizontal: 16,
    height: 48,
    gap: 10,
  },
  fieldText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#171717",
    lineHeight: 20,
  },
  noDataText: { color: "#9C9690", fontWeight: "400" },

  // About Bio
  aboutBlock: { gap: 12, marginTop: 4 },
  aboutLabel: { fontSize: 14, fontWeight: "400", color: "#737373" },
  aboutBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E8E1D8",
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 117,
  },
  aboutText: {
    fontSize: 13,
    fontWeight: "400",
    color: "#1E1F20",
    lineHeight: 22,
  },
  readMore: { color: "#C0612B", fontWeight: "600" },

  // Reviews
  reviewsSection: { paddingHorizontal: 16, gap: 12 },
  reviewsTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 8,
  },
  reviewsHeading: {
    fontSize: 20,
    fontWeight: "600",
    color: "#1A1C1C",
    lineHeight: 28,
  },
  seeAllText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#99420D",
    lineHeight: 16,
  },
  reviewsRatingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  reviewsScore: {
    fontSize: 20,
    fontWeight: "700",
    color: "#99420D",
    lineHeight: 28,
  },
  reviewsCount: {
    fontSize: 16,
    fontWeight: "400",
    color: "#56433A",
    lineHeight: 24,
  },
  reviewCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    gap: 8,
    shadowColor: "#C4622D",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  reviewHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  reviewLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  reviewAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E7E1DE",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  reviewInfo: { flex: 1, gap: 2 },
  reviewName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1C",
    lineHeight: 24,
  },
  reviewStars: { flexDirection: "row", gap: 2 },
  reviewTime: {
    fontSize: 12,
    fontWeight: "600",
    color: "#56433A",
    lineHeight: 16,
  },
  reviewText: {
    fontSize: 15,
    fontWeight: "400",
    color: "#56433A",
    lineHeight: 24,
  },

  // Experience
  expItemRow: { flexDirection: "row", gap: 14, alignItems: "stretch" },
  expItemSpaced: { marginTop: 12 },
  expTimelineRail: { alignItems: "center", paddingVertical: 4 },
  expTimelineDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: "#F2DFD5",
  },
  expTimelineLine: { flex: 1, width: 1.5, backgroundColor: "#F2DFD5" },
  expContentRow: {
    flex: 1,
    flexDirection: "row",
    gap: 13,
    alignItems: "flex-start",
  },
  expIcon: {
    padding: 8,
    borderRadius: 24,
    backgroundColor: "#FBE6DA",
    borderWidth: 1,
    borderColor: "#F2DFD5",
    justifyContent: "center",
    alignItems: "center",
  },
  expTextContainer: { flex: 1, gap: 12 },
  expJobInfo: { gap: 10 },
  expClinicBlock: { gap: 4 },
  expTitle: { fontSize: 16, fontWeight: "500", color: "#171717" },
  expRole: { fontSize: 12, fontWeight: "400", color: "#737373" },
  expDurationRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  expDateGroup: { flexDirection: "row", alignItems: "center", gap: 6 },
  expDateGroupBorder: {
    borderRightWidth: 1,
    borderRightColor: "#A3A3A3",
    paddingRight: 8,
  },
  expDateText: { fontSize: 10, fontWeight: "400", color: "#737373" },
  expCurrent: { fontSize: 10, fontWeight: "400", color: "#6D9F3B" },
  expLocationRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  expLocationText: { fontSize: 12, fontWeight: "400", color: "#737373" },
  expDescription: {
    fontSize: 13,
    fontWeight: "400",
    color: "#1E1F20",
    lineHeight: 22,
  },

  // Qualifications
  qualHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  qualLogo: {
    width: 56,
    height: 56,
    borderRadius: 4,
    backgroundColor: "#FBE6DA",
    justifyContent: "center",
    alignItems: "center",
  },
  qualTextCol: { flex: 1, gap: 4 },
  qualSchool: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1E1F20",
    lineHeight: 18,
  },
  qualYear: {
    fontSize: 13,
    fontWeight: "400",
    color: "#9393AA",
    lineHeight: 16,
  },
  qualCertImage: { width: "100%", height: 81, borderRadius: 16 },

  // Specialization Tags
  tagsContainer: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  tagItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9EFEA",
    borderRadius: 16,
    padding: 10,
    gap: 10,
  },
  tagText: { fontSize: 14, fontWeight: "600", color: "#000000" },

  // Credentials
  halfRow: { flexDirection: "row", gap: 24, marginTop: 4 },
  halfField: { flex: 1, gap: 12 },
  periodLabel: { fontSize: 14, fontWeight: "400", color: "#737373" },
  dropdownField: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E8E1D8",
    paddingHorizontal: 16,
    height: 44,
  },
  dropdownFieldDisabled: { opacity: 0.6 },
  periodText: {
    fontSize: 16,
    fontWeight: "400",
    color: "#171717",
    lineHeight: 22,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 2,
    borderWidth: 2,
    borderColor: "#49454F",
    justifyContent: "center",
    alignItems: "center",
  },
  checkboxChecked: { backgroundColor: "#C0612B", borderColor: "#C0612B" },
  checkboxLabel: {
    fontSize: 16,
    fontWeight: "400",
    color: "#171717",
    lineHeight: 22,
  },
  academicSection: { gap: 8, marginTop: 4 },
  academicLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#171717",
    lineHeight: 22,
  },
  uploadArea: {
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E8E1D8",
    paddingHorizontal: 16,
    paddingVertical: 40,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  uploadAreaFilled: { padding: 0, height: 196, overflow: "hidden" },
  uploadedPhoto: { width: "100%", height: "100%", borderRadius: 8 },
  uploadText: {
    fontSize: 16,
    fontWeight: "400",
    color: "#A3A3A3",
    lineHeight: 22,
  },
  addMoreBtn: {
    alignSelf: "flex-start",
    height: 64,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E8E1D8",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  addMoreBtnText: {
    fontSize: 12,
    fontWeight: "400",
    color: "#A3A3A3",
    lineHeight: 22,
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#C0612B",
    borderRadius: 12,
    height: 48,
    marginTop: 8,
  },
  saveBtnText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
});
