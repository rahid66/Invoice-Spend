CREATE TABLE `blocked_senders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sender` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "blocked_senders_kind_check" CHECK("blocked_senders"."kind" in ('email', 'domain'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blocked_senders_sender_unique` ON `blocked_senders` (`sender`);