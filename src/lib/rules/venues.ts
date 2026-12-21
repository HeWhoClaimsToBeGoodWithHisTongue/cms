import { calendarDaysBetween } from '../time';
import { matchVenue, nameSimilarity, venueNameFromTitle, type VenueLike } from '../venue-identity';
import { daysApart, sortedIds, usablePin, venueRef, type Context, type DateInfo } from './context';
import { classifyVenueScale } from './scale';
import { RULES, type Finding, type VenueFact, type VisitRef } from './types';

// Venue rules: the same place chosen for different dates, and dates at places that are
// probably the same one saved twice or only named in free text.

/** How `other` sits relative to `subject`, with intervals counted in the subject's zone. */
export function visitRef(subject: DateInfo, other: DateInfo): VisitRef {
	return {
		dateId: other.fact.id,
		personId: other.fact.personId,
		personName: other.fact.personName ?? null,
		startsAt: other.start,
		status: other.fact.status,
		samePerson: other.fact.personId === subject.fact.personId,
		daysApart: daysApart(subject.start, other.start),
		calendarDaysApart: Math.abs(calendarDaysBetween(subject.start, other.start, subject.ref.timeZone)),
	};
}

const byStart = (a: VisitRef, b: VisitRef) => a.startsAt - b.startsAt || (a.dateId < b.dateId ? -1 : 1);

