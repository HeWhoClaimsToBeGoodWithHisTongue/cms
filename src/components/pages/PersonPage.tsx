import { useQuery, useQueryClient, type DehydratedState } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { differenceInCalendarDays, format, parseISO, setYear } from 'date-fns';
import {
	AlarmClock,
	Archive,
	ArchiveRestore,
	ArrowLeft,
	AtSign,
	CalendarPlus,
	Camera,
	Check,
	ImageOff,
	MessageCircle,
	MoreHorizontal,
	Pencil,
	Phone,
	Trash2,
} from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { AppShell } from '@/components/app/AppShell';
import { useQuickActions } from '@/components/app/QuickActions';
import { ghostedToast, WhoWentQuiet } from '@/components/app/WhoWentQuiet';
import { Matchbook } from '@/components/rolodex/Matchbook';
import { MatchRating } from '@/components/rolodex/MatchRating';
import { PersonAvatar } from '@/components/rolodex/PersonAvatar';
import { StageTag } from '@/components/rolodex/StageTag';
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { parseStageChoice, sourceLabel, STAGE_CHOICES, stageChoiceValue, stageLabel, stageMeta, type GhostedBy, type Stage } from '@/lib/domain';
import { dayLabel, money, shortDate, sinceSentence, timeLabel, whenLabel } from '@/lib/client/format';
import { useAppMutation } from '@/lib/client/mutations';
import { placeLine } from '@/lib/client/place';
import { personQuery } from '@/lib/client/query';
import { coverTone, TONE_CLASS } from '@/lib/tones';
import { cn } from '@/lib/utils';
import type { Outing, Person, PersonEvent, Reminder } from '@/server/db/schema';
import type { OutingPlace } from '@/server/services/outings';

type PersonOuting = Outing & OutingPlace;

export default function PersonPage({ id, state }: { id: string; state?: DehydratedState }) {
	return (
		<AppShell active="people" state={state}>
			<PersonDetail id={id} />
		</AppShell>
	);
}

function PersonDetail({ id }: { id: string }) {
	const { data, isPending, isError } = useQuery(personQuery(id));

	if (isPending) {
		return (
			<div className="flex flex-col gap-4">
				<Skeleton className="h-28 rounded-md" />
				<Skeleton className="h-12 rounded-md" />
				<Skeleton className="h-64 rounded-md" />
			</div>
		);
	}
	if (isError || !data) {
		return (
			<div className="bg-card rounded-md border px-6 py-12 text-center">
				<p className="font-display text-2xl tracking-[0.03em] uppercase">Not in the book</p>
				<p className="text-muted-foreground mt-2">They may have been deleted.</p>
				<Button asChild variant="outline" className="mt-4">
					<a href="/people">Back to people</a>
				</Button>
			</div>
		);
	}

	const { person, outings, reminders, events } = data;
	return (
		<div className="flex flex-col gap-6">
			<a
				href="/people"
				className="text-muted-foreground hover:text-foreground -mt-1 inline-flex w-fit items-center gap-1.5 text-sm font-medium"
			>
				<ArrowLeft className="size-4" /> People
			</a>
			<Profile person={person} />
			{/* Phones lead with what you check before a date: notes, then the dates themselves. */}
			<div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto_1fr] lg:gap-x-10">
				<div className="order-3 lg:order-none lg:col-start-1 lg:row-start-1">
					<Facts person={person} />
				</div>
				<div className="order-1 lg:order-none lg:col-start-1 lg:row-start-2">
					<Notes person={person} />
				</div>
				<div className="order-4 lg:order-none lg:col-start-1 lg:row-start-3">
					<PersonReminders person={person} reminders={reminders} />
				</div>
				<div className="order-5 lg:order-none lg:col-start-1 lg:row-start-4">
					<History events={events} outings={outings} />
				</div>
				<div className="order-2 lg:order-none lg:col-start-2 lg:row-span-4 lg:row-start-1">
					<Timeline person={person} outings={outings} />
				</div>
			</div>
		</div>
	);
}

