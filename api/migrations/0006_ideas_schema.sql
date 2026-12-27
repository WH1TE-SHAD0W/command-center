CREATE TABLE `ideas_ideas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`external_id` text,
	`title` text NOT NULL,
	`note` text NOT NULL,
	`source` text,
	`captured_at` integer NOT NULL,
	`people` text DEFAULT '[]' NOT NULL,
	`status` text NOT NULL,
	`status_changed_at` integer,
	`embedding` text,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ideas_ideas_external_id_unique` ON `ideas_ideas` (`external_id`);