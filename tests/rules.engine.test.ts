import { describe, expect, it } from 'vitest';
import { CERTAINTIES, evaluate, RULES, SEVERITIES, type EngineInput } from '../src/lib/rules';
import { date, input, trip } from './fixtures/rules';

/** A busy week with something for every schedule and venue rule. */
function busyWeek(): EngineInput {
	return input({
		dates: [
			date('elena', { start: '2026-11-22 19:00', end: '2026-11-22 21:00', venueId: 'v-owl', personId: 'elena', status: 'done' }),
			date('maya', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', venueId: 'v-owl', personId: 'maya' }),
			date('jordan', { start: '2026-12-05 20:30', end: '2026-12-05 22:30', venueId: 'v-lantern', personId: 'jordan' }),
			date('priya', { start: '2026-12-04 18:00', end: '2026-12-04 20:00', venueId: 'v-owl', personId: 'priya' }),
			date('noor', { start: '2026-12-04 20:15', venueId: 'v-harbour', personId: 'noor' }),
			date('dev', { start: '2026-12-03 18:00', end: '2026-12-03 19:30', venueId: 'v-lownote', personId: 'dev' }),
			date('sam', { start: '2026-12-03 20:00', venueId: 'v-lantern', personId: 'sam' }),
			date('gone', { start: '2026-12-05 19:00', venueId: 'v-owl', personId: 'kofi', status: 'cancelled' }),
		],
		travel: [trip('priya', 'noor', 35)],
	});
}

describe('the engine', () => {
	it('is deterministic: shuffled input gives identical output', () => {
		const a = evaluate(busyWeek());
		const shuffled = busyWeek();
		shuffled.dates.reverse();
		shuffled.venues.reverse();
		shuffled.subjects.reverse();
		expect(evaluate(shuffled)).toEqual(a);
		expect(evaluate(busyWeek())).toEqual(a);
	});

	it('does not change its input', () => {
		const frozen = busyWeek();
		const before = JSON.stringify(frozen);
		evaluate(frozen);
		expect(JSON.stringify(frozen)).toBe(before);
	});

	it('orders findings by severity, then certainty', () => {
		const { findings } = evaluate(busyWeek());
		const ranks = findings.map((f) => SEVERITIES.indexOf(f.severity) * 10 + CERTAINTIES.indexOf(f.certainty));
		expect(ranks).toEqual([...ranks].sort((x, y) => x - y));
		expect(findings[0].type).toBe('schedule.overlap');
	});

	it('returns well-formed findings: catalogued rule, unique id, explanation, subjects, data', () => {
		const { findings } = evaluate(busyWeek());
		expect(new Set(findings.map((f) => f.type))).toEqual(
			new Set(['schedule.overlap', 'schedule.insufficient_travel', 'schedule.travel_unknown', 'venue.repeat']),
		);
		expect(new Set(findings.map((f) => f.id)).size).toBe(findings.length);
		for (const f of findings) {
			expect(f.rule.id).toBe(f.type);
			expect(f.rule.version).toBe(RULES[f.type].version);
			expect(SEVERITIES).toContain(f.severity);
			expect(CERTAINTIES).toContain(f.certainty);
			expect(f.explanation.length).toBeGreaterThan(20);
			expect(f.subjects.dateIds.length + f.subjects.venueIds.length).toBeGreaterThan(0);
			expect(f.data).toBeTruthy();
		}
	});

	it('never mentions cancelled dates', () => {
		const { findings } = evaluate(busyWeek());
		expect(findings.some((f) => f.subjects.dateIds.includes('gone'))).toBe(false);
	});

	it('invents nothing for a calm week', () => {
		const calm = input({
			dates: [
				date('a', { start: '2026-12-02 19:00', end: '2026-12-02 21:00', venueId: 'v-owl', personId: 'a' }),
				date('b', { start: '2026-12-09 19:00', end: '2026-12-09 21:00', venueId: 'v-lantern', personId: 'b' }),
			],
		});
		expect(evaluate(calm)).toEqual({ findings: [], legs: [] });
	});

	it('serialises to plain JSON without loss', () => {
		const result = evaluate(busyWeek());
		expect(JSON.parse(JSON.stringify(result))).toEqual(result);
	});
});
