import { useQuery } from '@tanstack/react-query';
import { Clock, House, MapPinned, Repeat, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { timeLabel } from '@/lib/client/format';
import { travelPhrase } from '@/lib/client/place';
import { scheduleQuery, type ScheduleQueryInput } from '@/lib/client/query';
import type { TravelMode } from '@/lib/domain';
import { durationLabel } from '@/lib/geo';
import { findingsOf, type DateRef, type Leg, type TravelRef } from '@/lib/rules';
import { cn } from '@/lib/utils';
import { useDebounced } from './usePlaceSearch';

const DRAFT = 'draft';

function ordinal(n: number) {
	const s = ['th', 'st', 'nd', 'rd'];
	const v = n % 100;
	return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

/** A full stop, unless the sentence already ends in one ("Priya S."). */
const stop = (text: string) => (/[.!?]$/.test(text) ? '' : '.');

function listNames(names: string[]) {
	if (names.length <= 1) return names.join('');
	return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

type Tone = 'danger' | 'warn' | 'quiet';
type Note = { key: string; tone: Tone; icon: ReactNode; text: ReactNode };

/** Neighbouring dates further apart than this get no note at all. */
const MENTION_GAP_MINUTES = 4 * 60;

const who = (d: DateRef) => d.personName ?? 'someone';
const what = (d: DateRef) => d.title ?? 'a date';

function travelText(t: TravelRef | { minutes: number; mode: TravelMode; source: string } | null) {
	if (!t || t.source === 'same_place') return null;
	return `${t.source === 'estimate' ? 'roughly ' : ''}${durationLabel(t.minutes)} away ${travelPhrase(t.mode)}`;
}

function legNote(leg: Leg): Note | null {
	const draftFirst = leg.from.dateId === DRAFT;
	const other = draftFirst ? leg.to : leg.from;
	const side = draftFirst ? 'before' : 'after';
	if (leg.gapMinutes > MENTION_GAP_MINUTES) return null;
	const travel = travelText(leg.travel);
	const gap = leg.gapMinutes <= 0 ? 'Straight' : `Only ${durationLabel(leg.gapMinutes)}`;
	const where = leg.sameVenue ? ', at the same place' : '';
	const named = (
		<>
			<span className="font-semibold">{what(other)}</span> with {who(other)}
		</>
	);
	switch (leg.status) {
		case 'insufficient':
		case 'tight':
			return {
				key: `leg-${other.dateId}`,
				tone: 'warn',
				icon: <Clock />,
				text: (
					<>
						{gap} {side} {named}
						{travel ? `, and it's ${travel}.` : `${where}${stop(who(other) + where)} Tight.`}
					</>
				),
			};
		case 'unknown':
			return {
				key: `leg-${other.dateId}`,
				tone: 'warn',
				icon: <Clock />,
				text: (
					<>
						{gap} {side} {named}, and the travel time can't be checked (a place has no pin).
					</>
				),
			};
		default:
			return {
				key: `leg-${other.dateId}`,
				tone: 'quiet',
				icon: <Clock />,
				text: (
					<>
						{durationLabel(leg.gapMinutes)} {side} {what(other)} with {who(other)}
						{travel ? `, ${travel}.` : `${where}${stop(who(other) + where)}`}
					</>
				),
			};
	}
}

/**
 * Quiet notes under the date form, read from the rules engine's findings: clashes,
 * too-tight gaps (with travel time when both places have pins), who else you've brought
 * here, and the trip from home. They inform; saving is never blocked.
 */
export function ScheduleNotes({ input }: { input: ScheduleQueryInput | null }) {
	const settled = useDebounced(input, 400);
	const { data } = useQuery({
		...scheduleQuery(settled ?? { startsAt: 0 }),
		enabled: Boolean(settled && settled.startsAt > 0),
	});
	if (!input || !data) return null;

	const notes: Note[] = [];

	for (const f of findingsOf(data.findings, 'schedule.overlap')) {
		const other = f.data.a.dateId === DRAFT ? f.data.b : f.data.a;
		notes.push({
			key: f.id,
			tone: f.severity === 'critical' ? 'danger' : 'warn',
			icon: <TriangleAlert />,
			text: (
				<>
					Clashes with <span className="font-semibold">{what(other)}</span> with {who(other)} at {timeLabel(other.startsAt)}
					{f.certainty === 'estimated' ? ', if it runs the usual length.' : '.'}
				</>
			),
		});
	}

	for (const leg of data.legs) {
		const note = legNote(leg);
		if (note) notes.push(note);
	}

	const [repeat] = findingsOf(data.findings, 'venue.repeat');
	if (repeat) {
		const visits = [...repeat.data.previous, ...repeat.data.upcoming];
		const together = repeat.data.previous.filter((v) => v.samePerson).length;
		if (input.personId && together > 0) {
			notes.push({ key: 'together', tone: 'quiet', icon: <Repeat />, text: `Your ${ordinal(together + 1)} time here together.` });
		}
		const byPerson = new Map<string, { name: string; count: number }>();
		for (const v of visits) {
			if (v.samePerson) continue;
			const entry = byPerson.get(v.personId) ?? { name: v.personName ?? 'someone', count: 0 };
			entry.count++;
			byPerson.set(v.personId, entry);
		}
		const others = [...byPerson.values()];
		if (others.length > 0) {
			const names = others.slice(0, 3).map((o) => (o.count > 1 ? `${o.name} (${o.count}×)` : o.name));
			const extra = others.length > 3 ? [`${others.length - 3} more`] : [];
			const list = listNames([...names, ...extra]);
			const why =
				repeat.severity !== 'warning'
					? ''
					: repeat.data.sameDayOtherPerson
						? ' Someone else is booked here the same day.'
						: ` The last time with someone else was ${repeat.data.nearestOtherPerson?.daysApart} days away, at a small place.`;
			notes.push({
				key: 'others',
				tone: repeat.severity === 'warning' ? 'warn' : 'quiet',
				icon: <MapPinned />,
				text: `You've been here with ${list}${stop(list)}${why}`,
			});
		}
	}

	const [maybe] = findingsOf(data.findings, 'venue.possible_repeat');
	if (maybe) {
		const labels = [...new Set(maybe.data.matches.map((m) => `${m.personName ?? 'someone'} (saved as "${m.label}")`))];
		notes.push({
			key: 'maybe',
			tone: 'quiet',
			icon: <MapPinned />,
			text: `Possibly the same place as your date with ${listNames(labels.slice(0, 2))}.`,
		});
	}

	if (data.fromHome) {
		notes.push({
			key: 'home',
			tone: 'quiet',
			icon: <House />,
			text: `${data.fromHome.source === 'estimate' ? 'Roughly ' : ''}${durationLabel(data.fromHome.minutes)} from home ${travelPhrase(data.fromHome.mode)}.`,
		});
	}

	if (notes.length === 0) return null;

	return (
		<ul aria-live="polite" className="bg-muted/50 flex flex-col gap-2 rounded-md border px-3 py-2.5 text-sm">
			{notes.map((n) => (
				<li
					key={n.key}
					className={cn(
						'flex gap-2 text-pretty [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0',
						n.tone === 'danger' && 'text-destructive font-medium',
						n.tone === 'warn' && 'text-foreground font-medium',
						n.tone === 'quiet' && 'text-muted-foreground',
					)}
				>
					{n.icon}
					<span>{n.text}</span>
				</li>
			))}
		</ul>
	);
}
