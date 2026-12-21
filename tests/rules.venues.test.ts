import { describe, expect, it } from 'vitest';
import { classifyVenueScale, evaluate, findingsOf, venueVisitIntervals } from '../src/lib/rules';
import { at, DAY, date, input, LONDON, NOW, PINS, venue, VENUES } from './fixtures/rules';

const ofType = findingsOf;

describe('venue.repeat', () => {
	const elena = date('elena', { start: '2026-11-22 19:00', end: '2026-11-22 21:00', venueId: 'v-owl', personId: 'elena', personName: 'Elena V.', status: 'done' });
	const maya = date('maya', { start: '2026-12-04 19:00', end: '2026-12-04 21:00', venueId: 'v-owl', personId: 'maya', personName: 'Maya R.' });

	it('warns about someone else at a small, intimate place within the recent window', () => {
		const { findings } = evaluate(input({ dates: [elena, maya], subjects: ['maya'] }));
		const [f] = ofType(findings, 'venue.repeat');
		expect(f).toMatchObject({ severity: 'warning', certainty: 'confirmed', subjects: { venueIds: ['v-owl'], dateIds: ['maya', 'elena'] } });
		expect(f.data.previous).toHaveLength(1);
		expect(f.data.upcoming).toHaveLength(0);
		expect(f.data.nearestOtherPerson).toMatchObject({ dateId: 'elena', personName: 'Elena V.', daysApart: 12, calendarDaysApart: 12, samePerson: false });
		expect(f.data.scale).toMatchObject({ scale: 'intimate', certainty: 'confirmed', basis: 'you' });
		expect(f.explanation).toContain('within 30 days at a small, intimate place');
	});

	it('keeps it to info at a busy public place', () => {
		const park = [
			date('theo', { start: '2026-11-29 12:00', venueId: 'v-park', personId: 'theo', status: 'done' }),
			date('ren', { start: '2026-12-06 12:00', venueId: 'v-park', personId: 'ren' }),
		];
		const [f] = ofType(evaluate(input({ dates: park, subjects: ['ren'] })).findings, 'venue.repeat');
		expect(f).toMatchObject({ severity: 'info', data: { scale: { scale: 'public', basis: 'google_type' } } });
	});

	it('keeps it to info when nothing reliable says how intimate the place is', () => {
		const unknown = { ...VENUES.owl, scale: null };
		const [f] = ofType(evaluate(input({ venues: [unknown], dates: [elena, maya], subjects: ['maya'] })).findings, 'venue.repeat');
		expect(f).toMatchObject({ severity: 'info', data: { scale: { scale: 'unknown', certainty: 'uncertain' } } });
	});

	it('warns about someone else the same day, whatever the place', () => {
		const sameDay = [
			date('lunch', { start: '2026-12-06 12:00', end: '2026-12-06 13:30', venueId: 'v-park', personId: 'theo' }),
			date('picnic', { start: '2026-12-06 17:00', venueId: 'v-park', personId: 'ren' }),
		];
		const [f] = ofType(evaluate(input({ dates: sameDay, subjects: ['picnic'] })).findings, 'venue.repeat');
		expect(f).toMatchObject({ severity: 'warning', data: { sameDayOtherPerson: true } });
		expect(f.data.nearestOtherPerson?.calendarDaysApart).toBe(0);
	});

	it('counts calendar days in the date\'s own zone', () => {
		// 23:30 and 00:30 the next night: an hour apart, but one calendar day in London.
		const lateNight = [
			date('a', { start: '2026-12-05 23:30', venueId: 'v-lantern', personId: 'x' }),
			date('b', { start: '2026-12-06 00:30', venueId: 'v-lantern', personId: 'y' }),
		];
		const [f] = ofType(evaluate(input({ dates: lateNight, subjects: ['b'] })).findings, 'venue.repeat');
		expect(f.data.nearestOtherPerson).toMatchObject({ daysApart: 0, calendarDaysApart: 1 });
		expect(f.data.sameDayOtherPerson).toBe(false);
	});

	it('lists earlier visits most recent first and later ones soonest first', () => {
		const dates = [
			date('d1', { start: '2026-10-01 19:00', venueId: 'v-lantern', personId: 'a', status: 'done' }),
			date('d2', { start: '2026-11-15 19:00', venueId: 'v-lantern', personId: 'b', status: 'done' }),
			date('s', { start: '2026-12-04 19:00', venueId: 'v-lantern', personId: 'c' }),
			date('d3', { start: '2026-12-20 19:00', venueId: 'v-lantern', personId: 'd' }),
			date('d4', { start: '2027-01-10 19:00', venueId: 'v-lantern', personId: 'e' }),
			date('x', { start: '2026-12-10 19:00', venueId: 'v-lantern', personId: 'f', status: 'cancelled' }),
		];
		const [f] = ofType(evaluate(input({ dates, subjects: ['s'] })).findings, 'venue.repeat');
		expect(f.data.previous.map((v) => v.dateId)).toEqual(['d2', 'd1']);
		expect(f.data.upcoming.map((v) => v.dateId)).toEqual(['d3', 'd4']);
		expect(f.data.otherPeople).toBe(4);
		expect(f.data.nearestOtherPerson?.dateId).toBe('d3');
	});

	it('reports repeats with the same person as info', () => {
		const dates = [
			date('a', { start: '2026-11-20 19:00', venueId: 'v-owl', personId: 'maya', status: 'done' }),
			date('b', { start: '2026-12-04 19:00', venueId: 'v-owl', personId: 'maya' }),
		];
		const [f] = ofType(evaluate(input({ dates, subjects: ['b'] })).findings, 'venue.repeat');
		expect(f).toMatchObject({ severity: 'info', data: { otherPeople: 0, nearestOtherPerson: null } });
		expect(f.data.previous[0].samePerson).toBe(true);
	});

	it('says nothing about a place with no other dates', () => {
		expect(evaluate(input({ dates: [maya] })).findings).toHaveLength(0);
	});

	it('downgrades repeats on dates that are already over', () => {
		const dates = [
			date('a', { start: '2026-11-10 19:00', end: '2026-11-10 21:00', venueId: 'v-owl', personId: 'x', status: 'done' }),
			date('b', { start: '2026-11-10 22:00', end: '2026-11-10 23:00', venueId: 'v-owl', personId: 'y', status: 'done' }),
		];
		const [f] = ofType(evaluate(input({ dates, subjects: ['b'] })).findings, 'venue.repeat');
		expect(f).toMatchObject({ severity: 'info', data: { historical: true, sameDayOtherPerson: true } });
	});
});

