import { env } from 'cloudflare:workers';
import type { TravelMode } from '../../lib/domain';
import { estimateTravel, haversineMeters, type LatLng } from '../../lib/geo';
import { autocomplete, computeRoute, MapsError, placeDetails, type PlaceDetails, type PlaceSuggestion } from './google';

export { MapsError };

/** A ceiling on Google calls per hour, so a stuck loop can't run up the bill. */
const HOURLY_CALL_CAP = 600;
/** Travel times are cached briefly, only to spare repeat calls while a form is being edited. */
const TRAVEL_CACHE_SECONDS = 60 * 60;

export function mapsEnabled(): boolean {
	return Boolean(env.MAPS_API_KEY);
}

async function budget() {
	const key = `maps:calls:${Math.floor(Date.now() / 3_600_000)}`;
	const used = Number((await env.CACHE.get(key)) ?? 0);
	if (used >= HOURLY_CALL_CAP) throw new MapsError('Map lookups are paused for the rest of this hour', 429);
	await env.CACHE.put(key, String(used + 1), { expirationTtl: 2 * 3600 });
}

export async function searchPlaces(input: string, sessionToken: string, near?: LatLng | null): Promise<PlaceSuggestion[]> {
	if (!mapsEnabled()) return [];
	await budget();
	return autocomplete(env.MAPS_API_KEY, { input, sessionToken, near });
}

export async function getPlace(placeId: string, opts: { sessionToken?: string | null; pinOnly?: boolean } = {}): Promise<PlaceDetails> {
	if (!mapsEnabled()) throw new MapsError('Google Maps is not set up', 503);
	await budget();
	return placeDetails(env.MAPS_API_KEY, { placeId, ...opts });
}

export type TravelEstimate = {
	minutes: number;
	meters: number;
	mode: TravelMode;
	/** `google` is a real route; `estimate` is straight-line distance at a typical city speed. */
	source: 'google' | 'estimate';
};

const round = (n: number) => n.toFixed(4); // ~11 m

/** Travel time between two pins: Google when it can, a labelled estimate when it can't. */
export async function travelBetween(origin: LatLng, destination: LatLng, mode: TravelMode, departAt?: number | null): Promise<TravelEstimate> {
	const straight = haversineMeters(origin, destination);
	const estimate = (): TravelEstimate => ({ ...estimateTravel(straight, mode), mode, source: 'estimate' });
	if (straight < 40 || !mapsEnabled()) return estimate();

	const slot = departAt != null && departAt > Date.now() ? Math.floor(departAt / (30 * 60_000)) : 'now';
	const cacheKey = `travel:v1:${mode}:${round(origin.lat)},${round(origin.lng)}:${round(destination.lat)},${round(destination.lng)}:${slot}`;
	const cached = await env.CACHE.get<TravelEstimate>(cacheKey, 'json');
	if (cached) return cached;

	try {
		await budget();
		const route = await computeRoute(env.MAPS_API_KEY, { origin, destination, mode, departAt });
		if (!route) return estimate();
		const result: TravelEstimate = { ...route, mode, source: 'google' };
		await env.CACHE.put(cacheKey, JSON.stringify(result), { expirationTtl: TRAVEL_CACHE_SECONDS });
		return result;
	} catch (err) {
		console.warn('Route lookup failed, using an estimate', err instanceof Error ? err.message : err);
		return estimate();
	}
}
