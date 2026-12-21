import { travelModeMeta } from '../domain';
import { estimateTravel, haversineMeters, type LatLng } from '../geo';
import { legKey, minutesBetween, sortedIds, usablePin, type Context, type DateInfo } from './context';
import { weakest, type Certainty, type DateRef, type Finding, type Leg, type TravelRef } from './types';

// Schedule rules: dates that overlap, and whether there's time to get from one date to
// the next. Comparisons use instants (epoch ms), so they hold in any time zone.

const endCertainty = (d: DateInfo): Certainty => (d.explicitEnd ? 'confirmed' : 'estimated');

const travelCertainty = (t: TravelRef): Certainty =>
	t.source === 'same_place' ? 'confirmed' : t.source === 'google' ? 'estimated' : 'uncertain';

/** Earlier start first; ties broken by id so the pair always reads the same way. */
function inOrder(x: DateInfo, y: DateInfo): [DateInfo, DateInfo] {
	return x.start < y.start || (x.start === y.start && x.fact.id < y.fact.id) ? [x, y] : [y, x];
}

function describe(d: DateRef) {
	const what = d.title ? `"${d.title}"` : 'a date';
	return d.personName ? `${what} with ${d.personName}` : what;
}

const clock = (local: string) => local.slice(11);

function zoneNote(a: DateRef, b: DateRef) {
	return a.timeZone === b.timeZone ? `${a.timeZone} time` : `${a.timeZone} and ${b.timeZone} times`;
}

function assumedNote(dates: DateRef[], minutes: number) {
	const assumed = dates.filter((d) => d.endSource === 'assumed');
	if (assumed.length === 0) return '';
	const which = assumed.length === dates.length && dates.length > 1 ? 'Neither has an end time' : `${describe(assumed[0])} has no end time`;
	return ` ${which}, so the usual ${minutes} minutes is assumed.`;
}

// ---------------------------------------------------------------- Overlap

export function overlapFindings(ctx: Context): Finding<'schedule.overlap'>[] {
	const out: Finding<'schedule.overlap'>[] = [];
	const seen = new Set<string>();

	for (const s of ctx.ordered) {
		if (!ctx.subjects.has(s.fact.id)) continue;
		for (const o of ctx.ordered) {
			if (o === s || !(s.start < o.end && o.start < s.end)) continue;
			const [a, b] = inOrder(s, o);
			const pair = `${a.fact.id}+${b.fact.id}`;
			if (seen.has(pair)) continue;
			seen.add(pair);

			// Proven by explicit facts alone: identical starts, or each starts before the other's known end.
			const knownEnd = (d: DateInfo) => (d.explicitEnd ? d.end : d.start);
			const confirmed = a.start === b.start || (a.start < knownEnd(b) && b.start < knownEnd(a));
			const overlapMinutes = minutesBetween(Math.max(a.start, b.start), Math.min(a.end, b.end));
			const samePerson = a.fact.personId === b.fact.personId;
			const sameVenue = Boolean(a.fact.venueId && a.fact.venueId === b.fact.venueId);
			const historical = a.end <= ctx.now && b.end <= ctx.now;
			const severity = historical ? 'info' : !confirmed || samePerson ? 'warning' : 'critical';

			out.push({
				id: `schedule.overlap:${pair}`,
				type: 'schedule.overlap',
				rule: { id: 'schedule.overlap', version: 1 },
				severity,
				certainty: confirmed ? 'confirmed' : 'estimated',
				subjects: {
					dateIds: [a.fact.id, b.fact.id],
					venueIds: sortedIds(a.fact.venueId, b.fact.venueId),
					personIds: sortedIds(a.fact.personId, b.fact.personId),
				},
				explanation:
					`Two dates overlap when each starts before the other ends. ${describe(a.ref)} runs ${a.ref.localStart}–${clock(a.ref.localEnd)} ` +
					`and ${describe(b.ref)} runs ${b.ref.localStart}–${clock(b.ref.localEnd)} (${zoneNote(a.ref, b.ref)}): ${overlapMinutes} minutes overlap.` +
					(confirmed ? '' : assumedNote([a.ref, b.ref], ctx.cfg.defaultDateMinutes)) +
					(samePerson ? ' Both are with the same person, so it may be one date entered twice.' : '') +
					(historical ? ' Both are over.' : ''),
				data: { a: a.ref, b: b.ref, overlapMinutes, samePerson, sameVenue, historical },
			});
		}
	}
	return out;
}

