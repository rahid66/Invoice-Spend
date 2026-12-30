import "server-only";

import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import {
  db,
  processedMessages,
  reviewItems,
} from "@/lib/db";
import { saveReviewItemAsExpense } from "@/lib/expenses/save";
import { classifyBillingDocument } from "@/lib/extract/classify";
import { isHighConfidence, scoreConfidence } from "@/lib/extract/confidence";
import {
  amountsConflict,
  extractFields,
  preferPdfFields,
} from "@/lib/extract/fields";
import { parseEmailCandidate } from "@/lib/extract/parse-email";
import { parsePdfFile } from "@/lib/extract/parse-pdf";
import type { ExtractionResult } from "@/lib/extract/types";
import { candidateDirectory } from "@/lib/files/safe-path";
import type { CandidateMetadata } from "@/lib/gmail/fetch";
import { isSenderBlocked } from "@/lib/vendors/allow-block";

function nowIso() {
  return new Date().toISOString();
}

function readCandidate(messageId: string): CandidateMetadata | null {
  const candidatePath = path.join(candidateDirectory(messageId), "candidate.json");
  if (!fs.existsSync(candidatePath)) {
    return null;
  }

  return JSON.parse(fs.readFileSync(candidatePath, "utf8")) as CandidateMetadata;
}

function writeExtractionFile(messageId: string, result: ExtractionResult) {
  const directory = candidateDirectory(messageId);
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(
    path.join(directory, "extraction.json"),
    JSON.stringify(
      {
        classification: result.classification,
        confidence: result.confidence,
        usedOcr: result.usedOcr,
        amountConflict: result.amountConflict,
        vendor: result.vendor,
        expenseDate: result.expenseDate,
        invoiceNumber: result.invoiceNumber,
        amountMinor: result.amountMinor,
        currency: result.currency,
        taxAmountMinor: result.taxAmountMinor,
        paymentStatus: result.paymentStatus,
        billingType: result.billingType,
        description: result.description,
        sourceText: result.sourceText,
      },
      null,
      2,
    ),
  );
}

export async function extractCandidate(
  messageId: string,
): Promise<ExtractionResult> {
  const candidate = readCandidate(messageId);
  if (!candidate) {
    throw new Error("Candidate files are missing.");
  }

  const email = await parseEmailCandidate(candidate);
  const pdfResults = [];

  for (const attachment of candidate.attachments) {
    const absolutePath = path.join(
      process.cwd(),
      attachment.relativePath,
    );
    if (!fs.existsSync(absolutePath)) {
      continue;
    }

    pdfResults.push(await parsePdfFile(absolutePath, attachment.filename));
  }

  const pdfText = pdfResults
    .map((pdf) => pdf.text)
    .filter(Boolean)
    .join("\n\n");
  const usedOcr = pdfResults.some((pdf) => pdf.usedOcr);
  const sourceText = [email.subject, email.text, pdfText]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 20_000);

  const classification = classifyBillingDocument({
    subject: email.subject,
    text: sourceText,
  });

  const emailFields = extractFields({
    from: email.from,
    subject: email.subject,
    text: `${email.subject ?? ""}\n${email.text}`,
    classification,
  });
  const pdfFields = pdfText
    ? extractFields({
        from: email.from,
        subject: email.subject,
        text: pdfText,
        classification,
      })
    : null;

  const amountConflict = pdfFields
    ? amountsConflict(emailFields, pdfFields)
    : false;
  const fields = preferPdfFields(emailFields, pdfFields);
  const confidence = scoreConfidence({
    classification,
    fields,
    usedOcr,
    amountConflict,
  });

  return {
    ...fields,
    classification,
    confidence,
    usedOcr,
    amountConflict,
    sourceText,
  };
}

function processedStatusFor(result: ExtractionResult) {
  if (result.classification === "not_billing") {
    return { status: "skipped" as const, reason: "not_billing" };
  }

  if (
    isHighConfidence({
      classification: result.classification,
      fields: result,
      confidence: result.confidence,
      amountConflict: result.amountConflict,
    })
  ) {
    return { status: "needs_review" as const, reason: "ready_to_save" };
  }

  return { status: "needs_review" as const, reason: "needs_review" };
}

