CREATE TABLE `saved_search_alert` (
	`saved_search_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`verifiee_le` text DEFAULT '' NOT NULL,
	`vues` text,
	FOREIGN KEY (`saved_search_id`) REFERENCES `saved_search`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `saved_search_alert_user_id_idx` ON `saved_search_alert` (`user_id`);--> statement-breakpoint
CREATE INDEX `saved_search_alert_verifiee_le_idx` ON `saved_search_alert` (`verifiee_le`);--> statement-breakpoint
ALTER TABLE `preference` ADD `agenda_jeton` text;--> statement-breakpoint
CREATE UNIQUE INDEX `preference_agenda_jeton_unique` ON `preference` (`agenda_jeton`);--> statement-breakpoint
ALTER TABLE `reminder` ADD `heure` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `reminder` ADD `lieu` text DEFAULT '' NOT NULL;