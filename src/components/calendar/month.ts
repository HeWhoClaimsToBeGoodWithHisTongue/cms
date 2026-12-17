import {
	addDays,
	eachDayOfInterval,
	endOfMonth,
	endOfWeek,
	format,
	isSameMonth,
	startOfMonth,
	startOfWeek,
} from 'date-fns';
import { useSyncExternalStore } from 'react';
import { dayKey } from '@/lib/client/format';
import type { OutingWithPerson } from '@/server/services/outings';
import type { ReminderWithPerson } from '@/server/services/reminders';

const WEEK = { weekStartsOn: 1 } as const;

/** The visible grid for a month: Monday of the first week to the end of Sunday of the last, local time. */
export function gridRange(month: Date) {
	const start = startOfWeek(startOfMonth(month), WEEK);
	const end = endOfWeek(endOfMonth(month), WEEK);
	return { start, end, from: start.getTime(), to: end.getTime() };
}

/** The grid's days, chunked into Monday-first weeks. */
export function gridWeeks(month: Date) {
	const { start, end } = gridRange(month);
	const days = eachDayOfInterval({ start, end });
	const weeks: Date[][] = [];
	for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
	return weeks;
}

export const WEEKDAYS = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(new Date(2026, 0, 5), WEEK), i));

export type DayItems = { outings: OutingWithPerson[]; reminders: ReminderWithPerson[] };

export const NO_ITEMS: DayItems = { outings: [], reminders: [] };

/**
 * Buckets dates and reminders by local day. Outing-kind reminders only echo a date
 * that is already on the calendar, so they're left out.
 */
export function groupByDay(outings: OutingWithPerson[] = [], reminders: ReminderWithPerson[] = []) {
	const map = new Map<string, DayItems>();
	const bucket = (ms: number) => {
		const key = dayKey(ms);
		let items = map.get(key);
		if (!items) map.set(key, (items = { outings: [], reminders: [] }));
		return items;
	};
	for (const o of outings) bucket(o.startsAt).outings.push(o);
	for (const r of reminders) if (r.kind !== 'outing') bucket(r.dueAt).reminders.push(r);
	return map;
}

/** `?month=YYYY-MM`, or null when missing or malformed. */
export function parseMonthParam(value: string | null): Date | null {
	const match = value?.match(/^(\d{4})-(\d{2})$/);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	if (month < 1 || month > 12) return null;
	return new Date(year, month - 1, 1);
}

export function parseDayKey(value: unknown): Date | null {
	if (typeof value !== 'string') return null;
	const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
	if (!match) return null;
	const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
	return Number.isNaN(d.getTime()) ? null : d;
}

export const monthKey = (d: Date) => format(d, 'yyyy-MM');

/** Which day to select when a month comes into view: today if it's in there, else the 1st. */
export function defaultDayFor(month: Date, now = new Date()) {
	return isSameMonth(month, now) ? new Date(now.getFullYear(), now.getMonth(), now.getDate()) : startOfMonth(month);
}

/** Local noon on a day, so the date sheet prefills the right day whatever the timezone. */
export const noonOf = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12).getTime();

/** Calendar chips keep times short: "7pm", "7:30pm". */
export function chipTime(ms: number) {
	return format(ms, new Date(ms).getMinutes() ? 'h:mmaaa' : 'haaa');
}

export function plural(n: number, one: string, many = `${one}s`) {
	return `${n} ${n === 1 ? one : many}`;
}

export function useMediaQuery(query: string) {
	return useSyncExternalStore(
		(onChange) => {
			const list = window.matchMedia(query);
			list.addEventListener('change', onChange);
			return () => list.removeEventListener('change', onChange);
		},
		() => window.matchMedia(query).matches,
		() => false,
	);
}
