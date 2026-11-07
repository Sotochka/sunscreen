CREATE TABLE `planning_events` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`data` text NOT NULL,
	`exceptions` text DEFAULT '{}' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "planning_events_json" CHECK(json_valid("planning_events"."data") AND json_valid("planning_events"."exceptions"))
);
--> statement-breakpoint
CREATE INDEX `planning_events_household` ON `planning_events` (`household_id`);--> statement-breakpoint
CREATE TABLE `planning_goals` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`data` text NOT NULL,
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "planning_goals_json" CHECK(json_valid("planning_goals"."data"))
);
--> statement-breakpoint
CREATE INDEX `planning_goals_household_period` ON `planning_goals` (`household_id`,`period_start`,`period_end`);