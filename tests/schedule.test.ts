import { describe, expect, it } from 'vitest';
import { gapMinutes, outingWindow, windowsOverlap } from '../src/lib/schedule';

const H = 3_600_000;

describe('outingWindow', () => {
	it('uses the end time when valid, else the default length', () => {
		expect(outingWindow({ startsAt: 0, endsAt: 3 * H }, 120)).toEqual({ start: 0, end: 3 * H });
		expect(outingWindow({ startsAt: 0, endsAt: null }, 120)).toEqual({ start: 0, end: 2 * H });
		expect(outingWindow({ startsAt: 5 * H, endsAt: H }, 60)).toEqual({ start: 5 * H, end: 6 * H });
	});
});

describe('windowsOverlap and gapMinutes', () => {
	it('treats touching windows as not overlapping', () => {
		expect(windowsOverlap({ start: 0, end: 2 * H }, { start: 2 * H, end: 3 * H })).toBe(false);
		expect(windowsOverlap({ start: 0, end: 2 * H }, { start: H, end: 3 * H })).toBe(true);
	});

	it('measures the free time between dates', () => {
		expect(gapMinutes({ start: 0, end: 2 * H }, { start: 2.5 * H, end: 4 * H })).toBe(30);
		expect(gapMinutes({ start: 0, end: 2 * H }, { start: H, end: 4 * H })).toBe(-60);
	});
});
