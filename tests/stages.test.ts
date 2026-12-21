import { describe, expect, it } from 'vitest';
import { ghostedByAfter, parseStageChoice, STAGE_CHOICES, stageChoiceValue, stageLabel } from '../src/lib/domain';

describe('stageLabel', () => {
	it('says who went quiet in Ghosted', () => {
		expect(stageLabel('ghosted', 'them')).toBe('They ghosted');
		expect(stageLabel('ghosted', 'me')).toBe('You ghosted');
	});

	it('falls back to plain Ghosted when nobody has said', () => {
		expect(stageLabel('ghosted', null)).toBe('Ghosted');
		expect(stageLabel('ghosted')).toBe('Ghosted');
	});

	it('ignores a stray answer outside Ghosted', () => {
		expect(stageLabel('dating', 'them')).toBe('Dating');
	});
});

describe('stage choices', () => {
	it('splits Ghosted in two and keeps every other stage once', () => {
		expect(STAGE_CHOICES.map((c) => c.label)).toEqual([
			'Matched',
			'Talking',
			'Dating',
			'Exclusive',
			'They ghosted',
			'You ghosted',
			'Ended',
		]);
	});

	it('round-trips through select keys', () => {
		for (const c of STAGE_CHOICES) {
			expect(stageChoiceValue(c.stage, c.ghostedBy)).toBe(c.value);
			expect(parseStageChoice(c.value)).toEqual({ stage: c.stage, ghostedBy: c.ghostedBy });
		}
	});

	it('has no key for Ghosted with nothing said', () => {
		expect(stageChoiceValue('ghosted', null)).toBe('');
	});
});

describe('ghostedByAfter', () => {
	const dating = { stage: 'dating', ghostedBy: null };
	const ghostedByThem = { stage: 'ghosted', ghostedBy: 'them' as const };

	it('records the answer on a move into Ghosted', () => {
		expect(ghostedByAfter(dating, 'ghosted', 'me')).toBe('me');
	});

	it('leaves it unsaid when a move into Ghosted gives none (a drag on the board)', () => {
		expect(ghostedByAfter(dating, 'ghosted', undefined)).toBeNull();
	});

	it('keeps the answer when reordering within Ghosted', () => {
		expect(ghostedByAfter(ghostedByThem, 'ghosted', undefined)).toBe('them');
	});

	it('changes it when a new answer is given', () => {
		expect(ghostedByAfter(ghostedByThem, 'ghosted', 'me')).toBe('me');
	});

	it('clears it on leaving Ghosted, whatever was given', () => {
		expect(ghostedByAfter(ghostedByThem, 'talking', undefined)).toBeNull();
		expect(ghostedByAfter(ghostedByThem, 'ended', 'them')).toBeNull();
	});
});
