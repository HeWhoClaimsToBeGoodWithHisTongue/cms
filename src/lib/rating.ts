// Public ratings as you report them: what Google Maps (or anywhere you trust) shows for a place.

/** A star rating typed by hand: "4.5" or "4,5" → 4.5; blank → null; anything else → NaN. */
export function parseRatingInput(text: string): number | null {
	const t = text.trim().replace(',', '.');
	if (t === '') return null;
	return /^\d(\.\d)?$/.test(t) && Number(t) <= 5 ? Number(t) : Number.NaN;
}

/** A count typed by hand, with or without separators: "1,203" or "1 203" → 1203; blank → null; else NaN. */
export function parseCountInput(text: string): number | null {
	const t = text.trim().replace(/[\s,.'’_]/g, '');
	if (t === '') return null;
	return /^\d{1,8}$/.test(t) ? Number(t) : Number.NaN;
}

/** A whole number with the reader's separators: 1203 → "1,203". */
export function countLabel(n: number) {
	return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(n);
}
