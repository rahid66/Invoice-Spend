import "server-only";

import { desc, eq } from "drizzle-orm";
import {
  categories,
  db,
  documents,
  expenses,
  processedMessages,
  vendors,
} from "@/lib/db";
import { paidTotalsByCurrency } from "@/lib/money/totals";

export type ExpenseListItem = {
  id: number;
  expenseDate: string;
  vendorId: number | null;
  vendorName: string | null;
  description: string | null;
  categoryId: number | null;
  categoryName: string | null;
  invoiceNumber: string | null;
  amountMinor: number;
  currency: string;
  paymentStatus: "paid" | "unpaid" | "unknown";
  billingType: "subscription" | "one_time";
  documentCount: number;
  documentTypes: string[];
};

export type ExpenseDocument = {
  id: number;
  type: "invoice" | "receipt" | "payment_confirmation" | "other";
  originalFilename: string | null;
  mimeType: string | null;
  gmailMessageId: string | null;
  canPreview: boolean;
};

export type ExpenseSourceMessage = {
  gmailMessageId: string;
  fromEmail: string | null;
  subject: string | null;
  receivedAt: string | null;
};

export type ExpenseDetail = ExpenseListItem & {
  description: string | null;
  taxAmountMinor: number | null;
  notes: string | null;
  createdAt: string;
  documents: ExpenseDocument[];
  sources: ExpenseSourceMessage[];
};

export type VendorListItem = {
  id: number;
  name: string;
  domains: string;
  isSubscription: boolean;
  isBlocked: boolean;
  expenseCount: number;
  paidSpend: { currency: string; amountMinor: number }[];
};

export type VendorExpenseItem = {
  id: number;
  expenseDate: string;
  paymentStatus: "paid" | "unpaid" | "unknown";
  amountMinor: number;
  currency: string;
  receiptDocumentId: number | null;
};

export type VendorDetail = {
  id: number;
  name: string;
  domains: string;
  isSubscription: boolean;
  expenses: VendorExpenseItem[];
};

const PREVIEWABLE_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg"];

function canPreviewDocument(
  filename: string | null,
  mimeType: string | null,
) {
  const lowerName = filename?.toLowerCase() ?? "";
  const lowerMime = mimeType?.toLowerCase() ?? "";

  return (
    PREVIEWABLE_EXTENSIONS.some((extension) => lowerName.endsWith(extension)) ||
    lowerMime === "application/pdf" ||
    lowerMime === "image/png" ||
    lowerMime === "image/jpeg"
  );
}

export function getExpenseDetail(id: number): ExpenseDetail | null {
  const row = db
    .select({
      id: expenses.id,
      expenseDate: expenses.expenseDate,
      vendorId: expenses.vendorId,
      vendorName: vendors.name,
      description: expenses.description,
      categoryId: expenses.categoryId,
      categoryName: categories.name,
      invoiceNumber: expenses.invoiceNumber,
      amountMinor: expenses.amountMinor,
      currency: expenses.currency,
      taxAmountMinor: expenses.taxAmountMinor,
      paymentStatus: expenses.paymentStatus,
      billingType: expenses.billingType,
      notes: expenses.notes,
      createdAt: expenses.createdAt,
    })
    .from(expenses)
    .leftJoin(vendors, eq(expenses.vendorId, vendors.id))
    .leftJoin(categories, eq(expenses.categoryId, categories.id))
    .where(eq(expenses.id, id))
    .get();

  if (!row) {
    return null;
  }

  const linkedDocuments = db
    .select({
      id: documents.id,
      type: documents.type,
      filePath: documents.filePath,
      originalFilename: documents.originalFilename,
      mimeType: documents.mimeType,
      gmailMessageId: documents.gmailMessageId,
    })
    .from(documents)
    .where(eq(documents.expenseId, id))
    .all();

  const expenseDocuments: ExpenseDocument[] = linkedDocuments.map((document) => ({
    id: document.id,
    type: document.type,
    originalFilename: document.originalFilename,
    mimeType: document.mimeType,
    gmailMessageId: document.gmailMessageId,
    canPreview: canPreviewDocument(
      document.originalFilename || document.filePath,
      document.mimeType,
    ),
  }));

  const messageIds = [
    ...new Set(
      linkedDocuments
        .map((document) => document.gmailMessageId)
        .filter((value): value is string => Boolean(value)),
    ),
  ];

  const sources: ExpenseSourceMessage[] = messageIds.map((gmailMessageId) => {
    const message = db
      .select({
        gmailMessageId: processedMessages.gmailMessageId,
        fromEmail: processedMessages.fromEmail,
        subject: processedMessages.subject,
        receivedAt: processedMessages.receivedAt,
      })
      .from(processedMessages)
      .where(eq(processedMessages.gmailMessageId, gmailMessageId))
      .get();

    return (
      message ?? {
        gmailMessageId,
        fromEmail: null,
        subject: null,
        receivedAt: null,
      }
    );
  });

  return {
    ...row,
    documentCount: expenseDocuments.length,
    documentTypes: [...new Set(expenseDocuments.map((document) => document.type))],
    documents: expenseDocuments,
    sources,
  };
}

