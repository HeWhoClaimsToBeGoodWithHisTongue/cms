import { useQuery } from '@tanstack/react-query';
import type { DehydratedState } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { format } from 'date-fns';
import { ArrowRight, CalendarPlus, MessageCircle, UserPlus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AppShell } from '@/components/app/AppShell';
import { useQuickActions } from '@/components/app/QuickActions';
import { Matchbook } from '@/components/rolodex/Matchbook';
import { MatchRating, MatchRatingInput } from '@/components/rolodex/MatchRating';
import { PersonAvatar } from '@/components/rolodex/PersonAvatar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { sourceLabel, stageMeta } from '@/lib/domain';
import { dayLabel, daysSince, money, shareOf, shortDate, sinceLabel, timeLabel } from '@/lib/client/format';
import { useAppMutation } from '@/lib/client/mutations';
import { peopleQuery, recentOutingsQuery, statsQuery, upcomingOutingsQuery } from '@/lib/client/query';
import { coverTone } from '@/lib/tones';
import { cn } from '@/lib/utils';
import type { Person } from '@/server/db/schema';
import type { OutingWithPerson } from '@/server/services/outings';
import { placeLine } from '@/lib/client/place';

export default function TodayPage({ state }: { state?: DehydratedState }) {
	return (
		<AppShell active="today" state={state} title={format(Date.now(), 'EEE d MMM')} titleOnMobile={false}>
			<Today />
		</AppShell>
	);
}

const HOUR = 3_600_000;

function Today() {
	const people = useQuery(peopleQuery());
	const upcoming = useQuery(upcomingOutingsQuery());
	const recent = useQuery(recentOutingsQuery());
	const now = Date.now();

	const planned = upcoming.data ?? [];
	const toRate = planned.filter((o) => o.startsAt < now - 2 * HOUR);
	const ahead = planned.filter((o) => o.startsAt >= now - 2 * HOUR);
	const next = ahead[0];
	const later = ahead.slice(1, 6);

	const inPlay = (people.data ?? []).filter((p) => p.stage !== 'ghosted' && p.stage !== 'ended');
	const overdue = inPlay
		.filter((p) => p.nudgeEveryDays && (daysSince(p.lastContactedAt ?? p.createdAt, now) ?? 0) >= p.nudgeEveryDays)
		.sort((a, b) => overdueBy(b, now) - overdueBy(a, now));

	return (
		<div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
			<div className="flex min-w-0 flex-col gap-8">
				<section aria-label="Next date" className="flex flex-col gap-3">
					{upcoming.isPending ? (
						<Skeleton className="h-44 rounded-md" />
					) : next ? (
						<NextDate outing={next} />
					) : (
						<NothingPlanned hasPeople={inPlay.length > 0} />
					)}
					{overdue[0] && <QuietPlate person={overdue[0]} />}
				</section>

				<KeptMatchbooks toRate={toRate} outings={recent.data} pending={recent.isPending} />

				{later.length > 0 && (
					<section>
						<SectionHead title="Coming up" href="/calendar" link="Calendar" />
						<ul className="bg-card divide-y rounded-md border">
							{later.map((o) => (
								<UpcomingRow key={o.id} outing={o} />
							))}
						</ul>
					</section>
				)}

				<OnDeck people={inPlay} overdueIds={new Set(overdue.map((p) => p.id))} pending={people.isPending} />
			</div>

			<aside className="flex flex-col gap-8">
				<MonthLedger />
			</aside>
		</div>
	);
}

function overdueBy(p: Person, now: number) {
	return (daysSince(p.lastContactedAt ?? p.createdAt, now) ?? 0) - (p.nudgeEveryDays ?? 0);
}

function SectionHead({ title, href, link }: { title: string; href?: string; link?: string }) {
	return (
		<div className="mb-3 flex items-baseline justify-between gap-3">
			<h2 className="font-display text-xl tracking-[0.05em] uppercase">{title}</h2>
			{href && (
				<a
					href={href}
					className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm font-medium"
				>
					{link} <ArrowRight className="size-3.5" />
				</a>
			)}
		</div>
	);
}

function NextDate({ outing }: { outing: OutingWithPerson }) {
	const quick = useQuickActions();
	const stock = coverTone(outing.id);
	return (
		<Matchbook
			// Never teal (the quiet plate below owns it) or kraft (the striker would vanish into it).
			tone={stock === 'teal' || stock === 'kraft' ? 'tomato' : stock}
			title={outing.title}
			size="lg"
			onClick={() => quick.openOuting({ outing })}
			label={`${outing.title} with ${outing.personName}, ${dayLabel(outing.startsAt)} at ${timeLabel(outing.startsAt)}. Edit.`}
		>
			<span className="block text-[0.95rem] font-medium">
				with <span className="font-bold">{outing.personName}</span>
			</span>
			<span className="mt-auto flex flex-wrap items-baseline gap-x-3 pt-3 text-sm font-semibold">
				<span className="font-display text-ink-2 text-[1.6rem] leading-none tracking-[0.03em] uppercase">
					{dayLabel(outing.startsAt)} {timeLabel(outing.startsAt).replace(' ', '')}
				</span>
				{placeLine(outing) && <span className="font-normal opacity-85">{placeLine(outing)}</span>}
			</span>
		</Matchbook>
	);
}

