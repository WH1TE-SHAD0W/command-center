ALTER TABLE `events` ADD `external_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `events_external_id_unique` ON `events` (`external_id`);