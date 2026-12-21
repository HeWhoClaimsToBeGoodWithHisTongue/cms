import { and, asc, desc, eq, getTableColumns, inArray, isNull, sql } from 'drizzle-orm';
import type { Stage } from '../../lib/domain';
import type { VenueInput } from '../../lib/schemas';
import { findDuplicates, normalizeVenueName, venueNameFromTitle, type VenueLike } from '../../lib/venue-identity';
import { pinOf } from '../../lib/geo';
import { runBatch, type Db } from '../db';
import { outings, people, venues, type Outing, type Venue } from '../db/schema';
import { travelBetween, type TravelEstimate } from '../maps';
import type { Settings } from './settings';

export type VenueSummary = Venue & {
	/** Dates here that weren't cancelled. */
	dateCount: number;
	peopleCount: number;
	lastAt: number | null;
	nextAt: number | null;
	avgRating: number | null;
};

export type VenueVisit = Outing & { personName: string; personPhotoKey: string | null; personStage: Stage };

export async function findVenue(db: Db, id: string): Promise<Venue | undefined> {
	return db.query.venues.findFirst({ where: eq(venues.id, id) });
}

export async function listVenues(db: Db, now = Date.now()): Promise<VenueSummary[]> {
	return db
		.select({
			...getTableColumns(venues),
			dateCount: sql<number>`count(case when ${outings.status} != 'cancelled' then 1 end)`,
			peopleCount: sql<number>`count(distinct case when ${outings.status} != 'cancelled' then ${outings.personId} end)`,
			lastAt: sql<number | null>`max(case when ${outings.status} = 'done' then ${outings.startsAt} end)`,
			nextAt: sql<number | null>`min(case when ${outings.status} = 'planned' and ${outings.startsAt} >= ${now} then ${outings.startsAt} end)`,
			avgRating: sql<number | null>`round(avg(case when ${outings.status} = 'done' then ${outings.rating} end), 2)`,
		})
		.from(venues)
		.leftJoin(outings, eq(outings.venueId, venues.id))
		.groupBy(venues.id)
		.orderBy(asc(venues.name));
}

export async function getVenueDetail(db: Db, id: string): Promise<{ venue: Venue; visits: VenueVisit[] } | null> {
	const venue = await findVenue(db, id);
	if (!venue) return null;
	const visits = await db
		.select({
			...getTableColumns(outings),
			personName: people.name,
			personPhotoKey: people.photoKey,
			personStage: people.stage,
		})
		.from(outings)
		.innerJoin(people, eq(people.id, outings.personId))
		.where(eq(outings.venueId, id))
		.orderBy(desc(outings.startsAt));
	return { venue, visits };
}

/** The trip from the home base, when both ends have a pin. */
export async function travelFromHome(venue: Venue, settings: Settings): Promise<TravelEstimate | null> {
	const home = pinOf(settings.home);
	const here = pinOf(venue);
	return home && here ? travelBetween(home, here, settings.travelMode) : null;
}

/**
 * Pin bookkeeping: only Google pins carry a place ID, a fetch time and Google's signals
 * (all expire after 30 days). Signals missing on a Google pin are filled in by the cron.
 */
function pinFields(v: Pick<VenueInput, 'lat' | 'lng' | 'provider' | 'providerPlaceId' | 'placeSignals'>) {
	const pinned = v.lat != null && v.lng != null;
	const provider = v.provider ?? (pinned ? 'manual' : null);
	const google = provider === 'google' && v.providerPlaceId ? v.providerPlaceId : null;
	return {
		lat: pinned ? v.lat : null,
		lng: pinned ? v.lng : null,
		provider: google ? ('google' as const) : pinned ? (provider === 'google' ? 'manual' : provider) : null,
		providerPlaceId: google,
		geocodedAt: google && pinned ? Date.now() : null,
		placeSignals: google ? (v.placeSignals ?? null) : null,
	};
}

/**
 * The public rating you report (looked up on Google Maps or anywhere you trust) and when
 * you reported it. It's your own note, so unlike Google's cached content it never expires.
 */