function NothingPlanned({ hasPeople }: { hasPeople: boolean }) {
	const quick = useQuickActions();
	return (
		<div className="border-input flex flex-col items-start gap-3 rounded-md border-2 border-dashed p-5">
			<p className="font-display text-[2rem] leading-none tracking-[0.02em] uppercase">Nothing lined up</p>
			<p className="text-muted-foreground max-w-[40ch] text-pretty">
				{hasPeople
					? 'The diary is looking monastic. Somebody in there deserves a drink.'
					: "The book's empty. Add the first name and we'll take it from there."}
			</p>
			{hasPeople ? (
				<Button onClick={() => quick.openOuting()} className="mt-1 gap-2">
					<CalendarPlus /> Plan a date
				</Button>
			) : (
				<Button onClick={() => quick.openPerson()} className="mt-1 gap-2">
					<UserPlus /> Add someone
				</Button>
			)}
		</div>
	);
}

/** The one reversed plate on the screen: whoever has gone quietest. */
function QuietPlate({ person }: { person: Person }) {
	const days = daysSince(person.lastContactedAt ?? person.createdAt) ?? 0;
	const talked = useAppMutation(() => actions.people.logContact.orThrow({ id: person.id }), {
		scopes: ['people', 'reminders'],
		success: `Logged. ${person.name}'s nudge is reset.`,
	});
	return (
		<div className="bg-teal text-on-teal flex items-center gap-3 rounded-md py-3 pr-3 pl-4">
			<MessageCircle className="size-5 shrink-0 opacity-80" />
			<p className="min-w-0 flex-1 text-[0.95rem] leading-snug font-medium text-pretty">
				<a href={`/people/${person.id}`} className="font-bold underline-offset-4 hover:underline">
					{person.name}
				</a>{' '}
				has gone quiet. {days} days.
			</p>
			<Button
				size="sm"
				className="bg-mustard text-on-mustard hover:bg-mustard/85 shrink-0 font-semibold"
				disabled={talked.isPending}
				onClick={() => talked.mutate(undefined)}
			>
				Talked today
			</Button>
		</div>
	);
}

function KeptMatchbooks({
	toRate,
	outings,
	pending,
}: {
	toRate: OutingWithPerson[];
	outings?: OutingWithPerson[];
	pending: boolean;
}) {
	const quick = useQuickActions();
	if (pending) {
		return (
			<section>
				<SectionHead title="Kept matchbooks" />
				<div className="grid grid-cols-3 gap-3">
					{[0, 1, 2].map((i) => (
						<Skeleton key={i} className="h-36 rounded-md" />
					))}
				</div>
			</section>
		);
	}
	// Unrated dates come first, waiting for their matches to be struck.
	const books = [...toRate.map((o) => ({ outing: o, unrated: true })), ...(outings ?? []).map((o) => ({ outing: o, unrated: false }))].slice(0, 4);
	if (books.length === 0) return null;
	return (
		<section>
			<SectionHead title="Kept matchbooks" href="/calendar" link="All dates" />
			<div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
				{books.map(({ outing: o, unrated }, i) => (
					<Matchbook
						key={o.id}
						tone={coverTone(o.id)}
						title={o.title}
						size="sm"
						onClick={() => quick.openOuting({ outing: o })}
						label={`${o.title} with ${o.personName}${unrated ? ', not rated yet' : `, rated ${o.rating ?? 'no'} of 5`}. Edit.`}
						className={cn('min-h-36', i === 3 && 'hidden sm:flex lg:hidden xl:flex')}
						footer={unrated ? <StrikeToRate outing={o} /> : <MatchRating value={o.rating} />}
					>
						<span className="block mt-auto text-xs leading-tight font-semibold">
							<span className="block truncate">{o.personName}</span>
							<span className="font-normal opacity-85">{shortDate(o.startsAt)}</span>
						</span>
					</Matchbook>
				))}
			</div>
		</section>
	);
}

/** Footer of an unrated cover: unstruck matches that open the rating control. */
function StrikeToRate({ outing }: { outing: OutingWithPerson }) {
	const [open, setOpen] = useState(false);
	const rate = useAppMutation(
		(rating: number) => actions.outings.update.orThrow({ id: outing.id, status: 'done', rating }),
		{ scopes: ['outings', 'people'], success: 'Struck and filed', onSuccess: () => setOpen(false) },
	);
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<button
					type="button"
					onClick={(e) => e.stopPropagation()}
					className="-mx-1 -my-1 flex w-[calc(100%+0.5rem)] items-center justify-between gap-1 rounded-sm px-1 py-1 text-left"
					aria-label={`Rate ${outing.title}`}
				>
					<MatchRating value={0} label="Not rated" />
					<span className="text-tomato dark:text-on-tomato text-[11px] font-bold tracking-wide uppercase">Rate</span>
				</button>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-auto p-3" onClick={(e) => e.stopPropagation()}>
				<p className="mb-2 text-sm font-semibold">How was {outing.title.toLowerCase()}?</p>
				<MatchRatingInput value={null} onChange={(v) => v && rate.mutate(v)} label={`Rate ${outing.title}`} />
			</PopoverContent>
		</Popover>
	);
}

