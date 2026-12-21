import { addDays, addMonths, endOfWeek, format, isSameDay, isSameMonth, isToday, startOfDay, startOfWeek } from 'date-fns';
import { AlarmClock, Check, MessageCircle, Plus } from 'lucide-react';
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { dayKey, timeLabel } from '@/lib/client/format';
import type { Tone } from '@/lib/domain';
import { coverTone, TONE_CLASS, TONE_SWATCH } from '@/lib/tones';
import { cn } from '@/lib/utils';
import type { OutingWithPerson } from '@/server/services/outings';
import type { ReminderWithPerson } from '@/server/services/reminders';
import { chipTime, gridWeeks, NO_ITEMS, parseDayKey, plural, WEEKDAYS, type DayItems } from './month';

const WEEK = { weekStartsOn: 1 } as const;

type Props = {
	month: Date;
	selected: Date;
	byDay: Map<string, DayItems>;
	loading: boolean;
	/** Phone layout: day numbers and dots instead of chips. */
	compact: boolean;
	onSelect: (day: Date) => void;
	onPlan: (day: Date) => void;
	onOpenOuting: (outing: OutingWithPerson) => void;
};

/**
 * The month as a keyboard-navigable grid. One day button is tabbable at a time (the
 * selected one); arrows move by day and week, PageUp/PageDown by month, Enter plans a date.
 */
export function MonthGrid({ month, selected, byDay, loading, compact, onSelect, onPlan, onOpenOuting }: Props) {
	const gridRef = useRef<HTMLDivElement>(null);
	const focusPending = useRef(false);
	const selectedKey = dayKey(selected);
	const weeks = gridWeeks(month);

	// After a keyboard move (or a click that changed month) put focus on the newly selected day.
	useEffect(() => {
		if (!focusPending.current) return;
		focusPending.current = false;
		gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${selectedKey}"]`)?.focus();
	}, [selectedKey, compact]);

	const select = (day: Date) => {
		if (!isSameMonth(day, month)) focusPending.current = true;
		onSelect(day);
	};

	function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
		const from = parseDayKey((e.target as HTMLElement).dataset.day);
		if (!from) return;
		let next: Date | null = null;
		switch (e.key) {
			case 'ArrowLeft':
				next = addDays(from, -1);
				break;
			case 'ArrowRight':
				next = addDays(from, 1);
				break;
			case 'ArrowUp':
				next = addDays(from, -7);
				break;
			case 'ArrowDown':
				next = addDays(from, 7);
				break;
			case 'Home':
				next = startOfWeek(from, WEEK);
				break;
			case 'End':
				next = startOfDay(endOfWeek(from, WEEK));
				break;
			case 'PageUp':
				next = addMonths(from, e.shiftKey ? -12 : -1);
				break;
			case 'PageDown':
				next = addMonths(from, e.shiftKey ? 12 : 1);
				break;
			case 'Enter':
				e.preventDefault();
				onPlan(from);
				return;
		}
		if (!next) return;
		e.preventDefault();
		focusPending.current = true;
		onSelect(next);
	}

	const cellProps = (day: Date, index: number): CellProps => ({
		day,
		index,
		items: byDay.get(dayKey(day)) ?? NO_ITEMS,
		inMonth: isSameMonth(day, month),
		today: isToday(day),
		selected: isSameDay(day, selected),
		loading,
		onSelect: select,
		onPlan,
		onOpenOuting,
	});

	return (
		<div
			ref={gridRef}
			role="grid"
			aria-label={format(month, 'MMMM yyyy')}
			aria-busy={loading || undefined}
			aria-readonly
			onKeyDown={onKeyDown}
			className={cn(
				'select-none',
				compact ? 'bg-card rounded-md border px-1.5 pt-1 pb-1.5' : 'bg-border flex flex-col gap-px overflow-hidden rounded-md border',
			)}
		>
			<div role="row" className={cn('grid grid-cols-7', !compact && 'gap-px')}>
				{WEEKDAYS.map((d) => (
					<div
						key={d.getDay()}
						role="columnheader"
						aria-label={format(d, 'EEEE')}
						className={cn(
							'text-muted-foreground text-center font-semibold',
							compact ? 'py-1.5 text-[11px]' : 'bg-card py-2 text-xs',
						)}
					>
						{format(d, compact ? 'EEEEE' : 'EEE')}
					</div>
				))}
			</div>
			{weeks.map((week, w) => (
				<div key={dayKey(week[0])} role="row" className={cn('grid grid-cols-7', !compact && 'gap-px')}>
					{week.map((day, i) =>
						compact ? (
							<CompactCell key={dayKey(day)} {...cellProps(day, w * 7 + i)} />
						) : (
							<DayCell key={dayKey(day)} {...cellProps(day, w * 7 + i)} />
						),
					)}
				</div>
			))}
		</div>
	);
}

