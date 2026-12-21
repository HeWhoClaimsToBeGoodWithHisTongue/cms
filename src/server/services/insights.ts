import { and, eq, gte, inArray, isNull, lte, ne } from 'drizzle-orm';
import { DAY_MS, MINUTE_MS } from '../../lib/domain';
import { pinOf } from '../../lib/geo';
import {
	checkData,
	DEFAULT_RULE_CONFIG,
	evaluate,
	planTravel,
	type DateFact,
	type EngineInput,
	type EngineResult,
	type Finding,
	type RuleConfig,
	type TravelFact,
	type TravelRequest,
	type VenueFact,
} from '../../lib/rules';
import { isTimeZone } from '../../lib/time';
import type { Db } from '../db';
import { outings, people, venues } from '../db/schema';
import { travelBetween, type TravelEstimate } from '../maps';
import type { Settings } from './settings';

// Retrieval for the rules engine: reads dates, places and people from D1, measures the
// trips worth measuring, and hands plain facts to the (pure) engine.

/** At most this many trips are measured per evaluation; the rest use straight-line estimates. */
const MAX_MEASURED_TRIPS = 12;
/** The id an unsaved date (the form being filled in) goes by. */
export const DRAFT_ID = 'draft';

const dateColumns = {
	id: outings.id,
	personId: outings.personId,
	personName: people.name,
	title: outings.title,
	startsAt: outings.startsAt,
	endsAt: outings.endsAt,
	status: outings.status,
	venueId: outings.venueId,
	location: outings.location,
	timeZone: outings.timeZone,
};

function rulesConfig(settings: Settings): Partial<RuleConfig> {
	return { defaultDateMinutes: settings.dateMinutes };
}

/** How far around a set of dates to look for neighbours and overlaps. */
function padding(cfg: Partial<RuleConfig>) {
	const c = { ...DEFAULT_RULE_CONFIG, ...cfg };
	// A long date can start well before the one it clashes with, so look a full day back.
	return { before: DAY_MS + c.neighbourWindowMinutes * MINUTE_MS, after: c.neighbourWindowMinutes * MINUTE_MS + DAY_MS };
}

async function datesStartingBetween(db: Db, from: number, to: number): Promise<DateFact[]> {
	return db
		.select(dateColumns)
		.from(outings)
		.innerJoin(people, eq(people.id, outings.personId))
		.where(and(gte(outings.startsAt, from), lte(outings.startsAt, to)));
}

async function datesAtVenues(db: Db, venueIds: string[]): Promise<DateFact[]> {
	if (venueIds.length === 0) return [];
	return db.select(dateColumns).from(outings).innerJoin(people, eq(people.id, outings.personId)).where(inArray(outings.venueId, venueIds));
}

/** Dates with no saved place, for spotting places named only in free text. */
async function unlinkedDates(db: Db): Promise<DateFact[]> {
	return db
		.select(dateColumns)
		.from(outings)
		.innerJoin(people, eq(people.id, outings.personId))
		.where(and(isNull(outings.venueId), ne(outings.status, 'cancelled')));
}

async function allDates(db: Db): Promise<DateFact[]> {
	return db.select(dateColumns).from(outings).innerJoin(people, eq(people.id, outings.personId));
}

async function allVenues(db: Db): Promise<VenueFact[]> {
	return db
		.select({
			id: venues.id,
			name: venues.name,
			aliases: venues.aliases,
			lat: venues.lat,
			lng: venues.lng,
			provider: venues.provider,
			providerPlaceId: venues.providerPlaceId,
			geocodedAt: venues.geocodedAt,
			timeZone: venues.timeZone,
			scale: venues.scale,
			placeSignals: venues.placeSignals,
			publicRating: venues.publicRating,
			publicReviewCount: venues.publicReviewCount,
			ratingReportedAt: venues.ratingReportedAt,
		})
		.from(venues);
}

function unique(dates: DateFact[]): DateFact[] {
	return [...new Map(dates.map((d) => [d.id, d])).values()];
}

/** Measures the planned trips with Google (or an estimate when it can't), up to the cap. */
async function measure(requests: TravelRequest[], settings: Settings): Promise<{ travel: TravelFact[]; skipped: number }> {
	const chosen = [...requests].sort((a, b) => a.departAt - b.departAt).slice(0, MAX_MEASURED_TRIPS);
	const travel = await Promise.all(
		chosen.map(async (r) => {
			const t = await travelBetween(r.from, r.to, settings.travelMode, r.departAt);
			return { fromDateId: r.fromDateId, toDateId: r.toDateId, minutes: t.minutes, meters: t.meters, mode: t.mode, source: t.source };
		}),
	);
	return { travel, skipped: requests.length - chosen.length };
}

function zone(viewerTimeZone: string | null | undefined) {
	return isTimeZone(viewerTimeZone) ? viewerTimeZone : 'UTC';
}

