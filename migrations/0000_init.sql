CREATE TABLE `outings` (
	`id` text PRIMARY KEY NOT NULL,
	`person_id` text NOT NULL,
	`title` text NOT NULL,
	`starts_at` integer NOT NULL,
	`location` text,
	`status` text DEFAULT 'planned' NOT NULL,
	`rating` integer,
	`spend` real,
	`notes` text,
	`remind_minutes_before` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `outings_starts_at` ON `outings` (`starts_at`);--> statement-breakpoint
CREATE INDEX `outings_person` ON `outings` (`person_id`);--> statement-breakpoint
CREATE TABLE `people` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`nickname` text,
	`photo_key` text,
	`source` text DEFAULT 'other' NOT NULL,
	`stage` text DEFAULT 'matched' NOT NULL,
	`peak_rank` integer DEFAULT 0 NOT NULL,
	`position` real DEFAULT 0 NOT NULL,
	`vibe` integer,
	`phone` text,
	`instagram` text,
	`birthday` text,
	`met_on` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`notes` text,
	`nudge_every_days` integer,
	`last_contacted_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE INDEX `people_stage_position` ON `people` (`stage`,`position`);--> statement-breakpoint
CREATE TABLE `reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`person_id` text,
	`outing_id` text,
	`message` text NOT NULL,
	`due_at` integer NOT NULL,
	`fired_at` integer,
	`dismissed_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`outing_id`) REFERENCES `outings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `reminders_due` ON `reminders` (`due_at`);--> statement-breakpoint
CREATE INDEX `reminders_person` ON `reminders` (`person_id`);