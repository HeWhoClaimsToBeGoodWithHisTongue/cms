import { describe, expect, it } from 'vitest';
import { parseCountInput, parseRatingInput } from '../src/lib/rating';

describe('reported ratings', () => {
	it('reads stars typed either way, one decimal at most', () => {
		expect(parseRatingInput('4.4')).toBe(4.4);
		expect(parseRatingInput(' 4,5 ')).toBe(4.5);
		expect(parseRatingInput('5')).toBe(5);
		expect(parseRatingInput('')).toBeNull();
		for (const bad of ['4.45', '45', '5.5', 'four', '-1', '4.']) expect(parseRatingInput(bad)).toBeNaN();
	});

	it('reads review counts with or without separators', () => {
		expect(parseCountInput('1,203')).toBe(1203);
		expect(parseCountInput('1 203')).toBe(1203);
		expect(parseCountInput('1.203')).toBe(1203);
		expect(parseCountInput('38')).toBe(38);
		expect(parseCountInput('  ')).toBeNull();
		for (const bad of ['1.2k', '-5', 'lots']) expect(parseCountInput(bad)).toBeNaN();
	});
});
