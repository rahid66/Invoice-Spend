CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`is_system` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_unique` ON `categories` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE TABLE `documents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`expense_id` integer,
	`type` text NOT NULL,
	`file_path` text NOT NULL,
	`original_filename` text,
	`mime_type` text,
	`gmail_message_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`gmail_message_id`) REFERENCES `processed_messages`(`gmail_message_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "documents_type_check" CHECK("documents"."type" in ('invoice', 'receipt', 'payment_confirmation', 'other'))
);
--> statement-breakpoint
CREATE INDEX `documents_expense_id_idx` ON `documents` (`expense_id`);--> statement-breakpoint
CREATE INDEX `documents_gmail_message_id_idx` ON `documents` (`gmail_message_id`);--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`expense_date` text NOT NULL,
	`vendor_id` integer,
	`description` text,
	`category_id` integer,
	`invoice_number` text,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`tax_amount_minor` integer,
	`payment_status` text DEFAULT 'unknown' NOT NULL,
	`billing_type` text DEFAULT 'one_time' NOT NULL,
	`confidence` integer,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "expenses_currency_check" CHECK(length("expenses"."currency") = 3),
	CONSTRAINT "expenses_payment_status_check" CHECK("expenses"."payment_status" in ('paid', 'unpaid', 'unknown')),
	CONSTRAINT "expenses_billing_type_check" CHECK("expenses"."billing_type" in ('subscription', 'one_time'))
);
--> statement-breakpoint
CREATE INDEX `expenses_vendor_id_idx` ON `expenses` (`vendor_id`);--> statement-breakpoint
CREATE INDEX `expenses_category_id_idx` ON `expenses` (`category_id`);--> statement-breakpoint
CREATE INDEX `expenses_expense_date_idx` ON `expenses` (`expense_date`);--> statement-breakpoint
CREATE INDEX `expenses_currency_idx` ON `expenses` (`currency`);--> statement-breakpoint
CREATE TABLE `fx_rates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`base_currency` text NOT NULL,
	`quote_currency` text NOT NULL,
	`rate` text NOT NULL,
	`rate_date` text NOT NULL,
	`source` text DEFAULT 'frankfurter' NOT NULL,
	`fetched_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "fx_rates_base_currency_check" CHECK(length("fx_rates"."base_currency") = 3),
	CONSTRAINT "fx_rates_quote_currency_check" CHECK(length("fx_rates"."quote_currency") = 3)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fx_rates_pair_date_source_unique` ON `fx_rates` (`base_currency`,`quote_currency`,`rate_date`,`source`);--> statement-breakpoint
CREATE TABLE `oauth_tokens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text DEFAULT 'google' NOT NULL,
	`email` text NOT NULL,
	`encrypted_access_token` text NOT NULL,
	`encrypted_refresh_token` text NOT NULL,
	`access_token_expires_at` text,
	`scopes` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `processed_messages` (
	`gmail_message_id` text PRIMARY KEY NOT NULL,
	`thread_id` text,
	`status` text NOT NULL,
	`reason` text,
	`from_email` text,
	`subject` text,
	`received_at` text,
	`processed_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "processed_messages_status_check" CHECK("processed_messages"."status" in ('imported', 'skipped', 'needs_review', 'error'))
);
--> statement-breakpoint
CREATE INDEX `processed_messages_status_idx` ON `processed_messages` (`status`);--> statement-breakpoint
CREATE TABLE `sync_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`started_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`finished_at` text,
	`status` text DEFAULT 'running' NOT NULL,
	`found_count` integer DEFAULT 0 NOT NULL,
	`processed_count` integer DEFAULT 0 NOT NULL,
	`imported_count` integer DEFAULT 0 NOT NULL,
	`skipped_count` integer DEFAULT 0 NOT NULL,
	`review_count` integer DEFAULT 0 NOT NULL,
	`error_count` integer DEFAULT 0 NOT NULL,
	`error_message` text,
	CONSTRAINT "sync_runs_status_check" CHECK("sync_runs"."status" in ('running', 'success', 'error'))
);
--> statement-breakpoint
CREATE TABLE `users_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`gmail_address` text,
	`display_currency` text DEFAULT 'INR' NOT NULL,
	`last_sync_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `vendors` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`domains` text DEFAULT '[]' NOT NULL,
	`default_category_id` integer,
	`is_subscription` integer DEFAULT false NOT NULL,
	`is_blocked` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`default_category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vendors_name_unique` ON `vendors` (`name`);