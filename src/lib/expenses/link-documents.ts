import "server-only";

import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { db, documents } from "@/lib/db";
import type { BillingClassification } from "@/lib/extract/types";
import { candidateDirectory, safePathSegment } from "@/lib/files/safe-path";
import type { CandidateMetadata } from "@/lib/gmail/fetch";

export type DocumentType =
  | "invoice"
  | "receipt"
  | "payment_confirmation"
  | "other";

export type LinkedDocumentInput = {
  type: DocumentType;
  filePath: string;
  originalFilename: string | null;
  mimeType: string | null;
  gmailMessageId: string;
};

function documentTypeFromName(
  filename: string,
  fallback: DocumentType,
): DocumentType {
  const lower = filename.toLowerCase();
  if (lower.includes("invoice")) {
    return "invoice";
  }
  if (lower.includes("receipt")) {
    return "receipt";
  }
  if (lower.includes("payment")) {
    return "payment_confirmation";
  }
  return fallback;
}

function classificationToDocumentType(
  classification: BillingClassification,
): DocumentType {
  if (classification === "not_billing") {
    return "other";
  }

  return classification;
}

function readCandidate(messageId: string): CandidateMetadata | null {
  const candidatePath = path.join(candidateDirectory(messageId), "candidate.json");
  if (!fs.existsSync(candidatePath)) {
    return null;
  }

  return JSON.parse(fs.readFileSync(candidatePath, "utf8")) as CandidateMetadata;
}

export function collectDocumentsForMessage(
  gmailMessageId: string,
  classification: BillingClassification,
): LinkedDocumentInput[] {
  const fallbackType = classificationToDocumentType(classification);
  const candidate = readCandidate(gmailMessageId);
  const collected: LinkedDocumentInput[] = [];

  if (candidate) {
    for (const attachment of candidate.attachments) {
      collected.push({
        type: documentTypeFromName(attachment.filename, fallbackType),
        filePath: attachment.relativePath,
        originalFilename: attachment.filename,
        mimeType: attachment.mimeType,
        gmailMessageId,
      });
    }
  }

  // PDF invoices and receipts are the billing documents. Keep the source
  // email only when the message had no PDF, so saved expenses are not padded
  // with candidate.json rows.
  if (collected.length > 0) {
    return collected;
  }

  const directory = candidateDirectory(gmailMessageId);
  const rawPath = path.join(directory, "raw.eml");
  const candidatePath = path.join(directory, "candidate.json");
  const emailFile = fs.existsSync(rawPath)
    ? rawPath
    : fs.existsSync(candidatePath)
      ? candidatePath
      : null;

  if (emailFile) {
    collected.push({
      type: fallbackType,
      filePath: path.posix.join(
        "data/files",
        safePathSegment(gmailMessageId),
        path.basename(emailFile),
      ),
      originalFilename: path.basename(emailFile),
      mimeType: emailFile.endsWith(".eml")
        ? "message/rfc822"
        : "application/json",
      gmailMessageId,
    });
  }

  return collected;
}

export function attachDocumentsToExpense(
  expenseId: number,
  items: LinkedDocumentInput[],
) {
  for (const item of items) {
    const existing = db
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(
          eq(documents.gmailMessageId, item.gmailMessageId),
          eq(documents.filePath, item.filePath),
        ),
      )
      .get();

    if (existing) {
      db.update(documents)
        .set({ expenseId })
        .where(eq(documents.id, existing.id))
        .run();
      continue;
    }

    db.insert(documents)
      .values({
        expenseId,
        type: item.type,
        filePath: item.filePath,
        originalFilename: item.originalFilename,
        mimeType: item.mimeType,
        gmailMessageId: item.gmailMessageId,
      })
      .run();
  }
}

export function listDocumentsForExpense(expenseId: number) {
  return db
    .select()
    .from(documents)
    .where(eq(documents.expenseId, expenseId))
    .all();
}