async function run(input: EngineInput, settings: Settings) {
	const { travel, skipped } = await measure(planTravel(input), settings);
	return { ...evaluate({ ...input, travel }), measuredTrips: travel.length, unmeasuredTrips: skipped };
}

export type DraftCheck = EngineResult & {
	/** The draft's window, end assumed from the usual length when it has none. */
	window: { start: number; end: number };
	fromHome: TravelEstimate | null;
	measuredTrips: number;
	unmeasuredTrips: number;
};

export type DraftInput = {
	startsAt: number;
	endsAt?: number | null;
	venueId?: string | null;
	personId?: string | null;
	/** The saved date being edited: left out so the draft doesn't clash with itself. */
	excludeId?: string | null;
	timeZone?: string | null;
	viewerTimeZone?: string | null;
};

/**
 * Everything the rules say about a date before it's saved: clashes, travel to and from
 * its neighbours, and other dates at the same place. It only informs; nothing blocks a save.
 */
export async function checkDraft(db: Db, draft: DraftInput, settings: Settings, now = Date.now()): Promise<DraftCheck> {
	const cfg = rulesConfig(settings);
	const pad = padding(cfg);
	const end = draft.endsAt != null && draft.endsAt > draft.startsAt ? draft.endsAt : draft.startsAt + settings.dateMinutes * MINUTE_MS;

	const [nearby, atVenue, unlinked, places, person] = await Promise.all([
		datesStartingBetween(db, draft.startsAt - pad.before, end + pad.after),
		datesAtVenues(db, draft.venueId ? [draft.venueId] : []),
		draft.venueId ? unlinkedDates(db) : [],
		allVenues(db),
		draft.personId ? db.query.people.findFirst({ where: eq(people.id, draft.personId), columns: { name: true } }) : null,
	]);

	const fact: DateFact = {
		id: DRAFT_ID,
		personId: draft.personId ?? `${DRAFT_ID}-person`,
		personName: person?.name ?? null,
		title: null,
		startsAt: draft.startsAt,
		endsAt: draft.endsAt ?? null,
		status: 'planned',
		venueId: draft.venueId ?? null,
		location: null,
		timeZone: isTimeZone(draft.timeZone) ? draft.timeZone : null,
	};
	const input: EngineInput = {
		now,
		fallbackTimeZone: zone(draft.viewerTimeZone),
		dates: [fact, ...unique([...nearby, ...atVenue, ...unlinked]).filter((d) => d.id !== draft.excludeId)],
		venues: places,
		subjects: [DRAFT_ID],
		travelMode: settings.travelMode,
		config: cfg,
	};

	const venue = draft.venueId ? places.find((v) => v.id === draft.venueId) : undefined;
	const home = pinOf(settings.home);
	const here = pinOf(venue);
	const [result, fromHome] = await Promise.all([
		run(input, settings),
		// Leave about half an hour before the start; Google wants a departure, not an arrival.
		home && here ? travelBetween(home, here, settings.travelMode, draft.startsAt - 30 * MINUTE_MS) : null,
	]);
	return { ...result, window: { start: draft.startsAt, end }, fromHome };
}

export type RangeScan = EngineResult & {
	from: number;
	to: number;
	/** Dates judged: everything not cancelled that starts in the range. */
	subjects: number;
	measuredTrips: number;
	unmeasuredTrips: number;
};

/** Every schedule and venue finding for the dates starting in a range. */
export async function scanRange(
	db: Db,
	range: { from: number; to: number; viewerTimeZone?: string | null },
	settings: Settings,
	now = Date.now(),
): Promise<RangeScan> {
	const cfg = rulesConfig(settings);
	const pad = padding(cfg);
	const [around, places] = await Promise.all([datesStartingBetween(db, range.from - pad.before, range.to + pad.after), allVenues(db)]);
	const subjects = around.filter((d) => d.startsAt >= range.from && d.startsAt <= range.to && d.status !== 'cancelled');
	const venueIds = [...new Set(subjects.map((d) => d.venueId).filter((v): v is string => Boolean(v)))];
	const [atVenues, unlinked] = await Promise.all([datesAtVenues(db, venueIds), venueIds.length ? unlinkedDates(db) : []]);

	const result = await run(
		{
			now,
			fallbackTimeZone: zone(range.viewerTimeZone),
			dates: unique([...around, ...atVenues, ...unlinked]),
			venues: places,
			subjects: subjects.map((d) => d.id),
			travelMode: settings.travelMode,
			config: cfg,
		},
		settings,
	);
	return { ...result, from: range.from, to: range.to, subjects: subjects.length };
}

/** What in the records keeps the rules from being sure: missing pins, end times, zones, duplicates. */
export async function dataHealth(db: Db, viewerTimeZone: string | null | undefined, settings: Settings, now = Date.now()): Promise<Finding[]> {
	const [dates, places] = await Promise.all([allDates(db), allVenues(db)]);
	return checkData({
		now,
		fallbackTimeZone: zone(viewerTimeZone),
		dates,
		venues: places,
		travelMode: settings.travelMode,
		config: rulesConfig(settings),
	});
}
