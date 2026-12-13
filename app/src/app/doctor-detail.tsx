import React, { useMemo } from "react";

import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { SvgXml } from "react-native-svg";

import {
  backButtonSvg,
  doctorCardLocationSvg,
  doctorCardStarSvg,
  doctorDetailArrowRightSvg,
  doctorDetailAvailabilitySvg,
  doctorDetailConfirmSlotSvg,
  doctorNotificationSvg,
} from "@/components/icons/svg-icon-sources";

import { useGetDoctorByIdQuery } from "@/store/doctorsApi";
import { useGetServicesQuery } from "@/store/servicesApi";
import { useGetAvailabilityQuery } from "@/store/doctorPortalApi";
import { DoctorAvatar } from "@/components/doctor-avatar";

// Types

type DoctorExperience = {
  id?: number | string;
  title?: string;
  position?: string;
  jobTitle?: string;
  organization?: string;
  institution?: string;
  hospital?: string;
  duration?: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  description?: string;
};

type CredentialPeriod = {
  startMonth?: string;
  startYear?: string;
  endMonth?: string;
  endYear?: string;
  isCurrentlyStudying?: boolean;
};

type AvailabilityEntry = {
  id?: number;
  isActive?: boolean;
  startTime: string;
  endTime: string;
};

type DoctorProfile = {
  id: number | string;
  name: string;
  specialty: string;
  location?: string;
  rating?: number | null;
  reviewCount?: number;
  avatar?: string | null;
  bio?: string | null;
  experience?: string | null;
  experiences?: DoctorExperience[];
  yearsOfExperience?: number | string | null;
  qualifications?: string[];
  specializations?: string[];
  isVerified?: boolean;
  credentialPeriod?: CredentialPeriod | null;
};

// Helpers

