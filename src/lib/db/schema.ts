import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// SQLite has no native timestamp type. ISO-8601 text is readable in the
// database file and sorts correctly as a string.
const createdAt = text("created_at")
  .notNull()
  .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`);

const updatedAt = text("updated_at")
  .notNull()
  .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`);

export const processedMessageStatuses = [
  "imported",
  "skipped",
  "needs_review",
  "error",
] as const;

export const paymentStatuses = ["paid", "unpaid", "unknown"] as const;
export const billingTypes = ["subscription", "one_time"] as const;
export const documentTypes = [
  "invoice",
  "receipt",
  "payment_confirmation",
  "other",
] as const;
export const billingClassifications = [
  "invoice",
  "receipt",
  "payment_confirmation",
  "not_billing",
] as const;
export const reviewItemStatuses = [
  "pending",
  "ready",
  "confirmed",
  "rejected",
] as const;
export const syncRunStatuses = ["running", "success", "error"] as const;
export const blockedSenderKinds = ["email", "domain"] as const;

// One row for this local app: connected Gmail, display currency, last sync.
export const usersSettings = sqliteTable("users_settings", {
  id: integer("id").primaryKey(),
  gmailAddress: text("gmail_address"),
  displayCurrency: text("display_currency").notNull().default("INR"),
  // Converted totals are optional. Original expense amounts never change.
  showConvertedTotals: integer("show_converted_totals", { mode: "boolean" })
    .notNull()
    .default(false),
  lastSyncAt: text("last_sync_at"),
  createdAt,
  updatedAt,
});

// Encrypted Gmail tokens. Plaintext tokens never go in this table.
export const oauthTokens = sqliteTable("oauth_tokens", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  provider: text("provider").notNull().default("google"),
  email: text("email").notNull(),
  encryptedAccessToken: text("encrypted_access_token").notNull(),
  encryptedRefreshToken: text("encrypted_refresh_token").notNull(),
  accessTokenExpiresAt: text("access_token_expires_at"),
  scopes: text("scopes").notNull(),
  createdAt,
  updatedAt,
});

// Every Gmail message we looked at, including skipped mail.
// Remembering the ID is the first defense against duplicate imports.
export const processedMessages = sqliteTable(
  "processed_messages",
  {
    gmailMessageId: text("gmail_message_id").primaryKey(),
    threadId: text("thread_id"),
    status: text("status", { enum: processedMessageStatuses }).notNull(),
    reason: text("reason"),
    fromEmail: text("from_email"),
    subject: text("subject"),
    receivedAt: text("received_at"),
    processedAt: text("processed_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    index("processed_messages_status_idx").on(table.status),
    check(
      "processed_messages_status_check",
      sql`${table.status} in ('imported', 'skipped', 'needs_review', 'error')`,
    ),
  ],
);

export const categories = sqliteTable(
  "categories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    isSystem: integer("is_system", { mode: "boolean" }).notNull().default(true),
    createdAt,
  },
  (table) => [
    uniqueIndex("categories_name_unique").on(table.name),
    uniqueIndex("categories_slug_unique").on(table.slug),
  ],
);

export const vendors = sqliteTable(
  "vendors",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    // JSON array of sender domains, for example ["aws.amazon.com"].
    domains: text("domains").notNull().default("[]"),
    defaultCategoryId: integer("default_category_id").references(
      () => categories.id,
    ),
    isSubscription: integer("is_subscription", { mode: "boolean" })
      .notNull()
      .default(false),
    isBlocked: integer("is_blocked", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt,
    updatedAt,
  },
  (table) => [uniqueIndex("vendors_name_unique").on(table.name)],
);

// Amounts are integer minor units: 1999 means 19.99 in a 2-decimal currency.
// Never store money as floating-point numbers. 0.1 + 0.2 is not 0.3 in IEEE floats.
export const expenses = sqliteTable(
  "expenses",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    expenseDate: text("expense_date").notNull(),
    vendorId: integer("vendor_id").references(() => vendors.id),
    description: text("description"),
    categoryId: integer("category_id").references(() => categories.id),
    invoiceNumber: text("invoice_number"),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    taxAmountMinor: integer("tax_amount_minor"),
    paymentStatus: text("payment_status", { enum: paymentStatuses })
      .notNull()
      .default("unknown"),
    billingType: text("billing_type", { enum: billingTypes })
      .notNull()
      .default("one_time"),
    confidence: integer("confidence"),
    notes: text("notes"),
    createdAt,
    updatedAt,
  },
  (table) => [
    index("expenses_vendor_id_idx").on(table.vendorId),
    index("expenses_category_id_idx").on(table.categoryId),
    index("expenses_expense_date_idx").on(table.expenseDate),
    index("expenses_currency_idx").on(table.currency),
    check("expenses_currency_check", sql`length(${table.currency}) = 3`),
    check(
      "expenses_payment_status_check",
      sql`${table.paymentStatus} in ('paid', 'unpaid', 'unknown')`,
    ),
    check(
      "expenses_billing_type_check",
      sql`${table.billingType} in ('subscription', 'one_time')`,
    ),
  ],
);

