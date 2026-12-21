import { pinOf } from '../geo';
import { matchVenue, venueNameFromTitle, type VenueLike } from '../venue-identity';
import { usablePin, venueRef, type Context } from './context';
import { classifyVenueScale } from './scale';
import type { Finding, VenueFact } from './types';

// Data readiness: what in the records stops the other rules from being sure. These look
// at everything in the input, not just the subjects.

function likeOf(ctx: Context, v: VenueFact): VenueLike {
	const pin = usablePin(v, ctx.now, ctx.cfg);
	return { id: v.id, name: v.name, aliases: v.aliases, lat: pin?.lat, lng: pin?.lng, provider: v.provider, providerPlaceId: v.providerPlaceId };
}

export function dataFindings(ctx: Context): Finding[] {
	const out: Finding[] = [];
	const dates = [...ctx.dates.values()].sort((a, b) => a.start - b.start || (a.fact.id < b.fact.id ? -1 : 1));

	for (const d of dates) {
		const f = d.fact;
		const subjects = { dateIds: [f.id], venueIds: f.venueId ? [f.venueId] : [], personIds: [f.personId] };
		const upcomingPlanned = d.active && f.status === 'planned' && d.start > ctx.now;

		if (f.endsAt != null && f.endsAt <= f.startsAt) {
			out.push({
				id: `data.invalid_window:${f.id}`,
				type: 'data.invalid_window',
				rule: { id: 'data.invalid_window', version: 1 },
				severity: 'warning',
				certainty: 'confirmed',
				subjects,
				explanation: `A date must end after it starts. This one starts ${d.ref.localStart} and has an end time at or before that, so the usual length is used instead.`,
				data: { dateId: f.id, startsAt: f.startsAt, endsAt: f.endsAt },
			});
		}
		if (upcomingPlanned && !d.explicitEnd) {
			out.push({
				id: `data.missing_end_time:${f.id}`,
				type: 'data.missing_end_time',
				rule: { id: 'data.missing_end_time', version: 1 },
				severity: 'info',
				certainty: 'confirmed',
				subjects,
				explanation: `Clashes are only certain when both dates have an end time. This one (${d.ref.localStart}) has none, so it's assumed to last ${ctx.cfg.defaultDateMinutes} minutes.`,
				data: { date: d.ref },
			});
		}
		if (upcomingPlanned && d.ref.timeZoneSource === 'fallback') {
			out.push({
				id: `data.time_zone_assumed:${f.id}`,
				type: 'data.time_zone_assumed',
				rule: { id: 'data.time_zone_assumed', version: 1 },
				severity: 'info',
				certainty: 'confirmed',
				subjects,
				explanation: `Neither the date nor its place has a time zone, so its local time is read in ${d.ref.timeZone}.`,
				data: { date: d.ref },
			});
		}
		if (d.active && !f.venueId) {
			const text = f.location?.trim() || null;
			const fromTitle = venueNameFromTitle(f.title ?? '');
			const named = text ?? fromTitle;
			if (named) {
				out.push({
					id: `data.unlinked_place:${f.id}`,
					type: 'data.unlinked_place',
					rule: { id: 'data.unlinked_place', version: 1 },
					severity: 'info',
					certainty: 'confirmed',
					subjects,
					explanation: `Repeats and travel are only checked for saved places. This date names "${named}" ${text ? 'as its place' : 'in its title'} but isn't linked to one.`,
					data: { dateId: f.id, text: named, suggestedName: fromTitle ?? named },
				});
			}
		}
	}

	const venues = [...ctx.venues.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
	for (const v of venues) {
		if (usablePin(v, ctx.now, ctx.cfg)) continue;
		const at = dates.filter((d) => d.active && d.fact.venueId === v.id);
		if (at.length === 0) continue;
		const expired = v.provider === 'google' && pinOf(v) != null;
		out.push({
			id: `data.venue_unpinned:${v.id}`,
			type: 'data.venue_unpinned',
			rule: { id: 'data.venue_unpinned', version: 1 },
			severity: 'info',
			certainty: 'confirmed',
			subjects: { dateIds: at.map((d) => d.fact.id), venueIds: [v.id], personIds: [...new Set(at.map((d) => d.fact.personId))].sort() },
			explanation: expired
				? `${v.name}'s Google pin is past the ${ctx.cfg.cachedContentMaxDays}-day cache limit, so travel to and from it can't be measured until it's refreshed.`
				: `${v.name} has no pin, so travel to and from its ${at.length} date${at.length === 1 ? '' : 's'} can't be measured.`,
			data: {
				venue: venueRef(v, ctx.now, ctx.cfg),
				dates: at.length,
				upcoming: at.filter((d) => d.start > ctx.now).length,
				reason: expired ? 'expired_google_pin' : 'no_pin',
			},
		});
	}

	for (const v of venues) {
		const at = dates.filter((d) => d.active && d.fact.venueId === v.id);
		if (at.length < 2) continue;
		const scale = classifyVenueScale(v, ctx.now, ctx.cfg);
		if (scale.scale !== 'unknown') continue;
		out.push({
			id: `data.venue_scale_unknown:${v.id}`,
			type: 'data.venue_scale_unknown',
			rule: { id: 'data.venue_scale_unknown', version: 1 },
			severity: 'info',
			certainty: 'confirmed',
			subjects: { dateIds: at.map((d) => d.fact.id), venueIds: [v.id], personIds: [...new Set(at.map((d) => d.fact.personId))].sort() },
			explanation: `${v.name} has ${at.length} dates, but nothing says whether it's busy and public or small and intimate (${scale.reason.replace(/\.$/, '').toLowerCase()}). Report its public rating and review count, or say what it's like, so repeat visits there can be judged.`,
			data: { venue: venueRef(v, ctx.now, ctx.cfg), dates: at.length, scale },
		});
	}

	for (let i = 0; i < venues.length; i++) {
		for (let j = i + 1; j < venues.length; j++) {
			const m = matchVenue(likeOf(ctx, venues[i]), likeOf(ctx, venues[j]));
			if (!m || m.level === 'possible') continue;
			out.push({
				id: `data.venue_duplicate:${venues[i].id}+${venues[j].id}`,
				type: 'data.venue_duplicate',
				rule: { id: 'data.venue_duplicate', version: 1 },
				severity: 'info',
				certainty: m.level === 'same' ? 'estimated' : 'uncertain',
				subjects: { dateIds: [], venueIds: [venues[i].id, venues[j].id], personIds: [] },
				explanation: `${venues[i].name} and ${venues[j].name} look like one place saved twice (${m.reason}). Merging them would let repeat checks see every visit.`,
				data: {
					a: venueRef(venues[i], ctx.now, ctx.cfg),
					b: venueRef(venues[j], ctx.now, ctx.cfg),
					level: m.level,
					similarity: Math.round(m.similarity * 100) / 100,
					distanceM: m.distanceM == null ? null : Math.round(m.distanceM),
					reason: m.reason,
				},
			});
		}
	}
	return out;
}
