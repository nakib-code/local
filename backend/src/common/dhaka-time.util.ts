/**
 * Asia/Dhaka is fixed UTC+6 (no DST), so Dhaka wall-clock values can be
 * derived from a true UTC instant by shifting the instant and reading UTC
 * getters — never the server's local timezone.
 */
const DHAKA_UTC_OFFSET_MS = 6 * 60 * 60 * 1000;

export interface DhakaWallClock {
  /** 'YYYY-MM-DD' calendar date in Dhaka */
  dateKey: string;
  /** 0 = Sunday .. 6 = Saturday (matches Availability.dayOfWeek) */
  dayOfWeek: number;
  /** Minutes since Dhaka midnight, 0..1439 */
  minutesOfDay: number;
}

/**
 * Projects a true UTC instant onto Asia/Dhaka's calendar. Availability rows
 * store Dhaka wall-clock values ('HH:mm' windows, day-of-week, specificDate),
 * so a 10:30 AM Dhaka slot (04:30Z) must be validated as 630 minutes — not as
 * the server-local 270.
 */
export function toDhakaWallClock(at: Date): DhakaWallClock {
  const dhaka = new Date(at.getTime() + DHAKA_UTC_OFFSET_MS);
  return {
    dateKey: dhaka.toISOString().split('T')[0],
    dayOfWeek: dhaka.getUTCDay(),
    minutesOfDay: dhaka.getUTCHours() * 60 + dhaka.getUTCMinutes(),
  };
}