type CellProps = {
	day: Date;
	index: number;
	items: DayItems;
	inMonth: boolean;
	today: boolean;
	selected: boolean;
	loading: boolean;
	onSelect: (day: Date) => void;
	onPlan: (day: Date) => void;
	onOpenOuting: (outing: OutingWithPerson) => void;
};

function cellLabel({ day, items, today, loading }: CellProps) {
	const parts = [format(day, 'EEEE d MMMM yyyy')];
	if (today) parts.push('today');
	if (!loading) {
		const live = items.outings.filter((o) => o.status !== 'cancelled').length;
		const off = items.outings.length - live;
		parts.push(live ? plural(live, 'date') : 'no dates');
		if (off) parts.push(`${off} called off`);
		if (items.reminders.length) parts.push(plural(items.reminders.length, 'reminder'));
	}
	return parts.join(', ');
}

/** A loose, stable scatter of placeholder chips while the month loads. */
const placeholderAt = (index: number) => (index * 5 + 2) % 7 === 0 || index % 11 === 4;

/** Ink stock disappears into the dark card, so in dark mode it prints in reverse: cream stock, ink type. */
const inkFlip = (tone: Tone) => tone === 'ink' && 'dark:bg-on-ink dark:text-ink';

function DayCell(props: CellProps) {
	const { day, index, items, inMonth, today, selected, loading, onSelect, onPlan, onOpenOuting } = props;
	const { outings, reminders } = items;
	const maxChips = reminders.length ? 2 : 3;
	const shown = outings.slice(0, maxChips);
	const hidden = outings.length - shown.length;
	const longDay = format(day, 'EEEE d MMMM');

	return (
		<div
			role="gridcell"
			aria-selected={selected}
			className={cn(
				'group/cell @container relative min-h-28 min-w-0',
				selected ? 'bg-accent' : inMonth ? 'bg-card' : 'bg-background',
			)}
		>
			<button
				type="button"
				data-day={dayKey(day)}
				tabIndex={selected ? 0 : -1}
				aria-label={cellLabel(props)}
				aria-current={today ? 'date' : undefined}
				onClick={() => onSelect(day)}
				onDoubleClick={() => onPlan(day)}
				className={cn(
					'absolute inset-0 size-full transition-colors focus-visible:outline-offset-[-3px]',
					selected
						? 'shadow-[inset_0_0_0_2px_var(--foreground)]'
						: 'hover:bg-foreground/[0.035] dark:hover:bg-foreground/[0.05]',
				)}
			/>
			<div className={cn('pointer-events-none relative flex flex-col gap-0.5 p-1.5', !inMonth && 'opacity-75')}>
				<div className="mb-0.5 flex h-6 items-center justify-between">
					<span
						className={cn(
							'grid h-6 min-w-6 place-items-center rounded-full px-1 text-[13px] leading-none tabular',
							today
								? 'bg-tomato text-on-tomato font-bold'
								: inMonth
									? 'font-semibold'
									: 'text-muted-foreground font-medium',
						)}
						aria-hidden
					>
						{format(day, 'd')}
					</span>
					<button
						type="button"
						tabIndex={-1}
						aria-label={`Plan a date on ${longDay}`}
						title="Plan a date"
						onClick={() => onPlan(day)}
						className={cn(
							'text-muted-foreground hover:bg-background hover:text-foreground pointer-events-auto grid size-6 place-items-center rounded-[4px] transition-opacity',
							selected ? 'opacity-100' : 'opacity-0 group-hover/cell:opacity-100',
						)}
					>
						<Plus className="size-3.5" />
					</button>
				</div>

				{loading
					? placeholderAt(index) && <Skeleton className="h-5 w-4/5 rounded-[3px]" />
					: shown.map((o) => <DateChip key={o.id} outing={o} onOpen={() => onOpenOuting(o)} onSelect={() => onSelect(day)} />)}
				{hidden > 0 && <span className="text-muted-foreground px-1 text-[11px] leading-4 font-semibold">+{hidden} more</span>}
				{!loading && reminders.length > 0 && <ReminderLine reminders={reminders} />}
			</div>
		</div>
	);
}

