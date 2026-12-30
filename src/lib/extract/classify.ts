import type { BillingClassification } from "@/lib/extract/types";

const PAYMENT_CONFIRMATION =
  /\b(payment confirmation|payment received|payment successful|paid successfully|transaction successful)\b/i;
const RECEIPT = /\b(receipt|amount paid|paid on|date paid)\b/i;
const INVOICE = /\b(tax invoice|invoice|billing statement|amount due|bill to)\b/i;
const BILLING_HINT =
  /\b(invoice|receipt|payment|subscription|gst|vat|total|amount)\b/i;

export function classifyBillingDocument(input: {
  subject: string | null;
  text: string;
}): BillingClassification {
  const haystack = `${input.subject ?? ""}\n${input.text}`;

  if (/\btax invoice\b/i.test(haystack)) {
    return "invoice";
  }

  if (PAYMENT_CONFIRMATION.test(haystack) && !INVOICE.test(haystack)) {
    return "payment_confirmation";
  }

  if (RECEIPT.test(haystack) && !/\binvoice\b/i.test(haystack)) {
    return "receipt";
  }

  if (INVOICE.test(haystack)) {
    return "invoice";
  }

  if (RECEIPT.test(haystack)) {
    return "receipt";
  }

  if (PAYMENT_CONFIRMATION.test(haystack)) {
    return "payment_confirmation";
  }

  if (BILLING_HINT.test(haystack) && /(?:₹|\$|€|£|\bINR\b|\bUSD\b)/.test(haystack)) {
    return "invoice";
  }

  return "not_billing";
}