// Extracted billing fields wait here until they are saved as expenses.
// Uncertain rows stay pending so a person can confirm, edit, or reject them.
export const reviewItems = sqliteTable(
  "review_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    gmailMessageId: text("gmail_message_id")
      .notNull()
      .references(() => processedMessages.gmailMessageId),
    status: text("status", { enum: reviewItemStatuses }).notNull(),
    classification: text("classification", {
      enum: billingClassifications,
    }).notNull(),
    vendor: text("vendor"),
    expenseDate: text("expense_date"),
    invoiceNumber: text("invoice_number"),
    amountMinor: integer("amount_minor"),
    currency: text("currency"),
    taxAmountMinor: integer("tax_amount_minor"),
    paymentStatus: text("payment_status", { enum: paymentStatuses })
      .notNull()
      .default("unknown"),
    billingType: text("billing_type", { enum: billingTypes })
      .notNull()
      .default("one_time"),
    description: text("description"),
    confidence: integer("confidence").notNull().default(0),
    usedOcr: integer("used_ocr", { mode: "boolean" }).notNull().default(false),
    amountConflict: integer("amount_conflict", { mode: "boolean" })
      .notNull()
      .default(false),
    notes: text("notes"),
    createdAt,
    updatedAt,
  },
  (table) => [
    uniqueIndex("review_items_gmail_message_id_unique").on(table.gmailMessageId),
    index("review_items_status_idx").on(table.status),
    check(
      "review_items_status_check",
      sql`${table.status} in ('pending', 'ready', 'confirmed', 'rejected')`,
    ),
    check(
      "review_items_classification_check",
      sql`${table.classification} in ('invoice', 'receipt', 'payment_confirmation', 'not_billing')`,
    ),
    check(
      "review_items_payment_status_check",
      sql`${table.paymentStatus} in ('paid', 'unpaid', 'unknown')`,
    ),
    check(
      "review_items_billing_type_check",
      sql`${table.billingType} in ('subscription', 'one_time')`,
    ),
    check(
      "review_items_currency_check",
      sql`${table.currency} is null or length(${table.currency}) = 3`,
    ),
  ],
);

// One expense can link an invoice and a receipt so spend is counted once.
export const documents = sqliteTable(
  "documents",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    expenseId: integer("expense_id").references(() => expenses.id),
    type: text("type", { enum: documentTypes }).notNull(),
    filePath: text("file_path").notNull(),
    originalFilename: text("original_filename"),
    mimeType: text("mime_type"),
    gmailMessageId: text("gmail_message_id").references(
      () => processedMessages.gmailMessageId,
    ),
    createdAt,
  },
  (table) => [
    index("documents_expense_id_idx").on(table.expenseId),
    index("documents_gmail_message_id_idx").on(table.gmailMessageId),
    check(
      "documents_type_check",
      sql`${table.type} in ('invoice', 'receipt', 'payment_confirmation', 'other')`,
    ),
  ],
);

// FX rates are display-only. Original expense amounts stay in their own currency.
// Rate is stored as text so 83.125 does not become a binary float.
export const fxRates = sqliteTable(
  "fx_rates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    baseCurrency: text("base_currency").notNull(),
    quoteCurrency: text("quote_currency").notNull(),
    rate: text("rate").notNull(),
    rateDate: text("rate_date").notNull(),
    source: text("source").notNull().default("frankfurter"),
    fetchedAt: text("fetched_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    uniqueIndex("fx_rates_pair_date_source_unique").on(
      table.baseCurrency,
      table.quoteCurrency,
      table.rateDate,
      table.source,
    ),
    check("fx_rates_base_currency_check", sql`length(${table.baseCurrency}) = 3`),
    check(
      "fx_rates_quote_currency_check",
      sql`length(${table.quoteCurrency}) = 3`,
    ),
  ],
);

// Rejecting a Review item remembers the sender so the same noise is skipped later.
export const blockedSenders = sqliteTable(
  "blocked_senders",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sender: text("sender").notNull(),
    kind: text("kind", { enum: blockedSenderKinds }).notNull(),
    createdAt,
  },
  (table) => [
    uniqueIndex("blocked_senders_sender_unique").on(table.sender),
    check(
      "blocked_senders_kind_check",
      sql`${table.kind} in ('email', 'domain')`,
    ),
  ],
);

export const syncRuns = sqliteTable(
  "sync_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    startedAt: text("started_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    finishedAt: text("finished_at"),
    status: text("status", { enum: syncRunStatuses }).notNull().default("running"),
    foundCount: integer("found_count").notNull().default(0),
    processedCount: integer("processed_count").notNull().default(0),
    importedCount: integer("imported_count").notNull().default(0),
    skippedCount: integer("skipped_count").notNull().default(0),
    reviewCount: integer("review_count").notNull().default(0),
    errorCount: integer("error_count").notNull().default(0),
    errorMessage: text("error_message"),
  },
  (table) => [
    check(
      "sync_runs_status_check",
      sql`${table.status} in ('running', 'success', 'error')`,
    ),
  ],
);