function Profile({ person }: { person: Person }) {
	const quick = useQuickActions();
	const client = useQueryClient();
	const fileRef = useRef<HTMLInputElement>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);

	const talked = useAppMutation(() => actions.people.logContact.orThrow({ id: person.id }), {
		scopes: ['people', 'reminders'],
		success: 'Logged. Nudge reset.',
	});
	const setStage = useAppMutation(
		({ stage, ghostedBy }: { stage: Stage; ghostedBy: GhostedBy | null }) =>
			actions.people.update.orThrow({ id: person.id, stage, ghostedBy }),
		{
			scopes: ['people', 'reminders'],
			success: (saved, { stage }) =>
				stage === 'ghosted' && saved.ghostedBy
					? ghostedToast(person.name, saved.ghostedBy)
					: `Moved to ${stageLabel(saved.stage, saved.ghostedBy)}`,
		},
	);
	const archive = useAppMutation(
		(archived: boolean) => actions.people.archive.orThrow({ id: person.id, archived }),
		{ scopes: ['people', 'reminders'], success: (_, archived) => (archived ? 'Archived' : 'Back in the book') },
	);
	const remove = useAppMutation(() => actions.people.remove.orThrow({ id: person.id }), {
		scopes: ['people', 'outings', 'reminders'],
		onSuccess: () => window.location.assign('/people'),
	});
	const upload = useAppMutation(
		(file: File) => {
			const form = new FormData();
			form.set('id', person.id);
			form.set('photo', file);
			return actions.people.uploadPhoto.orThrow(form);
		},
		{ scopes: ['people'], success: 'Photo updated' },
	);
	const removePhoto = useAppMutation(() => actions.people.removePhoto.orThrow({ id: person.id }), {
		scopes: ['people'],
		success: 'Photo removed',
	});

	const archived = person.archivedAt != null;

	return (
		<section className="flex flex-col gap-5">
			<div className="flex items-center gap-4 sm:gap-5">
				<div className="relative shrink-0">
					<PersonAvatar
						name={person.name}
						photoKey={person.photoKey}
						stage={person.stage}
						size="xl"
						className={cn(upload.isPending && 'animate-pulse')}
					/>
					<button
						type="button"
						onClick={() => fileRef.current?.click()}
						disabled={upload.isPending}
						className="bg-card hover:bg-muted absolute -right-1 -bottom-1 grid size-10 place-items-center rounded-full border shadow-sm transition-colors"
						aria-label={person.photoKey ? 'Change photo' : 'Add a photo'}
						title={person.photoKey ? 'Change photo' : 'Add a photo'}
					>
						<Camera className="size-4" />
					</button>
					<input
						ref={fileRef}
						type="file"
						accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
						className="sr-only"
						tabIndex={-1}
						onChange={(e) => {
							const file = e.target.files?.[0];
							e.target.value = '';
							if (file) upload.mutate(file);
						}}
					/>
				</div>
				<div className="min-w-0 flex-1">
					<h1 className="font-display text-[2.25rem] leading-[0.95] tracking-[0.02em] text-balance uppercase sm:text-[3rem]">
						{person.name}
					</h1>
					<p className="text-muted-foreground mt-1.5 text-sm">
						{[person.nickname && `“${person.nickname}”`, sourceLabel(person.source), person.metOn && `since ${format(parseISO(person.metOn), 'MMM yyyy')}`]
							.filter(Boolean)
							.join(' · ')}
					</p>
					{archived && <p className="text-destructive mt-1 text-sm font-medium">Archived</p>}
				</div>
			</div>

			<div className="flex flex-wrap items-center gap-2">
				<Select value={stageChoiceValue(person.stage, person.ghostedBy)} onValueChange={(v) => setStage.mutate(parseStageChoice(v))}>
					<SelectTrigger
						aria-label="Stage"
						className={cn(
							'min-w-36 border-transparent font-bold tracking-[0.06em] uppercase [&_svg]:!text-current',
							TONE_CLASS[stageMeta(person.stage).tone],
							// Only Ghosted-with-nothing-said shows the placeholder; keep it legible on the stock.
							'data-placeholder:text-on-ash',
						)}
					>
						{/* Ghosted with nobody's say-so has no choice of its own: it shows as plain Ghosted. */}
						<SelectValue placeholder={stageLabel(person.stage)} />
					</SelectTrigger>
					<SelectContent>
						{STAGE_CHOICES.map((c) => (
							<SelectItem key={c.value} value={c.value}>
								{c.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Button
					className="bg-mustard text-on-mustard hover:bg-mustard/85 gap-2 font-semibold"
					disabled={talked.isPending}
					onClick={() => talked.mutate(undefined)}
				>
					<MessageCircle /> Talked today
				</Button>
				<Button variant="outline" className="bg-card gap-2" onClick={() => quick.openOuting({ personId: person.id })}>
					<CalendarPlus /> Plan a date
				</Button>
				<Button variant="outline" size="icon" className="bg-card" aria-label="Edit details" title="Edit details" onClick={() => quick.openPerson(person)}>
					<Pencil />
				</Button>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="outline" size="icon" className="bg-card" aria-label="More actions">
							<MoreHorizontal />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-52">
						<DropdownMenuItem className="h-10 gap-3" onSelect={() => quick.openReminder({ personId: person.id })}>
							<AlarmClock /> Set a reminder
						</DropdownMenuItem>
						{person.photoKey && (
							<DropdownMenuItem className="h-10 gap-3" onSelect={() => removePhoto.mutate(undefined)}>
								<ImageOff /> Remove photo
							</DropdownMenuItem>
						)}
						<DropdownMenuItem className="h-10 gap-3" onSelect={() => archive.mutate(!archived)}>
							{archived ? <ArchiveRestore /> : <Archive />} {archived ? 'Unarchive' : 'Archive'}
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem variant="destructive" className="h-10 gap-3" onSelect={() => setConfirmDelete(true)}>
							<Trash2 /> Delete for good
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>

			{person.stage === 'ghosted' && !person.ghostedBy && (
				<WhoWentQuiet person={person} className="bg-card max-w-sm rounded-md border p-4" />
			)}

			<AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete {person.name}?</AlertDialogTitle>
						<AlertDialogDescription>
							Their dates, reminders and photo go too. Archive instead if you might want the history.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive hover:bg-destructive/90 text-white"
							onClick={() => {
								client.cancelQueries({ queryKey: ['people', person.id] });
								remove.mutate(undefined);
							}}
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</section>
	);
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
			<dt className="text-muted-foreground shrink-0 text-sm">{label}</dt>
			<dd className="min-w-0 text-right text-sm font-medium">{children}</dd>
		</div>
	);
}

function birthdayLine(birthday: string) {
	const date = parseISO(birthday);
	const now = new Date();
	let next = setYear(date, now.getFullYear());
	if (differenceInCalendarDays(next, now) < 0) next = setYear(date, now.getFullYear() + 1);
	const days = differenceInCalendarDays(next, now);
	const when = days === 0 ? 'today!' : days === 1 ? 'tomorrow' : days <= 30 ? `in ${days} days` : null;
	return `${format(date, 'd MMMM')}${when ? `, ${when}` : ''}`;
}

function Facts({ person }: { person: Person }) {
	return (
		<section>
			<h2 className="font-display mb-3 text-xl tracking-[0.05em] uppercase">The details</h2>
			<dl className="bg-card divide-y rounded-md border">
				<Fact label="Last talked">{sinceSentence(person.lastContactedAt ?? person.createdAt)}</Fact>
				<Fact label="Spark">
					{person.vibe ? <MatchRating value={person.vibe} label="Spark" matchClassName="h-4 w-1.5" /> : '—'}
				</Fact>
				<Fact label="Nudge">{person.nudgeEveryDays ? `After ${person.nudgeEveryDays} quiet days` : 'Off'}</Fact>
				<Fact label="Met via">{sourceLabel(person.source)}</Fact>
				{person.metOn && <Fact label="Met on">{format(parseISO(person.metOn), 'd MMM yyyy')}</Fact>}
				{person.birthday && <Fact label="Birthday">{birthdayLine(person.birthday)}</Fact>}
				{person.phone && (
					<Fact label="Phone">
						<a href={`tel:${person.phone}`} className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline">
							<Phone className="size-3.5" /> {person.phone}
						</a>
					</Fact>
				)}
				{person.instagram && (
					<Fact label="Instagram">
						<a
							href={`https://instagram.com/${encodeURIComponent(person.instagram)}`}
							target="_blank"
							rel="noreferrer noopener"
							className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
						>
							<AtSign className="size-3.5" />
							{person.instagram}
						</a>
					</Fact>
				)}
			</dl>
		</section>
	);
}

function Notes({ person }: { person: Person }) {
	const quick = useQuickActions();
	return (
		<section>
			<h2 className="font-display mb-3 text-xl tracking-[0.05em] uppercase">Notes</h2>
			<div className="bg-card rounded-md border p-4">
				{person.notes ? (
					<p className="text-[0.95rem] leading-relaxed whitespace-pre-wrap">{person.notes}</p>
				) : (
					<p className="text-muted-foreground text-sm">
						Nothing yet. The small stuff is what you'll forget.{' '}
						<button type="button" className="text-foreground font-medium underline underline-offset-4" onClick={() => quick.openPerson(person)}>
							Add a note
						</button>
					</p>
				)}
				{person.tags.length > 0 && (
					<ul className="mt-4 flex flex-wrap gap-1.5">
						{person.tags.map((t) => (
							<li key={t} className="bg-muted rounded-full px-2.5 py-1 text-xs font-medium">
								{t}
							</li>
						))}
					</ul>
				)}
			</div>
		</section>
	);
}

function PersonReminders({ person, reminders }: { person: Person; reminders: Reminder[] }) {
	const quick = useQuickActions();
	const dismiss = useAppMutation((id: string) => actions.reminders.dismiss.orThrow({ id }), { scopes: ['reminders', 'people'] });
	return (
		<section>
			<div className="mb-3 flex items-baseline justify-between">
				<h2 className="font-display text-xl tracking-[0.05em] uppercase">Reminders</h2>
				<Button variant="ghost" size="sm" className="gap-1.5" onClick={() => quick.openReminder({ personId: person.id })}>
					<AlarmClock /> New
				</Button>
			</div>
			{reminders.length === 0 ? (
				<p className="text-muted-foreground text-sm">None set.</p>
			) : (
				<ul className="bg-card divide-y rounded-md border">
					{reminders.map((r) => (
						<li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
							<div className="min-w-0 flex-1">
								<p className="text-sm font-medium text-pretty">{r.message}</p>
								<p className={cn('text-xs', r.firedAt ? 'text-destructive font-semibold' : 'text-muted-foreground')}>
									{r.firedAt ? 'Due now' : whenLabel(r.dueAt)}
								</p>
							</div>
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label="Mark done"
								title="Mark done"
								disabled={dismiss.isPending}
								onClick={() => dismiss.mutate(r.id)}
							>
								<Check />
							</Button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

function Timeline({ person, outings }: { person: Person; outings: PersonOuting[] }) {
	const quick = useQuickActions();
	const now = Date.now();
	const upcoming = outings.filter((o) => o.status === 'planned' && o.startsAt >= now).sort((a, b) => a.startsAt - b.startsAt);
	const past = outings.filter((o) => !(o.status === 'planned' && o.startsAt >= now));
	const rated = past.filter((o) => o.status === 'done' && o.rating != null);
	const avg = rated.length ? rated.reduce((s, o) => s + (o.rating ?? 0), 0) / rated.length : null;
	const spend = past.reduce((s, o) => s + (o.status === 'done' ? (o.spend ?? 0) : 0), 0);

	return (
		<section className="flex flex-col gap-6">
			<div className="flex items-baseline justify-between gap-3">
				<h2 className="font-display text-xl tracking-[0.05em] uppercase">Dates</h2>
				<p className="text-muted-foreground text-sm tabular">
					{past.filter((o) => o.status === 'done').length} kept
					{avg != null && ` · ${avg.toFixed(1)} average`}
					{spend > 0 && ` · ${money(spend)} spent`}
				</p>
			</div>

			{outings.length === 0 ? (
				<div className="border-input flex flex-col items-start gap-3 rounded-md border-2 border-dashed p-5">
					<p className="font-display text-2xl leading-none tracking-[0.02em] uppercase">No dates yet</p>
					<p className="text-muted-foreground text-pretty">Somebody has to ask. Might as well be you.</p>
					<Button className="gap-2" onClick={() => quick.openOuting({ personId: person.id })}>
						<CalendarPlus /> Plan a date
					</Button>
				</div>
			) : (
				<>
					{upcoming.length > 0 && (
						<div className="flex flex-col gap-3">
							{upcoming.map((o) => (
								<Matchbook
									key={o.id}
									tone={coverTone(o.id)}
									title={o.title}
									size="md"
									onClick={() => quick.openOuting({ outing: o })}
									label={`${o.title}, ${dayLabel(o.startsAt)} at ${timeLabel(o.startsAt)}. Edit.`}
								>
									<span className="mt-auto flex flex-wrap items-baseline gap-x-3 pt-2 text-sm font-semibold">
										<span className="font-display text-ink-2 text-xl leading-none tracking-[0.03em] uppercase">
											{dayLabel(o.startsAt)} {timeLabel(o.startsAt).replace(' ', '')}
										</span>
										{placeLine(o) && <span className="font-normal opacity-85">{placeLine(o)}</span>}
									</span>
								</Matchbook>
							))}
						</div>
					)}
					{past.length > 0 && (
						<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
							{past.map((o) => (
								<Matchbook
									key={o.id}
									tone={coverTone(o.id)}
									title={o.title}
									size="sm"
									dimmed={o.status === 'cancelled'}
									onClick={() => quick.openOuting({ outing: o })}
									label={`${o.title}, ${shortDate(o.startsAt)}. ${o.status === 'cancelled' ? 'Cancelled' : `Rated ${o.rating ?? 'no'} of 5`}. Edit.`}
									className="min-h-36"
									footer={
										o.status === 'cancelled' ? (
											<span className="text-muted-foreground text-xs font-medium">Cancelled</span>
										) : o.status === 'planned' ? (
											<span className="text-xs font-semibold">Rate it</span>
										) : (
											<MatchRating value={o.rating} />
										)
									}
								>
									<span className="block mt-auto text-xs font-semibold opacity-90">{shortDate(o.startsAt)}</span>
								</Matchbook>
							))}
						</div>
					)}
				</>
			)}
		</section>
	);
}

function historyDate(at: number) {
	return format(at, new Date(at).getFullYear() === new Date().getFullYear() ? 'd MMM' : 'd MMM yyyy');
}

function describeEvent(e: PersonEvent): ReactNode {
	switch (e.kind) {
		case 'created':
			return e.toStage ? (
				<>
					Added to the book as <StageTag stage={e.toStage} ghostedBy={e.ghostedBy} className="ml-1" />
				</>
			) : (
				'Added to the book'
			);
		case 'stage':
			return (
				<>
					Moved to <StageTag stage={e.toStage ?? 'matched'} ghostedBy={e.ghostedBy} className="ml-1" />
					{e.fromStage && <span className="text-muted-foreground ml-2">from {stageMeta(e.fromStage).label}</span>}
				</>
			);
		case 'contact':
			return 'Talked';
		case 'archived':
			return 'Archived';
		case 'unarchived':
			return 'Back in the book';
	}
}

/** Everything that's happened with this person, newest first: stage moves, chats, dates. */
function History({ events, outings }: { events: PersonEvent[]; outings: PersonOuting[] }) {
	const [all, setAll] = useState(false);
	const rows = useMemo(() => {
		const now = Date.now();
		const out: { key: string; at: number; content: ReactNode }[] = events.map((e) => ({ key: e.id, at: e.at, content: describeEvent(e) }));
		for (const o of outings) {
			if (o.startsAt > now) continue;
			out.push({
				key: o.id,
				at: o.startsAt,
				content:
					o.status === 'cancelled' ? (
						<span className="text-muted-foreground">Called off: {o.title}</span>
					) : (
						<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
							<span>
								Date: <span className="font-medium">{o.title}</span>
							</span>
							{o.status === 'done' && o.rating ? (
								<MatchRating value={o.rating} matchClassName="h-3.5 w-1.5" />
							) : (
								<span className="text-muted-foreground">{o.status === 'done' ? 'not rated' : 'to rate'}</span>
							)}
						</span>
					),
			});
		}
		return out.sort((a, b) => b.at - a.at);
	}, [events, outings]);

	const shown = all ? rows : rows.slice(0, 6);
	return (
		<section>
			<h2 className="font-display mb-3 text-xl tracking-[0.05em] uppercase">History</h2>
			{rows.length === 0 ? (
				<p className="text-muted-foreground text-sm">Nothing logged yet.</p>
			) : (
				<>
					<ol className="bg-card divide-y rounded-md border">
						{shown.map((r) => (
							<li key={r.key} className="flex min-h-11 items-center gap-3 px-4 py-2">
								<span className="text-muted-foreground w-[4.5rem] shrink-0 text-sm tabular">{historyDate(r.at)}</span>
								<span className="min-w-0 flex-1 text-sm">{r.content}</span>
							</li>
						))}
					</ol>
					{rows.length > shown.length || all ? (
						<Button variant="ghost" className="mt-2" onClick={() => setAll((v) => !v)}>
							{all ? 'Show less' : `Show all ${rows.length}`}
						</Button>
					) : null}
				</>
			)}
		</section>
	);
}
