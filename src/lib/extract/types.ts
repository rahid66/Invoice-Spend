import type {
  billingClassifications,
  billingTypes,
  paymentStatuses,
} from "@/lib/db/schema";

export type BillingClassification = (typeof billingClassifications)[number];
export type PaymentStatus = (typeof paymentStatuses)[number];
export type BillingType = (typeof billingTypes)[number];

export type ParsedEmail = {
  from: string | null;
  fromEmail: string | null;
  subject: string | null;
  date: string | null;
  text: string;
};

export type ParsedPdf = {
  filename: string;
  text: string;
  usedOcr: boolean;
};

export type ExtractedFields = {
  vendor: string | null;
  expenseDate: string | null;
  invoiceNumber: string | null;
  amountMinor: number | null;
  currency: string | null;
  taxAmountMinor: number | null;
  paymentStatus: PaymentStatus;
  billingType: BillingType;
  description: string | null;
};

export type ExtractionResult = ExtractedFields & {
  classification: BillingClassification;
  confidence: number;
  usedOcr: boolean;
  amountConflict: boolean;
  sourceText: string;
};
