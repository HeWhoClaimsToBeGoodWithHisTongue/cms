import { useQuery } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '@/lib/geo';

export function useDebounced<T>(value: T, ms: number): T {
	const [debounced, setDebounced] = useState(value);
	useEffect(() => {
		const t = setTimeout(() => setDebounced(value), ms);
		return () => clearTimeout(t);
	}, [value, ms]);
	return debounced;
}

export type PlaceSuggestion = { placeId: string; name: string; secondary: string | null; types: string[] };

/**
 * Google place suggestions as you type, through the server proxy. One session
 * token covers the typing and the pick that ends it, which is how Google bills
 * autocomplete; a fresh token starts after each pick.
 */
export function usePlaceSearch(query: string, enabled: boolean, near?: LatLng | null) {
	const token = useRef<string>(crypto.randomUUID());
	const q = useDebounced(query.trim(), 250);
	const search = useQuery({
		queryKey: ['places', 'search', q, near?.lat ?? null, near?.lng ?? null],
		queryFn: () => actions.places.search.orThrow({ q, sessionToken: token.current, near: near ?? null }),
		enabled: enabled && q.length >= 2,
		staleTime: 5 * 60_000,
		retry: false,
	});

	const resolve = async (s: PlaceSuggestion) => {
		try {
			return await actions.places.details.orThrow({ placeId: s.placeId, sessionToken: token.current, name: s.name });
		} finally {
			token.current = crypto.randomUUID();
		}
	};

	return {
		suggestions: enabled && q.length >= 2 ? (search.data ?? []) : [],
		searching: enabled && (search.isFetching || q !== query.trim()) && query.trim().length >= 2,
		error: search.error,
		resolve,
	};
}
