import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { DEFAULT_DATE_MINUTES, TRAVEL_MODE_IDS, type TravelMode } from '../../lib/domain';
import { homeBase, type HomeBase } from '../../lib/schemas';
import { runBatch, type Db } from '../db';
import { settings } from '../db/schema';

export type Settings = {
	/** Where trips start from. Null until set. */
	home: HomeBase | null;
	travelMode: TravelMode;
	/** How long a date lasts when it has no end time. */
	dateMinutes: number;
};

const DEFAULTS: Settings = { home: null, travelMode: 'drive', dateMinutes: DEFAULT_DATE_MINUTES };

// Each stored value is checked on the way out, so a bad row falls back to its default.
const readers: { [K in keyof Settings]: z.ZodType<Settings[K]> } = {
	home: homeBase.nullable(),
	travelMode: z.enum(TRAVEL_MODE_IDS),
	dateMinutes: z.number().int().min(15).max(24 * 60),
};

export async function getSettings(db: Db): Promise<Settings> {
	const rows = await db.select().from(settings);
	const out: Settings = { ...DEFAULTS };
	for (const row of rows) {
		const key = row.key as keyof Settings;
		const reader = readers[key];
		if (!reader) continue;
		const parsed = reader.safeParse(row.value);
		if (parsed.success) (out as Record<string, unknown>)[key] = parsed.data;
	}
	return out;
}

export async function updateSettings(db: Db, patch: Partial<Settings>): Promise<Settings> {
	const entries = Object.entries(patch).filter(([key, value]) => key in readers && value !== undefined);
	await runBatch(
		db,
		entries.map(([key, value]) =>
			// Clearing a value (home: null) removes the row, so it reads back as the default.
			value === null
				? db.delete(settings).where(eq(settings.key, key))
				: db
						.insert(settings)
						.values({ key, value })
						.onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: Date.now() } }),
		),
	);
	return getSettings(db);
}
