import { useForm } from '@tanstack/react-form';
import { actions } from 'astro:actions';
import { z } from 'zod';
import { MatchRatingInput } from '@/components/rolodex/MatchRating';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { parseStageChoice, SOURCES, STAGE_CHOICES, stageChoiceValue, type Source } from '@/lib/domain';
import { useAppMutation } from '@/lib/client/mutations';
import type { PersonInput } from '@/lib/schemas';
import type { Person } from '@/server/db/schema';
import { FormSheet } from './FormSheet';
import { blankToNull, FormField } from './fields';

const NUDGE_OPTIONS = [
	{ value: 'off', label: 'Never' },
	{ value: '3', label: 'After 3 days' },
	{ value: '5', label: 'After 5 days' },
	{ value: '7', label: 'After a week' },
	{ value: '14', label: 'After 2 weeks' },
	{ value: '30', label: 'After a month' },
];

type Values = {
	name: string;
	nickname: string;
	/** A stage choice key (Ghosted comes split by who went quiet); empty for Ghosted with nothing said. */
	stage: string;
	source: Source;
	vibe: number | null;
	metOn: string;
	birthday: string;
	phone: string;
	instagram: string;
	tags: string;
	notes: string;
	nudge: string;
};

function toValues(p?: Person): Values {
	return {
		name: p?.name ?? '',
		nickname: p?.nickname ?? '',
		stage: p ? stageChoiceValue(p.stage, p.ghostedBy) : 'matched',
		source: p?.source ?? 'hinge',
		vibe: p?.vibe ?? null,
		metOn: p?.metOn ?? '',
		birthday: p?.birthday ?? '',
		phone: p?.phone ?? '',
		instagram: p?.instagram ?? '',
		tags: p?.tags.join(', ') ?? '',
		notes: p?.notes ?? '',
		nudge: p ? (p.nudgeEveryDays ? String(p.nudgeEveryDays) : 'off') : '7',
	};
}

function toInput(v: Values): PersonInput {
	return {
		name: v.name.trim(),
		nickname: blankToNull(v.nickname),
		// Ghosted with nothing said stays that way unless a choice is made.
		...(v.stage ? parseStageChoice(v.stage) : { stage: 'ghosted' as const }),
		source: v.source,
		vibe: v.vibe,
		metOn: blankToNull(v.metOn),
		birthday: blankToNull(v.birthday),
		phone: blankToNull(v.phone),
		instagram: blankToNull(v.instagram)?.replace(/^@/, '') ?? null,
		tags: v.tags
			.split(',')
			.map((t) => t.trim())
			.filter(Boolean)
			.slice(0, 12),
		notes: blankToNull(v.notes),
		nudgeEveryDays: v.nudge === 'off' ? null : Number(v.nudge),
	};
}

