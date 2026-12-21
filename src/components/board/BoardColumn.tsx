import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { Ref } from 'react';
import { GHOSTED_BY, type GhostedBy, type Stage, type Tone } from '@/lib/domain';
import { TONE_CLASS, TONE_SWATCH } from '@/lib/tones';
import { cn } from '@/lib/utils';
import type { Person } from '@/server/db/schema';
import { SortableCard } from './BoardCard';
import { columnId, EMPTY_LINE, type StageInfo } from './model';

/**
 * A faint wash of the column's stock while a card is headed its way. The outline pads it out
 * without growing the drop zone's measured box, which keyboard moves rely on. Spelled out for Tailwind.
 */
const TINT: Record<Tone, string> = {
	tomato: 'bg-tomato/10 outline-tomato/10',
	teal: 'bg-teal/10 outline-teal/10',
	mustard: 'bg-mustard/15 outline-mustard/15',
	kraft: 'bg-kraft/20 outline-kraft/20',
	ash: 'bg-ash/10 outline-ash/10',
	claret: 'bg-claret/10 outline-claret/10',
	ink: 'bg-ink/10 outline-ink/10',
};

const DROP_RING: Record<Tone, string> = {
	tomato: 'border-tomato',
	teal: 'border-teal',
	mustard: 'border-mustard',
	kraft: 'border-kraft',
	ash: 'border-ash',
	claret: 'border-claret',
	ink: 'border-ink',
};

/** Phone: one column per swipe with the next peeking in. Desktop: forward columns share the width, exits stay narrow. */
export const COLUMN_WIDTH = {
	forward: 'w-[85vw] max-w-80 md:w-auto md:max-w-none md:min-w-64 md:flex-1',
	exit: 'w-[78vw] max-w-72 md:w-60',
};

export function BoardColumn({
	stage,
	ids,
	byId,
	now,
	exit,
	targeted,
	sectionRef,
	onMove,
}: {
	stage: StageInfo;
	ids: string[];
	byId: Map<string, Person>;
	now: number;
	exit: boolean;
	/** The dragged card currently sits in this column. */
	targeted: boolean;
	sectionRef: Ref<HTMLElement>;
	onMove: (person: Person, stage: Stage, ghostedBy: GhostedBy | null) => void;
}) {
	const { setNodeRef } = useDroppable({ id: columnId(stage.id) });
	const people = ids.map((id) => byId.get(id)).filter((p): p is Person => Boolean(p));
	const titleId = `stage-${stage.id}`;

	return (
		<section
			ref={sectionRef}
			data-stage={stage.id}
			aria-labelledby={titleId}
			className={cn('flex shrink-0 snap-start flex-col gap-2', exit ? COLUMN_WIDTH.exit : COLUMN_WIDTH.forward)}
		>
			{exit ? (
				<ExitHeader stage={stage} count={people.length} titleId={titleId} blurb={stage.id === 'ghosted' ? ghostedSplit(people) : undefined} />
			) : (
				<ForwardHeader stage={stage} count={people.length} titleId={titleId} />
			)}
			<div
				ref={setNodeRef}
				className={cn(
					'flex flex-1 flex-col rounded-md outline-4 outline-transparent transition-[background-color,outline-color] duration-150',
					targeted && TINT[stage.tone],
				)}
			>
				<SortableContext id={stage.id} items={ids} strategy={verticalListSortingStrategy}>
					{people.length > 0 ? (
						<ul className="flex flex-col gap-2">
							{people.map((p) => (
								<SortableCard key={p.id} person={p} now={now} onMove={onMove} />
							))}
						</ul>
					) : (
						<p
							className={cn(
								'border-input text-muted-foreground flex min-h-28 items-center justify-center rounded-md border-2 border-dashed px-5 py-6 text-center text-sm text-pretty transition-colors',
								targeted && DROP_RING[stage.tone],
							)}
						>
							{EMPTY_LINE[stage.id]}
						</p>
					)}
				</SortableContext>
			</div>
		</section>
	);
}

function Count({ count, className }: { count: number; className?: string }) {
	return (
		<span className={cn('shrink-0 leading-none font-bold tabular', className)}>
			{count}
			<span className="sr-only"> {count === 1 ? 'person' : 'people'}</span>
		</span>
	);
}

/** A matchbook cover: the stage's stock, its name in poster type, the striker down the edge. */
function ForwardHeader({ stage, count, titleId }: { stage: StageInfo; count: number; titleId: string }) {
	return (
		<header className={cn('flex min-h-[4.5rem] overflow-hidden rounded-md', TONE_CLASS[stage.tone])}>
			<div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 px-3 py-2.5">
				<div className="flex items-baseline justify-between gap-3">
					<h2 id={titleId} className="font-display text-[1.65rem] leading-none tracking-[0.03em] uppercase">
						{stage.label}
					</h2>
					<Count count={count} className="text-lg" />
				</div>
				<p className="truncate text-[0.8rem] leading-snug font-medium opacity-85">{stage.blurb}</p>
			</div>
			<div className="striker w-3 shrink-0" aria-hidden />
		</header>
	);
}

/** Ghosted's header counts who went quiet: "2 by them · 1 by you". Short, because exit columns are narrow. */
function ghostedSplit(people: Person[]) {
	const parts = GHOSTED_BY.map((g) => ({ g, n: people.filter((p) => p.ghostedBy === g.id).length }))
		.filter(({ n }) => n > 0)
		.map(({ g, n }) => `${n} by ${g.id === 'them' ? 'them' : 'you'}`);
	return parts.length ? parts.join(' · ') : undefined;
}

/** Exits print quieter: no cover, just a swatch of the stock on paper. */
function ExitHeader({ stage, count, titleId, blurb }: { stage: StageInfo; count: number; titleId: string; blurb?: string }) {
	return (
		<header className="bg-card/70 flex min-h-[4.5rem] items-center gap-3 rounded-md border px-3 py-2.5">
			<span className={cn('size-3.5 shrink-0 rounded-[3px]', TONE_SWATCH[stage.tone])} aria-hidden />
			<div className="flex min-w-0 flex-1 flex-col gap-1.5">
				<div className="flex items-baseline justify-between gap-3">
					<h2 id={titleId} className="font-display text-[1.3rem] leading-none tracking-[0.04em] uppercase">
						{stage.label}
					</h2>
					<Count count={count} className="text-muted-foreground text-base" />
				</div>
				<p className="text-muted-foreground truncate text-[0.8rem] leading-snug">{blurb ?? stage.blurb}</p>
			</div>
		</header>
	);
}
