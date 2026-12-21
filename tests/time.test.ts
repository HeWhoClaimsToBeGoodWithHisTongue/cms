import { describe, expect, it } from 'vitest';
import {
	addDays,
	calendarDaysBetween,
	isTimeZone,
	localDate,
	localDateTime,
	offsetLabel,
	offsetMinutes,
	zonedRange,
	zonedToInstant,
} from '../src/lib/time';

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);

describe('zonedToInstant', () => {
	it('reads wall-clock time in the given zone', () => {
		expect(iso(zonedToInstant('2026-12-21', '19:30', 'Europe/London'))).toBe('2026-12-21T19:30'); // GMT
		expect(iso(zonedToInstant('2026-07-21', '19:30', 'Europe/London'))).toBe('2026-07-21T18:30'); // BST
		expect(iso(zonedToInstant('2026-12-21', '19:30', 'Asia/Kathmandu'))).toBe('2026-12-21T13:45'); // +5:45
		expect(iso(zonedToInstant('2026-12-21', '19:30', 'America/New_York'))).toBe('2026-12-22T00:30'); // -5
	});

	it('moves a time skipped by the spring change forward by the gap', () => {
		// London skips 01:00–02:00 on 29 March 2026: 01:30 becomes 02:30 BST.
		const t = zonedToInstant('2026-03-29', '01:30', 'Europe/London');
		expect(iso(t)).toBe('2026-03-29T01:30');
		expect(localDateTime(t, 'Europe/London')).toBe('2026-03-29T02:30');
		// New York skips 02:00–03:00 on 8 March 2026.
		expect(localDateTime(zonedToInstant('2026-03-08', '02:30', 'America/New_York'), 'America/New_York')).toBe('2026-03-08T03:30');
	});

	it('takes the first of a time that happens twice in the autumn', () => {
		// London repeats 01:00–02:00 on 25 October 2026: first in BST (00:30 UTC), then GMT.
		expect(iso(zonedToInstant('2026-10-25', '01:30', 'Europe/London'))).toBe('2026-10-25T00:30');
	});

	it('round-trips ordinary times in every zone', () => {
		for (const tz of ['Europe/London', 'Asia/Kathmandu', 'America/New_York', 'Australia/Lord_Howe', 'UTC']) {
			for (const local of ['2026-01-15T08:05', '2026-06-30T23:59', '2026-11-02T12:00']) {
				const [d, t] = local.split('T');
				expect(localDateTime(zonedToInstant(d, t, tz), tz)).toBe(local);
			}
		}
	});

	it('rejects malformed input', () => {
		expect(() => zonedToInstant('21/12/2026', '19:30', 'UTC')).toThrow(RangeError);
		expect(() => zonedToInstant('2026-12-21', '7pm', 'UTC')).toThrow(RangeError);
	});
});

describe('zonedRange', () => {
	it('runs an end time at or before the start into the next day', () => {
		const r = zonedRange('2026-12-21', '22:00', '01:00', 'Europe/London');
		expect(localDateTime(r.endsAt!, 'Europe/London')).toBe('2026-12-22T01:00');
		expect((r.endsAt! - r.startsAt) / 3_600_000).toBe(3);
	});

	it('measures real elapsed time across a clock change', () => {
		// 22:00 to 02:00 over the spring change is only 3 hours, not 4.
		const r = zonedRange('2026-03-28', '22:00', '02:00', 'Europe/London');
		expect((r.endsAt! - r.startsAt) / 3_600_000).toBe(3);
	});

	it('leaves the end empty when there is none', () => {
		expect(zonedRange('2026-12-21', '19:00', '', 'UTC').endsAt).toBeNull();
	});
});

describe('calendar days', () => {
	it('counts a 23-hour spring day as one calendar day', () => {
		const a = zonedToInstant('2026-03-28', '12:00', 'Europe/London');
		const b = zonedToInstant('2026-03-29', '12:00', 'Europe/London');
		expect((b - a) / 3_600_000).toBe(23);
		expect(calendarDaysBetween(a, b, 'Europe/London')).toBe(1);
	});

	it('depends on the zone the days are counted in', () => {
		const a = Date.UTC(2026, 11, 1, 23, 30); // 05:15 on the 2nd in Kathmandu
		const b = Date.UTC(2026, 11, 2, 0, 30); //  06:15 on the 2nd in Kathmandu
		expect(calendarDaysBetween(a, b, 'UTC')).toBe(1);
		expect(calendarDaysBetween(a, b, 'Asia/Kathmandu')).toBe(0);
		expect(localDate(a, 'Asia/Kathmandu')).toBe('2026-12-02');
	});

	it('is negative when the second instant is earlier', () => {
		expect(calendarDaysBetween(Date.UTC(2026, 11, 10), Date.UTC(2026, 11, 3), 'UTC')).toBe(-7);
	});

	it('adds days across month and year ends', () => {
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
		expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
	});
});

describe('offsets and zone names', () => {
	it('reports the offset in force at an instant', () => {
		expect(offsetMinutes(Date.UTC(2026, 0, 15), 'Europe/London')).toBe(0);
		expect(offsetMinutes(Date.UTC(2026, 6, 15), 'Europe/London')).toBe(60);
		expect(offsetMinutes(Date.UTC(2026, 6, 15), 'Asia/Kathmandu')).toBe(345);
		expect(offsetLabel(Date.UTC(2026, 6, 15), 'Asia/Kathmandu')).toBe('GMT+5:45');
		expect(offsetLabel(Date.UTC(2026, 0, 15), 'America/New_York')).toBe('GMT-5');
		expect(offsetLabel(Date.UTC(2026, 0, 15), 'UTC')).toBe('GMT');
	});

	it('knows real zones from made-up ones', () => {
		expect(isTimeZone('Europe/London')).toBe(true);
		expect(isTimeZone('Asia/Kathmandu')).toBe(true);
		expect(isTimeZone('Mars/Olympus_Mons')).toBe(false);
		expect(isTimeZone('')).toBe(false);
		expect(isTimeZone(42)).toBe(false);
	});
});
