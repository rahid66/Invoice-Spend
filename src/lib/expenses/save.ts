import "server-only";

import { eq } from "drizzle-orm";
import {
  db,
  expenses,
  processedMessages,
  reviewItems,
} from "@/lib/db";
import { findDuplicateExpense } from "@/lib/expenses/dedup";
import {
  attachDocumentsToExpense,
  collectDocumentsForMessage,
} from "@/lib/expenses/link-documents";
import type { BillingType, PaymentStatus } from "@/lib/extract/types";
import {
  findVendorByDomain,
  findVendorById,
  findVendorByName,
  isSenderBlocked,
  rememberVendor,
} from "@/lib/vendors/allow-block";
import {
  learnableVendorDomain,
  normalizeVendorName,
} from "@/lib/vendors/normalize";

export type SaveExpenseResult = {
  expenseId: number;
  created: boolean;
  linked: boolean;
  reason:
    | "created"
    | "gmail_message_id"
    | "vendor_invoice_number"
    | "vendor_amount_date"
    | "amount_date_complementary_document";
};

export type SaveExpenseError = {
  ok: false;
  message: string;
};

function nowIso() {
  return new Date().toISOString();
}

function mergedPaymentStatus(
  current: PaymentStatus,
  incoming: PaymentStatus,
  classification: string,
): PaymentStatus {
  if (current === "paid" || incoming === "paid") {
    return "paid";
  }

  if (
    classification === "receipt" ||
    classification === "payment_confirmation"
  ) {
    return "paid";
  }

  if (current === "unpaid" || incoming === "unpaid") {
    return "unpaid";
  }

  return "unknown";
}

function markImported(gmailMessageId: string, reason: string) {
  const timestamp = nowIso();
  db.update(reviewItems)
    .set({
      status: "confirmed",
      updatedAt: timestamp,
    })
    .where(eq(reviewItems.gmailMessageId, gmailMessageId))
    .run();

  db.update(processedMessages)
    .set({
      status: "imported",
      reason,
      processedAt: timestamp,
    })
    .where(eq(processedMessages.gmailMessageId, gmailMessageId))
    .run();
}

export function saveReviewItemAsExpense(
  gmailMessageId: string,
): SaveExpenseResult | SaveExpenseError {
  const item = db
    .select()
    .from(reviewItems)
    .where(eq(reviewItems.gmailMessageId, gmailMessageId))
    .get();

  if (!item) {
    return { ok: false, message: "Review item not found." };
  }

  if (item.status === "rejected") {
    return { ok: false, message: "Rejected items cannot be saved." };
  }

  const message = db
    .select()
    .from(processedMessages)
    .where(eq(processedMessages.gmailMessageId, gmailMessageId))
    .get();

  if (isSenderBlocked(message?.fromEmail)) {
    return { ok: false, message: "This sender is on the block list." };
  }

  const vendorName = normalizeVendorName(item.vendor);
  if (
    !vendorName ||
    !item.expenseDate ||
    item.amountMinor === null ||
    !item.currency
  ) {
    return {
      ok: false,
      message: "Vendor, date, amount, and currency are required before saving.",
    };
  }

  const knownVendor =
    findVendorByName(vendorName) ??
    findVendorByDomain(learnableVendorDomain(message?.fromEmail));

  const duplicate = findDuplicateExpense({
    gmailMessageId,
    vendorId: knownVendor?.id ?? null,
    invoiceNumber: item.invoiceNumber,
    amountMinor: item.amountMinor,
    currency: item.currency,
    expenseDate: item.expenseDate,
    classification: item.classification,
  });

  const documents = collectDocumentsForMessage(
    gmailMessageId,
    item.classification,
  );
  const timestamp = nowIso();

  if (duplicate) {
    if (duplicate.expense.vendorId) {
      const existingVendor = findVendorById(duplicate.expense.vendorId);
      if (existingVendor) {
        rememberVendor({
          name: existingVendor.name,
          fromEmail: message?.fromEmail,
          billingType: item.billingType,
        });
      }
    }

    const nextStatus = mergedPaymentStatus(
      duplicate.expense.paymentStatus,
      item.paymentStatus,
      item.classification,
    );

    db.update(expenses)
      .set({
        paymentStatus: nextStatus,
        invoiceNumber: duplicate.expense.invoiceNumber || item.invoiceNumber,
        taxAmountMinor:
          duplicate.expense.taxAmountMinor ?? item.taxAmountMinor,
        billingType:
          duplicate.expense.billingType === "subscription" ||
          item.billingType === "subscription"
            ? "subscription"
            : duplicate.expense.billingType,
        description: duplicate.expense.description || item.description,
        updatedAt: timestamp,
      })
      .where(eq(expenses.id, duplicate.expense.id))
      .run();

    attachDocumentsToExpense(duplicate.expense.id, documents);
    markImported(gmailMessageId, `linked_${duplicate.reason}`);

    return {
      expenseId: duplicate.expense.id,
      created: false,
      linked: true,
      reason: duplicate.reason,
    };
  }

  const vendor = rememberVendor({
    name: vendorName,
    fromEmail: message?.fromEmail,
    billingType: item.billingType,
  });

  const inserted = db
    .insert(expenses)
    .values({
      expenseDate: item.expenseDate,
      vendorId: vendor.id,
      description: item.description,
      categoryId: null,
      invoiceNumber: item.invoiceNumber,
      amountMinor: item.amountMinor,
      currency: item.currency,
      taxAmountMinor: item.taxAmountMinor,
      paymentStatus: item.paymentStatus,
      billingType: item.billingType as BillingType,
      confidence: item.confidence,
      notes: item.notes,
      updatedAt: timestamp,
    })
    .returning()
    .get();

  attachDocumentsToExpense(inserted.id, documents);
  markImported(gmailMessageId, "saved");

  return {
    expenseId: inserted.id,
    created: true,
    linked: false,
    reason: "created",
  };
}

export function saveReadyAndConfirmedItems() {
  const rows = db
    .select({
      gmailMessageId: reviewItems.gmailMessageId,
      status: reviewItems.status,
      processedStatus: processedMessages.status,
    })
    .from(reviewItems)
    .innerJoin(
      processedMessages,
      eq(reviewItems.gmailMessageId, processedMessages.gmailMessageId),
    )
    .all()
    .filter(
      (row) =>
        row.processedStatus !== "imported" &&
        (row.status === "ready" || row.status === "confirmed"),
    );

  const summary = {
    saved: 0,
    linked: 0,
    failed: 0,
  };

  for (const row of rows) {
    const result = saveReviewItemAsExpense(row.gmailMessageId);
    if ("ok" in result) {
      summary.failed += 1;
      continue;
    }

    if (result.created) {
      summary.saved += 1;
    } else {
      summary.linked += 1;
    }
  }

  return summary;
}
