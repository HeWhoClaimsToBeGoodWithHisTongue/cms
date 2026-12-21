import { and, eq, isNotNull, lt, or, isNull } from 'drizzle-orm';
import { DAY_MS } from '../../lib/domain';
import type { Db } from '../db';
import { venues } from '../db/schema';
import { getPlace, mapsEnabled } from '../maps';
import { getSettings, updateSettings } from './settings';

/**
 * Google's terms let us keep a place ID forever but its coordinates for at most 30
 * days. The cron refreshes Google pins after 25 days, a few per run, and drops any
 * that can't be refreshed by day 30 (the place ID stays, so the pin can come back).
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
				or(isNull(venues.geocodedAt), lt(venues.geocodedAt, now - REFRESH_AFTER_MS)),
			),
		)
		.limit(PER_RUN);

	for (const row of stale) {
		const pin = await freshPin(row.placeId!);
		if (pin) {
			await db.update(venues).set({ ...pin, geocodedAt: now }).where(eq(venues.id, row.id));
			refreshed++;
		} else if (row.geocodedAt != null && row.geocodedAt < now - EXPIRE_AFTER_MS) {
			await db.update(venues).set({ lat: null, lng: null, geocodedAt: null }).where(eq(venues.id, row.id));
			expired++;
		}
	}

	const { home } = await getSettings(db);
	if (home?.provider === 'google' && home.providerPlaceId && (home.geocodedAt ?? 0) < now - REFRESH_AFTER_MS) {
		const pin = await freshPin(home.providerPlaceId);
		if (pin) {
			await updateSettings(db, { home: { ...home, ...pin, geocodedAt: now } });
			refreshed++;
		} else if ((home.geocodedAt ?? 0) < now - EXPIRE_AFTER_MS) {
			// Without coordinates there is no home base, so it is cleared; it can be set again in Settings.
			await updateSettings(db, { home: null });
			expired++;
		}
	}

	return { refreshed, expired };
}

async function freshPin(placeId: string): Promise<{ lat: number; lng: number } | null> {
	if (!mapsEnabled()) return null;
	try {
		const place = await getPlace(placeId, { pinOnly: true });
		return { lat: place.lat, lng: place.lng };
	} catch (err) {
		console.warn('Pin refresh failed', placeId, err instanceof Error ? err.message : err);
		return null;
	}
}
