import { travelModeMeta, type PlaceSignals, type TravelMode } from '../../lib/domain';
import type { LatLng } from '../../lib/geo';
import { isTimeZone } from '../../lib/time';

// Thin client for the two Google Maps Platform APIs we use. Pure (key and fetch are
// passed in) so it can be tested without a Worker.
//   Places API (New): Autocomplete + Place Details  https://developers.google.com/maps/documentation/places/web-service
//   Routes API: computeRoutes                         https://developers.google.com/maps/documentation/routes

const PLACES = 'https://places.googleapis.com/v1';
const ROUTES = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const TIMEOUT_MS = 6_000;

/**
 * Place Details fields. Billing follows the priciest field in the mask:
 *   Essentials  id, formattedAddress, shortFormattedAddress, location, addressComponents, types
 *   Pro         primaryType, timeZone
 *   Enterprise  userRatingCount (the only popularity signal Google offers)
 * so every details call is an Enterprise call (1,000 free a month, then about $20 per
 * 1,000). A personal book saves a handful of places a month and refreshes each one
 * every 25 days, which stays well inside the free allowance. The name still comes from
 * the autocomplete suggestion; `displayName` would add nothing but cost.
 */
const DETAIL_FIELDS =
	'id,formattedAddress,shortFormattedAddress,location,addressComponents,types,primaryType,timeZone,userRatingCount';
/** What the 25-day refresh renews: everything cached under Google's 30-day terms. */
const REFRESH_FIELDS = 'id,location,types,primaryType,timeZone,userRatingCount';

type Fetch = typeof fetch;

export class MapsError extends Error {
	constructor(
		message: string,
		readonly status?: number,
	) {
		super(message);
		this.name = 'MapsError';
	}
}

async function call<T>(fetchFn: Fetch, url: string, init: RequestInit): Promise<T> {
	let res: Response;
	try {
		res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
	} catch (err) {
		throw new MapsError(err instanceof Error && err.name === 'TimeoutError' ? 'Google Maps took too long' : 'Could not reach Google Maps');
	}
	const body = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
	if (!res.ok) throw new MapsError(body?.error?.message ?? `Google Maps returned ${res.status}`, res.status);
	return (body ?? {}) as T;
}

export type PlaceSuggestion = { placeId: string; name: string; secondary: string | null; types: string[] };

type AutocompleteResponse = {
	suggestions?: {
		placePrediction?: {
			placeId?: string;
			text?: { text?: string };
			structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
			types?: string[];
		};
	}[];
};

export function parseSuggestions(body: AutocompleteResponse): PlaceSuggestion[] {
	const out: PlaceSuggestion[] = [];
	for (const s of body.suggestions ?? []) {
		const p = s.placePrediction;
		const name = p?.structuredFormat?.mainText?.text ?? p?.text?.text;
		if (!p?.placeId || !name) continue;
		out.push({ placeId: p.placeId, name, secondary: p.structuredFormat?.secondaryText?.text ?? null, types: p.types ?? [] });
	}
	return out;
}

/** Place suggestions as you type. Pass the same session token through to `placeDetails`. */
export async function autocomplete(
	key: string,
	opts: { input: string; sessionToken: string; near?: LatLng | null; radiusM?: number },
	fetchFn: Fetch = fetch,
): Promise<PlaceSuggestion[]> {
	const body = await call<AutocompleteResponse>(fetchFn, `${PLACES}/places:autocomplete`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
		body: JSON.stringify({
			input: opts.input,
			sessionToken: opts.sessionToken,
			...(opts.near
				? {
						locationBias: {
							circle: { center: { latitude: opts.near.lat, longitude: opts.near.lng }, radius: opts.radiusM ?? 30_000 },
						},
					}
				: {}),
		}),
	});
	return parseSuggestions(body);
}

export type PlaceDetails = {
	placeId: string;
	address: string | null;
	shortAddress: string | null;
	area: string | null;
	lat: number;
	lng: number;
	types: string[];
	primaryType: string | null;
	/** IANA zone of the place, when Google returns one. */
	timeZone: string | null;
	/** Google review count; null when the place has none or the field wasn't returned. */
	ratingCount: number | null;
};

