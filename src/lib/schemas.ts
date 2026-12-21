import { z } from 'zod';
import { GHOSTED_BY_IDS, OUTING_STATUS_IDS, SOURCE_IDS, STAGE_IDS, TRAVEL_MODE_IDS, VENUE_PROVIDERS, VENUE_SCALE_IDS } from './domain';
import { isTimeZone } from './time';

// Input schemas shared by Astro Actions (server validation) and TanStack Form (client validation).

const optionalText = (max: number) => z.string().trim().max(max).nullish();
const isoDate = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
	.nullish();
const rating = z.number().int().min(1).max(5).nullish();
/** An IANA zone name the runtime recognises. */
export const timeZoneName = z.string().refine(isTimeZone, 'Unknown time zone');

// Base shapes carry no defaults: Zod 4's .partial() would otherwise fill them in
// and a patch would silently reset untouched fields.
const personBase = z.object({
	name: z.string().trim().min(1, 'Give them a name').max(80),
	nickname: optionalText(40),
	source: z.enum(SOURCE_IDS),
	stage: z.enum(STAGE_IDS),
	/** Only kept while the stage is Ghosted. */
	ghostedBy: z.enum(GHOSTED_BY_IDS).nullish(),
	vibe: rating,
	phone: optionalText(40),
	instagram: optionalText(60),
	birthday: isoDate,
	metOn: isoDate,
	tags: z.array(z.string().trim().min(1).max(24)).max(12),
	notes: optionalText(5000),
	nudgeEveryDays: z.number().int().min(1).max(365).nullish(),
});

export const personInput = personBase.extend({ tags: personBase.shape.tags.default([]) });
export type PersonInput = z.infer<typeof personInput>;

export const personPatch = personBase.partial().extend({ id: z.string().min(1) });

export const movePersonInput = z.object({
	id: z.string().min(1),
	stage: z.enum(STAGE_IDS),
	position: z.number(),
	/** Moving into (or within) Ghosted: who went quiet. Left out, a move into Ghosted leaves it unsaid. */
	ghostedBy: z.enum(GHOSTED_BY_IDS).nullish(),
});

const outingBase = z.object({
	personId: z.string().min(1, 'Who is it with?'),
	title: z.string().trim().min(1, 'What are you doing?').max(120),
	startsAt: z.number().int().positive(),
	endsAt: z.number().int().positive().nullish(),
	/** The zone the times were entered in, so they read back the same wherever you are. */
	timeZone: timeZoneName.nullish(),
	location: optionalText(160),
	venueId: z.string().min(1).nullish(),
	status: z.enum(OUTING_STATUS_IDS),
	rating,
	spend: z.number().min(0).max(1_000_000).nullish(),
	notes: optionalText(5000),
	remindMinutesBefore: z.number().int().min(0).max(10_080).nullish(),
});
const endsAfterStart = (o: { startsAt?: number; endsAt?: number | null }) =>
	o.endsAt == null || o.startsAt == null || o.endsAt > o.startsAt;
const endsAfterStartIssue = { message: 'The end time has to be after the start', path: ['endsAt'] };

export const outingInput = outingBase
	.extend({ status: outingBase.shape.status.default('planned') })
	.refine(endsAfterStart, endsAfterStartIssue);
export type OutingInput = z.infer<typeof outingInput>;

export const outingPatch = outingBase
	.partial()
	.extend({ id: z.string().min(1) })
	.refine(endsAfterStart, endsAfterStartIssue);

export const reminderInput = z.object({
	personId: z.string().min(1).nullish(),
	message: z.string().trim().min(1, 'Remind you about what?').max(280),
	dueAt: z.number().int().positive(),
});

export const rangeInput = z.object({
	from: z.number().int(),
	to: z.number().int(),
});

export const idInput = z.object({ id: z.string().min(1) });

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

