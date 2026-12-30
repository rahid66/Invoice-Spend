import type {
  BillingClassification,
  ExtractedFields,
} from "@/lib/extract/types";

export const HIGH_CONFIDENCE_THRESHOLD = 75;

export function scoreConfidence(input: {
  classification: BillingClassification;
  fields: ExtractedFields;
  usedOcr: boolean;
  amountConflict: boolean;
}) {
  if (input.classification === "not_billing") {
    return 0;
  }

  let score = 20;

  if (input.fields.vendor) score += 15;
  if (input.fields.expenseDate) score += 15;
  if (input.fields.amountMinor !== null) score += 20;
  if (input.fields.currency) score += 10;
  if (input.fields.invoiceNumber) score += 10;
  if (input.fields.paymentStatus !== "unknown") score += 5;
  score += 5;
  if (input.usedOcr) score -= 15;
  if (input.amountConflict) score -= 25;

  return Math.max(0, Math.min(100, score));
}

export function isHighConfidence(input: {
  classification: BillingClassification;
  fields: ExtractedFields;
  confidence: number;
  amountConflict: boolean;
}) {
  return (
    input.classification !== "not_billing" &&
    input.confidence >= HIGH_CONFIDENCE_THRESHOLD &&
    !input.amountConflict &&
    Boolean(input.fields.vendor) &&
    Boolean(input.fields.expenseDate) &&
    input.fields.amountMinor !== null &&
    Boolean(input.fields.currency)
  );
}
