import { PUBLIC_CURRENCY } from 'astro:env/client';
import { differenceInCalendarDays, format, isToday, isTomorrow } from 'date-fns';
import { DAY_MS } from '../domain';

export function daysSince(ms: number | null | undefined, now = Date.now()) {
	if (ms == null) return null;
	return Math.max(0, Math.floor((now - ms) / DAY_MS));
}

/** Compact "time since": today, 3d, 2w, 4mo. Set tight and right-aligned, like running times. */
export function sinceLabel(ms: number | null | undefined, now = Date.now()) {
	const days = daysSince(ms, now);
	if (days == null) return '—';
	if (days === 0) return 'today';
	if (days < 14) return `${days}d`;
	if (days < 60) return `${Math.floor(days / 7)}w`;
	return `${Math.floor(days / 30)}mo`;
}

export function sinceSentence(ms: number | null | undefined, now = Date.now()) {
	const days = daysSince(ms, now);
	if (days == null) return 'Never logged';
	if (days === 0) return 'Talked today';
	if (days === 1) return 'Talked yesterday';
	return `${days} days ago`;
}

export function timeLabel(ms: number) {
	return format(ms, 'h:mm a').toLowerCase();
}

/** "Tonight", "Tomorrow", "Saturday", or "Sat 20 Dec". */
export function dayLabel(ms: number, now = Date.now()) {
	if (isToday(ms)) return new Date(ms).getHours() >= 17 ? 'Tonight' : 'Today';
	if (isTomorrow(ms)) return 'Tomorrow';
	const diff = differenceInCalendarDays(ms, now);
	if (diff === -1) return 'Yesterday';
	if (diff > 0 && diff < 7) return format(ms, 'EEEE');
	if (diff < 0 && diff > -7) return `Last ${format(ms, 'EEEE')}`;
	return format(ms, 'EEE d MMM');
}

export function whenLabel(ms: number, now = Date.now()) {
	return `${dayLabel(ms, now)}, ${timeLabel(ms)}`;
}

export function shortDate(ms: number) {
	return format(ms, 'EEE d MMM');
}

/** Local calendar key, `YYYY-MM-DD`. */
export function dayKey(d: Date | number) {
	return format(d, 'yyyy-MM-dd');
}

/** Money in the configured currency (PUBLIC_CURRENCY). Totals round to whole units. */
export function money(value: number | null | undefined, { exact = false } = {}) {
	if (value == null) return '—';
	try {
		return new Intl.NumberFormat(undefined, {
			style: 'currency',
			currency: PUBLIC_CURRENCY,
			minimumFractionDigits: exact && value % 1 !== 0 ? 2 : 0,
			maximumFractionDigits: exact ? 2 : 0,
		}).format(value);
	} catch {
		return new Intl.NumberFormat(undefined, { maximumFractionDigits: exact ? 2 : 0 }).format(value);
	}
}

export function initials(name: string) {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	return (parts[0]?.[0] ?? '?').toUpperCase() + (parts.length > 1 ? parts[parts.length - 1][0].toUpperCase() : '');
}

export function photoUrl(key: string | null | undefined) {
	return key ? `/media/${key}` : null;
}

/** Splits a datetime-local pair into form-friendly strings, and back. */
export function toDateInput(ms: number) {
	return format(ms, 'yyyy-MM-dd');
}
export function toTimeInput(ms: number) {
	return format(ms, 'HH:mm');
}
export function fromDateTimeInputs(date: string, time: string) {
	const [y, m, d] = date.split('-').map(Number);
	const [hh, mm] = (time || '19:00').split(':').map(Number);
	return new Date(y, m - 1, d, hh, mm).getTime();
}

/** The first word of a name, for buttons that address someone: "Elena V." → "Elena". */
export function firstName(name: string) {
	return name.trim().split(/\s+/)[0] || name;
}

/** A count as a whole-number share of a total, or a dash when the total is zero. */
export function shareOf(count: number, total: number) {
	return total > 0 ? `${Math.round((count / total) * 100)}%` : '—';
}
