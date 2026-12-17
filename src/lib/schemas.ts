import { z } from 'zod';
import { OUTING_STATUS_IDS, SOURCE_IDS, STAGE_IDS } from './domain';

// Input schemas shared by Astro Actions (server validation) and TanStack Form (client validation).

const optionalText = (max: number) => z.string().trim().max(max).nullish();
const isoDate = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
	.nullish();
const rating = z.number().int().min(1).max(5).nullish();

// Base shapes carry no defaults: Zod 4's .partial() would otherwise fill them in
// and a patch would silently reset untouched fields.
const personBase = z.object({
	name: z.string().trim().min(1, 'Give them a name').max(80),
	nickname: optionalText(40),
	source: z.enum(SOURCE_IDS),
	stage: z.enum(STAGE_IDS),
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
});

const outingBase = z.object({
	personId: z.string().min(1, 'Who is it with?'),
	title: z.string().trim().min(1, 'What are you doing?').max(120),
	startsAt: z.number().int().positive(),
	location: optionalText(160),
	status: z.enum(OUTING_STATUS_IDS),
	rating,
	spend: z.number().min(0).max(1_000_000).nullish(),
	notes: optionalText(5000),
	remindMinutesBefore: z.number().int().min(0).max(10_080).nullish(),
});
export const outingInput = outingBase.extend({ status: outingBase.shape.status.default('planned') });
export type OutingInput = z.infer<typeof outingInput>;

export const outingPatch = outingBase.partial().extend({ id: z.string().min(1) });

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
