import { DAY_MS } from '../domain';
import { DEFAULT_RULE_CONFIG, type RuleConfig, type ScaleAssessment, type VenueFact } from './types';

// Is a place busy and public (nobody notices who you came with) or small and intimate
// (the staff might)? Only answered where there is something reliable to go on:
//   1. what you've said about the place       → confirmed
//   2. Google's place type or review count    → estimated
//   3. nothing                                 → unknown, uncertain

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

export function classifyVenueScale(
	venue: Pick<VenueFact, 'scale' | 'placeSignals'>,
	now: number,
	cfg: Pick<RuleConfig, 'popularRatingCount' | 'smallRatingCount' | 'cachedContentMaxDays'> = DEFAULT_RULE_CONFIG,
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

	const s = venue.placeSignals;
	const ageDays = s ? Math.floor((now - s.fetchedAt) / DAY_MS) : null;
	if (!s || ageDays == null || ageDays > cfg.cachedContentMaxDays || ageDays < 0) {
		return {
			scale: 'unknown',
			certainty: 'uncertain',
			basis: 'none',
			evidence: ageDays != null ? { signalsAgeDays: ageDays } : {},
			reason: s ? `Google's details are ${ageDays} days old, past the ${cfg.cachedContentMaxDays}-day limit.` : 'Nothing is known about the place.',
		};
	}

	const types = [s.primaryType, ...s.types].filter((t): t is string => Boolean(t));
	const evidence = { primaryType: s.primaryType, ratingCount: s.ratingCount, signalsAgeDays: ageDays };

	const publicType = types.find((t) => PUBLIC_PLACE_TYPES.has(t));
	if (publicType) {
		return {
			scale: 'public',
			certainty: 'estimated',
			basis: 'google_type',
			evidence: { ...evidence, matchedType: publicType },
			reason: `Google lists it as ${publicType.replaceAll('_', ' ')}, a public kind of place.`,
		};
	}
	if (s.ratingCount != null && s.ratingCount >= cfg.popularRatingCount) {
		return {
			scale: 'public',
			certainty: 'estimated',
			basis: 'google_reviews',
			evidence,
			reason: `${s.ratingCount} Google reviews (${cfg.popularRatingCount} or more): a popular, busy place.`,
		};
	}
	const hospitality = types.find(isHospitality);
	if (s.ratingCount != null && s.ratingCount < cfg.smallRatingCount && hospitality) {
		return {
			scale: 'intimate',
			certainty: 'estimated',
			basis: 'google_reviews',
			evidence: { ...evidence, matchedType: hospitality },
			reason: `A ${hospitality.replaceAll('_', ' ')} with ${s.ratingCount} Google reviews (fewer than ${cfg.smallRatingCount}): likely small.`,
		};
	}
	return {
		scale: 'unknown',
		certainty: 'uncertain',
		basis: 'none',
		evidence,
		reason: "Google's details don't settle it either way.",
	};
}
