CREATE TABLE `kitchen_upload_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`r2_key` text,
	`created_at` integer NOT NULL
);