function reviewStatusFor(result: ExtractionResult) {
  if (result.classification === "not_billing") {
    return "rejected" as const;
  }

  return isHighConfidence({
    classification: result.classification,
    fields: result,
    confidence: result.confidence,
    amountConflict: result.amountConflict,
  })
    ? ("ready" as const)
    : ("pending" as const);
}

export async function extractAndStoreCandidate(messageId: string) {
  const candidate = readCandidate(messageId);
  if (isSenderBlocked(candidate?.fromEmail)) {
    const timestamp = nowIso();
    db.update(processedMessages)
      .set({
        status: "skipped",
        reason: "blocked_sender",
        processedAt: timestamp,
      })
      .where(eq(processedMessages.gmailMessageId, messageId))
      .run();

    return {
      result: null,
      processed: { status: "skipped" as const, reason: "blocked_sender" },
      reviewStatus: "rejected" as const,
      saved: false,
    };
  }

  const result = await extractCandidate(messageId);
  writeExtractionFile(messageId, result);

  const processed = processedStatusFor(result);
  const reviewStatus = reviewStatusFor(result);
  const timestamp = nowIso();

  db.update(processedMessages)
    .set({
      status: processed.status,
      reason: processed.reason,
      processedAt: timestamp,
    })
    .where(eq(processedMessages.gmailMessageId, messageId))
    .run();

  db.insert(reviewItems)
    .values({
      gmailMessageId: messageId,
      status: reviewStatus,
      classification: result.classification,
      vendor: result.vendor,
      expenseDate: result.expenseDate,
      invoiceNumber: result.invoiceNumber,
      amountMinor: result.amountMinor,
      currency: result.currency,
      taxAmountMinor: result.taxAmountMinor,
      paymentStatus: result.paymentStatus,
      billingType: result.billingType,
      description: result.description,
      confidence: result.confidence,
      usedOcr: result.usedOcr,
      amountConflict: result.amountConflict,
      notes: result.amountConflict
        ? "Email and PDF amounts do not match."
        : null,
      updatedAt: timestamp,
    })
    .onConflictDoUpdate({
      target: reviewItems.gmailMessageId,
      set: {
        status: reviewStatus,
        classification: result.classification,
        vendor: result.vendor,
        expenseDate: result.expenseDate,
        invoiceNumber: result.invoiceNumber,
        amountMinor: result.amountMinor,
        currency: result.currency,
        taxAmountMinor: result.taxAmountMinor,
        paymentStatus: result.paymentStatus,
        billingType: result.billingType,
        description: result.description,
        confidence: result.confidence,
        usedOcr: result.usedOcr,
        amountConflict: result.amountConflict,
        notes: result.amountConflict
          ? "Email and PDF amounts do not match."
          : null,
        updatedAt: timestamp,
      },
    })
    .run();

  let saved = false;
  if (reviewStatus === "ready") {
    const saveResult = saveReviewItemAsExpense(messageId);
    saved = !("ok" in saveResult);
  }

  return { result, processed, reviewStatus, saved };
}

export async function extractPendingCandidates() {
  const pending = db
    .select({ gmailMessageId: processedMessages.gmailMessageId })
    .from(processedMessages)
    .where(eq(processedMessages.reason, "pending_extraction"))
    .all();

  const summary = {
    extracted: 0,
    ready: 0,
    saved: 0,
    review: 0,
    skipped: 0,
    errors: 0,
  };

  for (const row of pending) {
    try {
      const stored = await extractAndStoreCandidate(row.gmailMessageId);
      summary.extracted += 1;
      if (stored.saved) summary.saved += 1;
      else if (stored.reviewStatus === "ready") summary.ready += 1;
      else if (stored.reviewStatus === "pending") summary.review += 1;
      else summary.skipped += 1;
    } catch (error) {
      console.error(
        "extract_failed",
        row.gmailMessageId,
        error instanceof Error ? error.message : "unknown",
      );
      db.update(processedMessages)
        .set({
          status: "error",
          reason: "extract_failed",
          processedAt: nowIso(),
        })
        .where(eq(processedMessages.gmailMessageId, row.gmailMessageId))
        .run();
      summary.errors += 1;
    }
  }

  return summary;
}
