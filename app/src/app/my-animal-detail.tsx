import { useCallback, useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Dimensions,
  Share,
  FlatList,
  ImageSourcePropType,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SvgXml } from 'react-native-svg';
import { useGetAnimalByIdQuery, useDeleteAnimalMutation } from '@/store/animalsApi';
import { useGetDoctorBookingsQuery } from '@/store/doctorPortalApi';
import { useGetByAnimalMedicalEventsQuery } from '@/store/medicalEventsApi';
import { isRenderableImageUri } from '@/utils/photo-uri';
import { ageToMonths } from '@/utils/age';
import { isUnderTreatment } from '@/utils/health-status';
import {
  animalDetailShareSvg,
  animalDetailShopCartSvg,
  backButtonSvg,
  doctorNotificationSvg,
  profileEditSvg,
  tintSvg,
} from '@/components/icons/svg-icon-sources';

const { width } = Dimensions.get('window');
const AUTO_SCROLL_MS = 3000;
const SLIDE_HEIGHT = 320;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function parsePositiveNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).replace(/[^\d.]/g, '');
  if (!cleaned) return null;
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function formatWeightWithKg(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  return /kg/i.test(trimmed) ? trimmed : `${trimmed} kg`;
}

type EventKind = 'consultation' | 'treatment' | 'vaccination' | 'labTest' | 'other';

function eventTypeKey(type?: string): EventKind {
  switch (type) {
    case 'CONSULTATION':
      return 'consultation';
    case 'TREATMENT':
      return 'treatment';
    case 'VACCINATION':
      return 'vaccination';
    case 'LAB_TEST':
      return 'labTest';
    default:
      return 'other';
  }
}

/**
- Medical events store free-form jsonb content whose shape varies per type.
- Flatten it into label/value rows (arrays joined) so the section renders the
- same way no matter which fields a doctor recorded.
 */
function eventDetailRows(data?: Record<string, any> | null): { label: string; value: string }[] {
  if (!data) return [];
  return Object.entries(data)
    .map(([key, value]) => {
      const label = key
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, (char) => char.toUpperCase());
      const text = Array.isArray(value)
        ? value.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join(', ')
        : typeof value === 'string'
          ? value
          : JSON.stringify(value);
      return { label, value: text };
    })
    .filter((row) => !!row.value && row.value !== 'null');
}

