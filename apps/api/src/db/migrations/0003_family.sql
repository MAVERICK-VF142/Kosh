CREATE TABLE `families` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `family_invites` (
	`code_hash` text PRIMARY KEY NOT NULL,
	`family_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`family_id`) REFERENCES `families`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `family_members` (
	`user_id` text PRIMARY KEY NOT NULL,
	`family_id` text NOT NULL,
	`owner` integer NOT NULL,
	`joined_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`family_id`) REFERENCES `families`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `family_members_family` ON `family_members` (`family_id`);--> statement-breakpoint
CREATE TABLE `family_ops` (
	`family_id` text NOT NULL,
	`op_id` text NOT NULL,
	`version` integer NOT NULL,
	PRIMARY KEY(`family_id`, `op_id`),
	FOREIGN KEY (`family_id`) REFERENCES `families`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `family_records` (
	`family_id` text NOT NULL,
	`id` text NOT NULL,
	`kind` text NOT NULL,
	`version` integer NOT NULL,
	`seq` integer NOT NULL,
	`body` text,
	PRIMARY KEY(`family_id`, `id`),
	FOREIGN KEY (`family_id`) REFERENCES `families`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `family_records_seq` ON `family_records` (`family_id`,`seq`);--> statement-breakpoint
CREATE TABLE `family_revisions` (
	`family_id` text NOT NULL,
	`record_id` text NOT NULL,
	`version` integer NOT NULL,
	`at` integer NOT NULL,
	`device` text NOT NULL,
	`body` text,
	PRIMARY KEY(`family_id`, `record_id`, `version`),
	FOREIGN KEY (`family_id`) REFERENCES `families`(`id`) ON UPDATE no action ON DELETE cascade
);
