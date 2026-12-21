import { describe, expect, it } from 'vitest';
import { checkData, evaluate, type Finding } from '../src/lib/rules';
import { SCENARIOS } from './fixtures/scenarios';

// Every scenario must produce exactly its expected findings. With RULES_DEMO=1
// (`npm run rules:demo`) each one also prints what the engine found.

const DEMO = Boolean(process.env.RULES_DEMO);
const label = (f: Finding) => `${f.type} ${f.severity}/${f.certainty}`;

function print(name: string, requirement: string, findings: Finding[], data: Finding[] | null, legs: ReturnType<typeof evaluate>['legs']) {
	const lines = [`\n━━ ${name}\n   ${requirement}`];
	if (findings.length === 0) lines.push('   (no findings)');
	for (const f of findings) {
		lines.push(`   ▸ ${f.severity.toUpperCase()} · ${f.certainty} · ${f.type}   [dates: ${f.subjects.dateIds.join(', ') || '—'}; places: ${f.subjects.venueIds.join(', ') || '—'}]`);
		lines.push(`     ${f.explanation}`);
	}
	for (const l of legs) {
		lines.push(
			`   ↳ leg ${l.from.dateId} → ${l.to.dateId}: gap ${l.gapMinutes} min, travel ${l.travel ? `${l.travel.minutes} min (${l.travel.source})` : 'unknown'}, needs ${l.requiredMinutes ?? '?'} min → ${l.status}`,
		);
	}
	if (data) {
		for (const f of data) lines.push(`   ◦ data: ${f.severity} · ${f.certainty} · ${f.type}: ${f.explanation}`);
	}
	console.log(lines.join('\n'));
}

describe('scenarios', () => {
	for (const s of SCENARIOS) {
		it(`${s.name} (${s.requirement})`, () => {
			const { findings, legs } = evaluate(s.input);
			const data = s.data ? checkData(s.input) : null;
			if (DEMO) print(s.name, s.requirement, findings, data, legs);
			expect(findings.map(label)).toEqual(s.expect);
			if (s.data) expect(data!.map(label)).toEqual(s.data);
		});
	}

	it.runIf(DEMO)('prints one complete finding, as the AI layer will receive it', () => {
		const { findings } = evaluate(SCENARIOS[2].input);
		console.log(`\n━━ One finding in full (${SCENARIOS[2].name})\n${JSON.stringify(findings[0], null, 2)}`);
		expect(findings).toHaveLength(1);
	});
});
