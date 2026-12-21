import { travelModeMeta, type TravelMode } from './domain';

// Distance and rough travel maths. Pure, so it runs on the server and in the browser.

export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_M = 6_371_000;
/** Roads are rarely straight: real routes run about a third longer than the crow flies. */
const DETOUR_FACTOR = 1.3;
/** Fixed minutes on top of moving time: parking, waiting for the bus, putting a helmet on. */
const OVERHEAD_MINUTES: Record<TravelMode, number> = { drive: 5, two_wheeler: 3, transit: 10, walk: 0 };

export function isLatLng(lat: unknown, lng: unknown): boolean {
	return (
		typeof lat === 'number' &&
		typeof lng === 'number' &&
		Number.isFinite(lat) &&
		Number.isFinite(lng) &&
		Math.abs(lat) <= 90 &&
		Math.abs(lng) <= 180
	);
}

/** The pin of anything with nullable lat/lng, or null when it has none. */
export function pinOf(v: { lat?: number | null; lng?: number | null } | null | undefined): LatLng | null {
	if (!v || !isLatLng(v.lat, v.lng)) return null;
	return { lat: v.lat as number, lng: v.lng as number };
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversineMeters(a: LatLng, b: LatLng): number {
	const dLat = rad(b.lat - a.lat);
	const dLng = rad(b.lng - a.lng);
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
	return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A lat/lng box around a point, for an indexed prefilter before the exact distance check. */
export function boundingBox(center: LatLng, radiusM: number) {
	const dLat = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI);
	const dLng = dLat / Math.max(0.01, Math.cos(rad(center.lat)));
	return { minLat: center.lat - dLat, maxLat: center.lat + dLat, minLng: center.lng - dLng, maxLng: center.lng + dLng };
}

/** A labelled guess at door-to-door time when no routing service can be asked. */
export function estimateTravel(meters: number, mode: TravelMode): { minutes: number; meters: number } {
	const road = meters * DETOUR_FACTOR;
	if (road < 50) return { minutes: 0, meters: Math.round(road) };
	const metresPerMinute = (travelModeMeta(mode).kmh * 1000) / 60;
	return { minutes: Math.ceil(road / metresPerMinute + OVERHEAD_MINUTES[mode]), meters: Math.round(road) };
}

export function distanceLabel(meters: number): string {
	// Non-breaking spaces keep a number on the same line as its unit.
	if (meters < 950) return `${Math.max(10, Math.round(meters / 10) * 10)}\u00a0m`;
	if (meters < 9_950) return `${(meters / 1000).toFixed(1)}\u00a0km`;
	return `${Math.round(meters / 1000)}\u00a0km`;
}

export function durationLabel(minutes: number): string {
	if (minutes < 1) return 'under a minute';
	if (minutes < 60) return `${Math.round(minutes)}\u00a0min`;
	const h = Math.floor(minutes / 60);
	const m = Math.round(minutes % 60);
	return m === 0 ? `${h}\u00a0hr` : `${h}\u00a0hr ${m}\u00a0min`;
}

/** A Google Maps link that opens the place (by place ID when we have one). */
export function mapsLink(v: {
	name: string;
	address?: string | null;
	lat?: number | null;
	lng?: number | null;
	provider?: string | null;
	providerPlaceId?: string | null;
}): string {
	const params = new URLSearchParams({ api: '1' });
	const pin = pinOf(v);
	params.set('query', pin ? `${pin.lat},${pin.lng}` : [v.name, v.address].filter(Boolean).join(', '));
	if (v.provider === 'google' && v.providerPlaceId) params.set('query_place_id', v.providerPlaceId);
	return `https://www.google.com/maps/search/?${params}`;
}
