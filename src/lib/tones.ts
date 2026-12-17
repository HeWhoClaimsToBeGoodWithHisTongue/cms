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

export function stageTone(stage: string): Tone {
	return stageMeta(stage).tone;
}

const COVER_TONES: Tone[] = ['tomato', 'teal', 'mustard', 'ink', 'claret'];

/** A stable cover stock for a date, so the same matchbook always prints the same colour. */
export function coverTone(seed: string): Tone {
	let h = 0;
	for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
	return COVER_TONES[h % COVER_TONES.length];
}

export { TONES };