export function listVendorsWithSpend(): VendorListItem[] {
  const vendorRows = db
    .select({
      id: vendors.id,
      name: vendors.name,
      domains: vendors.domains,
      isSubscription: vendors.isSubscription,
      isBlocked: vendors.isBlocked,
    })
    .from(vendors)
    .orderBy(vendors.name)
    .all();

  const expenseRows = db
    .select({
      vendorId: expenses.vendorId,
      amountMinor: expenses.amountMinor,
      currency: expenses.currency,
      paymentStatus: expenses.paymentStatus,
    })
    .from(expenses)
    .all();

  return vendorRows.map((vendor) => {
    const vendorExpenses = expenseRows.filter(
      (expense) => expense.vendorId === vendor.id,
    );
    const paidExpenses = vendorExpenses.filter(
      (expense) => expense.paymentStatus === "paid",
    );

    return {
      ...vendor,
      expenseCount: vendorExpenses.length,
      paidSpend: paidTotalsByCurrency(paidExpenses),
    };
  });
}

export function getVendorDetail(id: number): VendorDetail | null {
  const vendor = db
    .select({
      id: vendors.id,
      name: vendors.name,
      domains: vendors.domains,
      isSubscription: vendors.isSubscription,
    })
    .from(vendors)
    .where(eq(vendors.id, id))
    .get();

  if (!vendor) {
    return null;
  }

  const vendorExpenses = db
    .select({
      id: expenses.id,
      expenseDate: expenses.expenseDate,
      paymentStatus: expenses.paymentStatus,
      amountMinor: expenses.amountMinor,
      currency: expenses.currency,
    })
    .from(expenses)
    .where(eq(expenses.vendorId, id))
    .orderBy(desc(expenses.expenseDate), desc(expenses.id))
    .all();

  const expenseIds = new Set(vendorExpenses.map((expense) => expense.id));
  const linkedDocuments = db
    .select({
      id: documents.id,
      expenseId: documents.expenseId,
      type: documents.type,
      originalFilename: documents.originalFilename,
      mimeType: documents.mimeType,
      filePath: documents.filePath,
    })
    .from(documents)
    .all();

  // A receipt PDF is the file behind the Receipt button. If that payment
  // only has an invoice PDF, use that so the button still opens a file.
  const receiptDocumentByExpenseId = new Map<number, number>();
  const invoiceFallbackByExpenseId = new Map<number, number>();
  for (const document of linkedDocuments) {
    if (document.expenseId === null || !expenseIds.has(document.expenseId)) {
      continue;
    }

    if (
      !canPreviewDocument(
        document.originalFilename || document.filePath,
        document.mimeType,
      )
    ) {
      continue;
    }

    if (
      document.type === "receipt" &&
      !receiptDocumentByExpenseId.has(document.expenseId)
    ) {
      receiptDocumentByExpenseId.set(document.expenseId, document.id);
    }

    if (
      document.type === "invoice" &&
      !invoiceFallbackByExpenseId.has(document.expenseId)
    ) {
      invoiceFallbackByExpenseId.set(document.expenseId, document.id);
    }
  }

  return {
    ...vendor,
    expenses: vendorExpenses.map((expense) => ({
      ...expense,
      receiptDocumentId:
        receiptDocumentByExpenseId.get(expense.id) ??
        invoiceFallbackByExpenseId.get(expense.id) ??
        null,
    })),
  };
}

