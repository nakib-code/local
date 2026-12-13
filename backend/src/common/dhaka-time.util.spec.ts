import { toDhakaWallClock } from './dhaka-time.util';

describe('toDhakaWallClock', () => {
  it('projects a mid-day Dhaka slot onto its own calendar date', () => {
    // 10:30 AM Dhaka on Tue Oct 27 2026 == 04:30Z
    expect(toDhakaWallClock(new Date('2026-10-27T04:30:00Z'))).toEqual({
      dateKey: '2026-10-27',
      dayOfWeek: 2,
      minutesOfDay: 630,
    });
  });

  it('keeps an early-morning Dhaka slot on the next calendar day', () => {
    // 05:00 AM Dhaka on Oct 9 == Oct 8 23:00Z; Oct 9 2026 is a Friday (5)
    expect(toDhakaWallClock(new Date('2026-10-08T23:00:00Z'))).toEqual({
      dateKey: '2026-10-09',
      dayOfWeek: 5,
      minutesOfDay: 300,
    });
  });

  it('handles Dhaka midnight exactly', () => {
    // 00:00 Dhaka Oct 10 == Oct 9 18:00Z
    expect(toDhakaWallClock(new Date('2026-10-09T18:00:00Z'))).toEqual({
      dateKey: '2026-10-10',
      dayOfWeek: 6,
      minutesOfDay: 0,
    });
  });

  it('is independent of the server timezone', () => {
    const original = process.env.TZ;
    try {
      process.env.TZ = 'America/New_York';
      const ny = toDhakaWallClock(new Date('2026-10-27T04:30:00Z'));
      process.env.TZ = 'Asia/Dhaka';
      const dhaka = toDhakaWallClock(new Date('2026-10-27T04:30:00Z'));
      expect(ny).toEqual(dhaka);
      expect(ny.minutesOfDay).toBe(630);
    } finally {
      process.env.TZ = original;
    }
  });
});