function UpcomingRow({ outing }: { outing: OutingWithPerson }) {
	const quick = useQuickActions();
	return (
		<li>
			<button
				type="button"
				onClick={() => quick.openOuting({ outing })}
				className="hover:bg-muted/60 grid w-full grid-cols-[6.25rem_1fr] items-center gap-3 px-4 py-3 text-left transition-colors"
			>
				<span className="border-r pr-3 text-sm leading-tight">
					<span className="block font-semibold">{dayLabel(outing.startsAt)}</span>
					<span className="text-muted-foreground tabular">{timeLabel(outing.startsAt)}</span>
				</span>
				<span className="min-w-0">
					<span className="block truncate font-semibold">{outing.title}</span>
					<span className="text-muted-foreground block truncate text-sm">with {outing.personName}</span>
				</span>
			</button>
		</li>
	);
}

function OnDeck({ people, overdueIds, pending }: { people: Person[]; overdueIds: Set<string>; pending: boolean }) {
	const quick = useQuickActions();
	const now = Date.now();
	const sorted = [...people].sort(
		(a, b) => stageMeta(b.stage).rank - stageMeta(a.stage).rank || (b.vibe ?? 0) - (a.vibe ?? 0),
	);
	return (
		<section>
			<SectionHead title="On deck" href="/people" link={people.length ? `All ${people.length}` : undefined} />
			{pending ? (
				<Skeleton className="h-48 rounded-md" />
			) : sorted.length === 0 ? (
				<div className="bg-card rounded-md border px-4 py-6 text-center">
					<p className="text-muted-foreground text-pretty">Nobody on deck. Go say hi to someone.</p>
					<Button variant="outline" className="mt-3 gap-2" onClick={() => quick.openPerson()}>
						<UserPlus /> Add a person
					</Button>
				</div>
			) : (
				<ul className="bg-card divide-y rounded-md border">
					{sorted.slice(0, 7).map((p) => (
						<li key={p.id}>
							<a
								href={`/people/${p.id}`}
								className="hover:bg-muted/60 flex items-center gap-3 px-4 py-2.5 transition-colors"
							>
								<PersonAvatar name={p.name} photoKey={p.photoKey} stage={p.stage} />
								<span className="min-w-0 flex-1">
									<span className="block truncate font-semibold">{p.name}</span>
									<span className="text-muted-foreground block truncate text-sm">
										{stageMeta(p.stage).label} · {sourceLabel(p.source)}
									</span>
								</span>
								<span
									className={cn(
										'w-12 text-right text-sm font-semibold tabular',
										overdueIds.has(p.id) ? 'text-destructive' : 'text-muted-foreground',
									)}
									title="Since you last talked"
								>
									{sinceLabel(p.lastContactedAt ?? p.createdAt, now)}
								</span>
							</a>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

function MonthLedger() {
	const stats = useQuery(statsQuery());
	const t = stats.data?.totals;
	const rows: { label: string; value: ReactNode }[] = t
		? [
				{ label: 'Dates this month', value: t.datesThisMonth },
				{ label: 'In the last 30 days', value: t.datesLast30 },
				{
					label: 'Average date',
					value: t.avgRating ? (
						<span className="inline-flex items-center gap-2">
							<MatchRating value={Math.round(t.avgRating)} matchClassName="h-4 w-1.5" />
							<span>{t.avgRating.toFixed(1)}</span>
						</span>
					) : (
						'—'
					),
				},
				{ label: 'Seeing now', value: t.datingNow },
				{ label: 'Spent this year', value: money(t.spendThisYear) },
				{ label: 'They ghosted', value: shareOf(t.ghosted.them, t.everyone) },
				{ label: 'You ghosted', value: shareOf(t.ghosted.me, t.everyone) },
			]
		: [];
	return (
		<section>
			<SectionHead title="The numbers" href="/stats" link="Stats" />
			{stats.isPending ? (
				<Skeleton className="h-56 rounded-md" />
			) : (
				<dl className="bg-card divide-y rounded-md border">
					{rows.map((r) => (
						<div key={r.label} className="flex items-center justify-between gap-3 px-4 py-2.5">
							<dt className="text-muted-foreground text-sm">{r.label}</dt>
							<dd className="font-semibold tabular">{r.value}</dd>
						</div>
					))}
				</dl>
			)}
		</section>
	);
}

