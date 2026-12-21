import { describe, expect, it } from 'vitest';
import { boundingBox, distanceLabel, durationLabel, estimateTravel, haversineMeters, mapsLink, pinOf } from '../src/lib/geo';

describe('haversineMeters', () => {
	it('is zero for the same point and symmetric', () => {
		const p = { lat: 51.5072, lng: -0.1276 };
		const q = { lat: 48.8566, lng: 2.3522 };
		expect(haversineMeters(p, p)).toBe(0);
		expect(haversineMeters(p, q)).toBeCloseTo(haversineMeters(q, p), 6);
	});

	it('matches a known distance (London to Paris, ~344 km)', () => {
		const km = haversineMeters({ lat: 51.5072, lng: -0.1276 }, { lat: 48.8566, lng: 2.3522 }) / 1000;
		expect(km).toBeGreaterThan(340);
		expect(km).toBeLessThan(348);
	});
});

describe('boundingBox', () => {
	it('contains points within the radius', () => {
		const c = { lat: 48.8566, lng: 2.3522 };
		const box = boundingBox(c, 1000);
		expect(box.minLat).toBeLessThan(c.lat);
		expect(box.maxLng).toBeGreaterThan(c.lng);
		expect(haversineMeters(c, { lat: box.maxLat, lng: c.lng })).toBeCloseTo(1000, -1);
	});
});

describe('estimateTravel', () => {
	it('adds detour and overhead, and walking is slowest', () => {
		const drive = estimateTravel(5000, 'drive');
		const walk = estimateTravel(5000, 'walk');
		expect(drive.meters).toBe(6500);
		expect(walk.minutes).toBeGreaterThan(drive.minutes);
		expect(estimateTravel(10, 'drive').minutes).toBe(0);
	});
});

describe('labels', () => {
	it('formats distance and duration', () => {
		const nb = '\u00a0';
		expect(distanceLabel(340)).toBe(`340${nb}m`);
		expect(distanceLabel(1240)).toBe(`1.2${nb}km`);
		expect(distanceLabel(15_400)).toBe(`15${nb}km`);
		expect(durationLabel(25)).toBe(`25${nb}min`);
		expect(durationLabel(60)).toBe(`1${nb}hr`);
		expect(durationLabel(95)).toBe(`1${nb}hr 35${nb}min`);
	});
});

describe('pinOf and mapsLink', () => {
	it('rejects partial or invalid pins', () => {
		expect(pinOf({ lat: 48, lng: null })).toBeNull();
		expect(pinOf({ lat: 200, lng: 10 })).toBeNull();
		expect(pinOf({ lat: 48, lng: 2 })).toEqual({ lat: 48, lng: 2 });
	});

	it('links by place ID for Google places', () => {
		const url = new URL(mapsLink({ name: 'X', lat: 48.8, lng: 2.3, provider: 'google', providerPlaceId: 'pid' }));
		expect(url.searchParams.get('query')).toBe('48.8,2.3');
		expect(url.searchParams.get('query_place_id')).toBe('pid');
		expect(new URL(mapsLink({ name: 'Copper Owl', address: 'Market St', lat: null, lng: null })).searchParams.get('query')).toBe(
			'Copper Owl, Market St',
		);
	});
});
