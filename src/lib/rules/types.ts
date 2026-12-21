import type { OutingStatus, PlaceSignals, TravelMode, VenueProvider, VenueScale } from '../domain';
import type { LatLng } from '../geo';

// The rules engine's vocabulary. Everything here is plain data: the engine never reads
// the clock, the network or the database, so the same input always gives the same findings.

export const SEVERITIES = ['critical', 'warning', 'info'] as const;
/**
 * critical: needs fixing before it happens (a confirmed double booking).
 * warning:  likely to cause a problem (you can't get there in time; a repeat someone may notice).
 * info:     worth knowing, nothing to fix.
 */
export type Severity = (typeof SEVERITIES)[number];

export const CERTAINTIES = ['confirmed', 'estimated', 'uncertain'] as const;
/**
 * confirmed: follows from your own records alone (explicit times, the same saved place).
 * estimated: depends on a model: the usual date length standing in for a missing end
 *            time, a Google route, or Google's description of a place.
 * uncertain: depends on a rough heuristic or missing data: a straight-line travel guess,
 *            name matching, no pin.
 */
export type Certainty = (typeof CERTAINTIES)[number];

const CERTAINTY_RANK: Record<Certainty, number> = { confirmed: 0, estimated: 1, uncertain: 2 };
export const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

/** A conclusion is only as sure as its least sure input. */
export function weakest(...certainties: Certainty[]): Certainty {
	return certainties.reduce<Certainty>((w, c) => (CERTAINTY_RANK[c] > CERTAINTY_RANK[w] ? c : w), 'confirmed');
}

export function certaintyRank(c: Certainty) {
	return CERTAINTY_RANK[c];
}

// ---------------------------------------------------------------- Input facts

/** A date as the engine sees it. Times are epoch milliseconds. */
export type DateFact = {
	id: string;
	personId: string;
	personName?: string | null;
	title?: string | null;
	startsAt: number;
	endsAt: number | null;
	status: OutingStatus;
	venueId: string | null;
	/** Free-text place, for dates not linked to a saved venue. */
	location: string | null;
	/** IANA zone the times were entered in. */
	timeZone: string | null;
};

export type VenueFact = {
	id: string;
	name: string;
	aliases: string[];
	lat: number | null;
	lng: number | null;
	provider: VenueProvider | null;
	providerPlaceId: string | null;
	/** When a Google pin was fetched; Google pins older than the cache limit are ignored. */
	geocodedAt: number | null;
	timeZone: string | null;
	scale: VenueScale | null;
	placeSignals: PlaceSignals | null;
	/** Public star rating you reported (0–5). */
	publicRating: number | null;
	/** Public review count you reported: the popularity signal. */
	publicReviewCount: number | null;
	ratingReportedAt: number | null;
};

/** A trip between two consecutive dates, measured by the caller (Google or an estimate). */
export type TravelFact = {
	fromDateId: string;
	toDateId: string;
	minutes: number;
	meters: number;
	mode: TravelMode;
	source: 'google' | 'estimate';
};

export type RuleConfig = {
	/** How long a date without an end time is assumed to last. */
	defaultDateMinutes: number;
	/** Time to reset between dates on top of travel (freshen up, pay, say goodbye). */
	prepMinutes: number;
	/** Dates further apart than this aren't neighbours: no travel check. */
	neighbourWindowMinutes: number;
	/** Below this gap, neighbours at places we can't measure are flagged as unknown. */
	unknownTravelCheckMinutes: number;
	/** A visit with someone else within this many days counts as recent. */
	recentRepeatDays: number;
	/** A reported review count at or above this marks a place as popular and public. */
	popularReviewCount: number;
	/** Food and drink places with fewer reported reviews than this are likely small. */
	smallReviewCount: number;
	/** Google content older than this is ignored (Google's caching terms). */
	cachedContentMaxDays: number;
};

export const DEFAULT_RULE_CONFIG: RuleConfig = {
	defaultDateMinutes: 120,
	prepMinutes: 15,
	neighbourWindowMinutes: 8 * 60,
	unknownTravelCheckMinutes: 90,
	recentRepeatDays: 30,
	popularReviewCount: 1000,
	smallReviewCount: 150,
	cachedContentMaxDays: 30,
};

export type EngineInput = {
	/** The moment "past" and "upcoming" are judged from. */
	now: number;
	/** Zone for dates and places that don't have one (the viewer's or home zone). */
	fallbackTimeZone: string;
	dates: DateFact[];
	venues: VenueFact[];
	/** The dates being judged. Every finding involves at least one of them. */
	subjects: string[];
	/** Measured trips between consecutive dates; missing ones are estimated from pins. */
	travel?: TravelFact[];
	travelMode: TravelMode;
	config?: Partial<RuleConfig>;
};

// ---------------------------------------------------------------- Output

