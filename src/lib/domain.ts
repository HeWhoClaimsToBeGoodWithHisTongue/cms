// Shared domain vocabulary used by both the server and the UI.

/** Matchbook stocks; each has a paired ink that passes WCAG AA (see global.css). */
export const TONES = ['tomato', 'teal', 'mustard', 'kraft', 'ash', 'claret', 'ink'] as const;
export type Tone = (typeof TONES)[number];

export const STAGES = [
	{ id: 'matched', label: 'Matched', rank: 0, tone: 'kraft', blurb: 'Matched, not much said yet' },
	{ id: 'talking', label: 'Talking', rank: 1, tone: 'teal', blurb: 'Texting, no date yet' },
	{ id: 'dating', label: 'Dating', rank: 2, tone: 'tomato', blurb: 'Been on a date or few' },
	{ id: 'exclusive', label: 'Exclusive', rank: 3, tone: 'mustard', blurb: 'Off the market, together' },
	{ id: 'ghosted', label: 'Ghosted', rank: -1, tone: 'ash', blurb: 'Went quiet' },
	{ id: 'ended', label: 'Ended', rank: -1, tone: 'claret', blurb: 'Called it, kindly' },
] as const satisfies readonly { id: string; label: string; rank: number; tone: Tone; blurb: string }[];

export type Stage = (typeof STAGES)[number]['id'];
export const STAGE_IDS = STAGES.map((s) => s.id) as [Stage, ...Stage[]];
/** Stages on the forward path of the funnel, in order. */
export const FUNNEL_STAGES = STAGES.filter((s) => s.rank >= 0);

