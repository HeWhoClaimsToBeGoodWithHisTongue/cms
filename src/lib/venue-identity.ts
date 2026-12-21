import { haversineMeters, pinOf, type LatLng } from './geo';

// Deciding when two saved places are the same place. Pure, shared by server and browser.
// It only ever suggests: merging is always the person's call.

const STOP_WORDS = new Set(['the', 'and']);

/**
 * A matching key for a venue name: accents stripped from Latin letters, lowercase, "&" folded into
 * "and", apostrophes dropped, punctuation to spaces, then "the" and "and" removed.
 * "The Copper Owl" and "copper owl!" share a key; so do "Vinyl & Vine" and "Vinyl and Vine".
 */
export function normalizeVenueName(name: string): string {
	const folded = name
		.normalize('NFKD')
		// Accents come off Latin letters only; in other scripts marks are vowel signs and part of the word.
		.replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
		.normalize('NFC')
		.toLowerCase()
		.replace(/&/g, ' and ')
		.replace(/['’`]/g, '')
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
		.trim();
	const tokens = folded.split(' ').filter((t) => t && !STOP_WORDS.has(t));
	return tokens.length ? tokens.join(' ') : folded;
}

function bigrams(s: string): Map<string, number> {
	const compact = s.replace(/\s+/g, '');
	const grams = new Map<string, number>();
	for (let i = 0; i < compact.length - 1; i++) {
		const g = compact.slice(i, i + 2);
		grams.set(g, (grams.get(g) ?? 0) + 1);
	}
	return grams;
}

/** Sørensen–Dice similarity of two keys' character bigrams, 0..1. */
function dice(a: string, b: string): number {
	const A = bigrams(a);
	const B = bigrams(b);
	let sizeA = 0;
	let sizeB = 0;
	let overlap = 0;
	for (const n of A.values()) sizeA += n;
	for (const [g, n] of B) {
		sizeB += n;
		overlap += Math.min(n, A.get(g) ?? 0);
	}
	return sizeA + sizeB === 0 ? 0 : (2 * overlap) / (sizeA + sizeB);
}

/** True when every word of the shorter key appears in the longer one ("casa pimiento" in "casa pimiento tapas"). */
function contained(a: string, b: string): boolean {
	const [short, long] = a.length <= b.length ? [a, b] : [b, a];
	const words = new Set(long.split(' '));
	const needles = short.split(' ');
	return needles.length > 0 && needles.every((w) => words.has(w));
}

/** How alike two venue names are, 0..1, compared on their normalised keys. */
export function nameSimilarity(a: string, b: string): number {
	const ka = normalizeVenueName(a);
	const kb = normalizeVenueName(b);
	if (!ka || !kb) return 0;
	if (ka === kb) return 1;
	return Math.max(dice(ka, kb), contained(ka, kb) ? 0.9 : 0);
}

export type DuplicateLevel = 'same' | 'likely' | 'possible';
const LEVEL_RANK: Record<DuplicateLevel, number> = { same: 0, likely: 1, possible: 2 };

export type VenueLike = {
	id?: string;
	name: string;
	aliases?: string[] | null;
	lat?: number | null;
	lng?: number | null;
	provider?: string | null;
	providerPlaceId?: string | null;
};

export type VenueMatch = {
	level: DuplicateLevel;
	similarity: number;
	/** Metres between the two pins, when both have one. */
	distanceM: number | null;
	reason: string;
};

/** Thresholds, in metres. Chains repeat names across a city, so distance decides. */
export const MATCH_RULES = {
	sameNameLikelyWithin: 250,
	similarNameLikelyWithin: 150,
	sameNamePossibleWithin: 2_000,
	sameSpotWithin: 40,
	similarName: 0.85,
	sameSpotName: 0.6,
	unpinnedSimilarName: 0.9,
} as const;

function metres(d: number) {
	// Non-breaking space: "7 m" never wraps between the number and the unit.
	return d < 1000 ? `${Math.round(d)}\u00a0m` : `${(d / 1000).toFixed(1)}\u00a0km`;
}

/** Whether `candidate` looks like `existing`, and how sure we are. Null means "different place". */
export function matchVenue(candidate: VenueLike, existing: VenueLike): VenueMatch | null {
	if (
		candidate.provider &&
		candidate.providerPlaceId &&
		candidate.provider === existing.provider &&
		candidate.providerPlaceId === existing.providerPlaceId
	) {
		return { level: 'same', similarity: 1, distanceM: 0, reason: 'Same place on Google Maps' };
	}

	const names = [existing.name, ...(existing.aliases ?? [])];
	const similarity = Math.max(...names.map((n) => nameSimilarity(candidate.name, n)));
	const a: LatLng | null = pinOf(candidate);
	const b: LatLng | null = pinOf(existing);
	const R = MATCH_RULES;

	if (a && b) {
		const d = haversineMeters(a, b);
		if (similarity === 1 && d <= R.sameNameLikelyWithin) return { level: 'likely', similarity, distanceM: d, reason: `Same name, ${metres(d)} away` };
		if (similarity >= R.similarName && d <= R.similarNameLikelyWithin)
			return { level: 'likely', similarity, distanceM: d, reason: `Similar name, ${metres(d)} away` };
		if (similarity >= R.sameSpotName && d <= R.sameSpotWithin) return { level: 'possible', similarity, distanceM: d, reason: 'Same spot, similar name' };
		if (similarity === 1 && d <= R.sameNamePossibleWithin)
			return { level: 'possible', similarity, distanceM: d, reason: `Same name, ${metres(d)} away. Another branch?` };
		return null;
	}

	if (similarity === 1) return { level: 'possible', similarity, distanceM: null, reason: 'Same name' };
	if (similarity >= R.unpinnedSimilarName) return { level: 'possible', similarity, distanceM: null, reason: 'Very similar name' };
	return null;
}

/** Every saved venue that might be `candidate`, surest first. */
export function findDuplicates<T extends VenueLike>(candidate: VenueLike, venues: T[], excludeId?: string | null) {
	const out: (VenueMatch & { venue: T })[] = [];
	for (const venue of venues) {
		if (excludeId && venue.id === excludeId) continue;
		const match = matchVenue(candidate, venue);
		if (match) out.push({ ...match, venue });
	}
	return out.sort(
		(x, y) =>
			LEVEL_RANK[x.level] - LEVEL_RANK[y.level] ||
			y.similarity - x.similarity ||
			(x.distanceM ?? Infinity) - (y.distanceM ?? Infinity),
	);
}

/**
 * Pulls a venue name out of a date title: "Tapas at Casa Pimiento" → "Casa Pimiento",
 * "Jazz at the Low Note" → "Low Note". Null when the title names no place.
 */
export function venueNameFromTitle(title: string): string | null {
	const m = title.match(/(?:^|\s)(?:at|@)\s+(?:the\s+)?(.+)$/i);
	if (!m) return null;
	const name = m[1].replace(/[\s.,;:!?]+$/u, '').trim();
	return name.length >= 3 ? name : null;
}
