// Shared domain vocabulary used by both the server and the UI.

export const STAGES = [
	{ id: 'matched', label: 'Matched', rank: 0, tone: 'sky' },
	{ id: 'talking', label: 'Talking', rank: 1, tone: 'violet' },
	{ id: 'dating', label: 'Dating', rank: 2, tone: 'rose' },
	{ id: 'exclusive', label: 'Exclusive', rank: 3, tone: 'emerald' },
	{ id: 'ghosted', label: 'Ghosted', rank: -1, tone: 'zinc' },
	{ id: 'ended', label: 'Ended', rank: -1, tone: 'amber' },
] as const;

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

export const DAY_MS = 86_400_000;
