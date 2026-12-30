CREATE TABLE `review_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`gmail_message_id` text NOT NULL,
	`status` text NOT NULL,
	`classification` text NOT NULL,
	`vendor` text,
	`expense_date` text,
	`invoice_number` text,
	`amount_minor` integer,
	`currency` text,
	`tax_amount_minor` integer,
	`payment_status` text DEFAULT 'unknown' NOT NULL,
	`billing_type` text DEFAULT 'one_time' NOT NULL,
	`description` text,
	`confidence` integer DEFAULT 0 NOT NULL,
	`used_ocr` integer DEFAULT false NOT NULL,
	`amount_conflict` integer DEFAULT false NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`gmail_message_id`) REFERENCES `processed_messages`(`gmail_message_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "review_items_status_check" CHECK("review_items"."status" in ('pending', 'ready', 'confirmed', 'rejected')),
	CONSTRAINT "review_items_classification_check" CHECK("review_items"."classification" in ('invoice', 'receipt', 'payment_confirmation', 'not_billing')),
	CONSTRAINT "review_items_payment_status_check" CHECK("review_items"."payment_status" in ('paid', 'unpaid', 'unknown')),
	CONSTRAINT "review_items_billing_type_check" CHECK("review_items"."billing_type" in ('subscription', 'one_time')),
	CONSTRAINT "review_items_currency_check" CHECK("review_items"."currency" is null or length("review_items"."currency") = 3)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `review_items_gmail_message_id_unique` ON `review_items` (`gmail_message_id`);--> statement-breakpoint
CREATE INDEX `review_items_status_idx` ON `review_items` (`status`);