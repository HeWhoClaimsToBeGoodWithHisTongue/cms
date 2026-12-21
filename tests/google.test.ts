import { describe, expect, it, vi } from 'vitest';
import { autocomplete, MapsError, parseDetails, parseRoute, parseSuggestions, placeDetails, routeRequest, signalsOf } from '../src/server/maps/google';

describe('parseSuggestions', () => {
	it('keeps place predictions with a name and drops query predictions', () => {
		const out = parseSuggestions({
			suggestions: [
				{
					placePrediction: {
						placeId: 'p1',
						text: { text: 'Copper Owl, Market Street, Springfield' },
						structuredFormat: { mainText: { text: 'Copper Owl' }, secondaryText: { text: 'Market Street, Springfield' } },
						types: ['restaurant'],
					},
				},
				{},
			],
		});
		expect(out).toEqual([{ placeId: 'p1', name: 'Copper Owl', secondary: 'Market Street, Springfield', types: ['restaurant'] }]);
	});
});

describe('parseDetails', () => {
	it('reads the pin, address and area', () => {
		const d = parseDetails(
			{
				id: 'p1',
				formattedAddress: '12 Market St, Springfield',
				location: { latitude: 48.86, longitude: 2.35 },
				addressComponents: [
					{ longText: 'Old Town', types: ['sublocality_level_1', 'sublocality'] },
					{ longText: 'Springfield', types: ['locality'] },
				],
			},
			'p1',
		);
		expect(d).toMatchObject({ placeId: 'p1', lat: 48.86, lng: 2.35, area: 'Old Town' });
	});

	it('throws when there is no pin', () => {
		expect(() => parseDetails({ id: 'p1' }, 'p1')).toThrow(MapsError);
	});

	it('reads the zone and primary type, and ignores a zone it does not know', () => {
		const pin = { id: 'p1', location: { latitude: 51.5, longitude: -0.12 } };
		const d = parseDetails({ ...pin, types: ['bar', 'food'], primaryType: 'bar', timeZone: { id: 'Europe/London' } }, 'p1');
		expect(d).toMatchObject({ types: ['bar', 'food'], primaryType: 'bar', timeZone: 'Europe/London' });

		const bare = parseDetails({ ...pin, timeZone: { id: 'Mars/Olympus_Mons' } }, 'p1');
		expect(bare).toMatchObject({ primaryType: null, timeZone: null });
	});

	it('turns details into dated signals', () => {
		const at = Date.UTC(2026, 11, 1);
		expect(signalsOf({ types: ['cafe'], primaryType: 'cafe' }, at)).toEqual({ types: ['cafe'], primaryType: 'cafe', fetchedAt: at });
	});

	it('never asks Google for ratings or review counts (those are reported by you)', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ id: 'p1', location: { latitude: 1, longitude: 2 } })));
		await placeDetails('KEY', { placeId: 'p1' }, fetchFn as unknown as typeof fetch);
		await placeDetails('KEY', { placeId: 'p1', refresh: true }, fetchFn as unknown as typeof fetch);
		for (const [, init] of fetchFn.mock.calls as unknown as [string, RequestInit][]) {
			const mask = (init.headers as Record<string, string>)['X-Goog-FieldMask'];
			expect(mask).not.toMatch(/rating|userRatingCount|displayName/i);
		}
	});
});

describe('parseRoute', () => {
	it('turns "1234s" into whole minutes', () => {
		expect(parseRoute({ routes: [{ duration: '1234s', distanceMeters: 8000 }] })).toEqual({ minutes: 21, meters: 8000 });
		expect(parseRoute({ routes: [] })).toBeNull();
	});
});

describe('routeRequest', () => {
	const now = Date.UTC(2026, 11, 21, 12);
	const base = { origin: { lat: 48.85, lng: 2.35 }, destination: { lat: 48.87, lng: 2.36 } };

	it('asks for traffic only for future drives and two-wheelers', () => {
		const future = routeRequest({ ...base, mode: 'drive', departAt: now + 3_600_000 }, now);
		expect(future).toMatchObject({ travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE' });
		expect(future.departureTime).toBe(new Date(now + 3_600_000).toISOString());

		const past = routeRequest({ ...base, mode: 'drive', departAt: now - 3_600_000 }, now);
		expect(past).not.toHaveProperty('departureTime');
		expect(past).not.toHaveProperty('routingPreference');

		const transit = routeRequest({ ...base, mode: 'transit', departAt: now + 3_600_000 }, now);
		expect(transit).toMatchObject({ travelMode: 'TRANSIT' });
		expect(transit).not.toHaveProperty('routingPreference');
	});
});

describe('HTTP calls', () => {
	it('sends the key and session token, and surfaces Google errors', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ suggestions: [] }), { status: 200 }));
		await autocomplete('KEY', { input: 'copp', sessionToken: 'tok', near: { lat: 48.8, lng: 2.3 } }, fetchFn as unknown as typeof fetch);
		const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://places.googleapis.com/v1/places:autocomplete');
		expect((init.headers as Record<string, string>)['X-Goog-Api-Key']).toBe('KEY');
		expect(JSON.parse(String(init.body))).toMatchObject({ input: 'copp', sessionToken: 'tok', locationBias: { circle: { radius: 30000 } } });

		const failing = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'API key not valid' } }), { status: 400 }));
		await expect(placeDetails('BAD', { placeId: 'p1' }, failing as unknown as typeof fetch)).rejects.toThrow('API key not valid');
	});

	it('asks only for what a stored place needs renewing on a refresh', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ id: 'p1', location: { latitude: 1, longitude: 2 } })));
		await placeDetails('KEY', { placeId: 'p1', refresh: true }, fetchFn as unknown as typeof fetch);
		const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect((init.headers as Record<string, string>)['X-Goog-FieldMask']).toBe('id,location,types,primaryType,timeZone');
	});
});
