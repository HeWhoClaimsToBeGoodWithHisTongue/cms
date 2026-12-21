import { useForm } from '@tanstack/react-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import { FormSheet } from '@/components/app/forms/FormSheet';
import { blankToNull, FormField } from '@/components/app/forms/fields';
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
import { VENUE_SCALES, type VenueScale } from '@/lib/domain';
import { shortDate } from '@/lib/client/format';
import { parseCountInput, parseRatingInput } from '@/lib/rating';
import { mapsLink } from '@/lib/geo';
import { useAppMutation } from '@/lib/client/mutations';
import { keys, venuesQuery } from '@/lib/client/query';
import type { VenueInput } from '@/lib/schemas';
import { findDuplicates } from '@/lib/venue-identity';
import type { Venue } from '@/server/db/schema';
import { PinField, type Pin } from './PinField';

export type VenueSheetOptions = {
	venue?: Venue;
	/** Prefill a new place's name. */
	name?: string;
	/** Called after a delete, e.g. to leave the deleted place's page. */
	onDeleted?: () => void;
};

/** `unsure` stands for "not said", since a select can't hold an empty value. */
type Values = {
	name: string;
	area: string;
	address: string;
	notes: string;
	pin: Pin;
	scale: VenueScale | 'unsure';
	/** As typed: "4.4". Parsed on save. */
	publicRating: string;
	/** As typed: "1,203". Parsed on save. */
	publicReviewCount: string;
};

function defaults({ venue, name }: VenueSheetOptions): Values {
	return {
		name: venue?.name ?? name ?? '',
		area: venue?.area ?? '',
		address: venue?.address ?? '',
		notes: venue?.notes ?? '',
		scale: venue?.scale ?? 'unsure',
		publicRating: venue?.publicRating != null ? venue.publicRating.toFixed(1) : '',
		publicReviewCount: venue?.publicReviewCount != null ? String(venue.publicReviewCount) : '',
		pin: {
			lat: venue?.lat ?? null,
			lng: venue?.lng ?? null,
			provider: venue?.provider ?? null,
			providerPlaceId: venue?.providerPlaceId ?? null,
		},
	};
}