export function stageMeta(id: string) {
	return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

/** Who went quiet, for people in Ghosted. Null means nobody has said yet. */
export const GHOSTED_BY = [
	{ id: 'them', label: 'They ghosted', blurb: 'They went quiet on you' },
	{ id: 'me', label: 'You ghosted', blurb: 'You went quiet on them' },
] as const;
export type GhostedBy = (typeof GHOSTED_BY)[number]['id'];
export const GHOSTED_BY_IDS = GHOSTED_BY.map((g) => g.id) as [GhostedBy, ...GhostedBy[]];

export function ghostedByMeta(id: string | null | undefined) {
	return GHOSTED_BY.find((g) => g.id === id) ?? null;
}

/**
 * Who went quiet once a change lands. Only Ghosted keeps an answer; left out of the
 * change (`given` undefined), it stays as it was while the person stays in Ghosted.
 * Shared so the board's optimistic card agrees with the server.
 */
export function ghostedByAfter(
	current: { stage: string; ghostedBy: GhostedBy | null } | null,
	stage: Stage,
	given: GhostedBy | null | undefined,
): GhostedBy | null {
	if (stage !== 'ghosted') return null;
	if (given !== undefined) return given;
	return current?.stage === 'ghosted' ? current.ghostedBy : null;
}

/** A stage as people read it: Ghosted says who went quiet once that's known. */
export function stageLabel(stage: string, ghostedBy?: string | null): string {
	if (stage === 'ghosted') {
		const who = ghostedByMeta(ghostedBy);
		if (who) return who.label;
	}
	return stageMeta(stage).label;
}

/**
 * Every place a person can stand, with Ghosted split in two so a menu or select
 * always records who went quiet. `value` is a string key for selects.
 */
export type StageChoice = { value: string; stage: Stage; ghostedBy: GhostedBy | null; label: string; tone: Tone };
export const STAGE_CHOICES: StageChoice[] = STAGES.flatMap((s): StageChoice[] =>
	s.id === 'ghosted'
		? GHOSTED_BY.map((g) => ({ value: `ghosted:${g.id}`, stage: s.id, ghostedBy: g.id, label: g.label, tone: s.tone }))
		: [{ value: s.id, stage: s.id, ghostedBy: null, label: s.label, tone: s.tone }],
);

/** The select key for a stage. Ghosted without an answer has no choice of its own, so it's an empty string. */
export function stageChoiceValue(stage: string, ghostedBy?: string | null): string {
	if (stage !== 'ghosted') return stageMeta(stage).id;
	return ghostedByMeta(ghostedBy) ? `ghosted:${ghostedBy}` : '';
}

export function parseStageChoice(value: string): { stage: Stage; ghostedBy: GhostedBy | null } {
	const choice = STAGE_CHOICES.find((c) => c.value === value);
	return choice ? { stage: choice.stage, ghostedBy: choice.ghostedBy } : { stage: stageMeta(value).id, ghostedBy: null };
}

export const SOURCES = [
	{ id: 'hinge', label: 'Hinge' },
	{ id: 'bumble', label: 'Bumble' },
	{ id: 'tinder', label: 'Tinder' },
	{ id: 'raya', label: 'Raya' },
	{ id: 'instagram', label: 'Instagram' },
	{ id: 'friends', label: 'Through friends' },
	{ id: 'work', label: 'Work' },
	{ id: 'gym', label: 'Gym' },
	{ id: 'bar', label: 'Out & about' },
	{ id: 'other', label: 'Other' },
] as const;

export type Source = (typeof SOURCES)[number]['id'];
export const SOURCE_IDS = SOURCES.map((s) => s.id) as [Source, ...Source[]];

export function sourceLabel(id: string) {
	return SOURCES.find((s) => s.id === id)?.label ?? 'Other';
}

export const OUTING_STATUSES = [
	{ id: 'planned', label: 'Planned' },
	{ id: 'done', label: 'Happened' },
	{ id: 'cancelled', label: 'Cancelled' },
] as const;

export type OutingStatus = (typeof OUTING_STATUSES)[number]['id'];
export const OUTING_STATUS_IDS = OUTING_STATUSES.map((s) => s.id) as [OutingStatus, ...OutingStatus[]];

export const REMINDER_KINDS = ['outing', 'nudge', 'custom'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** Things that happen to a person over time, kept as their history. */
export const PERSON_EVENT_KINDS = ['created', 'stage', 'contact', 'archived', 'unarchived'] as const;
export type PersonEventKind = (typeof PERSON_EVENT_KINDS)[number];

/** Where a venue's pin came from. Google pins are refreshed (their coordinates may only be cached 30 days). */
export const VENUE_PROVIDERS = ['google', 'device', 'manual'] as const;
export type VenueProvider = (typeof VENUE_PROVIDERS)[number];

/**
 * What a place is like, as you know it. It outranks anything inferred from Google:
 * a busy public place is somewhere nobody notices who you came with; a small,
 * intimate one is somewhere the staff might.
 */
export const VENUE_SCALES = [
	{ id: 'public', label: 'Busy, public place' },
	{ id: 'intimate', label: 'Small and intimate' },
] as const;
export type VenueScale = (typeof VENUE_SCALES)[number]['id'];
export const VENUE_SCALE_IDS = VENUE_SCALES.map((s) => s.id) as [VenueScale, ...VenueScale[]];

/**
 * What Google says about a place, kept only as long as its terms allow cached
 * content (refreshed after 25 days, dropped by 30, like the pin).
 */
export type PlaceSignals = {
	types: string[];
	primaryType: string | null;
	/** Number of Google reviews: the one popularity signal Google exposes. */
	ratingCount: number | null;
	fetchedAt: number;
};

/**
 * How you get about. `kmh` is a rough door-to-door city speed used when Google
 * can't be asked (no key, no pin, or the request failed).
 */
export const TRAVEL_MODES = [
	{ id: 'drive', label: 'Car', google: 'DRIVE', kmh: 24 },
	{ id: 'two_wheeler', label: 'Two-wheeler', google: 'TWO_WHEELER', kmh: 26 },
	{ id: 'transit', label: 'Public transport', google: 'TRANSIT', kmh: 15 },
	{ id: 'walk', label: 'Walking', google: 'WALK', kmh: 4.8 },
] as const;
export type TravelMode = (typeof TRAVEL_MODES)[number]['id'];
export const TRAVEL_MODE_IDS = TRAVEL_MODES.map((m) => m.id) as [TravelMode, ...TravelMode[]];

export function travelModeMeta(id: string) {
	return TRAVEL_MODES.find((m) => m.id === id) ?? TRAVEL_MODES[0];
}

/** How long a date lasts when it has no end time. */
export const DEFAULT_DATE_MINUTES = 120;
/** Slack added on top of travel time before two dates count as too close. */
export const TRAVEL_BUFFER_MINUTES = 15;

export const DAY_MS = 86_400_000;
export const MINUTE_MS = 60_000;
