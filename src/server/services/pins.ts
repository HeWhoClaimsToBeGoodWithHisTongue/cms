import { and, eq, isNotNull, lt, or, isNull } from 'drizzle-orm';
import { DAY_MS } from '../../lib/domain';
import type { Db } from '../db';
import { venues } from '../db/schema';
import { getPlace, mapsEnabled } from '../maps';
import { signalsOf, type PlaceDetails } from '../maps/google';
import { getSettings, updateSettings } from './settings';

/**
 * Google's terms let us keep a place ID forever but cached content (coordinates, and
 * here also its types and review count) for at most 30 days. The cron refreshes Google
 * places after 25 days, or as soon as their signals are missing, a few per run, and
 * drops what can't be refreshed by day 30 (the place ID stays, so it can all come back).
 */
const REFRESH_AFTER_MS = 25 * DAY_MS;
const EXPIRE_AFTER_MS = 30 * DAY_MS;
const PER_RUN = 10;

export async function refreshGooglePins(db: Db, now = Date.now()): Promise<{ refreshed: number; expired: number }> {
	let refreshed = 0;
	let expired = 0;

	const stale = await db
		.select({ id: venues.id, placeId: venues.providerPlaceId, geocodedAt: venues.geocodedAt })
		.from(venues)
		.where(
			and(
				eq(venues.provider, 'google'),
				isNotNull(venues.providerPlaceId),
				or(isNull(venues.geocodedAt), lt(venues.geocodedAt, now - REFRESH_AFTER_MS), isNull(venues.placeSignals)),
			),
		)
		.limit(PER_RUN);

	for (const row of stale) {
		const place = await fresh(row.placeId!);
		if (place) {
			await db
				.update(venues)
				.set({
					lat: place.lat,
					lng: place.lng,
					geocodedAt: now,
					placeSignals: signalsOf(place, now),
					// A zone is a fact about the location, not cached content, so it only ever fills in.
					...(place.timeZone ? { timeZone: place.timeZone } : {}),
				})
				.where(eq(venues.id, row.id));
			refreshed++;
		} else if (row.geocodedAt != null && row.geocodedAt < now - EXPIRE_AFTER_MS) {
			await db.update(venues).set({ lat: null, lng: null, geocodedAt: null, placeSignals: null }).where(eq(venues.id, row.id));
			expired++;
		}
	}

	const { home } = await getSettings(db);
	if (home?.provider === 'google' && home.providerPlaceId && (home.geocodedAt ?? 0) < now - REFRESH_AFTER_MS) {
		const place = await fresh(home.providerPlaceId);
		if (place) {
			await updateSettings(db, { home: { ...home, lat: place.lat, lng: place.lng, geocodedAt: now } });
			refreshed++;
		} else if ((home.geocodedAt ?? 0) < now - EXPIRE_AFTER_MS) {
			// Without coordinates there is no home base, so it is cleared; it can be set again in Settings.
			await updateSettings(db, { home: null });
			expired++;
		}
	}

	return { refreshed, expired };
}

async function fresh(placeId: string): Promise<PlaceDetails | null> {
	if (!mapsEnabled()) return null;
	try {
		return await getPlace(placeId, { refresh: true });
	} catch (err) {
		console.warn('Pin refresh failed', placeId, err instanceof Error ? err.message : err);
		return null;
	}
}