function reportedRating(
	next: { publicRating?: number | null; publicReviewCount?: number | null },
	current?: Pick<Venue, 'publicRating' | 'publicReviewCount' | 'ratingReportedAt'>,
	now = Date.now(),
) {
	const rating = next.publicRating !== undefined ? next.publicRating : (current?.publicRating ?? null);
	const reviews = next.publicReviewCount !== undefined ? next.publicReviewCount : (current?.publicReviewCount ?? null);
	const changed = rating !== (current?.publicRating ?? null) || reviews !== (current?.publicReviewCount ?? null);
	const reportedAt = rating == null && reviews == null ? null : changed ? now : (current?.ratingReportedAt ?? now);
	return { publicRating: rating, publicReviewCount: reviews, ratingReportedAt: reportedAt };
}

/** Saves a place. A Google place that is already saved comes back as the existing row. */
export async function createVenue(db: Db, input: VenueInput): Promise<Venue> {
	if (input.provider === 'google' && input.providerPlaceId) {
		const existing = await db.query.venues.findFirst({
			where: and(eq(venues.provider, 'google'), eq(venues.providerPlaceId, input.providerPlaceId)),
		});
		if (existing) return existing;
	}
	const [venue] = await db
		.insert(venues)
		.values({
			id: crypto.randomUUID(),
			name: input.name,
			nameKey: normalizeVenueName(input.name),
			address: input.address ?? null,
			area: input.area ?? null,
			category: input.category ?? null,
			notes: input.notes ?? null,
			timeZone: input.timeZone ?? null,
			scale: input.scale ?? null,
			...reportedRating(input),
			...pinFields(input),
		})
		.returning();
	return venue;
}

export async function updateVenue(db: Db, id: string, patch: Partial<VenueInput>): Promise<Venue | null> {
	const current = await findVenue(db, id);
	if (!current) return null;
	const touchesPin = 'lat' in patch || 'lng' in patch || 'provider' in patch || 'providerPlaceId' in patch;
	const { lat, lng, provider, providerPlaceId, placeSignals, publicRating, publicReviewCount, ...rest } = patch;
	const touchesRating = publicRating !== undefined || publicReviewCount !== undefined;
	// Pin changes arrive as a complete set (lat, lng, provider, place ID).
	let pin: Partial<ReturnType<typeof pinFields>> = touchesPin ? pinFields({ lat, lng, provider, providerPlaceId, placeSignals }) : {};
	// The edit form resends an unchanged pin: it wasn't fetched again, so its fetch time
	// (which starts Google's 30-day clock) and its signals stay as they were.
	if (
		touchesPin &&
		pin.provider === 'google' &&
		pin.providerPlaceId === current.providerPlaceId &&
		pin.lat === current.lat &&
		pin.lng === current.lng
	) {
		pin = { ...pin, geocodedAt: current.geocodedAt, placeSignals: placeSignals ?? current.placeSignals };
	}
	const [venue] = await db
		.update(venues)
		.set({
			...rest,
			...(patch.name ? { nameKey: normalizeVenueName(patch.name) } : {}),
			...(touchesRating ? reportedRating({ publicRating, publicReviewCount }, current) : {}),
			...pin,
			updatedAt: Date.now(),
		})
		.where(eq(venues.id, id))
		.returning();
	return venue ?? null;
}

/**
 * Deletes a place without losing where its dates happened: each date keeps the
 * place's name as its free-text location (unless it already had one).
 */
export async function deleteVenue(db: Db, id: string): Promise<Venue | null> {
	const venue = await findVenue(db, id);
	if (!venue) return null;
	await runBatch(db, [
		db
			.update(outings)
			.set({ location: sql`coalesce(nullif(trim(${outings.location}), ''), ${venue.name})`, venueId: null, updatedAt: Date.now() })
			.where(eq(outings.venueId, id)),
		db.delete(venues).where(eq(venues.id, id)),
	]);
	return venue;
}

function uniqueNames(names: (string | null | undefined)[], exceptKey: string): string[] {
	const seen = new Set([exceptKey]);
	const out: string[] = [];
	for (const name of names) {
		const key = name ? normalizeVenueName(name) : '';
		if (!name || seen.has(key)) continue;
		seen.add(key);
		out.push(name);
	}
	return out;
}

/**
 * Folds `source` into `target`: its dates move over, its names become aliases, and
 * anything the target is missing (address, area, pin, Google ID) is filled in.
 */
