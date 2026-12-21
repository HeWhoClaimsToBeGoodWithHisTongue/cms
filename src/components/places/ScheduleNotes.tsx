import { useQuery } from '@tanstack/react-query';
import { Clock, House, MapPinned, Repeat, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { timeLabel } from '@/lib/client/format';
import { travelPhrase } from '@/lib/client/place';
import { scheduleQuery, type ScheduleQueryInput } from '@/lib/client/query';
import type { TravelMode } from '@/lib/domain';
import { durationLabel } from '@/lib/geo';
import { cn } from '@/lib/utils';
import { useDebounced } from './usePlaceSearch';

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

/**
 * Quiet notes under the date form: clashes, too-tight gaps (with travel time when
 * both places have pins), who else you've brought here, and the trip from home.
 * They inform; saving is never blocked.
 */
export function ScheduleNotes({ input }: { input: ScheduleQueryInput | null }) {
	const settled = useDebounced(input, 400);
	const { data } = useQuery({
		...scheduleQuery(settled ?? { startsAt: 0 }),
		enabled: Boolean(settled && settled.startsAt > 0),
	});
	if (!input || !data) return null;

	const notes: Note[] = [];
	const travelText = (t: { minutes: number; mode: TravelMode; source: string } | null) =>
		t ? `${t.source === 'estimate' ? 'roughly ' : ''}${durationLabel(t.minutes)} away ${travelPhrase(t.mode)}` : null;

	for (const o of data.overlaps) {
		notes.push({
			key: `clash-${o.id}`,
			tone: 'danger',
			icon: <TriangleAlert />,
			text: (
				<>
					Clashes with <span className="font-semibold">{o.title}</span> with {o.personName} at {timeLabel(o.startsAt)}.
				</>
			),
		});
	}

	for (const [leg, side] of [
		[data.before, 'after'],
		[data.after, 'before'],
	] as const) {
		if (!leg || leg.gapMinutes > MENTION_GAP_MINUTES) continue;
		const travel = travelText(leg.travel);
		const gap = leg.gapMinutes <= 0 ? 'Straight' : `Only ${durationLabel(leg.gapMinutes)}`;
		notes.push({
			key: `${side}-${leg.outing.id}`,
			tone: leg.tight ? 'warn' : 'quiet',
			icon: <Clock />,
			text: leg.tight ? (
				<>
					{gap} {side} <span className="font-semibold">{leg.outing.title}</span> with {leg.outing.personName}
					{travel ? `, and it's ${travel}.` : `${stop(leg.outing.personName)} Tight.`}
				</>
			) : (
				<>
					{durationLabel(leg.gapMinutes)} {side} {leg.outing.title} with {leg.outing.personName}
					{travel ? `, ${travel}.` : stop(leg.outing.personName)}
				</>
			),
		});
	}

	if (input.personId && data.togetherBefore > 0) {
		notes.push({
			key: 'together',
			tone: 'quiet',
			icon: <Repeat />,
			text: `Your ${ordinal(data.togetherBefore + 1)} time here together.`,
		});
	}

	const others = data.venueHistory.filter((h) => h.personId !== input.personId);
	if (others.length > 0) {
		const names = others.slice(0, 3).map((h) => (h.count > 1 ? `${h.personName} (${h.count}×)` : h.personName));
		const extra = others.length > 3 ? [`${others.length - 3} more`] : [];
		notes.push({
			key: 'others',
			tone: 'quiet',
			icon: <MapPinned />,
			text: `You've been here with ${listNames([...names, ...extra])}${stop(listNames([...names, ...extra]))}`,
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