export default function MyAnimalDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams();
  const id = String(params.id || '');

  const { data: animal, isLoading: isAnimalLoading } = useGetAnimalByIdQuery(id, { skip: !id });
  const [deleteAnimal] = useDeleteAnimalMutation();
  // The farmer's own bookings drive the Healthy / Under Treatment badge.
  const { data: bookingsRes } = useGetDoctorBookingsQuery();
  const bookings = Array.isArray(bookingsRes) ? bookingsRes : [];
  const underTreatment = isUnderTreatment(bookings, id);
  // Treatment history for the Treatment Details section (owner-readable).
  const { data: eventsRes } = useGetByAnimalMedicalEventsQuery({ animalId: id }, { skip: !id });
  const treatmentEvents = Array.isArray(eventsRes) ? eventsRes : [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedUris, setFailedUris] = useState<string[]>([]);
  const listRef = useRef<FlatList<ImageSourcePropType>>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fallbackImage = animal?.breed?.toLowerCase().includes('buffalo')
    ? require('@/assets/images/albino_buffalo.webp')
    : require('@/assets/images/bangladeshi_cow.webp');

  const photos: ImageSourcePropType[] = (() => {
    const fromPhotos = (animal?.photos || [])
      .filter(isRenderableImageUri)
      .map((uri) => ({ uri }));
    if (fromPhotos.length > 0) return fromPhotos;
    if (animal?.image && isRenderableImageUri(animal.image)) {
      return [{ uri: animal.image }];
    }
    return [fallbackImage];
  })();

  const photoCount = photos.length;
  const dotIndex = photoCount > 0 ? activeIndex % photoCount : 0;

  const markSlideFailed = useCallback((uri: string) => {
    setFailedUris((prev) => (prev.includes(uri) ? prev : [...prev, uri]));
  }, []);

  const safeScrollToIndex = useCallback((index: number) => {
    try {
      listRef.current?.scrollToIndex({ index, animated: true });
    } catch {
      // Index can be stale right after the photo list changes shape.
    }
  }, []);

  const startAutoScroll = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % photoCount;
        safeScrollToIndex(next);
        return next;
      });
    }, AUTO_SCROLL_MS);
  }, [photoCount, safeScrollToIndex]);

  useEffect(() => {
    if (photoCount <= 1) return;

    startAutoScroll();

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [photoCount, startAutoScroll]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    if (index !== activeIndex && index >= 0 && index < photoCount) {
      setActiveIndex(index);
    }
  };

  const handleMomentumEnd = () => {
    if (photoCount <= 1) return;
    startAutoScroll();
  };

  const liveWeightDisplay =
    formatWeightWithKg(animal?.liveWeight) ??
    formatWeightWithKg(animal?.weight) ??
    'N/A';

  const pricePerKgNum = parsePositiveNumber(animal?.liveWeightPrice);
  const weightForPricing =
    parsePositiveNumber(animal?.liveWeight) ?? parsePositiveNumber(animal?.weight);
  const directSellingPrice = parsePositiveNumber((animal as any)?.sellingPrice);

  const computedTotalPrice =
    weightForPricing !== null && pricePerKgNum !== null
      ? Math.round(weightForPricing * pricePerKgNum).toLocaleString()
      : directSellingPrice !== null
        ? Math.round(directSellingPrice).toLocaleString()
        : null;

  const headerPriceDisplay = isAnimalLoading
    ? '—'
    : computedTotalPrice
      ? `৳ ${computedTotalPrice}`
      : '—';

  const pricePerKgDisplay = (() => {
    const trimmed = String(animal?.liveWeightPrice ?? '').trim();
    if (!trimmed) return 'N/A';
    return pricePerKgNum !== null ? `৳ ${pricePerKgNum.toLocaleString()}` : trimmed;
  })();

  const trimmedDescription = animal?.description?.trim() || '';
  const stageDisplay =
    String((animal as any)?.reproStatus ?? '').trim() ||
    String(animal?.source ?? '').trim() ||
    'N/A';

  function confirmDelete() {
    Alert.alert(
      t('myAnimalDetail.deleteTitle'),
      t('myAnimalDetail.deleteMessage', { name: animal?.name || t('myAnimalDetail.thisAnimal') }),
      [
        { text: t('myAnimalDetail.cancel'), style: 'cancel' },
        {
          text: t('myAnimalDetail.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAnimal(id).unwrap();
              router.back();
            } catch (err) {
              console.log('Error deleting animal:', err);
            }
          },
        },
      ],
    );
  }

  async function handleShare() {
    try {
      await Share.share({
        message: t('myAnimalDetail.shareMessage', {
          name: animal?.name || t('myAnimalDetail.thisAnimal'),
          breed: animal?.breed || t('myAnimalDetail.livestock'),
          weight: liveWeightDisplay,
        }),
      });
    } catch (err) {
      console.log('Error sharing:', err);
    }
  }

  function handleAddToMarketplace() {
    Alert.alert(
      t('myAnimalDetail.addedTitle'),
      t('myAnimalDetail.addedMessage', { name: animal?.name || t('myAnimalDetail.animal') }),
    );
  }

  const ageMonths = ageToMonths(animal?.age, animal?.dob);
  const ageDisplay =
    ageMonths !== null
      ? t('myAnimalDetail.ageMonths', { count: ageMonths })
      : animal?.age?.trim() || 'N/A';

  const basicInfo = [
    { label: t('myAnimalDetail.dob'), value: animal?.dob?.trim() || 'N/A' },
    { label: t('myAnimalDetail.gender'), value: animal?.gender?.trim() || 'N/A' },
    { label: t('myAnimalDetail.source'), value: animal?.source?.trim() || 'N/A' },
    { label: t('myAnimalDetail.breed'), value: animal?.breed?.trim() || 'N/A' },
    { label: t('myAnimalDetail.age'), value: ageDisplay },
    { label: t('myAnimalDetail.color'), value: animal?.color?.trim() || 'N/A' },
    { label: t('myAnimalDetail.joinedFarm'), value: animal?.joinedFarm?.trim() || 'N/A' },
    { label: t('myAnimalDetail.stage'), value: stageDisplay },
    { label: t('myAnimalDetail.liveWeight'), value: liveWeightDisplay },
    { label: t('myAnimalDetail.pricePerKg'), value: pricePerKgDisplay },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {/* Header Image Area */}
        <View style={styles.imageContainer}>
          <FlatList
            ref={listRef}
            key={id}
            data={photos}
            keyExtractor={(_, index) => `photo-${index}`}
            style={styles.gallery}
            extraData={failedUris}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            onScroll={handleScroll}
            onMomentumScrollEnd={handleMomentumEnd}
            scrollEventThrottle={16}
            renderItem={({ item }) => {
              const uri =
                typeof item === 'object' && item !== null && !Array.isArray(item)
                  ? item.uri
                  : undefined;
              const failed = !!uri && failedUris.includes(uri);
              return (
                <Image
                  source={!failed && uri ? item : fallbackImage}
                  style={styles.mainImage}
                  resizeMode="cover"
                  onError={uri && !failed ? () => markSlideFailed(uri) : undefined}
                />
              );
            }}
          />

          {/* Carousel Pagination Dots */}
          {photoCount > 1 && (
            <View style={styles.paginationRow}>
              {photos.map((_, i) => (
                <View key={i} style={[styles.dot, i === dotIndex && styles.dotActive]} />
              ))}
            </View>
          )}

          {/* Header Action Buttons */}
          <SafeAreaView edges={['top']} style={styles.imageHeaderSafeArea}>
            <View style={styles.imageHeader}>
              <TouchableOpacity
                style={styles.circleButton}
                onPress={() => router.back()}
                activeOpacity={0.8}
              >
                <SvgXml width={20} height={20} xml={backButtonSvg} />
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  style={styles.circleButton}
                  onPress={() => router.push('/notifications')}
                  activeOpacity={0.8}
                >
                  <SvgXml width={20} height={20} xml={doctorNotificationSvg} />
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>
        </View>

        {/* Content Sheet Area */}
        <View style={styles.sheetContainer}>
          {/* Header Title & Price Row */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Text style={styles.animalTitle}>{animal?.name}</Text>
              <View style={[styles.healthyBadge, underTreatment && styles.treatmentBadge]}>
                <Text
                  style={[styles.healthyBadgeText, underTreatment && styles.treatmentBadgeText]}
                >
                  {underTreatment ? t('myAnimalDetail.underTreatment') : t('myAnimalDetail.healthy')}
                </Text>
              </View>
            </View>
            <View style={styles.headerRight}>
              <Text style={styles.priceText}>{headerPriceDisplay}</Text>
              <Text style={styles.priceSubtext}>{t('myAnimalDetail.negotiable')}</Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.addToMarketBtn}
              activeOpacity={0.8}
              onPress={handleAddToMarketplace}
            >
              <View style={styles.btnRow}>
                <SvgXml width={18} height={18} xml={animalDetailShopCartSvg} />
                <Text style={styles.addToMarketBtnText}>{t('myAnimalDetail.addToMarket')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.shareDetailsBtn}
              activeOpacity={0.8}
              onPress={handleShare}
            >
              <View style={styles.btnRow}>
                <SvgXml width={18} height={18} xml={animalDetailShareSvg} />
                <Text style={styles.shareDetailsBtnText}>{t('myAnimalDetail.shareDetails')}</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* Basic Informations Grid */}
          <Text style={styles.sectionTitle}>{t('myAnimalDetail.basicInfo')}</Text>

          <View style={styles.gridContainer}>
            {basicInfo.map((info, idx) => (
              <View key={idx} style={styles.gridCard}>
                <Text style={styles.gridLabel}>{info.label}</Text>
                <Text style={styles.gridValue}>{info.value}</Text>
              </View>
            ))}
          </View>

          {/* Descriptions */}
          {!!trimmedDescription && (
            <>
              <Text style={[styles.sectionTitle, styles.descriptionSectionTitle]}>
                {t('myAnimalDetail.descriptions')}
              </Text>
              <View style={styles.descriptionBox}>
                <Text style={styles.descriptionText}>{trimmedDescription}</Text>
              </View>
            </>
          )}

          {/* Today's Feeding Record */}
          <Text style={[styles.sectionTitle, styles.descriptionSectionTitle]}>
            {t('myAnimalDetail.todaysFeedingRecord')}
          </Text>
          <View style={styles.feedingEmptyCard}>
            <Text style={styles.feedingEmptyText}>{t('myAnimalDetail.feedingEmpty')}</Text>
          </View>

          {/* Treatment Details */}
          <Text style={[styles.sectionTitle, styles.descriptionSectionTitle]}>
            {t('myAnimalDetail.treatmentDetails')}
          </Text>
          {treatmentEvents.length === 0 ? (
            <View style={styles.feedingEmptyCard}>
              <Text style={styles.feedingEmptyText}>{t('myAnimalDetail.treatmentEmpty')}</Text>
            </View>
          ) : (
            treatmentEvents.map((event) => {
              const rows = eventDetailRows(event.data);
              const completed = event.status === 'COMPLETED';
              return (
                <View key={event.id} style={styles.treatmentCard}>
                  <View style={styles.treatmentHeader}>
                    <Text style={styles.treatmentType}>
                      {t(`myAnimalDetail.eventTypes.${eventTypeKey(event.type)}`)}
                    </Text>
                    <View
                      style={[
                        styles.treatmentStatusBadge,
                        completed
                          ? styles.treatmentStatusBadgeCompleted
                          : styles.treatmentStatusBadgeOngoing,
                      ]}
                    >
                      <Text
                        style={[
                          styles.treatmentStatusText,
                          completed
                            ? styles.treatmentStatusTextCompleted
                            : styles.treatmentStatusTextOngoing,
                        ]}
                      >
                        {t(
                          completed
                            ? 'myAnimalDetail.eventStatus.completed'
                            : 'myAnimalDetail.eventStatus.ongoing',
                        )}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.treatmentDate}>{formatDate(event.createdAt)}</Text>
                  {rows.map((row) => (
                    <View key={row.label} style={styles.treatmentRow}>
                      <Text style={styles.treatmentRowLabel}>{row.label}</Text>
                      <Text style={styles.treatmentRowValue}>{row.value}</Text>
                    </View>
                  ))}
                  {!!event.nextFollowUpAt && (
                    <Text style={styles.treatmentFollowUp}>
                      {t('myAnimalDetail.nextFollowUp')}: {formatDate(event.nextFollowUpAt)}
                    </Text>
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Floating Bottom Bar */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={styles.editBtn}
          onPress={() => router.push({ pathname: '/add-animal', params: { id, edit: '1' } })}
          activeOpacity={0.85}
        >
          <View style={styles.btnRow}>
            <SvgXml
              width={16}
              height={16}
              xml={tintSvg(profileEditSvg, '#171717', '#FFFFFF')}
            />
            <Text style={styles.editBtnText}>{t('myAnimalDetail.editDetails')}</Text>
          </View>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF9F6',
  },
  scrollContainer: {
    paddingBottom: 90,
  },
  imageContainer: {
    width: '100%',
    height: SLIDE_HEIGHT,
    position: 'relative',
    backgroundColor: '#EBE5DF',
    overflow: 'hidden',
  },
  gallery: {
    width: '100%',
    height: SLIDE_HEIGHT,
  },
  mainImage: {
    width,
    height: SLIDE_HEIGHT,
  },
  paginationRow: {
    position: 'absolute',
    bottom: 42,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
    opacity: 0.8,
  },
  dotActive: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#BD632F',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    opacity: 1,
  },
  imageHeaderSafeArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  imageHeader: {
    paddingHorizontal: 20,
    paddingTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  circleButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#BD632F',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  sheetContainer: {
    backgroundColor: '#FAF9F6',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -28,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  headerLeft: {
    flex: 1,
  },
  animalTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#1A1817',
    marginBottom: 8,
  },
  healthyBadge: {
    backgroundColor: '#EEF4E3',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  healthyBadgeText: {
    color: '#608030',
    fontSize: 12,
    fontWeight: '700',
  },
  treatmentBadge: {
    backgroundColor: '#FBF0D3',
  },
  treatmentBadgeText: {
    color: '#B26A00',
  },
  headerRight: {
    alignItems: 'flex-end',
  },
  priceText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#1A1817',
    marginBottom: 4,
  },
  priceSubtext: {
    fontSize: 11,
    color: '#608030',
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  addToMarketBtn: {
    flex: 1,
    height: 48,
    backgroundColor: '#BD632F',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addToMarketBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  shareDetailsBtn: {
    flex: 1,
    height: 48,
    backgroundColor: '#FFF7F2',
    borderWidth: 1,
    borderColor: '#E8C5B0',
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shareDetailsBtnText: {
    color: '#BD632F',
    fontSize: 13,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#BD7D5B',
    marginBottom: 16,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  descriptionSectionTitle: {
    marginTop: 24,
  },
  descriptionBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E1DC',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  descriptionText: {
    fontSize: 13,
    lineHeight: 22,
    color: '#5A5754',
  },
  feedingEmptyCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E1DC',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 8,
  },
  feedingEmptyText: {
    fontSize: 13,
    lineHeight: 20,
    color: '#9C9690',
    textAlign: 'center',
  },
  treatmentCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E1DC',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  treatmentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  treatmentType: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1817',
    flex: 1,
    marginRight: 8,
  },
  treatmentDate: {
    fontSize: 12,
    color: '#9C9690',
    marginBottom: 10,
  },
  treatmentStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  treatmentStatusBadgeOngoing: {
    backgroundColor: '#FFF3E0',
  },
  treatmentStatusBadgeCompleted: {
    backgroundColor: '#EEF4E3',
  },
  treatmentStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  treatmentStatusTextOngoing: {
    color: '#B26A00',
  },
  treatmentStatusTextCompleted: {
    color: '#608030',
  },
  treatmentRow: {
    marginBottom: 6,
  },
  treatmentRowLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#BD7D5B',
  },
  treatmentRowValue: {
    fontSize: 13,
    lineHeight: 19,
    color: '#5A5754',
  },
  treatmentFollowUp: {
    fontSize: 12,
    fontWeight: '600',
    color: '#608030',
    marginTop: 4,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  gridCard: {
    width: (width - 60) / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E1DC',
    borderRadius: 16,
    padding: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  gridLabel: {
    fontSize: 11,
    color: '#BD7D5B',
    fontWeight: '500',
    marginBottom: 4,
  },
  gridValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1817',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FAF9F6',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#E9E5DF',
  },
  editBtn: {
    backgroundColor: '#BD632F',
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});