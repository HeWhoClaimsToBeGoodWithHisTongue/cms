import { MINUTE_MS } from './domain';

// Time windows for dates. A date without an end time lasts the usual length.

export type TimeWindow = { start: number; end: number };

export function outingWindow(o: { startsAt: number; endsAt?: number | null }, defaultMinutes: number): TimeWindow {
	const end = o.endsAt != null && o.endsAt > o.startsAt ? o.endsAt : o.startsAt + defaultMinutes * MINUTE_MS;
	return { start: o.startsAt, end };
}

/** Half-open overlap: a date ending at 9pm doesn't clash with one starting at 9pm. */
export function windowsOverlap(a: TimeWindow, b: TimeWindow): boolean {
	return a.start < b.end && b.start < a.end;
}

/** Minutes between the end of `earlier` and the start of `later` (negative if they overlap). */
export function gapMinutes(earlier: TimeWindow, later: TimeWindow): number {
	return Math.round((later.start - earlier.end) / MINUTE_MS);
}