function plural(n: number, word: string) {
	return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function venueRepeatFindings(ctx: Context): Finding<'venue.repeat'>[] {
	const out: Finding<'venue.repeat'>[] = [];
	for (const id of [...ctx.subjects].sort()) {
		const s = ctx.dates.get(id);
		if (!s?.active || !s.fact.venueId) continue;
		const venue = ctx.venues.get(s.fact.venueId);
		if (!venue) continue;

		const visits = ctx.ordered.filter((d) => d !== s && d.fact.venueId === venue.id).map((d) => visitRef(s, d));
		if (visits.length === 0) continue;

		const previous = visits.filter((v) => v.startsAt < s.start || (v.startsAt === s.start && v.dateId < s.fact.id));
		const upcoming = visits.filter((v) => !previous.includes(v));
		previous.sort((a, b) => byStart(b, a));
		upcoming.sort(byStart);

		const others = visits.filter((v) => !v.samePerson);
		const nearest =
			[...others].sort((a, b) => a.daysApart - b.daysApart || a.startsAt - b.startsAt || (a.dateId < b.dateId ? -1 : 1))[0] ?? null;
		const sameDayOtherPerson = others.some((v) => v.calendarDaysApart === 0);
		const scale = classifyVenueScale(venue, ctx.now, ctx.cfg);
		const recentAtIntimate =
			nearest != null && nearest.daysApart <= ctx.cfg.recentRepeatDays && scale.scale === 'intimate' && scale.certainty !== 'uncertain';
		const historical = s.end <= ctx.now;
		const severity = !historical && (sameDayOtherPerson || recentAtIntimate) ? 'warning' : 'info';

		const people = new Set(others.map((v) => v.personId));
		const parts = [
			`${venue.name} has ${plural(visits.length, 'other date')} that ${visits.length === 1 ? "isn't" : "aren't"} cancelled: ${previous.length} before this one and ${upcoming.length} after.`,
		];
		if (nearest) {
			parts.push(
				`${people.size} other ${people.size === 1 ? 'person' : 'people'}; the nearest visit with someone else is ${nearest.daysApart} days away (${nearest.calendarDaysApart === 0 ? 'the same day' : plural(nearest.calendarDaysApart, 'calendar day')}${nearest.personName ? `, with ${nearest.personName}` : ''}).`,
			);
		} else {
			parts.push('All of them are with the same person.');
		}
		parts.push(`Scale: ${scale.scale} (${scale.certainty}). ${scale.reason}`);
		if (severity === 'warning') {
			parts.push(
				sameDayOtherPerson
					? 'Raised to a warning: someone else is there the same day.'
					: `Raised to a warning: a visit with someone else within ${ctx.cfg.recentRepeatDays} days at a small, intimate place.`,
			);
		}
		if (historical) parts.push('This date is over.');

		out.push({
			id: `venue.repeat:${s.fact.id}`,
			type: 'venue.repeat',
			rule: { id: 'venue.repeat', version: RULES['venue.repeat'].version },
			severity,
			certainty: 'confirmed',
			subjects: {
				dateIds: [s.fact.id, ...visits.map((v) => v.dateId).sort()],
				venueIds: [venue.id],
				personIds: sortedIds(s.fact.personId, ...visits.map((v) => v.personId)),
			},
			explanation: parts.join(' '),
			data: {
				venue: venueRef(venue, ctx.now, ctx.cfg),
				subject: s.ref,
				previous,
				upcoming,
				otherPeople: people.size,
				nearestOtherPerson: nearest,
				sameDayOtherPerson,
				scale,
				recentRepeatDays: ctx.cfg.recentRepeatDays,
				historical,
			},
		});
	}
	return out;
}

function likeOf(ctx: Context, v: VenueFact): VenueLike {
	const pin = usablePin(v, ctx.now, ctx.cfg);
	return { id: v.id, name: v.name, aliases: v.aliases, lat: pin?.lat, lng: pin?.lng, provider: v.provider, providerPlaceId: v.providerPlaceId };
}

/** Name similarity at or above this counts a free-text place as naming a saved one. */
const FREE_TEXT_SIMILARITY = 0.9;

export function possibleRepeatFindings(ctx: Context): Finding<'venue.possible_repeat'>[] {
	const out: Finding<'venue.possible_repeat'>[] = [];
	const allVenues = [...ctx.venues.values()].sort((a, b) => (a.id < b.id ? -1 : 1));

	for (const id of [...ctx.subjects].sort()) {
		const s = ctx.dates.get(id);
		if (!s?.active || !s.fact.venueId) continue;
		const venue = ctx.venues.get(s.fact.venueId);
		if (!venue) continue;
		const matches: Finding<'venue.possible_repeat'>['data']['matches'] = [];

		for (const other of allVenues) {
			if (other.id === venue.id) continue;
			const m = matchVenue(likeOf(ctx, venue), likeOf(ctx, other));
			if (!m || m.level === 'possible') continue;
			for (const d of ctx.ordered) {
				if (d === s || d.fact.venueId !== other.id) continue;
				matches.push({ ...visitRef(s, d), via: 'similar_place', otherVenueId: other.id, label: other.name, reason: m.reason });
			}
		}

		const names = [venue.name, ...venue.aliases];
		for (const d of ctx.ordered) {
			if (d === s || d.fact.venueId) continue;
			const text = d.fact.location?.trim() || venueNameFromTitle(d.fact.title ?? '');
			if (!text) continue;
			const similarity = Math.max(...names.map((n) => nameSimilarity(text, n)));
			if (similarity < FREE_TEXT_SIMILARITY) continue;
			matches.push({
				...visitRef(s, d),
				via: 'free_text',
				otherVenueId: null,
				label: text,
				reason: similarity === 1 ? 'Same name, in free text' : 'Very similar name, in free text',
			});
		}

		if (matches.length === 0) continue;
		matches.sort((a, b) => a.startsAt - b.startsAt || (a.dateId < b.dateId ? -1 : 1));
		out.push({
			id: `venue.possible_repeat:${s.fact.id}`,
			type: 'venue.possible_repeat',
			rule: { id: 'venue.possible_repeat', version: 1 },
			severity: 'info',
			certainty: 'uncertain',
			subjects: {
				dateIds: [s.fact.id, ...matches.map((m) => m.dateId).sort()],
				venueIds: sortedIds(venue.id, ...matches.map((m) => m.otherVenueId)),
				personIds: sortedIds(s.fact.personId, ...matches.map((m) => m.personId)),
			},
			explanation: `${plural(matches.length, 'other date')} may be at ${venue.name} too, but ${matches.length === 1 ? "isn't" : "aren't"} linked to it: ${matches
				.map((m) => `${m.label} (${m.reason.toLowerCase()}, ${m.daysApart} days away)`)
				.join('; ')}. Matching on names and distance can be wrong.`,
			data: { venue: venueRef(venue, ctx.now, ctx.cfg), subject: s.ref, matches },
		});
	}
	return out;
}

/** Every visit to a place in order, with the gap since the one before: its history at a glance. */
export function venueVisitIntervals(visits: { dateId: string; personId: string; startsAt: number; timeZone: string }[]) {
	const sorted = [...visits].sort((a, b) => a.startsAt - b.startsAt || (a.dateId < b.dateId ? -1 : 1));
	return sorted.map((v, i) => {
		const prev = sorted[i - 1];
		return {
			...v,
			daysSincePrevious: prev ? daysApart(prev.startsAt, v.startsAt) : null,
			calendarDaysSincePrevious: prev ? calendarDaysBetween(prev.startsAt, v.startsAt, v.timeZone) : null,
			samePersonAsPrevious: prev ? prev.personId === v.personId : null,
		};
	});
}
