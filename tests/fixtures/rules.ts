import type { DateFact, EngineInput, TravelFact, VenueFact } from '../../src/lib/rules';
import { zonedToInstant } from '../../src/lib/time';

// Fictional people and places for the rules tests. Pins sit around central London
// (neutral coordinates; nothing here is anyone's real data).

export const LONDON = 'Europe/London';
export const DAY = 86_400_000;

/** An instant from "YYYY-MM-DD HH:mm" read in a zone (London unless said). */
export function at(local: string, tz = LONDON): number {
	const [d, t] = local.split(' ');
	return zonedToInstant(d, t, tz);
}

/** "Now" for most tests: a Tuesday lunchtime, before every upcoming date below. */
export const NOW = at('2026-12-01 12:00');

type DateSpec = Partial<Omit<DateFact, 'startsAt' | 'endsAt'>> & { start: string; end?: string | null; tz?: string };

export function date(id: string, spec: DateSpec): DateFact {
	const tz = spec.tz ?? LONDON;
	const { start, end, tz: _tz, ...rest } = spec;
	return {
		id,
		personId: rest.personId ?? `p-${id}`,
		personName: rest.personName ?? null,
		title: rest.title ?? null,
		status: rest.status ?? 'planned',
		venueId: rest.venueId ?? null,
		location: rest.location ?? null,
		timeZone: 'timeZone' in rest ? (rest.timeZone ?? null) : tz,
		startsAt: at(start, tz),
		endsAt: end ? at(end, tz) : null,
	};
}

export function venue(id: string, spec: Partial<VenueFact> & { name: string }): VenueFact {
	return {
		id,
		aliases: [],
		lat: null,
		lng: null,
		provider: null,
		providerPlaceId: null,
		geocodedAt: null,
		timeZone: LONDON,
		scale: null,
		placeSignals: null,
		publicRating: null,
		publicReviewCount: null,
		ratingReportedAt: null,
		...spec,
	};
}

/** About 1.2 km apart in central London, and one across town (~15 km). */
export const PINS = {
	owl: { lat: 51.5155, lng: -0.0922 },
	owlNextDoor: { lat: 51.5157, lng: -0.0919 },
	lantern: { lat: 51.5246, lng: -0.0846 },
	harbour: { lat: 51.4545, lng: 0.0605 },
	park: { lat: 51.5313, lng: -0.1569 },
};

export const VENUES = {
	owl: venue('v-owl', { name: 'Copper Owl', ...PINS.owl, provider: 'manual', scale: 'intimate' }),
	lantern: venue('v-lantern', { name: 'Blue Lantern', ...PINS.lantern, provider: 'manual' }),
	harbour: venue('v-harbour', { name: 'Harbour Room', ...PINS.harbour, provider: 'manual' }),
	lowNote: venue('v-lownote', { name: 'Low Note' }),
	park: venue('v-park', {
		name: 'Regent Gardens',
		...PINS.park,
		provider: 'google',
		providerPlaceId: 'g-park',
		geocodedAt: NOW - 3 * DAY,
		placeSignals: { types: ['park', 'tourist_attraction'], primaryType: 'park', fetchedAt: NOW - 3 * DAY },
	}),
};

export function input(over: Partial<EngineInput> & Pick<EngineInput, 'dates'>): EngineInput {
	return {
		now: NOW,
		fallbackTimeZone: LONDON,
		venues: Object.values(VENUES),
		subjects: over.dates.map((d) => d.id),
		travelMode: 'drive',
		...over,
	};
}

export function trip(fromDateId: string, toDateId: string, minutes: number, meters = minutes * 400): TravelFact {
	return { fromDateId, toDateId, minutes, meters, mode: 'drive', source: 'google' };
}