describe('venue.possible_repeat', () => {
	it('finds dates at the same place saved twice, and at the place named only in free text', () => {
		const twin = venue('v-owl-2', { name: 'The Copper Owl', ...PINS.owlNextDoor, provider: 'manual' });
		const dates = [
			date('s', { start: '2026-12-04 19:00', venueId: 'v-owl', personId: 'maya' }),
			date('t', { start: '2026-11-01 19:00', venueId: 'v-owl-2', personId: 'elena', status: 'done' }),
			date('u', { start: '2026-10-01 19:00', title: 'Drinks at Copper Owl', personId: 'kofi', status: 'done' }),
			date('w', { start: '2026-10-05 19:00', location: 'Harbour Room', personId: 'noor', status: 'done' }),
		];
		const [f] = ofType(evaluate(input({ venues: [VENUES.owl, twin], dates, subjects: ['s'] })).findings, 'venue.possible_repeat');
		expect(f).toMatchObject({ severity: 'info', certainty: 'uncertain', subjects: { venueIds: ['v-owl', 'v-owl-2'] } });
		expect(f.data.matches.map((m) => [m.dateId, m.via])).toEqual([
			['u', 'free_text'],
			['t', 'similar_place'],
		]);
		expect(f.data.matches[1].reason).toMatch(/^Same name, \d+ m away$/);
	});

	it('leaves a same-named branch across town alone', () => {
		const branch = venue('v-owl-far', { name: 'Copper Owl', ...PINS.harbour, provider: 'manual' });
		const dates = [
			date('s', { start: '2026-12-04 19:00', venueId: 'v-owl' }),
			date('t', { start: '2026-11-01 19:00', venueId: 'v-owl-far', status: 'done' }),
		];
		expect(ofType(evaluate(input({ venues: [VENUES.owl, branch], dates, subjects: ['s'] })).findings, 'venue.possible_repeat')).toHaveLength(0);
	});
});

