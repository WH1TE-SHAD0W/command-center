CREATE TABLE `habits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`kind` text NOT NULL,
	`kind_config` text DEFAULT '{}' NOT NULL,
	`schedule` text NOT NULL,
	`schedule_config` text DEFAULT '{}' NOT NULL,
	`xp_equation` text NOT NULL,
	`icon` text,
	`sort_position` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
