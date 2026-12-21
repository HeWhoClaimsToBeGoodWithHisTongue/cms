import {
	closestCenter,
	defaultDropAnimationSideEffects,
	DndContext,
	DragOverlay,
	getFirstCollision,
	KeyboardSensor,
	MeasuringStrategy,
	PointerSensor,
	pointerWithin,
	rectIntersection,
	TouchSensor,
	useSensor,
	useSensors,
	type Announcements,
	type CollisionDetection,
	type DragEndEvent,
	type DragOverEvent,
	type DragStartEvent,
	type DropAnimation,
	type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useQuery } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuickActions } from '@/components/app/QuickActions';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { STAGES, stageMeta, type GhostedBy, type Stage } from '@/lib/domain';
import { peopleQuery } from '@/lib/client/query';
import { TONE_CLASS, TONE_SWATCH } from '@/lib/tones';
import { cn } from '@/lib/utils';
import type { Person } from '@/server/db/schema';
import { CardOverlay } from './BoardCard';
import { BoardColumn, COLUMN_WIDTH } from './BoardColumn';
import {
	containerOf,
	endOf,
	EXIT_STAGES,
	FORWARD_STAGES,
	groupPeople,
	isColumnId,
	positionIn,
	stageOfColumn,
	useMovePerson,
	type Columns,
	type StageInfo,
} from './model';

/** PointerSensor for mouse and pen only; touch goes through the long-press TouchSensor so the page still scrolls. */
class MousePenSensor extends PointerSensor {
	static activators: typeof PointerSensor.activators = [
		{
			eventName: 'onPointerDown',
			handler: ({ nativeEvent: event }, { onActivation }) => {
				if (!event.isPrimary || event.button !== 0 || event.pointerType === 'touch') return false;
				onActivation?.({ event });
				return true;
			},
		},
	];
}

type Drag = {
	activeId: UniqueIdentifier | null;
	items: Columns;
	/** Dropped and waiting for the cache to catch up, so the old order never flashes. */
	settling: boolean;
};

/** Gutter bleed: the board scrolls edge to edge on phones and lines up with the page title. */
const BLEED = '-mx-4 px-4 scroll-px-4 sm:-mx-6 sm:px-6 sm:scroll-px-6 md:-mx-8 md:px-8 md:scroll-px-8';

export function Board({ showExits }: { showExits: boolean }) {
	const people = useQuery(peopleQuery());

	if (people.isPending) return <BoardSkeleton />;
	if (people.isError && !people.data) {
		return (
			<div className="bg-card flex flex-col items-start gap-3 rounded-md border p-5">
				<p className="font-semibold">The board didn't load.</p>
				<p className="text-muted-foreground text-sm">Check your connection, then give it another go.</p>
				<Button variant="outline" onClick={() => people.refetch()}>
					Try again
				</Button>
			</div>
		);
	}
	if (!people.data?.length) return <EmptyBoard />;
	return <Pipeline people={people.data} showExits={showExits} />;
}