/** Add or edit a place: its name, where it is, and a pin for travel times. */
export function VenueSheet({ open, options, onClose }: { open: boolean; options: VenueSheetOptions; onClose: () => void }) {
	const venue = options.venue;
	const venues = useQuery(venuesQuery());
	const [dupDismissed, setDupDismissed] = useState(false);

	const save = useAppMutation(
		(input: VenueInput) => (venue ? actions.venues.update.orThrow({ id: venue.id, ...input }) : actions.venues.create.orThrow(input)),
		{
			scopes: ['venues', 'outings'],
			success: (saved) => (venue ? 'Saved' : `${saved.name} is in the book`),
			onSuccess: onClose,
		},
	);
	const client = useQueryClient();
	const remove = useAppMutation(
		async () => {
			const removed = await actions.venues.remove.orThrow({ id: venue!.id });
			client.removeQueries({ queryKey: keys.venue(venue!.id) });
			return removed;
		},
		{
		scopes: ['venues', 'outings', 'people'],
			success: 'Place deleted',
			onSuccess: () => {
				onClose();
				options.onDeleted?.();
			},
		},
	);

	const form = useForm({
		defaultValues: defaults(options),
		onSubmit: async ({ value }) => {
			await save
				.mutateAsync({
					name: value.name.trim(),
					area: blankToNull(value.area),
					address: blankToNull(value.address),
					notes: blankToNull(value.notes),
					scale: value.scale === 'unsure' ? null : value.scale,
					publicRating: parseRatingInput(value.publicRating),
					publicReviewCount: parseCountInput(value.publicReviewCount),
					...value.pin,
				})
				.catch(() => undefined);
		},
	});

	return (
		<FormSheet
			open={open}
			onClose={onClose}
			title={venue ? 'Edit place' : 'New place'}
			onSubmit={form.handleSubmit}
			footer={
				<>
					{venue && (
						<AlertDialog>
							<AlertDialogTrigger asChild>
								<Button type="button" variant="destructive" size="icon" aria-label="Delete place" className="mr-auto">
									<Trash2 />
								</Button>
							</AlertDialogTrigger>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle>Delete {venue.name}?</AlertDialogTitle>
									<AlertDialogDescription>
										Dates here stay put and keep “{venue.name}” as their place, just not linked to a saved one. No undo.
									</AlertDialogDescription>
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
								{submitting ? 'Saving…' : venue ? 'Save' : 'Save place'}
							</Button>
						)}
					</form.Subscribe>
				</>
			}
		>
			<FieldGroup className="gap-5">
				<form.Field name="name" validators={{ onChange: z.string().trim().min(1, 'Name the place').max(120) }}>
					{(field) => (
						<FormField field={field} label="Name">
							<Input
								id={field.name}
								autoComplete="off"
								placeholder="Bar Brutal"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(e) => {
									field.handleChange(e.target.value);
									setDupDismissed(false);
								}}
								aria-invalid={field.state.meta.isTouched && field.state.meta.errors.length > 0}
							/>
						</FormField>
					)}
				</form.Field>

				<form.Subscribe selector={(s) => [s.values.name, s.values.pin] as const}>
					{([name, pin]) => (
						<SavedAlready
							name={name}
							pin={pin}
							venues={venues.data ?? []}
							excludeId={venue?.id}
							hidden={dupDismissed}
							onDismiss={() => setDupDismissed(true)}
						/>
					)}
				</form.Subscribe>

				<div className="grid gap-5 sm:grid-cols-2">
					<form.Field name="area">
						{(field) => (
							<FormField field={field} label="Area">
								<Input
									id={field.name}
									autoComplete="off"
									placeholder="Old town"
									value={field.state.value}
									onChange={(e) => field.handleChange(e.target.value)}
								/>
							</FormField>
						)}
					</form.Field>
					<form.Field name="address">
						{(field) => (
							<FormField field={field} label="Address">
								<Input
									id={field.name}
									autoComplete="off"
									placeholder="Optional"
									value={field.state.value}
									onChange={(e) => field.handleChange(e.target.value)}
								/>
							</FormField>
						)}
					</form.Field>
				</div>

				<form.Field name="pin">
					{(field) => (
						<FormField field={field} label="Pin">
							<form.Subscribe selector={(s) => s.values.name}>
								{(name) => (
									<PinField
										id={field.name}
										name={name}
										value={field.state.value}
										onChange={(pin, extras) => {
											field.handleChange(pin);
											// A Google pick fills in whatever is still blank.
											if (extras?.address && !form.getFieldValue('address').trim()) form.setFieldValue('address', extras.address);
											if (extras?.area && !form.getFieldValue('area').trim()) form.setFieldValue('area', extras.area);
											if (extras?.name && !form.getFieldValue('name').trim()) form.setFieldValue('name', extras.name);
										}}
									/>
								)}
							</form.Subscribe>
						</FormField>
					)}
				</form.Field>

				<form.Field name="scale">
					{(field) => (
						<FormField
							field={field}
							label="What it's like"
							description="Tells the repeat-visit check whether staff are likely to remember faces."
						>
							<Select value={field.state.value} onValueChange={(v) => field.handleChange(v as Values['scale'])}>
								<SelectTrigger id={field.name} className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="unsure">Not sure</SelectItem>
									{VENUE_SCALES.map((s) => (
										<SelectItem key={s.id} value={s.id}>
											{s.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</FormField>
					)}
				</form.Field>

				<div className="flex flex-col gap-2">
					<div className="grid grid-cols-2 gap-3">
						<form.Field
							name="publicRating"
							validators={{
								onChange: ({ value }) => (Number.isNaN(parseRatingInput(value)) ? 'Stars from 0 to 5, like 4.4' : undefined),
							}}
						>
							{(field) => (
								<FormField field={field} label="Public rating">
									<Input
										id={field.name}
										inputMode="decimal"
										autoComplete="off"
										placeholder="4.4"
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(e) => field.handleChange(e.target.value)}
										aria-invalid={field.state.meta.errors.length > 0}
									/>
								</FormField>
							)}
						</form.Field>
						<form.Field
							name="publicReviewCount"
							validators={{
								onChange: ({ value }) => (Number.isNaN(parseCountInput(value)) ? 'A whole number, like 1,203' : undefined),
							}}
						>
							{(field) => (
								<FormField field={field} label="Reviews">
									<Input
										id={field.name}
										inputMode="numeric"
										autoComplete="off"
										placeholder="1,203"
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(e) => field.handleChange(e.target.value)}
										aria-invalid={field.state.meta.errors.length > 0}
									/>
								</FormField>
							)}
						</form.Field>
					</div>
					<form.Subscribe selector={(s) => [s.values.name, s.values.address, s.values.pin] as const}>
						{([name, address, pin]) => (
							<p className="text-muted-foreground text-sm text-pretty">
								Copy the stars and number of reviews from Google Maps or wherever you trust. The review count tells a busy
								place from a small one.{' '}
								{name.trim() && (
									<a
										href={mapsLink({ name, address, ...pin })}
										target="_blank"
										rel="noreferrer noopener"
										className="text-foreground font-medium underline underline-offset-4"
									>
										Look it up
									</a>
								)}
								{venue?.ratingReportedAt != null && <> Last noted {shortDate(venue.ratingReportedAt)}.</>}
							</p>
						)}
					</form.Subscribe>
				</div>

				<form.Field name="notes">
					{(field) => (
						<FormField field={field} label="Notes">
							<Textarea
								id={field.name}
								rows={3}
								placeholder="Ask for the corner booth. Card only."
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

/** A live, non-blocking "you've saved this already" note while typing a name. */
function SavedAlready({
	name,
	pin,
	venues,
	excludeId,
	hidden,
	onDismiss,
}: {
	name: string;
	pin: Pin;
	venues: Venue[];
	excludeId?: string;
	hidden: boolean;
	onDismiss: () => void;
}) {
	const match = useMemo(
		() => (name.trim().length >= 2 ? findDuplicates({ name: name.trim(), ...pin }, venues, excludeId)[0] : undefined),
		[name, pin, venues, excludeId],
	);
	if (!match || hidden) return null;
	return (
		<div role="status" className="bg-muted/50 flex flex-col items-start gap-1 rounded-md border px-3 py-2.5 text-sm">
			<p className="flex-1 text-pretty">
				{match.level === 'same' ? 'Already saved as ' : 'Looks like '}
				<a href={`/places/${match.venue.id}`} className="font-semibold underline underline-offset-4">
					{match.venue.name}
				</a>
				<span className="text-muted-foreground"> · {match.reason}</span>
			</p>
			<Button type="button" variant="ghost" onClick={onDismiss} className="-ml-3">
				It's a different place
			</Button>
		</div>
	);
}
