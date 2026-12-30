import "server-only";

import fs from "node:fs";
import path from "node:path";
import { desc, eq } from "drizzle-orm";
import {
  db,
  processedMessages,
  reviewItems,
} from "@/lib/db";
import { saveReviewItemAsExpense } from "@/lib/expenses/save";
import type { BillingType, PaymentStatus } from "@/lib/extract/types";
import { candidateDirectory } from "@/lib/files/safe-path";
import type { CandidateMetadata } from "@/lib/gmail/fetch";
import { blockSender } from "@/lib/vendors/allow-block";

export type ReviewItemRecord = typeof reviewItems.$inferSelect & {
  fromEmail: string | null;
  subject: string | null;
  receivedAt: string | null;
  reason: string | null;
};

export type ReviewEditInput = {
  vendor?: string | null;
  expenseDate?: string | null;
  invoiceNumber?: string | null;
  amountMinor?: number | null;
  currency?: string | null;
  taxAmountMinor?: number | null;
  paymentStatus?: PaymentStatus;
  billingType?: BillingType;
  description?: string | null;
};

function nowIso() {
  return new Date().toISOString();
}

function withMessageMeta(
  item: typeof reviewItems.$inferSelect,
): ReviewItemRecord {
  const message = db
    .select({
      fromEmail: processedMessages.fromEmail,
      subject: processedMessages.subject,
      receivedAt: processedMessages.receivedAt,
      reason: processedMessages.reason,
    })
    .from(processedMessages)
    .where(eq(processedMessages.gmailMessageId, item.gmailMessageId))
    .get();

  return {
    ...item,
    fromEmail: message?.fromEmail ?? null,
    subject: message?.subject ?? null,
    receivedAt: message?.receivedAt ?? null,
    reason: message?.reason ?? null,
  };
}

export function listReviewItems(status?: "pending" | "ready" | "confirmed") {
  const rows = status
    ? db
        .select()
        .from(reviewItems)
        .where(eq(reviewItems.status, status))
        .orderBy(desc(reviewItems.updatedAt))
        .all()
    : db
        .select()
        .from(reviewItems)
        .orderBy(desc(reviewItems.updatedAt))
        .all();

  return rows.map(withMessageMeta);
}

export function getReviewItem(gmailMessageId: string) {
  const item = db
    .select()
    .from(reviewItems)
    .where(eq(reviewItems.gmailMessageId, gmailMessageId))
    .get();

  return item ? withMessageMeta(item) : null;
}

export function readReviewSource(gmailMessageId: string) {
  const directory = candidateDirectory(gmailMessageId);
  const candidatePath = path.join(directory, "candidate.json");
  const extractionPath = path.join(directory, "extraction.json");

  if (!fs.existsSync(candidatePath)) {
    return null;
  }

  const candidate = JSON.parse(
    fs.readFileSync(candidatePath, "utf8"),
  ) as CandidateMetadata;
  const extraction = fs.existsSync(extractionPath)
    ? (JSON.parse(fs.readFileSync(extractionPath, "utf8")) as {
        sourceText?: string;
      })
    : null;

  return {
    from: candidate.from,
    fromEmail: candidate.fromEmail,
    subject: candidate.subject,
    receivedAt: candidate.receivedAt,
    attachments: candidate.attachments.map((attachment) => ({
      filename: attachment.filename,
      storedName: path.basename(attachment.relativePath),
      mimeType: attachment.mimeType,
      size: attachment.size,
    })),
    sourceText: extraction?.sourceText ?? "",
  };
}

function normalizeCurrency(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const currency = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(currency) ? currency : null;
}

export function updateReviewItem(gmailMessageId: string, input: ReviewEditInput) {
  const existing = getReviewItem(gmailMessageId);
  if (!existing || existing.status === "rejected") {
    return null;
  }

  const timestamp = nowIso();
  db.update(reviewItems)
    .set({
      vendor: input.vendor === undefined ? existing.vendor : input.vendor,
      expenseDate:
        input.expenseDate === undefined ? existing.expenseDate : input.expenseDate,
      invoiceNumber:
        input.invoiceNumber === undefined
          ? existing.invoiceNumber
          : input.invoiceNumber,
      amountMinor:
        input.amountMinor === undefined ? existing.amountMinor : input.amountMinor,
      currency:
        input.currency === undefined
          ? existing.currency
          : normalizeCurrency(input.currency),
      taxAmountMinor:
        input.taxAmountMinor === undefined
          ? existing.taxAmountMinor
          : input.taxAmountMinor,
      paymentStatus: input.paymentStatus ?? existing.paymentStatus,
      billingType: input.billingType ?? existing.billingType,
      description:
        input.description === undefined ? existing.description : input.description,
      updatedAt: timestamp,
    })
    .where(eq(reviewItems.gmailMessageId, gmailMessageId))
    .run();

  return getReviewItem(gmailMessageId);
}

export function confirmReviewItem(
  gmailMessageId: string,
  input?: ReviewEditInput,
) {
  if (input) {
    updateReviewItem(gmailMessageId, input);
  }

  const existing = getReviewItem(gmailMessageId);
  if (!existing || existing.status === "rejected") {
    return null;
  }

  const saved = saveReviewItemAsExpense(gmailMessageId);
  if ("ok" in saved) {
    return { error: saved.message, item: existing };
  }

  return { item: getReviewItem(gmailMessageId), save: saved };
}

export function rejectReviewItem(gmailMessageId: string) {
  const existing = getReviewItem(gmailMessageId);
  if (!existing) {
    return null;
  }

  const timestamp = nowIso();
  db.update(reviewItems)
    .set({
      status: "rejected",
      updatedAt: timestamp,
    })
    .where(eq(reviewItems.gmailMessageId, gmailMessageId))
    .run();

  db.update(processedMessages)
    .set({
      status: "skipped",
      reason: "rejected",
      processedAt: timestamp,
    })
    .where(eq(processedMessages.gmailMessageId, gmailMessageId))
    .run();

  blockSender(existing.fromEmail);

  return getReviewItem(gmailMessageId);
}

export function countReviewQueue() {
  return {
    pending: listReviewItems("pending").length,
    ready: listReviewItems("ready").length,
    confirmed: listReviewItems("confirmed").length,
  };
}
