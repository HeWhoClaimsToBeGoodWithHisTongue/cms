import { describe, expect, it } from 'vitest';
import { evaluate, findingsOf, planTravel } from '../src/lib/rules';
import { estimateTravel, haversineMeters } from '../src/lib/geo';
import { at, DAY, date, input, NOW, PINS, trip, VENUES } from './fixtures/rules';

const ofType = findingsOf;

describe('schedule.overlap', () => {
	it('flags a confirmed double booking as critical', () => {
		const { findings } = evaluate(
			input({
				dates: [
					date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', personName: 'Maya R.', title: 'Supper' }),
					date('b', { start: '2026-12-05 20:30', end: '2026-12-05 22:30', personName: 'Jordan K.', title: 'Gig' }),
				],
			}),
		);
		const [f] = ofType(findings, 'schedule.overlap');
		expect(f).toMatchObject({ severity: 'critical', certainty: 'confirmed', subjects: { dateIds: ['a', 'b'] } });
		expect(f.data).toMatchObject({ overlapMinutes: 30, samePerson: false, historical: false });
		expect(f.data.a.localStart).toBe('2026-12-05 19:00');
		expect(f.explanation).toContain('30 minutes overlap');
	});

	it('does not count back-to-back dates as a clash (half-open windows)', () => {
		const { findings } = evaluate(
			input({
				dates: [
					date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00' }),
					date('b', { start: '2026-12-05 21:00', end: '2026-12-05 23:00', venueId: null }),
				],
			}),
		);
		expect(ofType(findings, 'schedule.overlap')).toHaveLength(0);
	});

	it('grades an overlap that relies on the usual length as an estimated warning', () => {
		const { findings } = evaluate(
			input({
				dates: [date('a', { start: '2026-12-05 19:00' }), date('b', { start: '2026-12-05 20:30', end: '2026-12-05 22:00' })],
			}),
		);
		const [f] = ofType(findings, 'schedule.overlap');
		expect(f).toMatchObject({ severity: 'warning', certainty: 'estimated' });
		expect(f.data.a.endSource).toBe('assumed');
		expect(f.explanation).toContain('usual 120 minutes is assumed');
	});

	it('confirms an overlap when a date with an end time runs over the start of one without', () => {
		const { findings } = evaluate(
			input({ dates: [date('a', { start: '2026-12-05 18:00', end: '2026-12-05 20:00' }), date('b', { start: '2026-12-05 19:00' })] }),
		);
		expect(ofType(findings, 'schedule.overlap')[0]).toMatchObject({ severity: 'critical', certainty: 'confirmed' });
	});

	it('confirms identical start times even with no end times', () => {
		const { findings } = evaluate(input({ dates: [date('a', { start: '2026-12-05 19:00' }), date('b', { start: '2026-12-05 19:00' })] }));
		expect(ofType(findings, 'schedule.overlap')[0].certainty).toBe('confirmed');
	});

	it('treats two overlapping dates with the same person as a likely duplicate entry, not a double booking', () => {
		const { findings } = evaluate(
			input({
				dates: [
					date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', personId: 'maya' }),
					date('b', { start: '2026-12-05 19:30', end: '2026-12-05 21:00', personId: 'maya' }),
				],
			}),
		);
		const [f] = ofType(findings, 'schedule.overlap');
		expect(f).toMatchObject({ severity: 'warning', certainty: 'confirmed' });
		expect(f.data.samePerson).toBe(true);
	});

	it('ignores cancelled dates', () => {
		const { findings } = evaluate(
			input({
				dates: [
					date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00' }),
					date('b', { start: '2026-12-05 20:00', end: '2026-12-05 22:00', status: 'cancelled' }),
				],
			}),
		);
		expect(findings).toHaveLength(0);
	});

	it('records past overlaps as info', () => {
		const { findings } = evaluate(
			input({
				dates: [
					date('a', { start: '2026-11-20 19:00', end: '2026-11-20 21:00', status: 'done' }),
					date('b', { start: '2026-11-20 20:00', end: '2026-11-20 22:00', status: 'done' }),
				],
			}),
		);
		expect(ofType(findings, 'schedule.overlap')[0]).toMatchObject({ severity: 'info', data: { historical: true } });
	});

	it('only reports overlaps involving the subject dates', () => {
		const dates = [
			date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00' }),
			date('b', { start: '2026-12-05 20:00', end: '2026-12-05 22:00' }),
			date('c', { start: '2026-12-09 19:00', end: '2026-12-09 21:00' }),
		];
		expect(ofType(evaluate(input({ dates, subjects: ['c'] })).findings, 'schedule.overlap')).toHaveLength(0);
		expect(ofType(evaluate(input({ dates, subjects: ['a'] })).findings, 'schedule.overlap')).toHaveLength(1);
	});

	it('compares instants, so time zones never fake or hide a clash', () => {
		// 19:00 in London and 20:00 in Paris are the same moment.
		const clash = evaluate(
			input({
				dates: [
					date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00' }),
					date('b', { start: '2026-12-05 20:00', end: '2026-12-05 22:00', tz: 'Europe/Paris' }),
				],
			}),
		);
		const [f] = ofType(clash.findings, 'schedule.overlap');
		expect(f.data.overlapMinutes).toBe(120);
		expect(f.data.b.localStart).toBe('2026-12-05 20:00');
		expect(f.data.b.timeZone).toBe('Europe/Paris');

		// 19:00 in London and 19:00 in New York are five hours apart.
		const apart = evaluate(
			input({
				dates: [
					date('a', { start: '2026-12-05 19:00', end: '2026-12-05 21:00' }),
					date('b', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', tz: 'America/New_York' }),
				],
			}),
		);
		expect(ofType(apart.findings, 'schedule.overlap')).toHaveLength(0);
	});
});

describe('travel between consecutive dates', () => {
	const friday = [
		date('a', { start: '2026-12-04 18:00', end: '2026-12-04 20:00', venueId: 'v-owl', personName: 'Priya S.' }),
		date('b', { start: '2026-12-04 20:15', end: '2026-12-04 22:00', venueId: 'v-harbour', personName: 'Noor A.' }),
	];

	it('warns when the gap is shorter than a measured trip', () => {
		const { findings, legs } = evaluate(input({ dates: friday, travel: [trip('a', 'b', 35, 16_000)] }));
		const [f] = ofType(findings, 'schedule.insufficient_travel');
		expect(f).toMatchObject({ severity: 'warning', certainty: 'estimated', subjects: { dateIds: ['a', 'b'] } });
		expect(f.data).toMatchObject({ gapMinutes: 15, shortfallMinutes: 20, requiredMinutes: 50, travel: { minutes: 35, source: 'google' } });
		expect(legs).toHaveLength(1);
		expect(legs[0].status).toBe('insufficient');
	});

	it('notes a gap that covers the trip but not the preparation time', () => {
		const { findings } = evaluate(input({ dates: friday, travel: [trip('a', 'b', 10)] }));
		const [f] = ofType(findings, 'schedule.tight_transition');
		expect(f).toMatchObject({ severity: 'info', certainty: 'estimated', data: { shortfallMinutes: 10, requiredMinutes: 25 } });
		expect(ofType(findings, 'schedule.insufficient_travel')).toHaveLength(0);
	});

	it('says nothing when there is enough time, but still returns the leg', () => {
		const roomy = [friday[0], { ...friday[1], startsAt: at('2026-12-04 20:30') }];
		const { findings, legs } = evaluate(input({ dates: roomy, travel: [trip('a', 'b', 10)] }));
		expect(findings.filter((f) => f.type.startsWith('schedule.'))).toHaveLength(0);
		expect(legs[0]).toMatchObject({ status: 'ok', gapMinutes: 30, requiredMinutes: 25 });
	});

	it('falls back to a straight-line estimate, and marks it uncertain', () => {
		const { findings, legs } = evaluate(input({ dates: friday }));
		const straight = haversineMeters(PINS.owl, PINS.harbour);
		expect(legs[0].travel).toMatchObject({ source: 'estimate', minutes: estimateTravel(straight, 'drive').minutes });
		expect(legs[0].straightLineMeters).toBe(Math.round(straight));
		expect(ofType(findings, 'schedule.insufficient_travel')[0].certainty).toBe('uncertain');
	});

	it('needs no trip between two dates at the same place, only preparation time', () => {
		const { findings } = evaluate(
			input({
				dates: [
					date('a', { start: '2026-12-04 18:00', end: '2026-12-04 20:00', venueId: 'v-lantern' }),
					date('b', { start: '2026-12-04 20:10', end: '2026-12-04 22:00', venueId: 'v-lantern' }),
				],
			}),
		);
		const [f] = ofType(findings, 'schedule.tight_transition');
		expect(f).toMatchObject({ certainty: 'confirmed', data: { sameVenue: true, travel: { minutes: 0, source: 'same_place' }, shortfallMinutes: 5 } });
	});

	it('is only as sure as the first date\'s end time', () => {
		const { findings } = evaluate(
			input({
				dates: [date('a', { start: '2026-12-04 18:00', venueId: 'v-lantern' }), date('b', { start: '2026-12-04 20:05', venueId: 'v-lantern' })],
			}),
		);
		expect(ofType(findings, 'schedule.tight_transition')[0].certainty).toBe('estimated');
	});

	it('flags close dates it cannot measure, and leaves distant ones alone', () => {
		const close = evaluate(
			input({
				dates: [
					date('a', { start: '2026-12-03 18:00', end: '2026-12-03 19:30', venueId: 'v-lownote' }),
					date('b', { start: '2026-12-03 20:00', venueId: 'v-lantern' }),
				],
			}),
		);
		const [f] = ofType(close.findings, 'schedule.travel_unknown');
		expect(f).toMatchObject({ severity: 'info', certainty: 'uncertain', data: { gapMinutes: 30, missing: ['from_pin'] } });

		const far = evaluate(
			input({
				dates: [
					date('a', { start: '2026-12-03 16:00', end: '2026-12-03 17:30', venueId: 'v-lownote' }),
					date('b', { start: '2026-12-03 20:00', venueId: 'v-lantern' }),
				],
			}),
		);
		expect(far.findings).toHaveLength(0);
		expect(far.legs[0].status).toBe('ok');
	});

	it('distinguishes a date with no place from a place with no pin', () => {
		const { findings } = evaluate(
			input({ dates: [date('a', { start: '2026-12-03 18:00', end: '2026-12-03 19:30' }), date('b', { start: '2026-12-03 20:00', location: 'Somewhere new' })] }),
		);
		expect(ofType(findings, 'schedule.travel_unknown')[0].data.missing).toEqual(['from_place', 'to_pin']);
	});

	it('ignores Google pins older than the 30-day cache limit', () => {
		const stale = { ...VENUES.park, geocodedAt: NOW - 40 * DAY };
		const { findings } = evaluate(
			input({
				venues: [VENUES.owl, stale],
				dates: [
					date('a', { start: '2026-12-06 12:00', end: '2026-12-06 13:00', venueId: 'v-park' }),
					date('b', { start: '2026-12-06 13:20', venueId: 'v-owl' }),
				],
			}),
		);
		expect(ofType(findings, 'schedule.travel_unknown')[0].data.missing).toEqual(['from_pin']);
	});

	it('skips legs that are already over and dates beyond the neighbour window', () => {
		const past = evaluate(
			input({
				dates: [
					date('a', { start: '2026-11-20 18:00', end: '2026-11-20 20:00', venueId: 'v-owl', status: 'done' }),
					date('b', { start: '2026-11-20 20:05', venueId: 'v-harbour', status: 'done' }),
				],
			}),
		);
		expect(past.findings).toHaveLength(0);
		expect(past.legs[0].status).toBe('past');

		const apart = evaluate(
			input({ dates: [date('a', { start: '2026-12-04 09:00', end: '2026-12-04 10:00' }), date('b', { start: '2026-12-04 19:00' })] }),
		);
		expect(apart.legs).toHaveLength(0);
	});
});

describe('planTravel', () => {
	it('asks to measure only upcoming trips between two different pinned places', () => {
		const requests = planTravel(
			input({
				dates: [
					date('a', { start: '2026-12-04 18:00', end: '2026-12-04 20:00', venueId: 'v-owl' }),
					date('b', { start: '2026-12-04 20:30', end: '2026-12-04 21:30', venueId: 'v-harbour' }),
					date('c', { start: '2026-12-04 21:45', venueId: 'v-harbour' }), // same place as b: no trip
					date('d', { start: '2026-11-20 18:00', end: '2026-11-20 19:00', venueId: 'v-owl', status: 'done' }),
					date('e', { start: '2026-11-20 19:30', venueId: 'v-lantern', status: 'done' }), // over: not worth a call
				],
			}),
		);
		expect(requests).toEqual([{ fromDateId: 'a', toDateId: 'b', from: PINS.owl, to: PINS.harbour, departAt: at('2026-12-04 20:00') }]);
	});
});