// ---------------------------------------------------------------- Consecutive dates

export type LegPair = { leg: Leg; from: DateInfo; to: DateInfo; missing: ('from_place' | 'to_place' | 'from_pin' | 'to_pin')[] };

/**
 * Consecutive pairs around the subjects: each active date with the first date that
 * starts once it has ended, if that's within the neighbour window.
 */
export function buildLegs(ctx: Context): LegPair[] {
	const out: LegPair[] = [];
	for (const x of ctx.ordered) {
		const y = ctx.ordered.find((d) => d !== x && d.start >= x.end);
		if (!y) continue;
		if (!ctx.subjects.has(x.fact.id) && !ctx.subjects.has(y.fact.id)) continue;
		const gap = minutesBetween(x.end, y.start);
		if (gap > ctx.cfg.neighbourWindowMinutes) continue;
		out.push(measureLeg(ctx, x, y, gap));
	}
	return out;
}

function placeOf(ctx: Context, d: DateInfo): { pin: LatLng | null; hasPlace: boolean } {
	const venue = d.fact.venueId ? ctx.venues.get(d.fact.venueId) : undefined;
	return { pin: usablePin(venue, ctx.now, ctx.cfg), hasPlace: Boolean(venue || d.fact.location?.trim()) };
}

function measureLeg(ctx: Context, x: DateInfo, y: DateInfo, gap: number): LegPair {
	const sameVenue = Boolean(x.fact.venueId && x.fact.venueId === y.fact.venueId);
	const from = placeOf(ctx, x);
	const to = placeOf(ctx, y);
	const straight = from.pin && to.pin ? Math.round(haversineMeters(from.pin, to.pin)) : null;

	let travel: TravelRef | null = null;
	if (sameVenue) {
		travel = { minutes: 0, meters: 0, mode: ctx.travelMode, source: 'same_place' };
	} else if (from.pin && to.pin && straight != null) {
		const measured = ctx.travel.get(legKey(x.fact.id, y.fact.id));
		travel = measured
			? { minutes: measured.minutes, meters: measured.meters, mode: measured.mode, source: measured.source }
			: { ...estimateTravel(straight, ctx.travelMode), mode: ctx.travelMode, source: 'estimate' };
	}

	const missing: LegPair['missing'] = [];
	if (!travel) {
		if (!from.pin) missing.push(from.hasPlace ? 'from_pin' : 'from_place');
		if (!to.pin) missing.push(to.hasPlace ? 'to_pin' : 'to_place');
	}

	const requiredMinutes = travel ? travel.minutes + ctx.cfg.prepMinutes : null;
	const status: Leg['status'] =
		y.end <= ctx.now
			? 'past'
			: travel
				? gap < travel.minutes
					? 'insufficient'
					: gap < (requiredMinutes as number)
						? 'tight'
						: 'ok'
				: gap < ctx.cfg.unknownTravelCheckMinutes
					? 'unknown'
					: 'ok';

	return {
		from: x,
		to: y,
		missing,
		leg: { from: x.ref, to: y.ref, gapMinutes: gap, sameVenue, straightLineMeters: straight, travel, requiredMinutes, status },
	};
}

function tripText(t: TravelRef) {
	if (t.source === 'same_place') return 'both are at the same place, so there is no trip';
	const how = travelModeMeta(t.mode).label.toLowerCase();
	const where = t.source === 'google' ? 'by Google route' : 'a straight-line estimate';
	return `the trip takes about ${t.minutes} minutes (${how}, ${where})`;
}

const MISSING_TEXT = {
	from_place: 'the first date has no place',
	to_place: 'the second date has no place',
	from_pin: "the first date's place has no pin",
	to_pin: "the second date's place has no pin",
} as const;

