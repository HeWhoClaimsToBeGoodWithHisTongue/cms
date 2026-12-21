import { type Tone, TONES, stageMeta } from './domain';

/** Background + ink classes for each matchbook stock. Spelled out so Tailwind sees them. */
export const TONE_CLASS: Record<Tone, string> = {
	tomato: 'bg-tomato text-on-tomato',
	teal: 'bg-teal text-on-teal',
	mustard: 'bg-mustard text-on-mustard',
	kraft: 'bg-kraft text-on-kraft',
	ash: 'bg-ash text-on-ash',
	claret: 'bg-claret text-on-claret',
	ink: 'bg-ink text-on-ink',
};

export const TONE_SWATCH: Record<Tone, string> = {
	tomato: 'bg-tomato',
	teal: 'bg-teal',
	mustard: 'bg-mustard',
	kraft: 'bg-kraft',
	ash: 'bg-ash',
	claret: 'bg-claret',
	ink: 'bg-ink',
};

/**
 * The second printing ink on each stock, for display-size type only (every pair is
 * >= 3:1, the large-text minimum). Small text stays in the stock's main ink.
 */
export const SECOND_INK: Record<Tone, string> = {
	tomato: '#f6d27a',
	teal: '#f6d27a',
	mustard: '#4a1a1d',
	kraft: '#4a1a1d',
	ash: '#f6d27a',
	claret: '#e5b33a',
	ink: '#e5b33a',
};

export function stageTone(stage: string): Tone {
	return stageMeta(stage).tone;
}

// The contract's five stocks. Claret and ash belong to the Ended and Ghosted stages only.
const COVER_TONES: Tone[] = ['tomato', 'teal', 'mustard', 'ink', 'kraft'];

/** A stable cover stock for a date, so the same matchbook always prints the same colour. */
export function coverTone(seed: string): Tone {
	let h = 0;
	for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
	return COVER_TONES[h % COVER_TONES.length];
}

export { TONES };