/** A date as it appears inside a finding: enough to show it without looking anything up. */
export type DateRef = {
	dateId: string;
	personId: string;
	personName: string | null;
	title: string | null;
	status: OutingStatus;
	venueId: string | null;
	/** The saved venue's name, or the free-text location. */
	placeName: string | null;
	startsAt: number;
	endsAt: number;
	/** `assumed`: no end time was given, so the usual length was used. */
	endSource: 'explicit' | 'assumed';
	timeZone: string;
	/** Where the zone came from: the date itself, its venue, or the fallback. */
	timeZoneSource: 'date' | 'venue' | 'fallback';
	/** `YYYY-MM-DD HH:mm` in `timeZone`. */
	localStart: string;
	localEnd: string;
};

export type VenueRef = {
	venueId: string;
	name: string;
	timeZone: string | null;
	pin: LatLng | null;
	pinSource: VenueProvider | null;
};

export type ScaleAssessment = {
	scale: 'public' | 'intimate' | 'unknown';
	certainty: Certainty;
	/** `you`: your own setting. `google_type`: Google's place type. `reported_reviews`: the review count you reported. */
	basis: 'you' | 'google_type' | 'reported_reviews' | 'none';
	evidence: {
		primaryType?: string | null;
		matchedType?: string;
		reviewCount?: number | null;
		rating?: number | null;
		reportedDaysAgo?: number;
		signalsAgeDays?: number;
	};
	reason: string;
};

export type TravelRef = {
	minutes: number;
	meters: number;
	mode: TravelMode;
	/** `same_place`: both dates are at one venue, so there's no trip. */
	source: 'google' | 'estimate' | 'same_place';
};

/** Another date at the same place, seen from the subject date. */
export type VisitRef = {
	dateId: string;
	personId: string;
	personName: string | null;
	startsAt: number;
	status: OutingStatus;
	samePerson: boolean;
	/** Absolute time between the two starts, in days to one decimal. */
	daysApart: number;
	/** Absolute calendar days between them, counted in the subject date's zone. */
	calendarDaysApart: number;
};

/** Consecutive dates and what it takes to get from one to the next. */
export type Leg = {
	from: DateRef;
	to: DateRef;
	gapMinutes: number;
	sameVenue: boolean;
	straightLineMeters: number | null;
	travel: TravelRef | null;
	/** Travel plus prep; null when travel is unknown. */
	requiredMinutes: number | null;
	status: 'ok' | 'tight' | 'insufficient' | 'unknown' | 'past';
};

export type FindingDataMap = {
	'schedule.overlap': {
		a: DateRef;
		b: DateRef;
		overlapMinutes: number;
		samePerson: boolean;
		sameVenue: boolean;
		/** Both dates are over: a record of what happened, not something to fix. */
		historical: boolean;
	};
	'schedule.insufficient_travel': TransitionData;
	'schedule.tight_transition': TransitionData;
	'schedule.travel_unknown': {
		from: DateRef;
		to: DateRef;
		gapMinutes: number;
		missing: ('from_place' | 'to_place' | 'from_pin' | 'to_pin')[];
	};
	'venue.repeat': {
		venue: VenueRef;
		subject: DateRef;
		/** Earlier dates here, most recent first. */
		previous: VisitRef[];
		/** Later dates here, soonest first. */
		upcoming: VisitRef[];
		otherPeople: number;
		nearestOtherPerson: VisitRef | null;
		sameDayOtherPerson: boolean;
		scale: ScaleAssessment;
		recentRepeatDays: number;
		/** The subject date is over: context, not something to act on. */
		historical: boolean;
	};
	'venue.possible_repeat': {
		venue: VenueRef;
		subject: DateRef;
		matches: (VisitRef & {
			via: 'similar_place' | 'free_text';
			/** The other saved place, when the match is a similar place. */
			otherVenueId: string | null;
			label: string;
			reason: string;
		})[];
	};
	'data.invalid_window': { dateId: string; startsAt: number; endsAt: number };
	'data.missing_end_time': { date: DateRef };
	'data.unlinked_place': { dateId: string; text: string; suggestedName: string };
	'data.venue_unpinned': { venue: VenueRef; dates: number; upcoming: number; reason: 'no_pin' | 'expired_google_pin' };
	'data.venue_duplicate': {
		a: VenueRef;
		b: VenueRef;
		level: 'same' | 'likely';
		similarity: number;
		distanceM: number | null;
		reason: string;
	};
	'data.time_zone_assumed': { date: DateRef };
	'data.venue_scale_unknown': { venue: VenueRef; dates: number; scale: ScaleAssessment };
};

type TransitionData = {
	from: DateRef;
	to: DateRef;
	gapMinutes: number;
	prepMinutes: number;
	travel: TravelRef;
	requiredMinutes: number;
	/** Minutes short of travel (insufficient) or of travel plus prep (tight). */
	shortfallMinutes: number;
	sameVenue: boolean;
	straightLineMeters: number | null;
};

