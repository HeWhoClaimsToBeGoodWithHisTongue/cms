import { useForm, useStore } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { Trash2 } from 'lucide-react';
import { z } from 'zod';
import { MatchRatingInput } from '@/components/rolodex/MatchRating';
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ScheduleNotes } from '@/components/places/ScheduleNotes';
import { VenuePicker } from '@/components/places/VenuePicker';
import { OUTING_STATUSES, type OutingStatus } from '@/lib/domain';
import { durationLabel } from '@/lib/geo';
import { isTimeZone, localDate, localTime, offsetLabel, systemTimeZone, zonedRange } from '@/lib/time';
import { settingsQuery, venuesQuery } from '@/lib/client/query';
import { useAppMutation } from '@/lib/client/mutations';
import type { OutingInput } from '@/lib/schemas';
import type { Outing } from '@/server/db/schema';
import { FormSheet } from './FormSheet';
import { blankToNull, FormField } from './fields';
import { PersonPicker } from './PersonPicker';

export type OutingSheetOptions = {
	outing?: Outing;
	personId?: string;
	/** Prefill the day (local midnight or any time that day). */
	day?: number;
	/** Prefill the place. */
	venueId?: string;
};

const REMIND_OPTIONS = [
	{ value: 'none', label: 'No reminder' },
	{ value: '30', label: '30 minutes before' },
	{ value: '60', label: '1 hour before' },
	{ value: '120', label: '2 hours before' },
	{ value: '1440', label: 'The day before' },
];

type Values = {
	personId: string;
	title: string;
	date: string;
	time: string;
	/** Optional end time, `HH:mm`. Earlier than the start means it runs past midnight. */
	endTime: string;
	venueId: string | null;
	location: string;
	status: OutingStatus;
	rating: number | null;
	spend: string;
	notes: string;
	remind: string;
};

function defaults({ outing, personId, day, venueId }: OutingSheetOptions, zone: string): Values {
	if (outing) {
		return {
			personId: outing.personId,
			title: outing.title,
			date: localDate(outing.startsAt, zone),
			time: localTime(outing.startsAt, zone),
			endTime: outing.endsAt ? localTime(outing.endsAt, zone) : '',
			venueId: outing.venueId,
			location: outing.location ?? '',
			status: outing.status,
			rating: outing.rating,
			spend: outing.spend == null ? '' : String(outing.spend),
			notes: outing.notes ?? '',
			remind: outing.remindMinutesBefore == null ? 'none' : String(outing.remindMinutesBefore),
		};
	}
	return {
		personId: personId ?? '',
		title: '',
		date: localDate(day ?? Date.now(), zone),
		time: '19:30',
		endTime: '',
		venueId: venueId ?? null,
		location: '',
		status: 'planned',
		rating: null,
		spend: '',
		notes: '',
		remind: '120',
	};
}

/** Start and end instants, reading the form's wall-clock times in the date's zone. */
function times(v: Pick<Values, 'date' | 'time' | 'endTime'>, zone: string) {
	return zonedRange(v.date, v.time || '19:00', v.endTime, zone);
}

function toInput(v: Values, zone: string): OutingInput {
	const spend = v.spend.trim() === '' ? null : Number(v.spend.replace(',', '.'));
	return {
		personId: v.personId,
		title: v.title.trim(),
		...times(v, zone),
		timeZone: zone,
		venueId: v.venueId,
		location: blankToNull(v.location),
		status: v.status,
		rating: v.status === 'done' ? v.rating : null,
		spend: spend != null && Number.isFinite(spend) ? spend : null,
		notes: blankToNull(v.notes),
		remindMinutesBefore: v.status === 'planned' && v.remind !== 'none' ? Number(v.remind) : null,
	};
}