export function transitionFindings(ctx: Context, legs: LegPair[]) {
	const out: Finding<'schedule.insufficient_travel' | 'schedule.tight_transition' | 'schedule.travel_unknown'>[] = [];
	for (const { leg, from, to, missing } of legs) {
		const subjects = {
			dateIds: [from.fact.id, to.fact.id],
			venueIds: sortedIds(from.fact.venueId, to.fact.venueId),
			personIds: sortedIds(from.fact.personId, to.fact.personId),
		};
		const between = `${leg.gapMinutes} minutes between the end of ${describe(leg.from)} (${leg.from.localEnd}) and the start of ${describe(leg.to)} (${leg.to.localStart})`;

		if ((leg.status === 'insufficient' || leg.status === 'tight') && leg.travel && leg.requiredMinutes != null) {
			const insufficient = leg.status === 'insufficient';
			const shortfall = (insufficient ? leg.travel.minutes : leg.requiredMinutes) - leg.gapMinutes;
			const data = {
				from: leg.from,
				to: leg.to,
				gapMinutes: leg.gapMinutes,
				prepMinutes: ctx.cfg.prepMinutes,
				travel: leg.travel,
				requiredMinutes: leg.requiredMinutes,
				shortfallMinutes: shortfall,
				sameVenue: leg.sameVenue,
				straightLineMeters: leg.straightLineMeters,
			};
			const common = {
				subjects,
				certainty: weakest(endCertainty(from), travelCertainty(leg.travel)),
				data,
			};
			const assumed = from.explicitEnd ? '' : assumedNote([leg.from], ctx.cfg.defaultDateMinutes);
			if (insufficient) {
				out.push({
					...common,
					id: `schedule.insufficient_travel:${from.fact.id}>${to.fact.id}`,
					type: 'schedule.insufficient_travel',
					rule: { id: 'schedule.insufficient_travel', version: 1 },
					severity: 'warning',
					explanation: `The gap between dates has to cover the trip. There are ${between}, but ${tripText(leg.travel)}: ${shortfall} minutes short.${assumed}`,
				});
			} else {
				out.push({
					...common,
					id: `schedule.tight_transition:${from.fact.id}>${to.fact.id}`,
					type: 'schedule.tight_transition',
					rule: { id: 'schedule.tight_transition', version: 1 },
					severity: 'info',
					explanation: `The gap between dates should cover the trip plus ${ctx.cfg.prepMinutes} minutes to get ready. There are ${between}; ${
						leg.travel.source === 'same_place'
							? `both are at the same place, so only the ${ctx.cfg.prepMinutes} minutes to get ready are needed`
							: `${tripText(leg.travel)}, so ${leg.requiredMinutes} minutes are needed`
					}: ${shortfall} short.${assumed}`,
				});
			}
		} else if (leg.status === 'unknown') {
			out.push({
				id: `schedule.travel_unknown:${from.fact.id}>${to.fact.id}`,
				type: 'schedule.travel_unknown',
				rule: { id: 'schedule.travel_unknown', version: 1 },
				severity: 'info',
				certainty: 'uncertain',
				subjects,
				explanation: `Dates less than ${ctx.cfg.unknownTravelCheckMinutes} minutes apart need a measurable trip. There are ${between}, but ${missing.map((m) => MISSING_TEXT[m]).join(' and ')}, so travel time is unknown.`,
				data: { from: leg.from, to: leg.to, gapMinutes: leg.gapMinutes, missing },
			});
		}
	}
	return out;
}

/** A trip the caller should measure (with Google) before evaluating. */
export type TravelRequest = { fromDateId: string; toDateId: string; from: LatLng; to: LatLng; departAt: number };

/** Upcoming legs between two different pinned places: the only ones worth a routing call. */
export function travelRequests(ctx: Context): TravelRequest[] {
	const out: TravelRequest[] = [];
	for (const { from, to, leg } of buildLegs(ctx)) {
		if (leg.status === 'past' || leg.sameVenue) continue;
		const a = placeOf(ctx, from).pin;
		const b = placeOf(ctx, to).pin;
		if (a && b) out.push({ fromDateId: from.fact.id, toDateId: to.fact.id, from: a, to: b, departAt: from.end });
	}
	return out;
}
