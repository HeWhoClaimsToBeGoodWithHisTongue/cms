import { useCallback, useEffect, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark' | 'system';
const KEY = 'theme'; // Same key the inline script in Layout.astro reads before first paint.
const listeners = new Set<() => void>();

function read(): Theme {
	try {
		const v = localStorage.getItem(KEY);
		return v === 'light' || v === 'dark' ? v : 'system';
	} catch {
		return 'system';
	}
}

function apply(theme: Theme) {
	const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
	document.documentElement.classList.toggle('dark', dark);
}

/** Light / dark / system, persisted per browser. */
export function useTheme() {
	const theme = useSyncExternalStore(
		(cb) => {
			listeners.add(cb);
			return () => listeners.delete(cb);
		},
		read,
		() => 'system' as Theme,
	);

	useEffect(() => {
		if (theme !== 'system') return;
		const mq = matchMedia('(prefers-color-scheme: dark)');
		const onChange = () => apply('system');
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	}, [theme]);

	const setTheme = useCallback((next: Theme) => {
		try {
			if (next === 'system') localStorage.removeItem(KEY);
			else localStorage.setItem(KEY, next);
		} catch {
			// Storage blocked: still apply for this page view.
		}
		apply(next);
		listeners.forEach((l) => l());
	}, []);

	return { theme, setTheme };
}
