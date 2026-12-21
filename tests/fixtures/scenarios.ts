import type { EngineInput, FindingType } from '../../src/lib/rules';
import { DAY, date, input, NOW, PINS, trip, venue, VENUES } from './rules';

// Named situations, one per requirement. Each lists the finding types (with severity and
// certainty) it must produce, so the demo is also a test. All people and places are fictional.

export type Scenario = {
	name: string;
	requirement: string;
	input: EngineInput;
	/** "type severity/certainty" for every finding, in the engine's order. */
	expect: `${FindingType} ${string}/${string}`[];
	/** Also run the data readiness checks on this input. */
	data?: `${FindingType} ${string}/${string}`[];
};

export const SCENARIOS: Scenario[] = [
	{
		name: 'Double booking on Saturday',
		requirement: '2/4. Overlapping dates (confirmed)',
		input: input({
			dates: [
				date('maya-sat', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', venueId: 'v-owl', personId: 'maya', personName: 'Maya R.', title: 'Supper' }),
				date('jordan-sat', { start: '2026-12-05 20:30', end: '2026-12-05 22:30', venueId: 'v-lantern', personId: 'jordan', personName: 'Jordan K.', title: 'Gig' }),
			],
		}),
		expect: ['schedule.overlap critical/confirmed'],
	},
	{
		name: 'A clash that depends on how long dinner runs',
		requirement: '2/4. Overlapping dates (estimated from the usual length)',
		input: input({
			dates: [
				date('ren-thu', { start: '2026-12-10 19:00', venueId: 'v-owl', personId: 'ren', personName: 'Ren T.', title: 'Dinner' }),
				date('lucia-thu', { start: '2026-12-10 20:30', end: '2026-12-10 22:00', venueId: 'v-lantern', personId: 'lucia', personName: 'Lucía F.', title: 'Drinks' }),
			],
		}),
		expect: ['schedule.overlap warning/estimated'],
	},
	{
		name: 'Not enough time to cross town on Friday',
		requirement: '4. Insufficient travel time (Google route)',
		input: input({
			dates: [
				date('priya-fri', { start: '2026-12-04 18:00', end: '2026-12-04 20:00', venueId: 'v-owl', personId: 'priya', personName: 'Priya S.', title: 'Early drinks' }),
				date('noor-fri', { start: '2026-12-04 20:15', venueId: 'v-harbour', personId: 'noor', personName: 'Noor A.', title: 'Late dinner' }),
			],
			travel: [trip('priya-fri', 'noor-fri', 35, 16_200)],
		}),
		expect: ['schedule.insufficient_travel warning/estimated'],
	},
	{
		name: 'Two dates at one bar, ten minutes apart',
		requirement: '4. Preparation time; 3. same place, same day',
		input: input({
			dates: [
				date('dev-sun', { start: '2026-12-06 17:00', end: '2026-12-06 18:50', venueId: 'v-lantern', personId: 'dev', personName: 'Dev P.', title: 'Pints' }),
				date('sam-sun', { start: '2026-12-06 19:00', venueId: 'v-lantern', personId: 'sam', personName: 'Sam O.', title: 'Quiz night' }),
			],
		}),
		expect: [
			'venue.repeat warning/confirmed',
			'venue.repeat warning/confirmed',
			'schedule.tight_transition info/confirmed',
		],
	},
	{
		name: "A place with no pin, so travel can't be checked",
		requirement: '4. Logistical concern with missing data (uncertain)',
		input: input({
			dates: [
				date('dev-wed', { start: '2026-12-03 18:00', end: '2026-12-03 19:30', venueId: 'v-lownote', personId: 'dev', personName: 'Dev P.', title: 'Jazz' }),
				date('sam-wed', { start: '2026-12-03 20:00', venueId: 'v-lantern', personId: 'sam', personName: 'Sam O.', title: 'Drinks' }),
			],
		}),
		expect: ['schedule.travel_unknown info/uncertain'],
		// Soonest date first: Low Note's 18:00 date before the 20:00 one with no end time.
		data: ['data.venue_unpinned info/confirmed', 'data.missing_end_time info/confirmed'],
	},
	{
		name: 'Back to the Copper Owl twelve days later, with someone else',
		requirement: '3. Venue repetition at a small, intimate place',
		input: input({
			dates: [
				date('elena-nov', { start: '2026-11-22 19:00', end: '2026-11-22 21:00', venueId: 'v-owl', personId: 'elena', personName: 'Elena V.', status: 'done', title: 'First drink' }),
				date('maya-dec', { start: '2026-12-04 19:00', end: '2026-12-04 21:00', venueId: 'v-owl', personId: 'maya', personName: 'Maya R.', title: 'Supper' }),
			],
			subjects: ['maya-dec'],
		}),
		expect: ['venue.repeat warning/confirmed'],
	},
	{
		name: 'A small wine bar nine days later, by its reported rating',
		requirement: '3. Venue repetition: intimate, estimated from the review count you reported',
		input: input({
			venues: [
				venue('v-fig', {
					name: 'Little Fig',
					...PINS.lantern,
					provider: 'google',
					providerPlaceId: 'g-fig',
					geocodedAt: NOW - 2 * DAY,
					placeSignals: { types: ['wine_bar', 'bar'], primaryType: 'wine_bar', fetchedAt: NOW - 2 * DAY },
					publicRating: 4.8,
					publicReviewCount: 38,
					ratingReportedAt: NOW - 10 * DAY,
				}),
			],
			dates: [
				date('noor-fig', { start: '2026-11-26 19:00', end: '2026-11-26 21:00', venueId: 'v-fig', personId: 'noor', personName: 'Noor A.', status: 'done' }),
				date('lucia-fig', { start: '2026-12-05 19:00', end: '2026-12-05 21:00', venueId: 'v-fig', personId: 'lucia', personName: 'Lucía F.' }),
			],
			subjects: ['lucia-fig'],
		}),
		expect: ['venue.repeat warning/confirmed'],
	},
	{
		name: 'A big brasserie a week later, by its reported rating',
		requirement: '3. Venue repetition: popular and public, from the review count you reported',
		input: input({
			venues: [venue('v-hall', { name: 'Grand Hall Brasserie', ...PINS.owl, provider: 'manual', publicRating: 4.2, publicReviewCount: 4200, ratingReportedAt: NOW - 5 * DAY })],
			dates: [
				date('kofi-hall', { start: '2026-11-28 13:00', end: '2026-11-28 15:00', venueId: 'v-hall', personId: 'kofi', personName: 'Kofi M.', status: 'done' }),
				date('ren-hall', { start: '2026-12-05 13:00', end: '2026-12-05 15:00', venueId: 'v-hall', personId: 'ren', personName: 'Ren T.' }),
			],
			subjects: ['ren-hall'],
		}),
		expect: ['venue.repeat info/confirmed'],
	},
	{
		name: 'The same park a week apart',
		requirement: '3. Venue repetition at a busy public place (Google type)',
		input: input({
			dates: [
				date('theo-park', { start: '2026-11-29 12:00', end: '2026-11-29 14:00', venueId: 'v-park', personId: 'theo', personName: 'Theo B.', status: 'done', title: 'Picnic' }),
				date('ren-park', { start: '2026-12-06 12:00', end: '2026-12-06 14:00', venueId: 'v-park', personId: 'ren', personName: 'Ren T.', title: 'Walk' }),
			],
			subjects: ['ren-park'],
		}),
		expect: ['venue.repeat info/confirmed'],
	},
	{
		name: 'The same place, saved twice and once in free text',
		requirement: '1/3. Duplicate places and unlinked visits (uncertain)',
		input: input({
			venues: [VENUES.owl, venue('v-owl-2', { name: 'The Copper Owl', ...PINS.owlNextDoor, provider: 'manual' })],
			dates: [
				date('maya-owl', { start: '2026-12-04 19:00', end: '2026-12-04 21:00', venueId: 'v-owl', personId: 'maya', personName: 'Maya R.' }),
				date('elena-owl2', { start: '2026-11-01 19:00', end: '2026-11-01 21:00', venueId: 'v-owl-2', personId: 'elena', personName: 'Elena V.', status: 'done' }),
				date('kofi-text', { start: '2026-10-01 19:00', end: '2026-10-01 21:00', title: 'Drinks at Copper Owl', personId: 'kofi', personName: 'Kofi M.', status: 'done' }),
			],
			subjects: ['maya-owl'],
		}),
		expect: ['venue.possible_repeat info/uncertain'],
		data: ['data.unlinked_place info/confirmed', 'data.venue_duplicate info/uncertain'],
	},
	{
		name: '19:00 in London and 20:00 in Paris',
		requirement: '2. Time zones: the same moment, so a clash',
		input: input({
			dates: [
				date('london', { start: '2026-12-12 19:00', end: '2026-12-12 21:00', personId: 'a', personName: 'Maya R.', title: 'London supper' }),
				date('paris', { start: '2026-12-12 20:00', end: '2026-12-12 22:00', tz: 'Europe/Paris', personId: 'b', personName: 'Noor A.', title: 'Paris supper' }),
			],
		}),
		expect: ['schedule.overlap critical/confirmed'],
	},
	{
		name: '19:00 in London and 19:00 in New York',
		requirement: '2. Time zones: the same clock time, five hours apart, no clash',
		input: input({
			dates: [
				date('london', { start: '2026-12-12 19:00', end: '2026-12-12 21:00', personId: 'a', title: 'London supper' }),
				date('nyc', { start: '2026-12-12 19:00', end: '2026-12-12 21:00', tz: 'America/New_York', personId: 'b', title: 'New York supper' }),
			],
		}),
		expect: [],
	},
	{
		name: 'A calm week',
		requirement: '5. No invented findings',
		input: input({
			dates: [
				date('a', { start: '2026-12-02 19:00', end: '2026-12-02 21:00', venueId: 'v-owl', personId: 'a' }),
				date('b', { start: '2026-12-09 19:00', end: '2026-12-09 21:00', venueId: 'v-lantern', personId: 'b' }),
			],
		}),
		expect: [],
		data: [],
	},
];
