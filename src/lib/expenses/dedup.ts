import "server-only";

import { eq } from "drizzle-orm";
import { db, documents, expenses } from "@/lib/db";
import {
  datesWithinWindow,
  invoiceNumbersMatch,
} from "@/lib/expenses/match";

export type DedupMatchReason =
  | "gmail_message_id"
  | "vendor_invoice_number"
  | "vendor_amount_date"
  | "amount_date_complementary_document";

export type DedupMatch = {
  expense: typeof expenses.$inferSelect;
  reason: DedupMatchReason;
};

export type DedupInput = {
  gmailMessageId: string;
  vendorId: number | null;
  invoiceNumber: string | null;
  amountMinor: number;
  currency: string;
  expenseDate: string;
  classification: string;
};

function isInvoiceLike(classification: string) {
  return classification === "invoice";
}

function isReceiptLike(classification: string) {
  return (
    classification === "receipt" || classification === "payment_confirmation"
  );
}

function expenseLooksLikeInvoice(expenseId: number) {
  const types = db
    .select({ type: documents.type })
    .from(documents)
    .where(eq(documents.expenseId, expenseId))
    .all()
    .map((row) => row.type);

  return types.includes("invoice") && !types.includes("receipt");
}

function expenseLooksLikeReceipt(expenseId: number) {
  const types = db
    .select({ type: documents.type })
    .from(documents)
    .where(eq(documents.expenseId, expenseId))
    .all()
    .map((row) => row.type);

  return (
    (types.includes("receipt") || types.includes("payment_confirmation")) &&
    !types.includes("invoice")
  );
}

function expenseById(id: number) {
  return db.select().from(expenses).where(eq(expenses.id, id)).get() ?? null;
}

export function findExpenseByGmailMessageId(gmailMessageId: string) {
  const document = db
    .select({ expenseId: documents.expenseId })
    .from(documents)
    .where(eq(documents.gmailMessageId, gmailMessageId))
    .all()
    .find((row) => row.expenseId !== null);

  if (!document?.expenseId) {
    return null;
  }

  return expenseById(document.expenseId);
}

export function findDuplicateExpense(input: DedupInput): DedupMatch | null {
  const byMessage = findExpenseByGmailMessageId(input.gmailMessageId);
  if (byMessage) {
    return { expense: byMessage, reason: "gmail_message_id" };
  }

  const vendorExpenses = input.vendorId
    ? db
        .select()
        .from(expenses)
        .where(eq(expenses.vendorId, input.vendorId))
        .all()
    : [];

  if (input.invoiceNumber) {
    const byInvoice = vendorExpenses.find((expense) =>
      invoiceNumbersMatch(expense.invoiceNumber, input.invoiceNumber),
    );
    if (byInvoice) {
      return { expense: byInvoice, reason: "vendor_invoice_number" };
    }
  }

  const byAmountDate = vendorExpenses.find(
    (expense) =>
      expense.amountMinor === input.amountMinor &&
      expense.currency === input.currency &&
      datesWithinWindow(expense.expenseDate, input.expenseDate),
  );

  if (byAmountDate) {
    return { expense: byAmountDate, reason: "vendor_amount_date" };
  }

  // Extraction can name the same merchant differently on the invoice and
  // the receipt, for example "X Subscription" and "Grok xAI". If amount,
  // currency, and date already match, and one side is an invoice while the
  // other is a receipt, link them only when exactly one candidate exists.
  const complementary = db
    .select()
    .from(expenses)
    .all()
    .filter(
      (expense) =>
        expense.amountMinor === input.amountMinor &&
        expense.currency === input.currency &&
        datesWithinWindow(expense.expenseDate, input.expenseDate) &&
        ((isReceiptLike(input.classification) &&
          expenseLooksLikeInvoice(expense.id)) ||
          (isInvoiceLike(input.classification) &&
            expenseLooksLikeReceipt(expense.id))),
    );

  if (complementary.length === 1) {
    return {
      expense: complementary[0],
      reason: "amount_date_complementary_document",
    };
  }

  return null;
}
