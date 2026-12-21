import { and, eq, gte, lte, ne } from 'drizzle-orm';
import { MINUTE_MS, TRAVEL_BUFFER_MINUTES } from '../../lib/domain';
import { pinOf } from '../../lib/geo';
import { gapMinutes, outingWindow, windowsOverlap, type TimeWindow } from '../../lib/schedule';
import type { Db } from '../db';
import { outings, people, venues } from '../db/schema';
import { travelBetween, type TravelEstimate } from '../maps';
import type { Settings } from './settings';

/** Dates further apart than this aren't neighbours, so no travel check. */
const NEIGHBOUR_HOURS = 8;

type Neighbour = {
	id: string;
	title: string;
	startsAt: number;
	endsAt: number | null;
	personId: string;
	personName: string;
	venueName: string | null;
	location: string | null;
};

export type ScheduleLeg = {
	outing: Neighbour;
	/** Free minutes between the two dates. */
	gapMinutes: number;
	/** Null when either date has no pinned place. */
	travel: TravelEstimate | null;
	/** True when the gap is shorter than the trip plus a little slack. */
	tight: boolean;
};

export type ScheduleCheck = {
	window: TimeWindow;
	overlaps: Neighbour[];
	before: ScheduleLeg | null;
	after: ScheduleLeg | null;
	/** Who else you've been to this place with, and how often. */
	venueHistory: { personId: string; personName: string; count: number; lastAt: number }[];
	/** Earlier non-cancelled dates with this same person at this place. */
	togetherBefore: number;
	fromHome: TravelEstimate | null;
};

export type ScheduleInput = {
	startsAt: number;
	endsAt?: number | null;
	venueId?: string | null;
	personId?: string | null;
	excludeId?: string | null;
};

/**
 * Everything worth knowing before saving a date: clashes, whether you can get
 * between neighbouring dates in time, and who you've already taken here.
 * It only warns; nothing here blocks a save.
 */
export async function checkSchedule(db: Db, input: ScheduleInput, settings: Settings): Promise<ScheduleCheck> {
	const window = outingWindow(input, settings.dateMinutes);
	const span = NEIGHBOUR_HOURS * 60 * MINUTE_MS;

	const [venue, nearby, history] = await Promise.all([
		input.venueId ? db.query.venues.findFirst({ where: eq(venues.id, input.venueId) }) : null,
		db
			.select({
				id: outings.id,
				title: outings.title,
				startsAt: outings.startsAt,
				endsAt: outings.endsAt,
				personId: outings.personId,
				personName: people.name,
				venueName: venues.name,
				venueLat: venues.lat,
				venueLng: venues.lng,
				location: outings.location,
			})
			.from(outings)
			.innerJoin(people, eq(people.id, outings.personId))
			.leftJoin(venues, eq(venues.id, outings.venueId))
			.where(
				and(
					ne(outings.status, 'cancelled'),
					// A long date can start well before this one, so look a full day back.
					gte(outings.startsAt, window.start - 24 * 60 * MINUTE_MS),
					lte(outings.startsAt, window.end + span),
				),
			),
		input.venueId
			? db
					.select({ id: outings.id, personId: outings.personId, personName: people.name, startsAt: outings.startsAt })
					.from(outings)
					.innerJoin(people, eq(people.id, outings.personId))
					.where(and(eq(outings.venueId, input.venueId), ne(outings.status, 'cancelled')))
			: [],
	]);

	const others = nearby.filter((o) => o.id !== input.excludeId);
	const overlaps = others.filter((o) => windowsOverlap(window, outingWindow(o, settings.dateMinutes)));
	const here = pinOf(venue ?? null);

	const leg = async (other: (typeof others)[number], direction: 'before' | 'after'): Promise<ScheduleLeg> => {
		const theirs = outingWindow(other, settings.dateMinutes);
		const gap = direction === 'before' ? gapMinutes(theirs, window) : gapMinutes(window, theirs);
		const there = pinOf({ lat: other.venueLat, lng: other.venueLng });
		const travel =
			here && there
				? direction === 'before'
					? await travelBetween(there, here, settings.travelMode, theirs.end)
					: await travelBetween(here, there, settings.travelMode, window.end)
				: null;
		const { venueLat: _lat, venueLng: _lng, ...outing } = other;
		return { outing, gapMinutes: gap, travel, tight: gap < (travel?.minutes ?? 0) + TRAVEL_BUFFER_MINUTES };
	};

	const earlier = others
		.filter((o) => !overlaps.includes(o))
		.map((o) => ({ o, w: outingWindow(o, settings.dateMinutes) }))
		.filter(({ w }) => w.end <= window.start && window.start - w.end <= span)
		.sort((a, b) => b.w.end - a.w.end)[0]?.o;
	const later = others
		.filter((o) => !overlaps.includes(o))
		.filter((o) => o.startsAt >= window.end && o.startsAt - window.end <= span)
		.sort((a, b) => a.startsAt - b.startsAt)[0];

	const byPerson = new Map<string, { personId: string; personName: string; count: number; lastAt: number }>();
	let togetherBefore = 0;
	for (const h of history) {
		if (h.id === input.excludeId) continue;
		if (h.personId === input.personId && h.startsAt < input.startsAt) togetherBefore++;
		const entry = byPerson.get(h.personId) ?? { personId: h.personId, personName: h.personName, count: 0, lastAt: 0 };
		entry.count++;
		entry.lastAt = Math.max(entry.lastAt, h.startsAt);
		byPerson.set(h.personId, entry);
	}

	const home = settings.home ? pinOf(settings.home) : null;
	const [before, after, fromHome] = await Promise.all([
		earlier ? leg(earlier, 'before') : null,
		later ? leg(later, 'after') : null,
		// Leave about half an hour before the start; Google wants a departure, not an arrival.
		home && here ? travelBetween(home, here, settings.travelMode, window.start - 30 * MINUTE_MS) : null,
	]);

	return {
		window,
		overlaps: overlaps.map(({ venueLat: _lat, venueLng: _lng, ...o }) => o),
		before,
		after,
		venueHistory: [...byPerson.values()].sort((a, b) => b.lastAt - a.lastAt),
		togetherBefore,
		fromHome,
	};
}