const venueBase = z.object({
	name: z.string().trim().min(1, 'Name the place').max(120),
	address: optionalText(240),
	area: optionalText(80),
	lat: latitude.nullish(),
	lng: longitude.nullish(),
	provider: z.enum(VENUE_PROVIDERS).nullish(),
	providerPlaceId: z.string().trim().min(1).max(300).nullish(),
	category: optionalText(60),
	notes: optionalText(2000),
	timeZone: timeZoneName.nullish(),
	scale: z.enum(VENUE_SCALE_IDS).nullish(),
	/** Google's place types, passed through from Place Details. */
	placeSignals: z
		.object({
			types: z.array(z.string().max(60)).max(40),
			primaryType: z.string().max(60).nullable(),
			fetchedAt: z.number().int().positive(),
		})
		.nullish(),
	/** The public star rating you looked up, 0–5 to one decimal. */
	publicRating: z
		.number()
		.min(0, 'Ratings run from 0 to 5')
		.max(5, 'Ratings run from 0 to 5')
		.refine((n) => Math.round(n * 10) === n * 10, 'One decimal place, like 4.3')
		.nullish(),
	/** How many reviews that rating is based on. */
	publicReviewCount: z.number().int('A whole number').min(0).max(10_000_000).nullish(),
});
const pinComplete = (v: { lat?: number | null; lng?: number | null }) => (v.lat == null) === (v.lng == null);
const pinIssue = { message: 'A pin needs both latitude and longitude', path: ['lat'] };

export const venueInput = venueBase.refine(pinComplete, pinIssue);
export type VenueInput = z.infer<typeof venueInput>;
export const venuePatch = venueBase.partial().extend({ id: z.string().min(1) }).refine(pinComplete, pinIssue);

/** Just enough of a venue to look for duplicates before saving it. */
export const venueCandidate = z.object({
	name: z.string().trim().min(1).max(120),
	lat: latitude.nullish(),
	lng: longitude.nullish(),
	provider: z.enum(VENUE_PROVIDERS).nullish(),
	providerPlaceId: z.string().max(300).nullish(),
	excludeId: z.string().nullish(),
});

export const mergeVenuesInput = z.object({ sourceId: z.string().min(1), targetId: z.string().min(1) });
export const linkOutingsInput = z.object({
	venueId: z.string().min(1),
	outingIds: z.array(z.string().min(1)).min(1).max(200),
});

const point = z.object({ lat: latitude, lng: longitude });

export const placeSearchInput = z.object({
	q: z.string().trim().min(2).max(120),
	sessionToken: z.uuid(),
	near: point.nullish(),
});
export const placeDetailsInput = z.object({
	placeId: z.string().trim().min(1).max(300),
	sessionToken: z.uuid().nullish(),
	/** The suggestion's main text; Place Details' own name field costs a pricier SKU. */
	name: z.string().trim().min(1).max(120),
});

export const homeBase = z.object({
	label: z.string().trim().min(1).max(120),
	lat: latitude,
	lng: longitude,
	provider: z.enum(VENUE_PROVIDERS),
	providerPlaceId: z.string().max(300).nullish(),
	geocodedAt: z.number().int().nullish(),
});
export type HomeBase = z.infer<typeof homeBase>;

export const settingsPatch = z.object({
	home: homeBase.nullable().optional(),
	travelMode: z.enum(TRAVEL_MODE_IDS).optional(),
	dateMinutes: z.number().int().min(15).max(24 * 60).optional(),
});

export const scheduleCheckInput = z.object({
	startsAt: z.number().int().positive(),
	endsAt: z.number().int().positive().nullish(),
	venueId: z.string().min(1).nullish(),
	personId: z.string().min(1).nullish(),
	excludeId: z.string().min(1).nullish(),
	/** The zone the draft's times were entered in. */
	timeZone: timeZoneName.nullish(),
	/** The viewer's zone: the fallback for dates saved without one. */
	viewerTimeZone: timeZoneName.nullish(),
});

/** Every finding among the dates in a range. */
export const insightsScanInput = z
	.object({
		from: z.number().int(),
		to: z.number().int(),
		viewerTimeZone: timeZoneName.nullish(),
	})
	.refine((r) => r.to > r.from && r.to - r.from <= 400 * 86_400_000, { message: 'Pick a range of up to about a year', path: ['to'] });

export const insightsHealthInput = z.object({ viewerTimeZone: timeZoneName.nullish() }).default({});