export function OutingSheet({
	open,
	options,
	onClose,
}: {
	open: boolean;
	options: OutingSheetOptions;
	onClose: () => void;
}) {
	const outing = options.outing;
	const { data: settings } = useQuery(settingsQuery());
	const { data: venues } = useQuery(venuesQuery());
	const browserZone = systemTimeZone();

	/**
	 * The zone the times are read in: a newly chosen place's zone, else the zone the date
	 * was saved in (dates saved before zones were kept were entered in the browser's zone).
	 */
	const zoneFor = (venueId: string | null) => {
		const venueZone = venues?.find((v) => v.id === venueId)?.timeZone ?? null;
		const savedZone = isTimeZone(outing?.timeZone) ? outing.timeZone : null;
		const venueChanged = !outing || venueId !== outing.venueId;
		return (venueChanged ? (venueZone ?? savedZone) : (savedZone ?? venueZone)) ?? browserZone;
	};

	const save = useAppMutation(
		(input: OutingInput) =>
			outing ? actions.outings.update.orThrow({ id: outing.id, ...input }) : actions.outings.create.orThrow(input),
		{
			scopes: ['outings', 'people', 'reminders', 'venues'],
			success: (_, input) =>
				outing ? 'Saved' : input.status === 'done' ? 'Logged. Hope it was a good one.' : "It's in the diary",
			onSuccess: onClose,
		},
	);

	const remove = useAppMutation(() => actions.outings.remove.orThrow({ id: outing!.id }), {
		scopes: ['outings', 'people', 'reminders', 'venues'],
		success: 'Date deleted',
		onSuccess: onClose,
	});

	const form = useForm({
		defaultValues: defaults(options, zoneFor(outing?.venueId ?? options.venueId ?? null)),
		onSubmit: async ({ value }) => {
			await save.mutateAsync(toInput(value, zoneFor(value.venueId))).catch(() => undefined);
		},
	});
	const zone = zoneFor(useStore(form.store, (s) => s.values.venueId));

	return (
		<FormSheet
			open={open}
			onClose={onClose}
			title={outing ? 'Edit date' : 'Plan a date'}
			onSubmit={form.handleSubmit}
			footer={
				<>
					{outing && (
						<AlertDialog>
							<AlertDialogTrigger asChild>
								<Button type="button" variant="destructive" size="icon" aria-label="Delete date" className="mr-auto">
									<Trash2 />
								</Button>
							</AlertDialogTrigger>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle>Delete this date?</AlertDialogTitle>
									<AlertDialogDescription>It disappears from the timeline and the stats. No undo.</AlertDialogDescription>
								</AlertDialogHeader>
								<AlertDialogFooter>
									<AlertDialogCancel>Keep it</AlertDialogCancel>
									<AlertDialogAction onClick={() => remove.mutate(undefined)}>Delete</AlertDialogAction>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>
					)}
					<Button type="button" variant="outline" onClick={onClose} className="flex-1 sm:flex-none">
						Cancel
					</Button>
					<form.Subscribe selector={(s) => s.isSubmitting}>
						{(submitting) => (
							<Button type="submit" disabled={submitting} className="flex-1 sm:flex-none">
								{submitting ? 'Saving…' : outing ? 'Save' : 'Save date'}
							</Button>
						)}
					</form.Subscribe>
				</>
			}
		>
			<FieldGroup className="gap-5">
				<form.Field name="personId" validators={{ onSubmit: z.string().min(1, 'Who is it with?') }}>
					{(field) => (
						<FormField field={field} label="With">
							<PersonPicker
								id={field.name}
								value={field.state.value}
								onChange={(v) => field.handleChange(v)}
								invalid={field.state.meta.errors.length > 0}
							/>
						</FormField>
					)}
				</form.Field>

				<form.Field name="title" validators={{ onChange: z.string().trim().min(1, 'What are you doing?').max(120) }}>
					{(field) => (
						<FormField field={field} label="What and where">
							<Input
								id={field.name}
								autoComplete="off"
								placeholder="Natural wine at Bar Brutal"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(e) => field.handleChange(e.target.value)}
								aria-invalid={field.state.meta.isTouched && field.state.meta.errors.length > 0}
							/>
						</FormField>
					)}
				</form.Field>

				<form.Field name="date" validators={{ onChange: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a day') }}>
					{(field) => (
						<FormField field={field} label="Day">
							<Input id={field.name} type="date" value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} />
						</FormField>
					)}
				</form.Field>

				<div className="grid grid-cols-2 gap-3">
					{zone !== browserZone && (
						<p className="text-muted-foreground col-span-2 -mb-1 text-sm">
							Times are local to the place: {zone.replace(/^.*\//, '').replaceAll('_', ' ')} ({offsetLabel(Date.now(), zone)}).
						</p>
					)}
					<form.Field name="time">
						{(field) => (
							<FormField field={field} label="From">
								<Input id={field.name} type="time" value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} />
							</FormField>
						)}
					</form.Field>
					<form.Field name="endTime">
						{(field) => (
							<FormField
								field={field}
								label="Until"
								description={field.state.value ? undefined : `Optional. Counts as ${durationLabel(settings?.dateMinutes ?? 120)}.`}
							>
								<Input id={field.name} type="time" value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} />
							</FormField>
						)}
					</form.Field>
				</div>

				<form.Field name="venueId">
					{(field) => (
						<FormField field={field} label="Place">
							<form.Subscribe selector={(s) => s.values.location}>
								{(location) => (
									<VenuePicker
										id={field.name}
										value={{ venueId: field.state.value, location }}
										onChange={(next, venue) => {
											field.handleChange(next.venueId);
											form.setFieldValue('location', next.location);
											// A blank title takes the place's name, so the cover still prints the venue.
											if (venue && !form.getFieldValue('title').trim()) form.setFieldValue('title', venue.name);
										}}
									/>
								)}
							</form.Subscribe>
						</FormField>
					)}
				</form.Field>

				<form.Subscribe
					selector={(s) => [s.values.date, s.values.time, s.values.endTime, s.values.venueId, s.values.personId] as const}
				>
					{([date, time, endTime, venueId, personId]) => {
						const valid = /^\d{4}-\d{2}-\d{2}$/.test(date);
						return (
							<ScheduleNotes
								input={
									valid
										? {
												...times({ date, time, endTime }, zone),
												venueId,
												personId: personId || null,
												excludeId: outing?.id ?? null,
												timeZone: zone,
												viewerTimeZone: browserZone,
											}
										: null
								}
							/>
						);
					}}
				</form.Subscribe>

				<form.Field name="status">
					{(field) => (
						<FormField field={field} label="Status">
							<ToggleGroup
								id={field.name}
								type="single"
								variant="outline"
								value={field.state.value}
								onValueChange={(v) => v && field.handleChange(v as OutingStatus)}
								className="w-full"
							>
								{OUTING_STATUSES.map((s) => (
									<ToggleGroupItem key={s.id} value={s.id} className="h-10 flex-1 md:h-9">
										{s.label}
									</ToggleGroupItem>
								))}
							</ToggleGroup>
						</FormField>
					)}
				</form.Field>

				<form.Subscribe selector={(s) => s.values.status}>
					{(status) =>
						status === 'planned' ? (
							<form.Field name="remind">
								{(field) => (
									<FormField field={field} label="Remind me">
										<Select value={field.state.value} onValueChange={field.handleChange}>
											<SelectTrigger id={field.name} className="w-full">
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
												{REMIND_OPTIONS.map((o) => (
													<SelectItem key={o.value} value={o.value}>
														{o.label}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</FormField>
								)}
							</form.Field>
						) : status === 'done' ? (
							<>
								<form.Field name="rating">
									{(field) => (
										<FormField field={field} label="How did it go?">
											<MatchRatingInput id={field.name} value={field.state.value} onChange={(v) => field.handleChange(v)} />
										</FormField>
									)}
								</form.Field>
								<form.Field name="spend">
									{(field) => (
										<FormField field={field} label="Spent">
											<Input
												id={field.name}
												inputMode="decimal"
												placeholder="0"
												value={field.state.value}
												onChange={(e) => field.handleChange(e.target.value)}
											/>
										</FormField>
									)}
								</form.Field>
							</>
						) : null
					}
				</form.Subscribe>

				<form.Field name="notes">
					{(field) => (
						<FormField field={field} label="Notes">
							<Textarea
								id={field.name}
								rows={3}
								placeholder="What you talked about, what to do next time"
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
