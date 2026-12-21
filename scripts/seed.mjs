// Fills the LOCAL dev database with fictional people, dates and places.
// Wipes local people, dates, places, history and reminders first; keeps settings
// (your home base). Never touches production.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const LOCAL_D1_ID = '00000000-0000-4000-8000-00000000d1d1';
const DAY = 86_400_000;
const HOUR = 3_600_000;
const now = Date.now();

/** Runs SQL against the local database and returns the first result's rows. */
function query(sql) {
	const out = execFileSync('npx', ['cf', 'd1', 'raw', LOCAL_D1_ID, '--local', '--sql', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
	return JSON.parse(out)[0]?.results?.rows ?? [];
}

/** A local wall-clock time `days` from today. */
function at(days, hour, minute = 0) {
	const d = new Date(now + days * DAY);
	d.setHours(hour, minute, 0, 0);
	return d.getTime();
}
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const q = (v) => (v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);

const RANK = { matched: 0, talking: 1, dating: 2, exclusive: 3, ghosted: -1, ended: -1 };

// All fictional: invented names and invented venues. Every person is tagged `sample`,
// which makes the app show a "Sample data" marker until they're deleted.
const people = [
	{ name: 'Maya R.', stage: 'dating', peak: 2, source: 'hinge', vibe: 5, met: -62, last: -2, nudge: 5, tags: ['funny', 'wine nerd'], notes: 'Sister is called Ines. Hates coriander. Wants to do the Sunday market.', ig: 'maya.r.makes' },
	{ name: 'Jordan K.', stage: 'talking', peak: 1, source: 'friends', vibe: 3, met: -30, last: -9, nudge: 5, tags: ['climber'], notes: "Met at Lena's birthday. Training for a half marathon." },
	{ name: 'Theo B.', stage: 'exclusive', peak: 3, source: 'bumble', vibe: 4, met: -190, last: -1, nudge: 3, tags: ['dog person', 'cooks'], notes: 'Dog is called Biscuit. Allergic to shellfish.' },
	{ name: 'Priya S.', stage: 'dating', peak: 2, source: 'raya', vibe: 4, met: -45, last: -4, nudge: 7, tags: ['jazz', 'early riser'], notes: 'Plays the double bass. Saturday gigs most weeks.' },
	{ name: 'Sam O.', stage: 'matched', peak: 0, source: 'hinge', vibe: null, met: -3, last: -3, nudge: 4, tags: [], notes: null },
	{ name: 'Noor A.', stage: 'talking', peak: 1, source: 'instagram', vibe: 4, met: -12, last: -1, nudge: 5, tags: ['film photography'], notes: 'Shoots on a Pentax. Wants to see the photography show.' },
	{ name: 'Elena V.', stage: 'ghosted', ghostedBy: 'them', peak: 2, source: 'tinder', vibe: 3, met: -120, last: -41, nudge: null, tags: [], notes: 'Three great dates, then nothing. Fair enough.' },
	{ name: 'Kofi M.', stage: 'ended', peak: 2, source: 'work', vibe: 3, met: -240, last: -96, nudge: null, tags: ['runner'], notes: 'Ended on good terms. Still say hi at conferences.' },
	{ name: 'Lucía F.', stage: 'matched', peak: 0, source: 'bumble', vibe: null, met: -6, last: -6, nudge: 4, tags: ['architect'], notes: null },
	{ name: 'Ren T.', stage: 'talking', peak: 1, source: 'bar', vibe: 4, met: -8, last: -6, nudge: 5, tags: ['karaoke'], notes: 'Met at the quiz. Their team won. Rematch owed.' },
	{ name: 'Imogen W.', stage: 'ghosted', ghostedBy: 'me', peak: 1, source: 'hinge', vibe: 2, met: -80, last: -70, nudge: null, tags: [], notes: 'Lovely, but no spark. I let it fade instead of saying so.' },
	{ name: 'Dev P.', stage: 'dating', peak: 2, source: 'gym', vibe: 3, met: -25, last: -11, nudge: 7, tags: ['bouldering'], notes: 'Same Tuesday bouldering slot.' },
].map((p, i) => ({ ...p, id: randomUUID(), position: i + 1 }));

const byName = Object.fromEntries(people.map((p) => [p.name.split(' ')[0], p]));

// Invented places. Pins are scattered around your home base (Settings → Home & travel)
// if one is set, so travel times look plausible; without one they stay unpinned.
// [name, area, metres east, metres north of home]
const venueRows = [
	['Vinyl & Vine', 'Old town', -900, -1100],
	['Crux Hall', 'By the canal', 2300, -2000],
	['Blue Lantern', 'Northside', 1200, 2900],
	['Ostrander', 'Museum quarter', 400, 1500],
	['Casa Pimiento', null, -300, -700],
	['Low Note', 'Downtown', 700, 1200],
	['Copper Owl', 'Beach road', -900, 600],
];
const [homeRow] = query("SELECT value FROM settings WHERE key = 'home'");
const home = homeRow ? JSON.parse(homeRow[0]) : null;
const pin = (east, north) =>
	home
		? {
				lat: Number((home.lat + north / 111_320).toFixed(6)),
				lng: Number((home.lng + east / (111_320 * Math.cos((home.lat * Math.PI) / 180))).toFixed(6)),
			}
		: { lat: null, lng: null };
const key = (name) => name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w && w !== 'the' && w !== 'and').join(' ');
const venues = venueRows.map(([name, area, east, north]) => ({ id: randomUUID(), name, area, ...pin(east, north) }));
const venueByName = Object.fromEntries(venues.map((v) => [v.name, v]));

// [person, title, days from today, hour, status, rating, spend, location, venue, hours long]
// Two dates name a place but aren't linked, so "Tidy up places" has something to do.
const outingRows = [
	['Maya', 'Natural wine at Vinyl & Vine', 0, 20, 'planned', null, null, null, 'Vinyl & Vine', 2.5],
	['Theo', 'Climbing at Crux Hall', 3, 11, 'planned', null, null, null, 'Crux Hall', null],
	['Priya', 'Late show at the Blue Lantern', 5, 21, 'planned', null, null, null, 'Blue Lantern', null],
	['Noor', 'Gallery late at the Ostrander', 8, 14, 'planned', null, null, null, 'Ostrander', null],
	['Dev', 'Ramen and a walk', -1, 19, 'planned', null, null, null, null, null],
	['Maya', 'Tapas at Casa Pimiento', -4, 21, 'done', 4, 62.5, null, 'Casa Pimiento', null],
	['Theo', "Cooking at Theo's", -6, 19, 'done', 5, 24, null, null, null],
	['Priya', 'Jazz at the Low Note', -9, 21, 'done', 5, 48, null, 'Low Note', 2],
	['Dev', 'Bouldering, then pints', -13, 19, 'done', 3, 18, null, 'Crux Hall', null],
	['Maya', 'Picnic in the park', -17, 13, 'done', 4, 15, null, null, null],
	['Jordan', 'Coffee that turned into lunch', -24, 11, 'done', 3, 21, null, null, null],
	['Theo', 'Sunday roast', -27, 13, 'done', 4, 55, null, null, null],
	['Elena', 'Cocktails at the Copper Owl', -48, 20, 'done', 4, 70, null, 'Copper Owl', null],
	['Elena', 'Comedy night', -55, 20, 'done', 5, 36, null, 'Low Note', null],
	['Theo', 'Weekend in Margate', -70, 10, 'done', 5, 210, null, null, null],
	['Kofi', 'Dinner at Ember & Salt', -110, 20, 'done', 3, 120, 'Harbour side', null, null],
	['Imogen', 'Drinks at the Gilded Pike', -76, 20, 'done', 2, 28, null, null, null],
	['Theo', 'First date: pizza', -185, 19, 'done', 4, 34, null, null, null],
	['Kofi', 'Gallery late', -150, 18, 'done', 4, 12, null, 'Ostrander', null],
	['Elena', 'First drink', -62, 19, 'done', 3, 22, null, 'Copper Owl', null],
	['Priya', 'Markets and mezcal', -40, 15, 'done', 4, 40, null, null, null],
	['Maya', 'Cinema: double bill', -33, 18, 'cancelled', null, null, null, null, null],
];

const outings = outingRows.map(([who, title, days, hour, status, rating, spend, location, venue, hours]) => {
	const startsAt = at(days, hour, days === 0 ? 30 : 0);
	return {
		id: randomUUID(),
		personId: byName[who].id,
		personName: byName[who].name,
		title,
		startsAt,
		endsAt: hours ? startsAt + hours * HOUR : null,
		status,
		rating,
		spend,
		location,
		venueId: venue ? venueByName[venue].id : null,
		remind: status === 'planned' ? 120 : null,
	};
});

// History: each person climbs the pipeline to their furthest stage between meeting
// and last contact, then exits if they're ghosted or ended.
const FORWARD = ['matched', 'talking', 'dating', 'exclusive'];
const events = [];
for (const p of people) {
	const met = at(p.met, 12);
	const last = at(p.last, 12);
	const path = FORWARD.slice(0, Math.max(0, p.peak) + 1);
	events.push({ personId: p.id, kind: 'created', fromStage: null, toStage: 'matched', at: met });
	path.slice(1).forEach((stage, i) => {
		const when = met + ((last - met) * (i + 1)) / (path.length + 1);
		events.push({ personId: p.id, kind: 'stage', fromStage: path[i], toStage: stage, at: Math.round(when) });
	});
	if (p.stage === 'ghosted' || p.stage === 'ended') {
		events.push({ personId: p.id, kind: 'stage', fromStage: path[path.length - 1], toStage: p.stage, ghostedBy: p.ghostedBy ?? null, at: last + 5 * DAY });
	}
	if (p.last > p.met) events.push({ personId: p.id, kind: 'contact', fromStage: null, toStage: null, at: last });
}

const reminders = [];
for (const o of outings) {
	if (o.status !== 'planned' || o.remind == null) continue;
	const due = o.startsAt - o.remind * 60_000;
	if (due > now) reminders.push({ kind: 'outing', personId: o.personId, outingId: o.id, message: `${o.title} with ${o.personName}`, dueAt: due, firedAt: null });
}
for (const p of people) {
	if (!p.nudge || p.stage === 'ghosted' || p.stage === 'ended') continue;
	const dueAt = at(p.last, 12) + p.nudge * DAY;
	reminders.push({
		kind: 'nudge',
		personId: p.id,
		outingId: null,
		message: `You haven't spoken to ${p.name} in ${p.nudge} days`,
		dueAt,
		// Already-due nudges show up as fired so the inbox has something in it.
		firedAt: dueAt <= now ? dueAt : null,
	});
}
reminders.push({ kind: 'custom', personId: byName.Priya.id, outingId: null, message: 'Get tickets for the Blue Lantern before they sell out', dueAt: at(1, 10), firedAt: null });

const sql = [
	'DELETE FROM person_events;',
	'DELETE FROM reminders;',
	'DELETE FROM outings;',
	'DELETE FROM venues;',
	'DELETE FROM people;',
	...people.map(
		(p) =>
			`INSERT INTO people (id, name, source, stage, ghosted_by, peak_rank, position, vibe, instagram, met_on, tags, notes, nudge_every_days, last_contacted_at, created_at, updated_at) VALUES (${[
				p.id, p.name, p.source, p.stage, p.ghostedBy ?? null, Math.max(p.peak, RANK[p.stage]), p.position, p.vibe, p.ig ?? null, isoDay(at(p.met, 12)), JSON.stringify(['sample', ...p.tags]), p.notes, p.nudge, at(p.last, 12), at(p.met, 12), now,
			].map(q).join(', ')});`,
	),
	...venues.map(
		(v) =>
			`INSERT INTO venues (id, name, name_key, area, lat, lng, provider) VALUES (${[
				v.id, v.name, key(v.name), v.area, v.lat, v.lng, v.lat == null ? null : 'manual',
			].map(q).join(', ')});`,
	),
	...outings.map(
		(o) =>
			`INSERT INTO outings (id, person_id, title, starts_at, ends_at, location, venue_id, status, rating, spend, remind_minutes_before) VALUES (${[
				o.id, o.personId, o.title, o.startsAt, o.endsAt, o.location, o.venueId, o.status, o.rating, o.spend, o.remind,
			].map(q).join(', ')});`,
	),
	...events.map(
		(e) =>
			`INSERT INTO person_events (id, person_id, kind, from_stage, to_stage, ghosted_by, at) VALUES (${[
				randomUUID(), e.personId, e.kind, e.fromStage, e.toStage, e.ghostedBy ?? null, e.at,
			].map(q).join(', ')});`,
	),
	...reminders.map(
		(r) =>
			`INSERT INTO reminders (id, kind, person_id, outing_id, message, due_at, fired_at) VALUES (${[
				randomUUID(), r.kind, r.personId, r.outingId, r.message, r.dueAt, r.firedAt,
			].map(q).join(', ')});`,
	),
].join('\n');

execFileSync('npx', ['cf', 'd1', 'raw', LOCAL_D1_ID, '--local', '--sql', sql], { stdio: ['ignore', 'ignore', 'inherit'] });
console.log(
	`Seeded ${people.length} people, ${venues.length} places${home ? ' (pinned around your home base)' : ''}, ${outings.length} dates, ${events.length} history entries and ${reminders.length} reminders (all fictional).`,
);
console.log('Sign in again (or make any change) so the reminder alarm picks up the new rows.');
