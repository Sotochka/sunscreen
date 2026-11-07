CREATE TABLE `members` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`issuer` text NOT NULL,
	`subject` text NOT NULL,
	`email` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`requested_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`decided_at` text,
	CONSTRAINT "members_status" CHECK("members"."status" IN ('pending', 'approved', 'rejected', 'revoked'))
);
--> statement-breakpoint
CREATE INDEX `members_household_status` ON `members` (`household_id`,`status`,`requested_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `members_identity` ON `members` (`household_id`,`issuer`,`subject`);--> statement-breakpoint
CREATE TABLE `menu_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`date` text NOT NULL,
	`meal` text NOT NULL,
	`recipe_id` text,
	`text` text,
	`servings` real NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "menu_meal" CHECK("menu_entries"."meal" IN ('breakfast', 'lunch', 'dinner')),
	CONSTRAINT "menu_servings" CHECK("menu_entries"."servings" > 0),
	CONSTRAINT "menu_content" CHECK("menu_entries"."recipe_id" IS NOT NULL OR length(trim("menu_entries"."text")) > 0)
);
--> statement-breakpoint
CREATE INDEX `menu_household_date` ON `menu_entries` (`household_id`,`date`);--> statement-breakpoint
CREATE TABLE `recipes` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`title` text NOT NULL,
	`data` text NOT NULL,
	`favorite` integer DEFAULT 0 NOT NULL,
	`archived_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "recipes_data_json" CHECK(json_valid("recipes"."data")),
	CONSTRAINT "recipes_favorite" CHECK("recipes"."favorite" IN (0, 1))
);
--> statement-breakpoint
CREATE INDEX `recipes_household` ON `recipes` (`household_id`,`archived_at`,`title`);