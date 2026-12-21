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