describe('classifyVenueScale', () => {
	type Facts = Parameters<typeof classifyVenueScale>[0];
	const place = (over: Partial<Facts> & { types?: string[]; primaryType?: string | null; signalsAt?: number }): Facts => {
		const { types, primaryType, signalsAt, ...rest } = over;
		return {
			scale: null,
			placeSignals: types || primaryType ? { types: types ?? [], primaryType: primaryType ?? null, fetchedAt: signalsAt ?? NOW - DAY } : null,
			publicRating: null,
			publicReviewCount: null,
			ratingReportedAt: null,
			...rest,
		};
	};
	const reported = (reviews: number, rating = 4.4, daysAgo = 2) => ({
		publicReviewCount: reviews,
		publicRating: rating,
		ratingReportedAt: NOW - daysAgo * DAY,
	});

	it('trusts what you said above anything else', () => {
		expect(classifyVenueScale(place({ scale: 'intimate', ...reported(50_000) }), NOW)).toMatchObject({
			scale: 'intimate',
			certainty: 'confirmed',
			basis: 'you',
		});
	});

	it('reads public kinds of place from Google types, whatever the review count', () => {
		expect(classifyVenueScale(place({ primaryType: 'museum', ...reported(20) }), NOW)).toMatchObject({
			scale: 'public',
			certainty: 'estimated',
			basis: 'google_type',
			evidence: { matchedType: 'museum', reviewCount: 20 },
		});
	});

	it('reads popularity from the review count you reported, with or without Google', () => {
		expect(classifyVenueScale(place({ primaryType: 'bar', ...reported(2400) }), NOW)).toMatchObject({ scale: 'public', basis: 'reported_reviews' });
		expect(classifyVenueScale(place({ ...reported(1000) }), NOW)).toMatchObject({ scale: 'public', certainty: 'estimated' });
	});

	it('reads a small room from a food or drink place with few reported reviews', () => {
		expect(classifyVenueScale(place({ primaryType: 'wine_bar', ...reported(40, 4.8) }), NOW)).toMatchObject({
			scale: 'intimate',
			certainty: 'estimated',
			evidence: { reviewCount: 40, rating: 4.8, reportedDaysAgo: 2, matchedType: 'wine_bar' },
		});
		expect(classifyVenueScale(place({ types: ['italian_restaurant'], ...reported(90) }), NOW).scale).toBe('intimate');
	});

	it('only guesses small, uncertainly, when nothing says what kind of place it is', () => {
		expect(classifyVenueScale(place({ ...reported(40) }), NOW)).toMatchObject({ scale: 'intimate', certainty: 'uncertain' });
		expect(classifyVenueScale(place({ primaryType: 'gym', ...reported(20) }), NOW).scale).toBe('unknown');
	});

	it('keeps a reported rating however old it is (it is your note, not cached Google content)', () => {
		expect(classifyVenueScale(place({ ...reported(2000, 4.1, 400) }), NOW)).toMatchObject({
			scale: 'public',
			evidence: { reportedDaysAgo: 400 },
		});
	});

	it('stays unknown in the middle ground, with nothing reported, or with expired Google types', () => {
		expect(classifyVenueScale(place({ primaryType: 'cafe', ...reported(400) }), NOW)).toMatchObject({ scale: 'unknown', certainty: 'uncertain' });
		expect(classifyVenueScale(place({}), NOW)).toMatchObject({ scale: 'unknown', basis: 'none' });
		expect(classifyVenueScale(place({ primaryType: 'bar' }), NOW).scale).toBe('unknown');
		const old = classifyVenueScale(place({ primaryType: 'museum', signalsAt: NOW - 40 * DAY }), NOW);
		expect(old).toMatchObject({ scale: 'unknown', evidence: { signalsAgeDays: 40, primaryType: null } });
	});
});

describe('venueVisitIntervals', () => {
	it('gives the gap since the previous visit', () => {
		const rows = venueVisitIntervals([
			{ dateId: 'b', personId: 'y', startsAt: at('2026-11-15 19:00'), timeZone: LONDON },
			{ dateId: 'a', personId: 'x', startsAt: at('2026-11-01 19:00'), timeZone: LONDON },
			{ dateId: 'c', personId: 'y', startsAt: at('2026-11-16 01:00'), timeZone: LONDON },
		]);
		expect(rows.map((r) => [r.dateId, r.daysSincePrevious, r.calendarDaysSincePrevious, r.samePersonAsPrevious])).toEqual([
			['a', null, null, null],
			['b', 14, 14, false],
			['c', 0.3, 1, true],
		]);
	});
});
