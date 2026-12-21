import { DAY_MS } from '../domain';
import { DEFAULT_RULE_CONFIG, type RuleConfig, type ScaleAssessment, type VenueFact } from './types';

// Is a place busy and public (nobody notices who you came with) or small and intimate
// (the staff might)? Only answered where there is something reliable to go on:
//   1. what you've said about the place                        → confirmed
//   2. Google's place type (a park, a museum, a cinema)          → estimated
//   3. the public review count you looked up and reported       → estimated
//      (uncertain when nothing says what kind of place it is)
//   4. nothing                                                  → unknown, uncertain
// Google's own rating and review count are never fetched: they cost Google's priciest
// rate and can't be kept. Your report is yours, so it never expires.

/** Google place types that are public by nature, whatever their size. */
export const PUBLIC_PLACE_TYPES = new Set([
	'amusement_park',
	'aquarium',
	'arena',
	'art_gallery',
	'beach',
	'botanical_garden',
	'casino',
	'concert_hall',
	'convention_center',
	'cultural_center',
	'event_venue',
	'farmers_market',
	'food_court',
	'historical_landmark',
	'library',
	'market',
	'movie_theater',
	'museum',
	'national_park',
	'night_club',
	'park',
	'plaza',
	'shopping_mall',
	'stadium',
	'tourist_attraction',
	'zoo',
]);

/** Food and drink places, where a low review count is a fair sign of a small room. */
const HOSPITALITY_TYPES = new Set([
	'bakery',
	'bar',
	'bar_and_grill',
	'bistro',
	'brewpub',
	'cafe',
	'cocktail_bar',
	'coffee_shop',
	'dessert_shop',
	'lounge_bar',
	'pub',
	'tea_house',
	'wine_bar',
]);

const isHospitality = (type: string) => HOSPITALITY_TYPES.has(type) || type === 'restaurant' || type.endsWith('_restaurant');
const words = (type: string) => type.replaceAll('_', ' ');

export function classifyVenueScale(
	venue: Pick<VenueFact, 'scale' | 'placeSignals' | 'publicRating' | 'publicReviewCount' | 'ratingReportedAt'>,
	now: number,
	cfg: Pick<RuleConfig, 'popularReviewCount' | 'smallReviewCount' | 'cachedContentMaxDays'> = DEFAULT_RULE_CONFIG,
): ScaleAssessment {
	if (venue.scale === 'public' || venue.scale === 'intimate') {
		return {
			scale: venue.scale,
			certainty: 'confirmed',
			basis: 'you',
			evidence: {},
			reason: venue.scale === 'public' ? 'You marked it as a busy, public place.' : 'You marked it as small and intimate.',
		};
	}

	// Google's types count only while they're inside the cache limit.
	const s = venue.placeSignals;
	const signalsAgeDays = s ? Math.floor((now - s.fetchedAt) / DAY_MS) : undefined;
	const freshSignals = s != null && signalsAgeDays != null && signalsAgeDays >= 0 && signalsAgeDays <= cfg.cachedContentMaxDays;
	const types = freshSignals ? [s.primaryType, ...s.types].filter((t): t is string => Boolean(t)) : [];

	const reviews = venue.publicReviewCount;
	const reportedDaysAgo = venue.ratingReportedAt != null ? Math.max(0, Math.floor((now - venue.ratingReportedAt) / DAY_MS)) : undefined;
	const evidence: ScaleAssessment['evidence'] = {
		...(s ? { primaryType: freshSignals ? s.primaryType : null, signalsAgeDays } : {}),
		...(reviews != null || venue.publicRating != null ? { reviewCount: reviews, rating: venue.publicRating, reportedDaysAgo } : {}),
	};

	const publicType = types.find((t) => PUBLIC_PLACE_TYPES.has(t));
	if (publicType) {
		return {
			scale: 'public',
			certainty: 'estimated',
			basis: 'google_type',
			evidence: { ...evidence, matchedType: publicType },
			reason: `Google lists it as ${words(publicType)}, a public kind of place.`,
		};
	}

	if (reviews != null && reviews >= cfg.popularReviewCount) {
		return {
			scale: 'public',
			certainty: 'estimated',
			basis: 'reported_reviews',
			evidence,
			reason: `You reported ${reviews} public reviews (${cfg.popularReviewCount} or more): a popular, busy place.`,
		};
	}

	if (reviews != null && reviews < cfg.smallReviewCount) {
		const hospitality = types.find(isHospitality);
		if (hospitality) {
			return {
				scale: 'intimate',
				certainty: 'estimated',
				basis: 'reported_reviews',
				evidence: { ...evidence, matchedType: hospitality },
				reason: `A ${words(hospitality)} with ${reviews} public reviews by your report (fewer than ${cfg.smallReviewCount}): likely small.`,
			};
		}
		if (types.length === 0) {
			return {
				scale: 'intimate',
				certainty: 'uncertain',
				basis: 'reported_reviews',
				evidence,
				reason: `You reported ${reviews} public reviews (fewer than ${cfg.smallReviewCount}), but nothing says what kind of place it is, so it may be small.`,
			};
		}
	}

	return {
		scale: 'unknown',
		certainty: 'uncertain',
		basis: 'none',
		evidence,
		reason:
			reviews != null
				? `${reviews} reported reviews don't settle it either way.`
				: s && !freshSignals
					? `Google's details are ${signalsAgeDays} days old, past the ${cfg.cachedContentMaxDays}-day limit, and no rating has been reported.`
					: 'Nothing is known about the place yet: no setting from you and no reported rating.',
	};
}
