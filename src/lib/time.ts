// Time-zone arithmetic on plain epoch milliseconds. Pure and dependency-free, so the
// server, the browser and the rules engine all agree on what "local time" means.
//
// Instants (epoch ms) are what get compared: overlaps and gaps never depend on a zone.
// A zone only matters when a wall-clock time is read or written ("19:30 on the 21st")
// or when calendar days are counted ("same day", "12 days between visits").

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
	let f = formatters.get(timeZone);
	if (!f) {
		f = new Intl.DateTimeFormat('en-US', {
			timeZone,
			hourCycle: 'h23',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
		});
		formatters.set(timeZone, f);
	}
	return f;
}

/** True for an IANA zone the runtime knows ("Europe/London", "America/New_York", "UTC"). */
export function isTimeZone(value: unknown): value is string {
	if (typeof value !== 'string' || value.length === 0 || value.length > 64) return false;
	try {
		formatter(value);
		return true;
	} catch {
		return false;
	}
}

/** The browser's or runtime's own zone, falling back to UTC. */
export function systemTimeZone(): string {
	const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
	return isTimeZone(tz) ? tz : 'UTC';
}

export type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

/** The wall-clock reading of an instant in a zone. */
export function zonedParts(ms: number, timeZone: string): ZonedParts {
	const out: Record<string, number> = {};
	for (const p of formatter(timeZone).formatToParts(new Date(ms))) {
		if (p.type !== 'literal') out[p.type] = Number(p.value);
	}
	return { year: out.year, month: out.month, day: out.day, hour: out.hour % 24, minute: out.minute, second: out.second };
}

/** Minutes the zone is ahead of UTC at that instant (+345 for Nepal, +60 for London in summer). */
export function offsetMinutes(ms: number, timeZone: string): number {
	const p = zonedParts(ms, timeZone);
	const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
	return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / MINUTE_MS);
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** `YYYY-MM-DD` in the zone. */
export function localDate(ms: number, timeZone: string): string {
	const p = zonedParts(ms, timeZone);
	return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
}

/** `HH:mm` in the zone. */
export function localTime(ms: number, timeZone: string): string {
	const p = zonedParts(ms, timeZone);
	return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** `YYYY-MM-DDTHH:mm` in the zone. */
export function localDateTime(ms: number, timeZone: string): string {
	return `${localDate(ms, timeZone)}T${localTime(ms, timeZone)}`;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

function parseDate(date: string) {
	const m = DATE_RE.exec(date);
	if (!m) throw new RangeError(`Not a YYYY-MM-DD date: ${date}`);
	return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

/** Adds calendar days to a `YYYY-MM-DD` date. */
export function addDays(date: string, days: number): string {
	const { y, m, d } = parseDate(date);
	const t = new Date(Date.UTC(y, m - 1, d + days));
	return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/**
 * The instant a wall-clock time happens in a zone. Matches Temporal's "compatible"
 * rule: a time skipped by a spring-forward change moves forward by the gap (01:30
 * becomes 02:30), and a time that happens twice in the autumn takes the first one.
 */
export function zonedToInstant(date: string, time: string, timeZone: string): number {
	const { y, m, d } = parseDate(date);
	const t = TIME_RE.exec(time);
	if (!t) throw new RangeError(`Not an HH:mm time: ${time}`);
	const wall = Date.UTC(y, m - 1, d, Number(t[1]), Number(t[2]));

	// The offsets a day either side bracket any change happening around this time.
	const before = offsetMinutes(wall - DAY_MS, timeZone);
	const after = offsetMinutes(wall + DAY_MS, timeZone);
	const candidates = [...new Set([before, after])]
		.map((offset) => wall - offset * MINUTE_MS)
		.filter((instant) => wall - offsetMinutes(instant, timeZone) * MINUTE_MS === instant)
		.sort((a, b) => a - b);
	// No candidate means the time doesn't exist that day: read it with the earlier offset.
	return candidates[0] ?? wall - before * MINUTE_MS;
}

/** Whole calendar days from `a` to `b` as read in the zone (negative when `b` is earlier). DST-safe. */
export function calendarDaysBetween(a: number, b: number, timeZone: string): number {
	const pa = parseDate(localDate(a, timeZone));
	const pb = parseDate(localDate(b, timeZone));
	return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / DAY_MS);
}

/** "GMT+5:45", "GMT+1", "GMT": a short offset label for showing which zone times are in. */
export function offsetLabel(ms: number, timeZone: string): string {
	const off = offsetMinutes(ms, timeZone);
	if (off === 0) return 'GMT';
	const sign = off > 0 ? '+' : '-';
	const h = Math.floor(Math.abs(off) / 60);
	const min = Math.abs(off) % 60;
	return `GMT${sign}${h}${min ? `:${pad(min)}` : ''}`;
}

/**
 * Start and end instants from a form's day, start time and optional end time, read in
 * the given zone. An end at or before the start means the date runs past midnight.
 */
export function zonedRange(date: string, start: string, end: string | null | undefined, timeZone: string) {
	const startsAt = zonedToInstant(date, start, timeZone);
	if (!end) return { startsAt, endsAt: null };
	let endsAt = zonedToInstant(date, end, timeZone);
	if (endsAt <= startsAt) endsAt = zonedToInstant(addDays(date, 1), end, timeZone);
	return { startsAt, endsAt };
}
