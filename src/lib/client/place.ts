import type { TravelMode } from '../domain';
import { normalizeVenueName } from '../venue-identity';

/**
 * The one-line "where" under a date. Titles usually name the venue already
 * ("Tapas at Casa Pimiento"), so then only the area is added; otherwise the
 * venue's name, falling back to the free-text location.
 */
export function placeLine(o: {
	title: string;
	venueName?: string | null;
	venueArea?: string | null;
	location?: string | null;
}): string | null {
	if (o.venueName) {
		const named = normalizeVenueName(o.title).includes(normalizeVenueName(o.venueName));
		return named ? (o.venueArea ?? null) : o.venueName;
	}
	return o.location?.trim() || null;
}

/** Where a place's pin came from, in words. */
export function pinSourceLabel(v: { lat: number | null; provider: string | null }): string {
	if (v.lat == null) return 'No pin yet';
	if (v.provider === 'google') return 'Pinned from Google Maps';
	if (v.provider === 'device') return 'Pinned where you stood';
	return 'Pinned by hand';
}

/** Parses "51.5072, -0.1276" (as copied from a maps app) into a pin. */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
	const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
	if (!m) return null;
	const lat = Number(m[1]);
	const lng = Number(m[2]);
	return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/** The browser's current position, for "pin where I am". */
export function currentPosition(): Promise<{ lat: number; lng: number }> {
	return new Promise((resolve, reject) => {
		if (!('geolocation' in navigator)) return reject(new Error('This browser cannot share its location'));
		navigator.geolocation.getCurrentPosition(
			(p) => resolve({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }),
			(err) =>
				reject(
					new Error(
						err.code === err.PERMISSION_DENIED
							? 'Location is blocked for this site. Allow it in the browser settings, then try again.'
							: 'Could not find where you are. Try again in a moment.',
					),
				),
			{ enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
		);
	});
}

const MODE_PHRASE: Record<TravelMode, string> = {
	drive: 'by car',
	two_wheeler: 'on a two-wheeler',
	transit: 'by public transport',
	walk: 'on foot',
};

/** "by car", "on foot": how a trip is made, for the end of a sentence. */
export function travelPhrase(mode: TravelMode): string {
	return MODE_PHRASE[mode];
}