export async function mergeVenues(db: Db, sourceId: string, targetId: string): Promise<Venue | null> {
	if (sourceId === targetId) return (await findVenue(db, targetId)) ?? null;
	const [source, target] = await Promise.all([findVenue(db, sourceId), findVenue(db, targetId)]);
	if (!source || !target) return null;

	// Prefer a Google identity (its pin stays fresh); otherwise keep the target's pin if it has one.
	const takePin = (!target.providerPlaceId && source.providerPlaceId) || (target.lat == null && source.lat != null);
	const notes = [target.notes, source.notes].filter(Boolean).join('\n\n') || null;

	await runBatch(db, [
		db.update(outings).set({ venueId: target.id }).where(eq(outings.venueId, source.id)),
		// The source goes before the target takes its place ID, so the unique index never sees two.
		db.delete(venues).where(eq(venues.id, source.id)),
		db
			.update(venues)
			.set({
				aliases: uniqueNames([...target.aliases, source.name, ...source.aliases], target.nameKey),
				address: target.address ?? source.address,
				area: target.area ?? source.area,
				category: target.category ?? source.category,
				notes,
				timeZone: target.timeZone ?? source.timeZone,
				scale: target.scale ?? source.scale,
				// A reported rating travels as a set: the target's if it has one, else the source's.
				...(target.ratingReportedAt == null && source.ratingReportedAt != null
					? {
							publicRating: source.publicRating,
							publicReviewCount: source.publicReviewCount,
							ratingReportedAt: source.ratingReportedAt,
						}
					: {}),
				...(takePin
					? {
							lat: source.lat,
							lng: source.lng,
							provider: source.provider,
							providerPlaceId: source.providerPlaceId,
							geocodedAt: source.geocodedAt,
							placeSignals: source.placeSignals,
						}
					: {}),
				updatedAt: Date.now(),
			})
			.where(eq(venues.id, target.id)),
	]);
	return (await findVenue(db, target.id)) ?? null;
}

/** Points dates at a place. */
export async function linkOutings(db: Db, venueId: string, outingIds: string[]): Promise<number> {
	const updated = await db
		.update(outings)
		.set({ venueId, updatedAt: Date.now() })
		.where(inArray(outings.id, outingIds))
		.returning({ id: outings.id });
	return updated.length;
}

export async function duplicatesFor(db: Db, candidate: VenueLike, excludeId?: string | null) {
	const saved = await db.select().from(venues);
	return findDuplicates(candidate, saved, excludeId).slice(0, 5);
}

export type VenueSuggestion = {
	key: string;
	name: string;
	area: string | null;
	outings: { id: string; title: string; startsAt: number; location: string | null; personName: string }[];
	/** A saved place with the same name, to link instead of creating a new one. */
	match: { venue: Venue; reason: string } | null;
};

/**
 * Proposes places for dates that have none, from the "at X" part of the title or the
 * free-text location. Nothing is saved until the person confirms each group.
 */
export async function suggestVenues(db: Db): Promise<{ groups: VenueSuggestion[]; unplaced: number }> {
	const [rows, saved] = await Promise.all([
		db
			.select({ id: outings.id, title: outings.title, startsAt: outings.startsAt, location: outings.location, personName: people.name })
			.from(outings)
			.innerJoin(people, eq(people.id, outings.personId))
			.where(isNull(outings.venueId))
			.orderBy(desc(outings.startsAt)),
		db.select().from(venues),
	]);

	const groups = new Map<string, VenueSuggestion>();
	let unplaced = 0;
	for (const row of rows) {
		const fromTitle = venueNameFromTitle(row.title);
		const location = row.location?.trim() || null;
		const name = fromTitle ?? location;
		if (!name) {
			unplaced++;
			continue;
		}
		const key = normalizeVenueName(name);
		const group = groups.get(key) ?? { key, name, area: null, outings: [], match: null };
		if (fromTitle && location && !group.area) group.area = location;
		group.outings.push(row);
		groups.set(key, group);
	}

	for (const group of groups.values()) {
		const best = findDuplicates({ name: group.name, lat: null, lng: null }, saved)[0];
		if (best) group.match = { venue: best.venue, reason: best.reason };
	}

	return {
		groups: [...groups.values()].sort((a, b) => b.outings.length - a.outings.length || a.name.localeCompare(b.name)),
		unplaced,
	};
}
