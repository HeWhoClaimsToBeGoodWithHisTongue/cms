import { useMutation, useQueryClient } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { ghostedByAfter, STAGE_CHOICES, STAGES, stageMeta, type GhostedBy, type Stage } from '@/lib/domain';
import { ghostedToast } from '@/components/app/WhoWentQuiet';
import { daysSince } from '@/lib/client/format';
import { errorMessage } from '@/lib/client/mutations';
import { keys } from '@/lib/client/query';
import type { Person } from '@/server/db/schema';

export type StageInfo = (typeof STAGES)[number];

/** Card ids per column, in display order. */
export type Columns = Record<Stage, string[]>;

export const FORWARD_STAGES: StageInfo[] = STAGES.filter((s) => s.rank >= 0);
export const EXIT_STAGES: StageInfo[] = STAGES.filter((s) => s.rank < 0);
/** Menu choices: forward stages, then the exits with Ghosted split by who went quiet. */
export const FORWARD_CHOICES = STAGE_CHOICES.filter((c) => stageMeta(c.stage).rank >= 0);
export const EXIT_CHOICES = STAGE_CHOICES.filter((c) => stageMeta(c.stage).rank < 0);

export const isExit = (stage: string) => stageMeta(stage).rank < 0;

/** What an empty column says. About the owner's diary, never about anyone in it. */
export const EMPTY_LINE: Record<Stage, string> = {
	matched: 'No fresh matches. Go say hi to someone.',
	talking: 'Nobody to text back. Enjoy the quiet.',
	dating: 'No dates on the go. Somebody deserves a drink.',
	exclusive: "Nobody's locked it in yet.",
	ghosted: 'Nobody has vanished. Long may it last.',
	ended: 'Nothing has ended. Nice and tidy.',
};

const COLUMN_PREFIX = 'column:';
export const columnId = (stage: Stage) => `${COLUMN_PREFIX}${stage}`;
export const isColumnId = (id: unknown): id is string => typeof id === 'string' && id.startsWith(COLUMN_PREFIX);
export const stageOfColumn = (id: string) => id.slice(COLUMN_PREFIX.length) as Stage;

export function groupPeople(people: Person[]): Columns {
	const columns = Object.fromEntries(STAGES.map((s) => [s.id, [] as string[]])) as Columns;
	const sorted = [...people].sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);
	for (const person of sorted) columns[stageMeta(person.stage).id].push(person.id);
	return columns;
}

/** Which column holds this card (or is this column). */
export function containerOf(id: unknown, columns: Columns): Stage | undefined {
	if (isColumnId(id)) return stageOfColumn(id);
	return STAGES.find((s) => columns[s.id].includes(String(id)))?.id;
}

/**
 * A fractional position that slots `id` between its neighbours in `order`:
 * the midpoint, one less than the first, one more than the last, or 1 in an empty column.
 */
export function positionIn(order: string[], id: string, byId: Map<string, Person>) {
	const i = order.indexOf(id);
	const before = i > 0 ? byId.get(order[i - 1])?.position : undefined;
	const after = i >= 0 && i < order.length - 1 ? byId.get(order[i + 1])?.position : undefined;
	if (before == null && after == null) return 1;
	if (before == null) return after! - 1;
	if (after == null) return before + 1;
	return (before + after) / 2;
}

/** One past the last card in a column. */
export function endOf(order: string[], byId: Map<string, Person>) {
	const last = order.at(-1);
	const top = last ? byId.get(last)?.position : undefined;
	return top == null ? 1 : top + 1;
}

/** Overdue for a nudge. Exits don't get nudged, so they are never overdue. */
export function isOverdue(person: Person, now: number) {
	if (!person.nudgeEveryDays || isExit(person.stage)) return false;
	return (daysSince(person.lastContactedAt ?? person.createdAt, now) ?? 0) >= person.nudgeEveryDays;
}

const MOVED: Record<Stage, (name: string, ghostedBy: GhostedBy | null) => string> = {
	matched: (n) => `${n} is back in Matched.`,
	talking: (n) => `${n} moved to Talking.`,
	dating: (n) => `${n} moved to Dating. Nice.`,
	exclusive: (n) => `${n} is Exclusive. Look at you.`,
	ghosted: (n, by) => (by ? ghostedToast(n, by) : `${n} filed under Ghosted.`),
	ended: (n) => `${n} moved to Ended. Kindly done.`,
};

type MoveVars = {
	/** The person as they were before the move, for rollback. */
	person: Person;
	stage: Stage;
	position: number;
	/** Into or within Ghosted: who went quiet. Left out, it stays as it was (or unsaid). */
	ghostedBy?: GhostedBy | null;
	/** Confirm with a toast (the menu path, where the card leaves the screen). */
	confirm?: boolean;
};

const MOVE_KEY = ['people', 'move'] as const;

function placeCard(
	client: ReturnType<typeof useQueryClient>,
	id: string,
	patch: Pick<Person, 'stage' | 'position' | 'peakRank' | 'ghostedBy'>,
) {
	client.setQueryData<Person[]>(keys.people, (old) => old?.map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

/**
 * Moves a card optimistically: the cache changes first, the server second.
 * A failure puts just that card back where it was and says so.
 */
export function useMovePerson() {
	const client = useQueryClient();
	const { mutate } = useMutation({
		mutationKey: MOVE_KEY,
		mutationFn: ({ person, stage, position, ghostedBy }: MoveVars) =>
			actions.people.move.orThrow({ id: person.id, stage, position, ghostedBy }),
		onSuccess: (moved, { person, stage, confirm }) => {
			if (confirm) toast.success(MOVED[stage](person.name, moved.ghostedBy));
		},
		onError: (error, { person }) => {
			placeCard(client, person.id, {
				stage: person.stage,
				position: person.position,
				peakRank: person.peakRank,
				ghostedBy: person.ghostedBy,
			});
			toast.error(`Couldn't move ${person.name}`, { description: `${errorMessage(error)} They're back where they were.` });
		},
		onSettled: () => {
			// Only the last of several quick moves refetches, so an early response can't undo a later one.
			if (client.isMutating({ mutationKey: MOVE_KEY }) === 1) client.invalidateQueries({ queryKey: keys.people });
			client.invalidateQueries({ queryKey: keys.reminders });
			client.invalidateQueries({ queryKey: keys.stats });
		},
	});

	return useCallback(
		async (
			person: Person,
			stage: Stage,
			position: number,
			options: { confirm?: boolean; ghostedBy?: GhostedBy | null } = {},
		) => {
			const ghostedBy = ghostedByAfter(person, stage, options.ghostedBy);
			if (person.stage === stage && person.position === position && person.ghostedBy === ghostedBy) return;
			// A refetch landing after the optimistic write would put the card back.
			await client.cancelQueries({ queryKey: keys.people });
			placeCard(client, person.id, {
				stage,
				position,
				peakRank: Math.max(person.peakRank, stageMeta(stage).rank),
				ghostedBy,
			});
			mutate({ person, stage, position, ghostedBy: options.ghostedBy, confirm: options.confirm });
		},
		[client, mutate],
	);
}
