CREATE TABLE `diary` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`external_id` text NOT NULL,
	`day` text NOT NULL,
	`answers` text DEFAULT '[]' NOT NULL,
	`submitted_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `diary_external_id_unique` ON `diary` (`external_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `diary_day_unique` ON `diary` (`day`);