function Pipeline({ people, showExits }: { people: Person[]; showExits: boolean }) {
	const move = useMovePerson();
	const now = Date.now();
	const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
	const grouped = useMemo(() => groupPeople(people), [people]);

	const [drag, setDrag] = useState<Drag | null>(null);
	const columns = drag?.items ?? grouped;
	const itemsRef = useRef(columns);
	itemsRef.current = columns;

	// Once the optimistic write reaches the cache, hand ordering back to it.
	useLayoutEffect(() => {
		setDrag((d) => (d?.settling ? null : d));
	}, [people]);

	const stages = showExits ? [...FORWARD_STAGES, ...EXIT_STAGES] : FORWARD_STAGES;
	const activeId = drag?.activeId ?? null;
	const activePerson = activeId != null ? byId.get(String(activeId)) : undefined;
	const targetStage = activeId != null ? containerOf(activeId, columns) : undefined;

	// ---- Board scrolling: which columns are in view, whether there's more to the side.
	const boardRef = useRef<HTMLDivElement>(null);
	const sections = useRef(new Map<Stage, HTMLElement>());
	const [inView, setInView] = useState<Set<Stage>>(new Set());
	const [overflow, setOverflow] = useState({ scrolls: false, left: false, right: false });

	const measure = useCallback(() => {
		const el = boardRef.current;
		if (!el) return;
		const max = el.scrollWidth - el.clientWidth;
		const next = { scrolls: max > 1, left: el.scrollLeft > 1, right: el.scrollLeft < max - 1 };
		setOverflow((o) => (o.scrolls === next.scrolls && o.left === next.left && o.right === next.right ? o : next));
	}, []);

	useLayoutEffect(() => {
		const el = boardRef.current;
		if (!el) return;
		measure();
		const resize = new ResizeObserver(measure);
		resize.observe(el);
		const seen = new IntersectionObserver(
			(entries) =>
				setInView((prev) => {
					const next = new Set(prev);
					for (const e of entries) {
						const stage = (e.target as HTMLElement).dataset.stage as Stage;
						if (e.intersectionRatio >= 0.6) next.add(stage);
						else next.delete(stage);
					}
					return next;
				}),
			{ root: el, threshold: [0, 0.6, 1] },
		);
		for (const section of sections.current.values()) seen.observe(section);
		return () => {
			resize.disconnect();
			seen.disconnect();
		};
	}, [measure, showExits]);

	const sectionRefs = useMemo(
		() =>
			Object.fromEntries(
				STAGES.map((s) => [
					s.id,
					(node: HTMLElement | null) => {
						if (node) sections.current.set(s.id, node);
						else sections.current.delete(s.id);
					},
				]),
			) as Record<Stage, (node: HTMLElement | null) => void>,
		[],
	);

	const jumpTo = (stage: Stage) => {
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		sections.current.get(stage)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', inline: 'start', block: 'nearest' });
	};

	// ---- Drag and drop
	const sensors = useSensors(
		useSensor(MousePenSensor, { activationConstraint: { distance: 6 } }),
		useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
		useSensor(KeyboardSensor, {
			coordinateGetter: sortableKeyboardCoordinates,
			// Enter still opens the person; Space picks the card up.
			keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
		}),
	);

	const lastOverId = useRef<UniqueIdentifier | null>(null);
	const movedColumn = useRef(false);
	useEffect(() => {
		const frame = requestAnimationFrame(() => {
			movedColumn.current = false;
		});
		return () => cancelAnimationFrame(frame);
	}, [columns]);

	/**
	 * Prefer the card under the pointer; over a column's empty space, the nearest card in it;
	 * over an empty column, the column itself.
	 */
	const collisionDetection: CollisionDetection = useCallback(
		(args) => {
			const pointer = pointerWithin(args);
			const hits = pointer.length > 0 ? pointer : rectIntersection(args);
			let overId = getFirstCollision(hits, 'id');
			if (overId != null) {
				if (isColumnId(overId)) {
					const ids = itemsRef.current[stageOfColumn(overId)];
					if (ids.length > 0) {
						overId =
							closestCenter({
								...args,
								droppableContainers: args.droppableContainers.filter((c) => ids.includes(String(c.id))),
							})[0]?.id ?? overId;
					}
				}
				lastOverId.current = overId;
				return [{ id: overId }];
			}
			if (movedColumn.current) lastOverId.current = activeId;
			return lastOverId.current != null ? [{ id: lastOverId.current }] : [];
		},
		[activeId],
	);

	// Pointer drags end with a click on whatever is underneath; don't let that open a profile.
	const swallowClicksUntil = useRef(0);
	useEffect(() => {
		const swallow = (e: MouseEvent) => {
			if (Date.now() < swallowClicksUntil.current) {
				e.preventDefault();
				e.stopPropagation();
			}
		};
		window.addEventListener('click', swallow, true);
		return () => window.removeEventListener('click', swallow, true);
	}, []);

	const onDragStart = ({ active }: DragStartEvent) => {
		lastOverId.current = null;
		swallowClicksUntil.current = Number.POSITIVE_INFINITY;
		setDrag({ activeId: active.id, items: grouped, settling: false });
		itemsRef.current = grouped;
	};

	const onDragOver = ({ active, over }: DragOverEvent) => {
		const items = itemsRef.current;
		if (!over) return;
		const from = containerOf(active.id, items);
		const to = containerOf(over.id, items);
		if (!from || !to || from === to) return;

		const target = items[to];
		let index = target.length;
		if (!isColumnId(over.id)) {
			const overIndex = target.indexOf(String(over.id));
			const translated = active.rect.current.translated;
			const below = translated ? translated.top > over.rect.top + over.rect.height / 2 : false;
			if (overIndex >= 0) index = overIndex + (below ? 1 : 0);
		}
		const id = String(active.id);
		const next: Columns = {
			...items,
			[from]: items[from].filter((x) => x !== id),
			[to]: [...target.slice(0, index), id, ...target.slice(index)],
		};
		movedColumn.current = true;
		itemsRef.current = next;
		setDrag((d) => d && { ...d, items: next });
	};

	const finish = () => {
		swallowClicksUntil.current = Date.now() + 120;
	};

	const onDragEnd = ({ active, over }: DragEndEvent) => {
		finish();
		const items = itemsRef.current;
		const id = String(active.id);
		const person = byId.get(id);
		const stage = containerOf(id, items);
		if (!over || !person || !stage) return setDrag(null);

		let order = items[stage];
		if (!isColumnId(over.id) && containerOf(over.id, items) === stage) {
			const from = order.indexOf(id);
			const to = order.indexOf(String(over.id));
			if (from !== to) order = arrayMove(order, from, to);
		}

		const originalStage = stageMeta(person.stage).id;
		if (stage === originalStage && order.indexOf(id) === grouped[stage].indexOf(id)) return setDrag(null);

		const final = { ...items, [stage]: order };
		itemsRef.current = final;
		setDrag({ activeId: null, items: final, settling: true });
		void move(person, stage, positionIn(order, id, byId));
		// Belt and braces: never leave the board pinned to a stale order.
		setTimeout(() => setDrag((d) => (d?.settling ? null : d)), 1500);
	};

	const onDragCancel = () => {
		finish();
		setDrag(null);
	};

	const moveFromMenu = useCallback(
		(person: Person, stage: Stage, ghostedBy: GhostedBy | null) => {
			// Changing who went quiet keeps the card where it is; a new column puts it at the end.
			const position = stageMeta(person.stage).id === stage ? person.position : endOf(grouped[stage], byId);
			void move(person, stage, position, { confirm: true, ghostedBy });
		},
		[grouped, byId, move],
	);

	// ---- Screen reader narration, in names and stages rather than ids.
	const nameOf = (id: UniqueIdentifier) => byId.get(String(id))?.name ?? 'Card';
	/** Column and place, counting the slot a card is hovering over within its own column. */
	const whereIs = (id: UniqueIdentifier, overId?: UniqueIdentifier) => {
		const items = itemsRef.current;
		const stage = containerOf(id, items);
		if (!stage) return '';
		const order = items[stage];
		let index = order.indexOf(String(id));
		if (overId != null && !isColumnId(overId) && containerOf(overId, items) === stage) index = order.indexOf(String(overId));
		return `${stageMeta(stage).label}, ${index + 1} of ${order.length}`;
	};
	const announcements: Announcements = {
		onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}. In ${whereIs(active.id)}.`,
		onDragOver: ({ active, over }) =>
			over ? `${nameOf(active.id)}: ${whereIs(active.id, over.id)}.` : `${nameOf(active.id)} is off the board.`,
		onDragEnd: ({ active, over }) =>
			over ? `Dropped ${nameOf(active.id)} in ${whereIs(active.id)}.` : `${nameOf(active.id)} stays put.`,
		onDragCancel: ({ active }) => `Move cancelled. ${nameOf(active.id)} is back where they were.`,
	};

	const dropAnimation: DropAnimation = {
		duration: 180,
		easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
		sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0' } } }),
	};

	return (
		<div className="flex flex-col gap-4">
			{overflow.scrolls && (
				<StageJump
					stages={stages}
					columns={columns}
					inView={inView}
					onJump={jumpTo}
				/>
			)}

			<DndContext
				sensors={sensors}
				collisionDetection={collisionDetection}
				measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
				onDragStart={onDragStart}
				onDragOver={onDragOver}
				onDragEnd={onDragEnd}
				onDragCancel={onDragCancel}
				accessibility={{
					announcements,
					screenReaderInstructions: {
						draggable:
							'Press Space to pick this person up, the arrow keys to move them between places and columns, then Space to drop or Escape to cancel. The Move menu beside each card does the same in one step.',
					},
				}}
			>
				<div
					ref={boardRef}
					role="region"
					aria-label="Pipeline"
					onScroll={measure}
					className={cn(
						'relative flex gap-3 overflow-x-auto pt-1 pb-6',
						BLEED,
						drag?.activeId != null ? 'snap-none' : 'snap-x snap-mandatory md:snap-none',
						overflow.right && !overflow.left && 'md:[mask-image:linear-gradient(to_right,#000_calc(100%_-_4rem),transparent)]',
						overflow.left && !overflow.right && 'md:[mask-image:linear-gradient(to_left,#000_calc(100%_-_4rem),transparent)]',
						overflow.left &&
							overflow.right &&
							'md:[mask-image:linear-gradient(to_right,transparent,#000_4rem,#000_calc(100%_-_4rem),transparent)]',
					)}
				>
					{stages.map((stage) => (
						<Fragment key={stage.id}>
							{stage.id === EXIT_STAGES[0].id && <div className="bg-border w-px shrink-0 self-stretch" aria-hidden />}
							<BoardColumn
								stage={stage}
								ids={columns[stage.id]}
								byId={byId}
								now={now}
								exit={stage.rank < 0}
								targeted={targetStage === stage.id}
								sectionRef={sectionRefs[stage.id]}
								onMove={moveFromMenu}
							/>
						</Fragment>
					))}
				</div>

				{createPortal(
					<DragOverlay dropAnimation={dropAnimation}>
						{activePerson ? <CardOverlay person={activePerson} now={now} /> : null}
					</DragOverlay>,
					document.body,
				)}
			</DndContext>
		</div>
	);
}

/** Phone wayfinding: one chip per column, filled while that column is on screen. */
function StageJump({
	stages,
	columns,
	inView,
	onJump,
}: {
	stages: StageInfo[];
	columns: Columns;
	inView: Set<Stage>;
	onJump: (stage: Stage) => void;
}) {
	return (
		<nav aria-label="Jump to a stage" className={cn('relative flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]', BLEED)}>
			{stages.map((s) => {
				const on = inView.has(s.id);
				const count = columns[s.id].length;
				return (
					<Fragment key={s.id}>
						{s.id === EXIT_STAGES[0].id && <span className="bg-border my-2 w-px shrink-0" aria-hidden />}
						<button
							type="button"
							onClick={() => onJump(s.id)}
							className={cn(
								'inline-flex h-10 shrink-0 items-center gap-2 rounded-md border px-3 text-sm font-semibold transition-colors',
								on ? cn(TONE_CLASS[s.tone], 'border-transparent') : 'bg-card hover:bg-muted',
							)}
						>
							{!on && <span className={cn('size-2.5 rounded-[2px]', TONE_SWATCH[s.tone])} aria-hidden />}
							{s.label}
							<span className={cn('tabular', on ? 'opacity-85' : 'text-muted-foreground')}>
								{count}
								<span className="sr-only"> {count === 1 ? 'person' : 'people'}</span>
							</span>
						</button>
					</Fragment>
				);
			})}
		</nav>
	);
}

function BoardSkeleton() {
	return (
		<div className={cn('relative flex gap-3 overflow-hidden pt-1', BLEED)} aria-busy="true">
			<span className="sr-only">Laying out the board</span>
			{FORWARD_STAGES.map((s) => (
				<div key={s.id} className={cn('flex shrink-0 flex-col gap-2', COLUMN_WIDTH.forward)}>
					<Skeleton className="h-[4.5rem]" />
					<Skeleton className="h-16" />
					<Skeleton className="h-16" />
					<Skeleton className="h-16 opacity-60" />
				</div>
			))}
		</div>
	);
}

function EmptyBoard() {
	const quick = useQuickActions();
	return (
		<div className="border-input flex flex-col items-start gap-3 rounded-md border-2 border-dashed p-5 md:p-8">
			<p className="font-display text-[2rem] leading-none tracking-[0.02em] uppercase">A blank board</p>
			<p className="text-muted-foreground max-w-[44ch] text-pretty">
				Nobody's on it yet. Add the first name, then drag them along as things warm up.
			</p>
			<Button onClick={() => quick.openPerson()} className="mt-1 gap-2">
				<UserPlus /> Add someone
			</Button>
		</div>
	);
}