function formatTime12h(time?: string): string | null {
  if (!time) return null;

  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());

  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);

  if (hour > 23 || minute > 59) return null;

  const period = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 || 12;

  return minute === 0
    ? `${hour12} ${period}`
    : `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

function getTimeInMinutes(time: string): number {
  const match = /^(\d{1,2})(?::(\d{2}))? (AM|PM)$/.exec(time);

  if (!match) return -1;

  let hour = Number(match[1]) % 12;

  if (match[3] === "PM") {
    hour += 12;
  }

  return hour * 60 + Number(match[2] ?? 0);
}

function uniqueValues<T>(values: T[] = []): T[] {
  return [
    ...new Set(
      values.filter(
        (value) =>
          value !== null && value !== undefined && String(value).trim() !== "",
      ),
    ),
  ];
}

// Reusable section component

function ProfileSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

// Doctor detail screen

export default function DoctorDetailScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const { id } = useLocalSearchParams<{ id: string }>();
  const doctorId = id ?? "";

  const parsedDoctorId = Number(doctorId);

  const validDoctorId =
    doctorId.trim() !== "" &&
    Number.isInteger(parsedDoctorId) &&
    parsedDoctorId > 0;

  // Get doctor information

  const {
    data: doctorData,
    isLoading: isDoctorLoading,
    isFetching: isDoctorFetching,
    refetch: refetchDoctor,
  } = useGetDoctorByIdQuery(doctorId, {
    skip: !validDoctorId,
  });

  // Get doctor availability

  const { data: availabilityData = [] } = useGetAvailabilityQuery(
    parsedDoctorId,
    {
      skip: !validDoctorId,
    },
  );

  // Get doctor services

  const { data: services = [] } = useGetServicesQuery(
    {
      providerType: "doctor",
      providerId: validDoctorId ? parsedDoctorId : undefined,
    },
    {
      skip: !validDoctorId,
    },
  );

  // Prepare availability information

  const availabilityLabel = useMemo(() => {
    const availability = availabilityData as AvailabilityEntry[];

    const active = availability.filter((entry) => entry.isActive !== false);

    if (active.length === 0) return null;

    const times = active
      .map((entry) => ({
        start: formatTime12h(entry.startTime),
        end: formatTime12h(entry.endTime),
      }))
      .filter((item): item is { start: string; end: string } =>
        Boolean(item.start && item.end),
      );

    if (times.length === 0) return null;

    const starts = times.map((item) => item.start);
    const ends = times.map((item) => item.end);

    const earliestStart = starts.reduce((min, current) =>
      getTimeInMinutes(current) < getTimeInMinutes(min) ? current : min,
    );

    const latestEnd = ends.reduce((max, current) =>
      getTimeInMinutes(current) > getTimeInMinutes(max) ? current : max,
    );

    return `${earliestStart} - ${latestEnd}`;
  }, [availabilityData]);

  // Prepare doctor information

  const doctor = useMemo(() => {
    if (!doctorData) return null;

    const data = doctorData as DoctorProfile;

    return {
      id: String(data.id),
      name: data.name,
      specialty: data.specialty,
      location: data.location || "",
      rating: data.rating,
      reviews: data.reviewCount ?? 0,
      avatar: data.avatar ?? "",
      bio: data.bio || "",
      experiences: Array.isArray(data.experiences) ? data.experiences : [],
      experienceSummary: data.experience?.trim() || "",
      yearsOfExperience: data.yearsOfExperience,
      qualifications: uniqueValues(data.qualifications ?? []),
      specializations: uniqueValues(data.specializations ?? []),
      credentialPeriod: data.credentialPeriod ?? null,
      availability: availabilityLabel,
    };
  }, [doctorData, availabilityLabel]);

  // Header

  const header = (
    <View style={styles.header}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <TouchableOpacity
          style={styles.circleButton}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <SvgXml width={20} height={20} xml={backButtonSvg} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>{t("doctorDetail.title")}</Text>
      </View>

      <TouchableOpacity
        style={styles.circleButton}
        activeOpacity={0.8}
        onPress={() => router.push("/notifications")}
      >
        <SvgXml width={20} height={20} xml={doctorNotificationSvg} />
      </TouchableOpacity>
    </View>
  );

  // Invalid doctor ID

  if (!validDoctorId) {
    return (
      <SafeAreaView style={styles.container}>
        {header}

        <View style={styles.stateContainer}>
          <Text style={styles.stateText}>Invalid doctor ID.</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Loading and error states

  if (!doctor) {
    return (
      <SafeAreaView style={styles.container}>
        {header}

        <View style={styles.stateContainer}>
          {isDoctorLoading || isDoctorFetching ? (
            <ActivityIndicator size="large" color="#BD632F" />
          ) : (
            <>
              <Text style={styles.stateText}>
                {t("doctorDetail.loadFailed", "Unable to load doctor details.")}
              </Text>

              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => refetchDoctor()}
                activeOpacity={0.8}
              >
                <Text style={styles.retryText}>
                  {t("doctorDetail.retry", "Retry")}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // Main screen

  return (
    <SafeAreaView style={styles.container}>
      {header}

      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Doctor profile */}

        <View style={styles.doctorCard}>
          <DoctorAvatar
            name={doctor.name}
            avatar={doctor.avatar}
            size={88}
            radius={24}
            style={styles.doctorPortrait}
          />

          <View style={styles.doctorDetails}>
            <Text style={styles.doctorName}>{doctor.name}</Text>

            <Text style={styles.doctorSpecialty}>{doctor.specialty}</Text>

            {doctor.location ? (
              <View style={styles.ratingLocationRow}>
                <SvgXml
                  width={11}
                  height={11}
                  xml={doctorCardLocationSvg}
                  style={styles.locationPin}
                />

                <Text style={styles.locationTextMeta}>{doctor.location}</Text>
              </View>
            ) : null}

            <View style={styles.ratingRow}>
              <SvgXml
                width={11}
                height={11}
                xml={doctorCardStarSvg}
                style={styles.starIcon}
              />

              <Text style={styles.ratingValue}>{doctor.rating ?? "N/A"}</Text>

              <Text style={styles.ratingSeparator}>|</Text>

              <Text style={styles.reviewsText}>
                {doctor.reviews} {doctor.reviews === 1 ? "Review" : "Reviews"}
              </Text>
            </View>
          </View>
        </View>

        {/* Availability */}

        <TouchableOpacity
          style={styles.availabilityCard}
          activeOpacity={0.85}
          onPress={() =>
            router.push({
              pathname: "/book-slot",
              params: { id: doctor.id },
            })
          }
        >
          <View style={styles.availabilityLeft}>
            <View style={styles.clockCircle}>
              <SvgXml
                width={26.66666603088379}
                height={26.66666603088379}
                xml={doctorDetailAvailabilitySvg}
              />
            </View>

            <View style={styles.availabilityMeta}>
              <Text style={styles.availabilityTitle}>
                {t("doctorDetail.availability")}
              </Text>

              <Text style={styles.availabilityTime}>
                {doctor.availability || "Availability not provided"}
              </Text>
            </View>
          </View>

          <SvgXml width={9} height={15} xml={doctorDetailArrowRightSvg} />
        </TouchableOpacity>

        {/* 1. Specializations */}

        {doctor.specializations.length > 0 && (
          <ProfileSection title={t("doctorDetail.specializationsTitle")}>
            {doctor.specializations.map((spec, index) => (
              <View key={`${spec}-${index}`} style={styles.listRow}>
                <Text style={styles.bulletPoint}>•</Text>

                <Text style={styles.bodyText}>{spec}</Text>
              </View>
            ))}
          </ProfileSection>
        )}

        {/* 2. Professional Experience */}

        <ProfileSection title={t("doctorDetail.experienceTitle", "Experience")}>
          {doctor.yearsOfExperience !== null &&
          doctor.yearsOfExperience !== undefined &&
          String(doctor.yearsOfExperience).trim() !== "" ? (
            <View style={styles.experienceSummary}>
              <Text style={styles.experienceTitle}>
                {doctor.yearsOfExperience}{" "}
                {Number(doctor.yearsOfExperience) === 1 ? "year" : "years"} of
                experience
              </Text>
            </View>
          ) : null}

          {doctor.experiences.length > 0 ? (
            doctor.experiences.map((item, index) => {
              const organization =
                item.organization || item.institution || item.hospital;
              const startYear = item.duration || item.startDate;
              const endYear = item.isCurrent ? "Present" : item.endDate;
              const title =
                item.title ||
                item.position ||
                item.jobTitle ||
                "Professional Experience";

              return (
                <View key={item.id ?? index} style={styles.experienceItem}>
                  <Text style={styles.experienceTitle}>{title}</Text>

                  {organization ? (
                    <Text style={styles.experienceOrganization}>
                      {organization}
                    </Text>
                  ) : null}

                  {startYear || endYear ? (
                    <Text style={styles.experienceDate}>
                      {startYear || ""}
                      {startYear && endYear ? " - " : ""}
                      {endYear || ""}
                    </Text>
                  ) : null}

                  {item.description ? (
                    <Text style={styles.bodyText}>{item.description}</Text>
                  ) : null}
                </View>
              );
            })
          ) : doctor.experienceSummary ? (
            <View style={styles.experienceItem}>
              <Text style={styles.bodyText}>{doctor.experienceSummary}</Text>
            </View>
          ) : null}

          {doctor.experiences.length === 0 &&
          !doctor.experienceSummary &&
          (doctor.yearsOfExperience === null ||
            doctor.yearsOfExperience === undefined ||
            String(doctor.yearsOfExperience).trim() === "") ? (
            <Text style={styles.emptyExperienceText}>
              {t(
                "doctorDetail.noExperience",
                "No professional experience information available.",
              )}
            </Text>
          ) : null}
        </ProfileSection>

        {/* 3. Education & Qualifications */}

        {(doctor.qualifications.length > 0 || doctor.credentialPeriod) && (
          <ProfileSection title={t("doctorDetail.educationTitle")}>
            {doctor.qualifications.map((qualification, index) => (
              <View key={`${qualification}-${index}`} style={styles.listRow}>
                <View style={styles.educationIcon}>
                  <Text style={styles.educationIconText}>🎓</Text>
                </View>

                <Text style={styles.bodyText}>{qualification}</Text>
              </View>
            ))}

            {doctor.credentialPeriod && (
              <View style={styles.educationPeriod}>
                <Text style={styles.educationPeriodTitle}>
                  Education Period
                </Text>

                <Text style={styles.bodyText}>
                  {doctor.credentialPeriod.startMonth}{" "}
                  {doctor.credentialPeriod.startYear}
                  {" - "}
                  {doctor.credentialPeriod.isCurrentlyStudying
                    ? "Present"
                    : `${doctor.credentialPeriod.endMonth ?? ""} ${
                        doctor.credentialPeriod.endYear ?? ""
                      }`}
                </Text>

                {doctor.credentialPeriod.isCurrentlyStudying && (
                  <Text style={styles.currentStatus}>Currently Studying</Text>
                )}
              </View>
            )}
          </ProfileSection>
        )}

        {/* Services */}

        {services.length > 0 && (
          <ProfileSection title={t("doctorDetail.servicesTitle")}>
            {services.map((service) => (
              <View key={service.id} style={styles.serviceItem}>
                <Text style={styles.serviceName}>{service.name}</Text>

                <Text style={styles.mutedText}>
                  {t("doctorDetail.serviceMeta", {
                    price: service.price,
                    minutes: service.durationMinutes,
                  })}
                </Text>
              </View>
            ))}
          </ProfileSection>
        )}
      </ScrollView>

      {/* Book appointment */}

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={styles.bookButton}
          onPress={() =>
            router.push({
              pathname: "/book-slot",
              params: { id: doctor.id },
            })
          }
          activeOpacity={0.85}
        >
          <SvgXml
            width={20}
            height={20}
            xml={doctorDetailConfirmSlotSvg}
            style={styles.bookButtonIcon}
          />

          <Text style={styles.bookButtonText}>
            {t("doctorDetail.bookSlot")}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// Styles

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAF9F6",
  },

  stateContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },

  stateText: {
    fontSize: 14,
    color: "#7C7672",
    textAlign: "center",
    marginBottom: 16,
  },

  retryButton: {
    backgroundColor: "#BD632F",
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },

  retryText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  scrollContainer: {
    paddingHorizontal: 24,
    paddingBottom: 120,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 16,
    marginBottom: 20,
  },

  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#BD632F",
    justifyContent: "center",
    alignItems: "center",
  },

  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1A1817",
  },

  doctorCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#D9A08040",
    flexDirection: "row",
  },

  doctorPortrait: {
    width: 88,
    height: 88,
    borderRadius: 24,
    marginRight: 16,
  },

  doctorDetails: {
    flex: 1,
    justifyContent: "center",
  },

  doctorName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#171717",
  },

  doctorSpecialty: {
    fontSize: 14,
    color: "#525252",
    fontWeight: "600",
  },

  ratingLocationRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  locationPin: {
    marginRight: 4,
  },

  locationTextMeta: {
    fontSize: 12,
    color: "#737373",
    fontWeight: "400",
    flexShrink: 1,
  },

  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  ratingSeparator: {
    fontSize: 11,
    color: "#9C9690",
    marginHorizontal: 6,
  },

  starIcon: {
    marginRight: 4,
  },

  ratingValue: {
    fontSize: 12,
    fontWeight: "400",
    color: "#525252",
    marginRight: 4,
  },

  reviewsText: {
    fontSize: 12,
    color: "#525252",
    fontWeight: "400",
  },

  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E1DC",
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#171717",
    marginBottom: 14,
  },

  bodyText: {
    fontSize: 13,
    color: "#4C4844",
    lineHeight: 21,
    flexShrink: 1,
  },

  listRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },

  bulletPoint: {
    fontSize: 18,
    color: "#BD632F",
    marginRight: 10,
  },

  educationIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#FFF1E8",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  educationIconText: {
    fontSize: 15,
  },

  educationPeriod: {
    marginTop: 8,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F0ECE8",
  },

  educationPeriodTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#7C7672",
    marginBottom: 6,
  },

  currentStatus: {
    color: "#27845B",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 6,
  },

  experienceSummary: {
    backgroundColor: "#FFF8F3",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },

  emptyExperienceText: {
    fontSize: 13,
    lineHeight: 20,
    color: "#9C9690",
  },

  experienceItem: {
    borderLeftWidth: 2,
    borderLeftColor: "#BD632F",
    paddingLeft: 14,
    marginBottom: 20,
  },

  experienceTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1817",
    marginBottom: 5,
  },

  experienceOrganization: {
    fontSize: 13,
    color: "#525252",
    fontWeight: "600",
    marginBottom: 5,
  },

  experienceDate: {
    fontSize: 12,
    color: "#9C9690",
    marginBottom: 8,
  },

  mutedText: {
    fontSize: 12,
    color: "#9C9690",
    marginTop: 5,
  },

  availabilityCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E1DC",
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
  },

  availabilityLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },

  clockCircle: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "#FBE6DA",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  availabilityMeta: {
    justifyContent: "center",
    flex: 1,
  },

  availabilityTitle: {
    fontSize: 12,
    color: "#9C9690",
    fontWeight: "600",
    marginBottom: 4,
  },

  availabilityTime: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1817",
  },

  serviceItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F0ECE8",
  },

  serviceName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1817",
  },

  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 24,
    paddingVertical: 16,
  },

  bookButton: {
    backgroundColor: "#BD632F",
    height: 52,
    borderRadius: 16,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#BD632F",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },

  bookButtonIcon: {
    marginRight: 8,
  },

  bookButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});
