import { describe, expect, it } from 'vitest';
import { findDuplicates, matchVenue, nameSimilarity, normalizeVenueName, venueNameFromTitle } from '../src/lib/venue-identity';

// Two pins ~120 m apart on the same street, and one ~1.1 km away.
const A = { lat: 48.8566, lng: 2.3522 };
const NEAR = { lat: 48.8575, lng: 2.3527 };
const ACROSS_TOWN = { lat: 48.8666, lng: 2.3522 };
const FAR = { lat: 48.9566, lng: 2.3522 };

describe('normalizeVenueName', () => {
	it('folds case, accents, punctuation, "the" and "&"', () => {
		expect(normalizeVenueName('The Copper Owl')).toBe('copper owl');
		expect(normalizeVenueName('  copper   owl! ')).toBe('copper owl');
		expect(normalizeVenueName('Vinyl & Vine')).toBe(normalizeVenueName('Vinyl and Vine'));
		expect(normalizeVenueName('Café Lumière')).toBe('cafe lumiere');
		expect(normalizeVenueName("Theo's")).toBe('theos');
	});

	it('keeps non-Latin scripts whole, vowel signs included', () => {
		expect(normalizeVenueName('Кофейня Север')).toBe('кофейня север');
		expect(normalizeVenueName('ร้านกาแฟ ดี')).toBe('ร้านกาแฟ ดี');
		expect(normalizeVenueName('कॉफ़ी हाउस')).toBe('कॉफ़ी हाउस'.normalize('NFC'));
	});

	it('never returns empty for a name made only of stop words', () => {
		expect(normalizeVenueName('The')).toBe('the');
	});
});

describe('nameSimilarity', () => {
	it('is 1 for names that normalise the same', () => {
		expect(nameSimilarity('The Low Note', 'low note')).toBe(1);
	});

	it('scores containment high', () => {
		expect(nameSimilarity('Casa Pimiento', 'Casa Pimiento Tapas Bar')).toBeGreaterThanOrEqual(0.9);
	});

	it('scores a typo high and unrelated names low', () => {
		expect(nameSimilarity('Harbour Restaurant', 'Harbour Restuarant')).toBeGreaterThan(0.8);
		expect(nameSimilarity('Copper Owl', 'Blue Lantern')).toBeLessThan(0.3);
	});
});

describe('matchVenue', () => {
	it('treats the same Google place ID as the same place regardless of name', () => {
		const m = matchVenue(
			{ name: 'Anything', provider: 'google', providerPlaceId: 'abc', ...A },
			{ name: 'Else', provider: 'google', providerPlaceId: 'abc', ...FAR },
		);
		expect(m?.level).toBe('same');
	});

	it('calls the same name close by likely', () => {
		expect(matchVenue({ name: 'Copper Owl', ...A }, { name: 'The Copper Owl', ...NEAR })?.level).toBe('likely');
	});

	it('calls the same name across town possible, and far away different', () => {
		expect(matchVenue({ name: 'Copper Owl', ...A }, { name: 'Copper Owl', ...ACROSS_TOWN })?.level).toBe('possible');
		expect(matchVenue({ name: 'Copper Owl', ...A }, { name: 'Copper Owl', ...FAR })).toBeNull();
	});

	it('does not match different names in the same building beyond the same-spot radius', () => {
		expect(matchVenue({ name: 'Copper Owl', ...A }, { name: 'Blue Lantern', ...NEAR })).toBeNull();
	});

	it('checks aliases', () => {
		expect(matchVenue({ name: 'Owl Bar', ...A }, { name: 'The Copper Owl', aliases: ['Owl Bar'], ...NEAR })?.level).toBe('likely');
	});

	it('falls back to name only when a pin is missing', () => {
		expect(matchVenue({ name: 'Copper Owl' }, { name: 'copper owl', ...A })?.level).toBe('possible');
		expect(matchVenue({ name: 'Copper Owl' }, { name: 'Blue Lantern' })).toBeNull();
	});
});

describe('findDuplicates', () => {
	it('orders surest first and skips the excluded id', () => {
		const saved = [
			{ id: '1', name: 'Copper Owl', ...ACROSS_TOWN },
			{ id: '2', name: 'The Copper Owl', ...NEAR },
			{ id: '3', name: 'Copper Owl', provider: 'google', providerPlaceId: 'x', ...FAR },
		];
		const found = findDuplicates({ name: 'Copper Owl', provider: 'google', providerPlaceId: 'x', ...A }, saved);
		expect(found.map((f) => f.venue.id)).toEqual(['3', '2', '1']);
		expect(findDuplicates({ name: 'Copper Owl', ...A }, saved, '2').map((f) => f.venue.id)).toEqual(['1']);
	});
});

describe('venueNameFromTitle', () => {
	it('pulls the place out of "X at Y"', () => {
		expect(venueNameFromTitle('Tapas at Casa Pimiento')).toBe('Casa Pimiento');
		expect(venueNameFromTitle('Jazz at the Low Note')).toBe('Low Note');
		expect(venueNameFromTitle('Drinks @ Bar Brutal!')).toBe('Bar Brutal');
	});

	it('returns null when no place is named', () => {
		expect(venueNameFromTitle('Ramen and a walk')).toBeNull();
		expect(venueNameFromTitle('Coffee that turned into lunch')).toBeNull();
		expect(venueNameFromTitle('Meet at 8')).toBeNull();
	});
});
