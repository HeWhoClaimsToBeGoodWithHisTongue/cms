import { buildContext, type Context } from './context';
import { dataFindings } from './data';
import { buildLegs, overlapFindings, transitionFindings, travelRequests, type TravelRequest } from './schedule';
import { possibleRepeatFindings, venueRepeatFindings } from './venues';
import { certaintyRank, SEVERITY_RANK, type EngineInput, type EngineResult, type Finding } from './types';

// The rules engine. Deterministic: no clock, network, randomness or language model.
// Give it the same facts and it returns the same findings, in the same order.
//
//   const requests = planTravel(input);          // trips worth measuring
//   const travel = await measure(requests);      // the caller's job (Google, or nothing)
//   const { findings, legs } = evaluate({ ...input, travel });

export * from './types';
export { classifyVenueScale, PUBLIC_PLACE_TYPES } from './scale';
export { venueVisitIntervals, visitRef } from './venues';
export type { TravelRequest } from './schedule';

function firstStart(ctx: Context, f: Finding) {
	let min = Number.POSITIVE_INFINITY;
	for (const id of f.subjects.dateIds) min = Math.min(min, ctx.dates.get(id)?.start ?? Number.POSITIVE_INFINITY);
	return min;
}

/** Most severe first, then surest, then soonest; ties broken by id. */
function sortFindings(ctx: Context, findings: Finding[]): Finding[] {
	return [...findings].sort(
		(a, b) =>
			SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
			certaintyRank(a.certainty) - certaintyRank(b.certainty) ||
			firstStart(ctx, a) - firstStart(ctx, b) ||
			(a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
	);
}

/** Schedule and venue findings that involve the subject dates, plus the legs around them. */
export function evaluate(input: EngineInput): EngineResult {
	const ctx = buildContext(input);
	const legs = buildLegs(ctx);
	const findings = [
		...overlapFindings(ctx),
		...transitionFindings(ctx, legs),
		...venueRepeatFindings(ctx),
		...possibleRepeatFindings(ctx),
	];
	return { findings: sortFindings(ctx, findings), legs: legs.map((l) => l.leg) };
}

/** Trips between consecutive upcoming dates at two pinned places, for the caller to measure. */
export function planTravel(input: EngineInput): TravelRequest[] {
	return travelRequests(buildContext(input));
}

/** Data readiness across every date and place in the input (subjects are ignored). */
export function checkData(input: Omit<EngineInput, 'subjects' | 'travel'>): Finding[] {
	const ctx = buildContext({ ...input, subjects: [] });
	return sortFindings(ctx, dataFindings(ctx));
}
