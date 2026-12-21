import { describe, expect, it } from 'vitest';
import { checkData, findingsOf, type Finding } from '../src/lib/rules';
import { DAY, date, input, NOW, PINS, venue, VENUES } from './fixtures/rules';

const types = (findings: Finding[]) => findings.map((f) => `${f.type}:${f.subjects.dateIds.join(',') || f.subjects.venueIds.join(',')}`);

describe('checkData', () => {
	it('flags a date that ends before it starts', () => {
		const bad = { ...date('a', { start: '2026-12-05 19:00' }), endsAt: date('x', { start: '2026-12-05 18:00' }).startsAt };
		const findings = checkData(input({ dates: [bad] }));
		expect(findings[0]).toMatchObject({ type: 'data.invalid_window', severity: 'warning', certainty: 'confirmed' });
	});

	it('lists upcoming planned dates without an end time or a time zone', () => {
		const findings = checkData(
			input({
				venues: [venue('v-nozone', { name: 'Nowhere Bar', timeZone: null })],
				dates: [
					date('a', { start: '2026-12-05 19:00', venueId: 'v-nozone', timeZone: null }),
					date('b', { start: '2026-11-05 19:00', status: 'done' }), // over: not listed
					date('c', { start: '2026-12-06 19:00', end: '2026-12-06 21:00' }), // complete
				],
			}),
		);
		// Nowhere Bar also has no pin, which is its own finding.
		expect(types(findings)).toEqual(['data.missing_end_time:a', 'data.time_zone_assumed:a', 'data.venue_unpinned:a']);
	});

	it('takes the time zone from the place when the date has none', () => {
		const findings = checkData(input({ dates: [date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', venueId: 'v-owl', timeZone: null })] }));
		expect(findings.filter((f) => f.type === 'data.time_zone_assumed')).toHaveLength(0);
	});

	it('finds places named in free text but not linked', () => {
		const findings = checkData(
			input({
				dates: [
					date('a', { start: '2026-11-05 19:00', end: '2026-11-05 21:00', title: 'Tapas at Casa Pimiento', status: 'done' }),
					date('b', { start: '2026-11-06 19:00', end: '2026-11-06 21:00', location: 'Crux Hall', status: 'done' }),
					date('c', { start: '2026-11-07 19:00', end: '2026-11-07 21:00', title: 'Walk', status: 'done' }),
				],
			}),
		);
		const unlinked = findingsOf(findings, 'data.unlinked_place');
		expect(unlinked.map((f) => [f.data.dateId, f.data.text, f.data.suggestedName])).toEqual([
			['a', 'Casa Pimiento', 'Casa Pimiento'],
			['b', 'Crux Hall', 'Crux Hall'],
		]);
	});

	it('finds places with dates but no usable pin, including expired Google pins', () => {
		const stale = { ...VENUES.park, geocodedAt: NOW - 40 * DAY };
		const findings = checkData(
			input({
				venues: [VENUES.lowNote, stale, VENUES.owl],
				dates: [
					date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', venueId: 'v-lownote' }),
					date('b', { start: '2026-11-05 12:00', end: '2026-11-05 14:00', venueId: 'v-park', status: 'done' }),
					date('c', { start: '2026-12-07 19:00', end: '2026-12-07 21:00', venueId: 'v-owl' }),
				],
			}),
		);
		const unpinned = findingsOf(findings, 'data.venue_unpinned');
		// Findings come soonest-date first: the park's November date before Low Note's December one.
		expect(unpinned.map((f) => [f.data.venue.venueId, f.data.reason, f.data.dates, f.data.upcoming])).toEqual([
			['v-park', 'expired_google_pin', 1, 0],
			['v-lownote', 'no_pin', 1, 1],
		]);
	});

	it('finds places saved twice', () => {
		const twin = venue('v-owl-2', { name: 'The Copper Owl', ...PINS.owlNextDoor, provider: 'manual' });
		const g1 = venue('v-g1', { name: 'Lantern', provider: 'google', providerPlaceId: 'g-same', ...PINS.lantern, geocodedAt: NOW });
		const g2 = venue('v-g2', { name: 'Blue Lantern Bar', provider: 'google', providerPlaceId: 'g-same', ...PINS.lantern, geocodedAt: NOW });
		const findings = checkData(input({ venues: [VENUES.owl, twin, g1, g2], dates: [] }));
		const dups = findingsOf(findings, 'data.venue_duplicate');
		expect(dups.map((f) => [f.subjects.venueIds.join('+'), f.data.level, f.certainty])).toEqual([
			['v-g1+v-g2', 'same', 'estimated'],
			['v-owl+v-owl-2', 'likely', 'uncertain'],
		]);
	});

	it('asks for a rating report where repeats can happen but the place is unknown', () => {
		const owlUnknown = { ...VENUES.owl, scale: null };
		const owlReported = { ...VENUES.owl, scale: null, publicReviewCount: 3200, publicRating: 4.5, ratingReportedAt: NOW - DAY };
		const dates = [
			date('a', { start: '2026-11-05 19:00', end: '2026-11-05 21:00', venueId: 'v-owl', status: 'done' }),
			date('b', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', venueId: 'v-owl' }),
			date('c', { start: '2026-12-06 19:00', end: '2026-12-06 21:00', venueId: 'v-lantern' }), // one date: no repeat possible
		];
		const unknown = findingsOf(checkData(input({ venues: [owlUnknown, VENUES.lantern], dates })), 'data.venue_scale_unknown');
		expect(unknown.map((f) => [f.data.venue.venueId, f.data.dates])).toEqual([['v-owl', 2]]);
		expect(unknown[0].explanation).toContain('Report its public rating and review count');

		expect(findingsOf(checkData(input({ venues: [owlReported, VENUES.lantern], dates })), 'data.venue_scale_unknown')).toHaveLength(0);
	});

	it('returns nothing for clean records', () => {
		const findings = checkData(
			input({ dates: [date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', venueId: 'v-owl' })], venues: [VENUES.owl] }),
		);
		expect(findings).toEqual([]);
	});
});
