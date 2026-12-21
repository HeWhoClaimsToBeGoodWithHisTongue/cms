import { differenceInCalendarDays, format } from 'date-fns';
import { AlarmClock, CalendarPlus, MessageCircle } from 'lucide-react';
import { useQuickActions } from '@/components/app/QuickActions';
import { Matchbook } from '@/components/rolodex/Matchbook';
import { MatchRating } from '@/components/rolodex/MatchRating';
import { PersonAvatar } from '@/components/rolodex/PersonAvatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { timeLabel } from '@/lib/client/format';
import { coverTone } from '@/lib/tones';
import { cn } from '@/lib/utils';
import type { OutingWithPerson } from '@/server/services/outings';
import type { ReminderWithPerson } from '@/server/services/reminders';
import { noonOf, type DayItems } from './month';
import { placeLine } from '@/lib/client/place';

function relativeDay(day: Date, now = new Date()) {
	const diff = differenceInCalendarDays(day, now);
	if (diff === 0) return 'Today';
	if (diff === 1) return 'Tomorrow';
	if (diff === -1) return 'Yesterday';
	return diff > 0 ? `In ${diff} days` : `${-diff} days ago`;
}

/** Everything on the selected day: dates as matchbooks, then reminders, then the add buttons. */
export function DayAgenda({
	day,
	items,
	status,
	onPlan,
	className,
}: {
	day: Date;
	items: DayItems;
	status: 'loading' | 'error' | 'ready';
	onPlan: (day: Date) => void;
	className?: string;
}) {
	const quick = useQuickActions();
	const past = differenceInCalendarDays(day, new Date()) < 0;
	const empty = items.outings.length === 0 && items.reminders.length === 0;

	const actions = (
		<div className="flex flex-wrap gap-2">
			<Button onClick={() => onPlan(day)} className="gap-2">
				<CalendarPlus /> {past ? 'Log a date' : 'Plan a date'}
			</Button>
			{!past && (
				<Button variant="outline" className="bg-card gap-2" onClick={() => quick.openReminder({ day: noonOf(day) })}>
					<AlarmClock /> Reminder
				</Button>
			)}
		</div>
	);

	return (
		<section aria-labelledby="agenda-day" className={cn('min-w-0', className)}>
			<div className="mb-3 flex items-baseline justify-between gap-3">
				<h2 id="agenda-day" className="font-display text-xl tracking-[0.05em] text-balance uppercase">
					{format(day, 'EEEE d MMMM')}
				</h2>
				<span className="text-muted-foreground shrink-0 text-sm font-medium">{relativeDay(day)}</span>
			</div>

			{status === 'loading' ? (
				<div className="flex flex-col gap-3" aria-hidden>
					<Skeleton className="h-36 rounded-md" />
					<Skeleton className="h-14 rounded-md" />
				</div>
			) : status === 'error' ? (
				<div className="bg-card flex flex-col items-start gap-3 rounded-md border p-4">
					<p className="text-muted-foreground text-sm text-pretty">This day is hiding from us. Try again in a moment.</p>
					{actions}
				</div>
			) : empty ? (
				<div className="border-input flex flex-col items-start gap-3 rounded-md border-2 border-dashed p-4">
					<p className="font-medium text-pretty">{past ? 'Nothing on the books that day.' : 'Free as a bird.'}</p>
					{actions}
				</div>
			) : (
				<div className="flex flex-col gap-3">
					{items.outings.length > 0 && (
						<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
							{items.outings.map((o) => (
								<AgendaDate key={o.id} outing={o} />
							))}
						</div>
					)}
					{items.reminders.length > 0 && (
						<ul className="bg-card divide-y rounded-md border" aria-label="Reminders">
							{items.reminders.map((r) => (
								<ReminderRow key={r.id} reminder={r} />
							))}
						</ul>
					)}
					<div className="mt-1">{actions}</div>
				</div>
			)}
		</section>
	);
}

function AgendaDate({ outing }: { outing: OutingWithPerson }) {
	const quick = useQuickActions();
	const cancelled = outing.status === 'cancelled';
	const done = outing.status === 'done';
	const toRate = outing.status === 'planned' && outing.startsAt < Date.now();
	const state = cancelled ? ', called off' : done ? (outing.rating ? `, rated ${outing.rating} of 5` : ', not rated yet') : '';

	return (
		<Matchbook
			tone={coverTone(outing.id)}
			title={outing.title}
			size="md"
			dimmed={cancelled}
			onClick={() => quick.openOuting({ outing })}
			label={`${outing.title} with ${outing.personName} at ${timeLabel(outing.startsAt)}${state}. Edit.`}
			className={cn('min-h-36', cancelled && '[&_[role=heading]]:line-through [&_[role=heading]]:decoration-2')}
			footer={
				done ? (
					<span className="flex items-center justify-between gap-2">
						<MatchRating value={outing.rating} matchClassName="h-4 w-1.5" />
						<span className="text-muted-foreground text-xs font-medium tabular">
							{outing.rating ? `${outing.rating}/5` : 'Not rated yet'}
						</span>
					</span>
				) : toRate ? (
					<span className="text-muted-foreground block text-xs font-medium">How did it go? Tap to rate it.</span>
				) : undefined
			}
		>
			<span className="block text-[0.95rem] font-medium">
				with <span className="font-bold">{outing.personName}</span>
			</span>
			<span className="mt-auto flex flex-wrap items-baseline gap-x-3 pt-2 text-sm font-semibold">
				<span className="font-display text-ink-2 text-xl leading-none tracking-[0.03em] uppercase">
					{timeLabel(outing.startsAt).replace(' ', '')}
				</span>
				{placeLine(outing) && <span className="font-normal opacity-85">{placeLine(outing)}</span>}
				{cancelled && <span>Called off</span>}
			</span>
		</Matchbook>
	);
}

function ReminderRow({ reminder }: { reminder: ReminderWithPerson }) {
	const Icon = reminder.kind === 'nudge' ? MessageCircle : AlarmClock;
	return (
		<li className="flex items-center gap-3 px-4 py-2.5">
			{reminder.personName && reminder.personId ? (
				<a
					href={`/people/${reminder.personId}`}
					aria-label={`Open ${reminder.personName}`}
					className="-m-1 shrink-0 rounded-full p-1"
				>
					<PersonAvatar name={reminder.personName} photoKey={reminder.personPhotoKey} stage={reminder.personStage ?? undefined} size="sm" />
				</a>
			) : (
				<span className="bg-muted text-muted-foreground grid size-8 shrink-0 place-items-center rounded-full">
					<AlarmClock className="size-4" aria-hidden />
				</span>
			)}
			<div className="min-w-0 flex-1">
				<p className="text-sm leading-snug font-medium text-pretty">{reminder.message}</p>
				<p className="text-muted-foreground mt-0.5 flex items-center gap-1 text-xs">
					<Icon className="size-3 shrink-0" aria-hidden />
					{reminder.kind === 'nudge' ? 'Nudge' : 'Reminder'} · <span className="tabular">{timeLabel(reminder.dueAt)}</span>
				</p>
			</div>
		</li>
	);
}
