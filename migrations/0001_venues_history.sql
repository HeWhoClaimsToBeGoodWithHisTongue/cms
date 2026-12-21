CREATE TABLE `person_events` (
	`id` text PRIMARY KEY NOT NULL,
	`person_id` text NOT NULL,
	`kind` text NOT NULL,
	`from_stage` text,
	`to_stage` text,
	`at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `person_events_person_at` ON `person_events` (`person_id`,`at`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `venues` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`aliases` text DEFAULT '[]' NOT NULL,
	`address` text,
	`area` text,
	`lat` real,
	`lng` real,
	`provider` text,
	`provider_place_id` text,
	`geocoded_at` integer,
	`category` text,
	`notes` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `venues_provider_place` ON `venues` (`provider`,`provider_place_id`);--> statement-breakpoint
CREATE INDEX `venues_name_key` ON `venues` (`name_key`);--> statement-breakpoint
CREATE INDEX `venues_lat_lng` ON `venues` (`lat`,`lng`);--> statement-breakpoint
ALTER TABLE `outings` ADD `ends_at` integer;--> statement-breakpoint
ALTER TABLE `outings` ADD `venue_id` text REFERENCES venues(id) ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX `outings_venue` ON `outings` (`venue_id`,`starts_at`);--> statement-breakpoint
-- History backfill: only facts already in the data, with deterministic IDs so it can't double up.
INSERT INTO `person_events` (`id`, `person_id`, `kind`, `at`)
	SELECT 'created-' || `id`, `id`, 'created', `created_at` FROM `people`;--> statement-breakpoint
INSERT INTO `person_events` (`id`, `person_id`, `kind`, `at`)
	SELECT 'contact-' || p.`id`, p.`id`, 'contact', p.`last_contacted_at` FROM `people` p
	WHERE p.`last_contacted_at` IS NOT NULL
		AND p.`last_contacted_at` > p.`created_at` + 60000
		AND NOT EXISTS (SELECT 1 FROM `outings` o WHERE o.`person_id` = p.`id` AND o.`starts_at` = p.`last_contacted_at`);--> statement-breakpoint
INSERT INTO `person_events` (`id`, `person_id`, `kind`, `at`)
	SELECT 'archived-' || `id`, `id`, 'archived', `archived_at` FROM `people` WHERE `archived_at` IS NOT NULL;