function DateChip({ outing, onOpen, onSelect }: { outing: OutingWithPerson; onOpen: () => void; onSelect: () => void }) {
	const tone = coverTone(outing.id);
	const cancelled = outing.status === 'cancelled';
	const done = outing.status === 'done';
	return (
		<button
			type="button"
			tabIndex={-1}
			title={`${timeLabel(outing.startsAt)} · ${outing.title} with ${outing.personName}${
				cancelled ? ' (called off)' : done && outing.rating ? ` (${outing.rating}/5)` : ''
			}`}
			aria-label={`Edit ${outing.title} with ${outing.personName}`}
			onClick={() => {
				onSelect();
				onOpen();
			}}
			className={cn(
				'pointer-events-auto flex h-5 w-full min-w-0 items-center gap-1 rounded-[3px] px-1.5 text-left text-[11px] leading-none font-semibold transition-[translate,box-shadow] duration-150 hover:-translate-y-px hover:shadow-[0_3px_6px_-3px_rgb(33_26_23/0.5)]',
				cancelled ? 'bg-muted text-muted-foreground' : [TONE_CLASS[tone], inkFlip(tone)],
			)}
		>
			{done ? (
				<Check className="size-3 shrink-0" strokeWidth={3} aria-hidden />
			) : (
				!cancelled && <span className="hidden shrink-0 opacity-85 tabular @min-[6.5rem]:inline">{chipTime(outing.startsAt)}</span>
			)}
			<span className={cn('min-w-0 truncate', cancelled && 'line-through')}>{outing.title}</span>
		</button>
	);
}

function ReminderLine({ reminders }: { reminders: ReminderWithPerson[] }) {
	const only = reminders.length === 1 ? reminders[0] : null;
	const Icon = only?.kind === 'nudge' ? MessageCircle : AlarmClock;
	return (
		<span className="text-muted-foreground flex min-w-0 items-center gap-1 px-1 text-[11px] leading-4">
			<Icon className="size-3 shrink-0" aria-hidden />
			<span className="truncate">
				{only ? (only.kind === 'nudge' && only.personName ? `Text ${only.personName}` : only.message) : plural(reminders.length, 'reminder')}
			</span>
		</span>
	);
}

function CompactCell(props: CellProps) {
	const { day, index, items, inMonth, today, selected, loading, onSelect, onPlan } = props;
	const dots = items.outings.slice(0, 3);
	return (
		<div role="gridcell" aria-selected={selected} className="min-w-0">
			<button
				type="button"
				data-day={dayKey(day)}
				tabIndex={selected ? 0 : -1}
				aria-label={cellLabel(props)}
				aria-current={today ? 'date' : undefined}
				onClick={() => onSelect(day)}
				onDoubleClick={() => onPlan(day)}
				className="active:bg-muted flex h-11 w-full touch-manipulation flex-col items-center gap-[3px] rounded-md pt-1 transition-colors focus-visible:outline-offset-[-2px]"
			>
				<span
					aria-hidden
					className={cn(
						'grid size-7 place-items-center rounded-full text-sm leading-none tabular transition-colors',
						selected && today && 'bg-tomato text-on-tomato font-bold',
						selected && !today && 'bg-foreground text-background font-semibold',
						!selected && today && 'text-foreground font-bold ring-2 ring-tomato ring-inset',
						!selected && !today && (inMonth ? 'font-medium' : 'text-muted-foreground'),
					)}
				>
					{format(day, 'd')}
				</span>
				<span aria-hidden className={cn('flex h-1.5 items-center gap-[3px]', !inMonth && 'opacity-60')}>
					{loading
						? placeholderAt(index) && <span className="bg-muted size-1.5 animate-pulse rounded-full" />
						: dots.map((o) =>
								o.status === 'cancelled' ? (
									<span key={o.id} className="ring-muted-foreground/70 size-1.5 rounded-full ring-1 ring-inset" />
								) : (
									<span
										key={o.id}
										className={cn('size-1.5 rounded-full', TONE_SWATCH[coverTone(o.id)], inkFlip(coverTone(o.id)))}
									/>
								),
							)}
					{!loading && items.reminders.length > 0 && <span className="bg-muted-foreground/55 size-1 rounded-full" />}
				</span>
			</button>
		</div>
	);
}
