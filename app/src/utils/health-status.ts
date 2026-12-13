import type { DoctorAppointment } from '@/store/doctorPortalApi';

/**
 * Booking states that mean the animal is currently with a vet. A brand-new
 * animal has no bookings, so it starts out "Healthy"; booking an appointment
 * for that animal flips it to "Under Treatment" until the visit is done or
 * the booking is cancelled.
 */
const ACTIVE_TREATMENT_STATUSES: ReadonlySet<string> = new Set([
  'PENDING',
  'CONFIRMED',
  'RESCHEDULED',
]);

/**
 * True when the animal has a live appointment booked against it.
 *
 * Only bookings that carry this animal's id count: owner-level bookings made
 * without an animal id cannot be attributed to a specific animal, so ignoring
 * them keeps multi-animal farms from marking every animal as under treatment.
 */
export function isUnderTreatment(
  bookings: DoctorAppointment[] | undefined | null,
  animalId: string | number,
): boolean {
  if (!Array.isArray(bookings) || bookings.length === 0) return false;
  const id = Number(animalId);
  if (!Number.isFinite(id)) return false;
  return bookings.some(
    (booking) =>
      booking?.animalId != null &&
      booking.animalId === id &&
      ACTIVE_TREATMENT_STATUSES.has(booking.status),
  );
}