export function PersonSheet({ open, person, onClose }: { open: boolean; person?: Person; onClose: () => void }) {
	const editing = Boolean(person);

	const save = useAppMutation(
		(input: PersonInput) =>
			person ? actions.people.update.orThrow({ id: person.id, ...input }) : actions.people.create.orThrow(input),
		{
			scopes: ['people', 'reminders'],
			success: (saved) => (editing ? 'Saved' : `${saved.name} is in the book`),
			onSuccess: (saved) => {
				onClose();
				if (!editing) window.location.assign(`/people/${saved.id}`);
			},
		},
	);

	const form = useForm({
		defaultValues: toValues(person),
		onSubmit: async ({ value }) => {
			await save.mutateAsync(toInput(value)).catch(() => undefined);
		},
	});

	return (
		<FormSheet
			open={open}
			onClose={onClose}
			title={editing ? `Edit ${person!.name}` : 'New person'}
			description={editing ? undefined : 'Just a name is fine. Fill in the rest when you know it.'}
			onSubmit={form.handleSubmit}
			footer={
				<>
					<Button type="button" variant="outline" onClick={onClose} className="flex-1 sm:flex-none">
						Cancel
					</Button>
					<form.Subscribe selector={(s) => s.isSubmitting}>
						{(submitting) => (
							<Button type="submit" disabled={submitting} className="flex-1 sm:flex-none">
								{submitting ? 'Saving…' : editing ? 'Save' : 'Add to the book'}
							</Button>
						)}
					</form.Subscribe>
				</>
			}
		>
			<FieldGroup className="gap-5">
				<form.Field name="name" validators={{ onChange: z.string().trim().min(1, 'Give them a name').max(80) }}>
					{(field) => (
						<FormField field={field} label="Name">
							<Input
								id={field.name}
								autoFocus={!editing}
								autoComplete="off"
								placeholder="First name, maybe an initial"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(e) => field.handleChange(e.target.value)}
								aria-invalid={field.state.meta.isTouched && field.state.meta.errors.length > 0}
							/>
						</FormField>
					)}
				</form.Field>

				<div className="grid grid-cols-2 gap-3">
					<form.Field name="stage">
						{(field) => (
							<FormField field={field} label="Where it's at">
								<Select value={field.state.value} onValueChange={(v) => field.handleChange(v)}>
									<SelectTrigger id={field.name} className="w-full">
										<SelectValue placeholder="Ghosted" />
									</SelectTrigger>
									<SelectContent>
										{STAGE_CHOICES.map((c) => (
											<SelectItem key={c.value} value={c.value}>
												{c.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</FormField>
						)}
					</form.Field>
					<form.Field name="source">
						{(field) => (
							<FormField field={field} label="Met via">
								<Select value={field.state.value} onValueChange={(v) => field.handleChange(v as Source)}>
									<SelectTrigger id={field.name} className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{SOURCES.map((s) => (
											<SelectItem key={s.id} value={s.id}>
												{s.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</FormField>
						)}
					</form.Field>
				</div>

				<form.Field name="vibe">
					{(field) => (
						<FormField field={field} label="Spark">
							<MatchRatingInput
								id={field.name}
								label="Spark"
								value={field.state.value}
								onChange={(v) => field.handleChange(v)}
							/>
						</FormField>
					)}
				</form.Field>

				<form.Field name="nudge">
					{(field) => (
						<FormField field={field} label="Nudge me if we haven't talked" description="Rolodex reminds you when it's been this long.">
							<Select value={field.state.value} onValueChange={field.handleChange}>
								<SelectTrigger id={field.name} className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{NUDGE_OPTIONS.map((o) => (
										<SelectItem key={o.value} value={o.value}>
											{o.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</FormField>
					)}
				</form.Field>

				<div className="grid grid-cols-2 gap-3">
					<form.Field name="metOn">
						{(field) => (
							<FormField field={field} label="Met on">
								<Input id={field.name} type="date" value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} />
							</FormField>
						)}
					</form.Field>
					<form.Field name="birthday">
						{(field) => (
							<FormField field={field} label="Birthday">
								<Input id={field.name} type="date" value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} />
							</FormField>
						)}
					</form.Field>
				</div>

				<div className="grid grid-cols-2 gap-3">
					<form.Field name="phone">
						{(field) => (
							<FormField field={field} label="Phone">
								<Input
									id={field.name}
									type="tel"
									autoComplete="off"
									value={field.state.value}
									onChange={(e) => field.handleChange(e.target.value)}
								/>
							</FormField>
						)}
					</form.Field>
					<form.Field name="instagram">
						{(field) => (
							<FormField field={field} label="Instagram">
								<Input
									id={field.name}
									autoComplete="off"
									autoCapitalize="none"
									placeholder="@handle"
									value={field.state.value}
									onChange={(e) => field.handleChange(e.target.value)}
								/>
							</FormField>
						)}
					</form.Field>
				</div>

				<form.Field name="nickname">
					{(field) => (
						<FormField field={field} label="Nickname" description="Private. Only you see it.">
							<Input
								id={field.name}
								autoComplete="off"
								placeholder="e.g. Climbing Theo"
								value={field.state.value}
								onChange={(e) => field.handleChange(e.target.value)}
							/>
						</FormField>
					)}
				</form.Field>

				<form.Field name="tags">
					{(field) => (
						<FormField field={field} label="Tags" description="Separate with commas.">
							<Input
								id={field.name}
								autoComplete="off"
								placeholder="funny, dog person, vegetarian"
								value={field.state.value}
								onChange={(e) => field.handleChange(e.target.value)}
							/>
						</FormField>
					)}
				</form.Field>

				<form.Field name="notes">
					{(field) => (
						<FormField field={field} label="Notes">
							<Textarea
								id={field.name}
								rows={4}
								placeholder="Their sister's name, the band they love, the thing not to bring up"
								value={field.state.value}
								onChange={(e) => field.handleChange(e.target.value)}
							/>
						</FormField>
					)}
				</form.Field>
			</FieldGroup>
		</FormSheet>
	);
}
