import type { DoctorAppointment } from '@/store/doctorPortalApi';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function ordinal(day: number): string {
  if (day >= 11 && day <= 13) return `${day}th`;

  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export interface PatientIdInfo {
  id?: number | string | null;
  userId?: number | string | null;
}

export function getLastAppointmentText(
  bookings:
    | DoctorAppointment[]
    | { data?: DoctorAppointment[] }
    | null
    | undefined,
  patientOrId: number | string | PatientIdInfo | null | undefined,
  ownerId?: number | string | null,
): string | null {
  if (!patientOrId && !ownerId) return null;

  const list: DoctorAppointment[] = Array.isArray(bookings)
    ? bookings
    : Array.isArray((bookings as any)?.data)
      ? (bookings as any).data
      : [];

  if (list.length === 0) return null;

  let targetPatientId: number | null = null;
  let targetOwnerId: number | null = null;

  if (typeof patientOrId === 'object' && patientOrId !== null) {
    if (patientOrId.id != null) {
      const parsed = Number(patientOrId.id);
      if (!Number.isNaN(parsed)) targetPatientId = parsed;
    }
    if (patientOrId.userId != null) {
      const parsed = Number(patientOrId.userId);
      if (!Number.isNaN(parsed)) targetOwnerId = parsed;
    }
  } else if (patientOrId != null) {
    const parsed = Number(patientOrId);
    if (!Number.isNaN(parsed)) targetPatientId = parsed;
  }

  if (ownerId != null) {
    const parsed = Number(ownerId);
    if (!Number.isNaN(parsed)) targetOwnerId = parsed;
  }

  if (targetPatientId === null && targetOwnerId === null) {
    return null;
  }

  const now = new Date();
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  ).getTime();

  const candidates = list.filter((booking) => {
    if (!booking) return false;

    if (String(booking.status || '').toUpperCase() === 'CANCELLED') {
      return false;
    }

    const bookingAnimalId =
      booking.animalId != null ? Number(booking.animalId) : null;
    const bookingPatientId =
      booking.patientId != null ? Number(booking.patientId) : null;

    let isMatch = false;

    // 1. Direct match on animalId (patient is an animal)
    if (
      targetPatientId !== null &&
      bookingAnimalId !== null &&
      !Number.isNaN(bookingAnimalId) &&
      bookingAnimalId === targetPatientId
    ) {
      isMatch = true;
    }
    // 2. Direct match on patientId (target matches booking.patientId)
    else if (
      targetPatientId !== null &&
      bookingPatientId !== null &&
      !Number.isNaN(bookingPatientId) &&
      bookingPatientId === targetPatientId
    ) {
      isMatch = true;
    }
    // 3. Match via ownerId: booking belongs to owner, and booking has no different animalId
    else if (
      targetOwnerId !== null &&
      bookingPatientId !== null &&
      !Number.isNaN(bookingPatientId) &&
      bookingPatientId === targetOwnerId
    ) {
      if (
        bookingAnimalId === null ||
        Number.isNaN(bookingAnimalId) ||
        (targetPatientId !== null && bookingAnimalId === targetPatientId)
      ) {
        isMatch = true;
      }
    }

    if (!isMatch) return false;

    if (!booking.startAt) return false;
    const appointmentTime = new Date(booking.startAt).getTime();
    if (Number.isNaN(appointmentTime)) return false;

    return appointmentTime <= endOfToday;
  });

  if (candidates.length === 0) return null;

  const latest = candidates.reduce((previous, current) => {
    return new Date(previous.startAt).getTime() >=
      new Date(current.startAt).getTime()
      ? previous
      : current;
  });

  const appointmentDate = new Date(latest.startAt);

  if (
    appointmentDate.getFullYear() === now.getFullYear() &&
    appointmentDate.getMonth() === now.getMonth() &&
    appointmentDate.getDate() === now.getDate()
  ) {
    return 'Today';
  }

  return `${ordinal(appointmentDate.getDate())} ${MONTH_NAMES[appointmentDate.getMonth()]}`;
}