export type FindingType = keyof FindingDataMap;

export type Finding<T extends FindingType = FindingType> = {
	[K in T]: {
		/** Stable for the same situation: rule plus the ids involved. */
		id: string;
		type: K;
		rule: { id: K; version: number };
		severity: Severity;
		certainty: Certainty;
		subjects: { dateIds: string[]; venueIds: string[]; personIds: string[] };
		/** Which rule fired and the facts it used, in plain words. */
		explanation: string;
		data: FindingDataMap[K];
	};
}[T];

export type EngineResult = {
	findings: Finding[];
	/** Every consecutive pair around the subjects, flagged or not. */
	legs: Leg[];
};

/**
 * The rule catalogue: what each rule checks, how it grades severity and certainty.
 * Versioned so stored findings can be told apart when a rule changes.
 */
export const RULES: { [K in FindingType]: { version: number; checks: string; severity: string; certainty: string } } = {
	'schedule.overlap': {
		version: 1,
		checks: 'Two dates that are not cancelled overlap: each starts before the other ends (a date ending at 21:00 does not clash with one starting at 21:00).',
		severity:
			'critical when the overlap holds on explicit times and the dates are with different people; warning when it relies on an assumed end time or both dates are with the same person (likely a duplicate entry); info when both dates are over.',
		certainty: 'confirmed when explicit times (or identical starts) prove the overlap; estimated when it depends on the usual date length.',
	},
	'schedule.insufficient_travel': {
		version: 1,
		checks: 'The gap between consecutive dates is shorter than the trip between their places.',
		severity: 'warning: you cannot arrive on time.',
		certainty: 'The weakest of: the first date\'s end time (confirmed if given, estimated if assumed) and the trip (estimated from Google, uncertain from a straight-line guess, confirmed at the same place).',
	},
	'schedule.tight_transition': {
		version: 1,
		checks: 'The gap covers the trip but not the trip plus preparation time.',
		severity: 'info: doable, with no slack.',
		certainty: 'As for insufficient travel.',
	},
	'schedule.travel_unknown': {
		version: 1,
		checks: 'Consecutive dates are close together but at least one place has no usable pin, so the trip cannot be measured.',
		severity: 'info.',
		certainty: 'uncertain.',
	},
	'venue.repeat': {
		version: 2,
		checks: 'The date is at a saved place that has other dates (before or after it) that are not cancelled.',
		severity:
			'warning when someone else is there the same local day, or within the recent window at a place known to be small and intimate (said by you, or estimated from its Google type and the review count you reported); info otherwise.',
		certainty: 'confirmed: both dates point at the same saved place.',
	},
	'venue.possible_repeat': {
		version: 1,
		checks: 'Other dates are at a separately saved place that looks like the same one, or name it only in free text.',
		severity: 'info.',
		certainty: 'uncertain: it rests on name and distance matching.',
	},
	'data.invalid_window': {
		version: 1,
		checks: 'A date ends at or before it starts.',
		severity: 'warning: comparisons involving it are unreliable.',
		certainty: 'confirmed.',
	},
	'data.missing_end_time': {
		version: 1,
		checks: 'An upcoming date has no end time, so clashes with it are estimated from the usual length.',
		severity: 'info.',
		certainty: 'confirmed.',
	},
	'data.unlinked_place': {
		version: 1,
		checks: 'A date names a place in free text but is not linked to a saved place, so repeats and travel cannot be checked.',
		severity: 'info.',
		certainty: 'confirmed.',
	},
	'data.venue_unpinned': {
		version: 1,
		checks: 'A place with dates has no usable pin (none set, or a Google pin past the 30-day cache limit), so travel cannot be measured.',
		severity: 'info.',
		certainty: 'confirmed.',
	},
	'data.venue_duplicate': {
		version: 1,
		checks: 'Two saved places look like the same place (same Google place, or the same or a very similar name close together).',
		severity: 'info.',
		certainty: 'estimated for the same Google place; uncertain for name and distance matches.',
	},
	'data.venue_scale_unknown': {
		version: 1,
		checks:
			'A place with more than one date has nothing reliable saying whether it is busy and public or small and intimate: no setting from you, no public Google type, and no reported review count that settles it.',
		severity: 'info: repeat visits there stay at info until it is known.',
		certainty: 'confirmed.',
	},
	'data.time_zone_assumed': {
		version: 1,
		checks: 'An upcoming date has no time zone of its own or from its place, so local times use the fallback zone.',
		severity: 'info.',
		certainty: 'confirmed.',
	},
};

/** The findings of one type, typed by their data. */
export function findingsOf<T extends FindingType>(findings: readonly Finding[], type: T): Finding<T>[] {
	return findings.filter((f) => f.type === type) as Finding<T>[];
}
