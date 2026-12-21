import { DAY_MS, MINUTE_MS } from '../domain';
import { pinOf, type LatLng } from '../geo';
import { isTimeZone, localDateTime } from '../time';
import {
	DEFAULT_RULE_CONFIG,
	type DateFact,
	type DateRef,
	type EngineInput,
	type RuleConfig,
	type TravelFact,
	type VenueFact,
	type VenueRef,
} from './types';

// Normalises the input once: windows, zones and pins are worked out here so every rule
// reads them the same way.

export type DateInfo = {
	fact: DateFact;
	ref: DateRef;
	start: number;
	end: number;
	explicitEnd: boolean;
	/** Not cancelled. Cancelled dates never clash, travel or repeat. */
	active: boolean;
};

export type Context = {
	now: number;
	cfg: RuleConfig;
	travelMode: EngineInput['travelMode'];
	dates: Map<string, DateInfo>;
	/** Active dates by start time (ties by id), so every pass sees the same order. */
	ordered: DateInfo[];
	venues: Map<string, VenueFact>;
	subjects: Set<string>;
	travel: Map<string, TravelFact>;
};

export const legKey = (fromId: string, toId: string) => `${fromId}>${toId}`;

/** A pin the rules may use: Google pins past the cache limit are treated as gone. */
export function usablePin(venue: VenueFact | undefined | null, now: number, cfg: RuleConfig): LatLng | null {
	const pin = pinOf(venue);
	if (!pin || !venue) return null;
	if (venue.provider === 'google' && (venue.geocodedAt == null || now - venue.geocodedAt > cfg.cachedContentMaxDays * DAY_MS)) {
		return null;
	}
	return pin;
}

export function venueRef(venue: VenueFact, now: number, cfg: RuleConfig): VenueRef {
	const pin = usablePin(venue, now, cfg);
	return { venueId: venue.id, name: venue.name, timeZone: venue.timeZone, pin, pinSource: pin ? venue.provider : null };
}

function zoneFor(fact: DateFact, venue: VenueFact | undefined, fallback: string): Pick<DateRef, 'timeZone' | 'timeZoneSource'> {
	if (isTimeZone(fact.timeZone)) return { timeZone: fact.timeZone, timeZoneSource: 'date' };
	if (venue && isTimeZone(venue.timeZone)) return { timeZone: venue.timeZone, timeZoneSource: 'venue' };
	return { timeZone: isTimeZone(fallback) ? fallback : 'UTC', timeZoneSource: 'fallback' };
}

const stamp = (ms: number, tz: string) => localDateTime(ms, tz).replace('T', ' ');

export function buildContext(input: EngineInput): Context {
	const cfg: RuleConfig = { ...DEFAULT_RULE_CONFIG, ...input.config };
	const venues = new Map(input.venues.map((v) => [v.id, v]));
	const dates = new Map<string, DateInfo>();

	for (const fact of input.dates) {
		const explicitEnd = fact.endsAt != null && fact.endsAt > fact.startsAt;
		const start = fact.startsAt;
		const end = explicitEnd ? (fact.endsAt as number) : start + cfg.defaultDateMinutes * MINUTE_MS;
		const venue = fact.venueId ? venues.get(fact.venueId) : undefined;
		const zone = zoneFor(fact, venue, input.fallbackTimeZone);
		dates.set(fact.id, {
			fact,
			start,
			end,
			explicitEnd,
			active: fact.status !== 'cancelled',
			ref: {
				dateId: fact.id,
				personId: fact.personId,
				personName: fact.personName ?? null,
				title: fact.title ?? null,
				status: fact.status,
				venueId: fact.venueId,
				placeName: venue?.name ?? fact.location ?? null,
				startsAt: start,
				endsAt: end,
				endSource: explicitEnd ? 'explicit' : 'assumed',
				...zone,
				localStart: stamp(start, zone.timeZone),
				localEnd: stamp(end, zone.timeZone),
			},
		});
	}

	const ordered = [...dates.values()]
		.filter((d) => d.active)
		.sort((a, b) => a.start - b.start || (a.fact.id < b.fact.id ? -1 : a.fact.id > b.fact.id ? 1 : 0));

	return {
		now: input.now,
		cfg,
		travelMode: input.travelMode,
		dates,
		ordered,
		venues,
		subjects: new Set(input.subjects),
		travel: new Map((input.travel ?? []).map((t) => [legKey(t.fromDateId, t.toDateId), t])),
	};
}

/** Ids in a fixed order, for finding ids and subject lists. */
export function sortedIds(...ids: (string | null | undefined)[]): string[] {
	return [...new Set(ids.filter((x): x is string => Boolean(x)))].sort();
}

export const minutesBetween = (a: number, b: number) => Math.round((b - a) / MINUTE_MS);
export const daysApart = (a: number, b: number) => Math.round((Math.abs(b - a) / DAY_MS) * 10) / 10;