type DetailsResponse = {
	id?: string;
	formattedAddress?: string;
	shortFormattedAddress?: string;
	location?: { latitude?: number; longitude?: number };
	addressComponents?: { longText?: string; shortText?: string; types?: string[] }[];
	types?: string[];
	primaryType?: string;
	timeZone?: { id?: string };
	userRatingCount?: number;
};

const AREA_TYPES = ['sublocality_level_1', 'sublocality', 'neighborhood', 'locality'];

export function parseDetails(body: DetailsResponse, placeId: string): PlaceDetails {
	const lat = body.location?.latitude;
	const lng = body.location?.longitude;
	if (typeof lat !== 'number' || typeof lng !== 'number') throw new MapsError('Google Maps has no pin for that place');
	let area: string | null = null;
	for (const type of AREA_TYPES) {
		const c = body.addressComponents?.find((a) => a.types?.includes(type));
		if (c?.longText) {
			area = c.longText;
			break;
		}
	}
	return {
		placeId: body.id ?? placeId,
		address: body.formattedAddress ?? null,
		shortAddress: body.shortFormattedAddress ?? null,
		area,
		lat,
		lng,
		types: body.types ?? [],
		primaryType: body.primaryType ?? null,
		timeZone: body.timeZone?.id && isTimeZone(body.timeZone.id) ? body.timeZone.id : null,
		ratingCount: typeof body.userRatingCount === 'number' ? body.userRatingCount : null,
	};
}

/** Google's view of a place as the cached signals the rules engine reads. */
export function signalsOf(place: Pick<PlaceDetails, 'types' | 'primaryType' | 'ratingCount'>, fetchedAt: number): PlaceSignals {
	return { types: place.types, primaryType: place.primaryType, ratingCount: place.ratingCount, fetchedAt };
}

/** Address and pin for a place. `refresh` asks only for what a stored place needs renewing. */
export async function placeDetails(
	key: string,
	opts: { placeId: string; sessionToken?: string | null; refresh?: boolean },
	fetchFn: Fetch = fetch,
): Promise<PlaceDetails> {
	const url = new URL(`${PLACES}/places/${encodeURIComponent(opts.placeId)}`);
	if (opts.sessionToken) url.searchParams.set('sessionToken', opts.sessionToken);
	const body = await call<DetailsResponse>(fetchFn, url.toString(), {
		headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': opts.refresh ? REFRESH_FIELDS : DETAIL_FIELDS },
	});
	return parseDetails(body, opts.placeId);
}

type RoutesResponse = { routes?: { duration?: string; distanceMeters?: number }[] };

export function parseRoute(body: RoutesResponse): { minutes: number; meters: number } | null {
	const route = body.routes?.[0];
	const seconds = route?.duration ? Number.parseFloat(route.duration) : NaN;
	if (!route || !Number.isFinite(seconds)) return null;
	return { minutes: Math.max(1, Math.round(seconds / 60)), meters: route.distanceMeters ?? 0 };
}

export function routeRequest(opts: { origin: LatLng; destination: LatLng; mode: TravelMode; departAt?: number | null }, now = Date.now()) {
	const travelMode = travelModeMeta(opts.mode).google;
	// Google rejects departure times in the past for traffic-aware routes, so only future ones go along.
	const future = opts.departAt != null && opts.departAt > now + 60_000;
	const trafficAware = future && (travelMode === 'DRIVE' || travelMode === 'TWO_WHEELER');
	const waypoint = (p: LatLng) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
	return {
		origin: waypoint(opts.origin),
		destination: waypoint(opts.destination),
		travelMode,
		...(trafficAware ? { routingPreference: 'TRAFFIC_AWARE' } : {}),
		...(future ? { departureTime: new Date(opts.departAt as number).toISOString() } : {}),
	};
}

/** Door-to-door time by the chosen mode. Null when Google has no route (no transit there, say). */
export async function computeRoute(
	key: string,
	opts: { origin: LatLng; destination: LatLng; mode: TravelMode; departAt?: number | null },
	fetchFn: Fetch = fetch,
): Promise<{ minutes: number; meters: number } | null> {
	const body = await call<RoutesResponse>(fetchFn, ROUTES, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'X-Goog-Api-Key': key,
			'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
		},
		body: JSON.stringify(routeRequest(opts)),
	});
	return parseRoute(body);
}
