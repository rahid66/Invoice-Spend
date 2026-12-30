import type { ExtractedFields, PaymentStatus } from "@/lib/extract/types";

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const ZERO_DECIMAL = new Set(["JPY", "KRW"]);

const CURRENCY_SYMBOLS: Record<string, string> = {
  "₹": "INR",
  rs: "INR",
  "rs.": "INR",
  inr: "INR",
  $: "USD",
  usd: "USD",
  "€": "EUR",
  eur: "EUR",
  "£": "GBP",
  gbp: "GBP",
};

type MoneyMatch = {
  amountMinor: number;
  currency: string;
  index: number;
  label: string | null;
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function toIsoDate(year: number, month: number, day: number) {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${year}-${pad(month)}-${pad(day)}`;
}

function parseMonthName(value: string) {
  return MONTHS[value.toLowerCase()] ?? null;
}

export function parseFlexibleDate(value: string): string | null {
  const text = value.replace(/\s+/g, " ");
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) {
    return toIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  const dayMonthYear = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9}),?\s+(20\d{2})\b/,
  );
  if (dayMonthYear) {
    const month = parseMonthName(dayMonthYear[2]);
    if (month) {
      return toIsoDate(Number(dayMonthYear[3]), month, Number(dayMonthYear[1]));
    }
  }

  const monthDayYear = text.match(
    /\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/,
  );
  if (monthDayYear) {
    const month = parseMonthName(monthDayYear[1]);
    if (month) {
      return toIsoDate(Number(monthDayYear[3]), month, Number(monthDayYear[2]));
    }
  }

  return null;
}

function labeledDate(text: string) {
  const labeled = text.match(
    /(?:invoice date|date of issue|date paid|paid on|paid in full on|billing date|receipt date)\s*[:\-]?\s*([A-Za-z0-9,\n ]{6,60})/i,
  );
  if (labeled?.[1]) {
    return parseFlexibleDate(labeled[1]);
  }

  return parseFlexibleDate(text);
}

function currencyFromToken(token: string | undefined) {
  if (!token) {
    return null;
  }

  return CURRENCY_SYMBOLS[token.toLowerCase()] ?? CURRENCY_SYMBOLS[token] ?? null;
}

function parseMajorAmount(raw: string, currency: string) {
  const normalized = raw.replace(/,/g, "");
  const major = Number(normalized);
  if (!Number.isFinite(major) || major < 0) {
    return null;
  }

  const decimals = ZERO_DECIMAL.has(currency) ? 0 : 2;
  return Math.round(major * 10 ** decimals);
}

function collectMoneyMatches(text: string): MoneyMatch[] {
  const matches: MoneyMatch[] = [];
  const labeledPattern =
    /(amount paid|amount charged|total in [a-z]{3}|grand total|amount due|total excluding tax|subtotal|total|gst|igst|vat)[\s\S]{0,40}?(₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi;
  const symbolPattern =
    /(₹|rs\.?|\$|€|£)\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi;
  const codePattern =
    /(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{2}))\s*(INR|USD|EUR|GBP)\b/gi;

  for (const match of text.matchAll(labeledPattern)) {
    const currency =
      currencyFromToken(match[2]) ??
      (/\bINR\b/i.test(text) ? "INR" : /\bUSD\b/.test(text) ? "USD" : null);
    if (!currency || !match[3]) {
      continue;
    }

    const amountMinor = parseMajorAmount(match[3], currency);
    if (amountMinor === null) {
      continue;
    }

    matches.push({
      amountMinor,
      currency,
      index: match.index ?? 0,
      label: match[1]?.toLowerCase() ?? null,
    });
  }

  for (const match of text.matchAll(symbolPattern)) {
    const currency = currencyFromToken(match[1]);
    if (!currency || !match[2]) {
      continue;
    }

    const amountMinor = parseMajorAmount(match[2], currency);
    if (amountMinor === null) {
      continue;
    }

    matches.push({
      amountMinor,
      currency,
      index: match.index ?? 0,
      label: null,
    });
  }

  for (const match of text.matchAll(codePattern)) {
    const currency = currencyFromToken(match[2]);
    if (!currency || !match[1]) {
      continue;
    }

    const amountMinor = parseMajorAmount(match[1], currency);
    if (amountMinor === null) {
      continue;
    }

    matches.push({
      amountMinor,
      currency,
      index: match.index ?? 0,
      label: null,
    });
  }

  return matches;
}

function pickAmount(matches: MoneyMatch[]) {
  const preferredLabels = [
    "amount paid",
    "amount charged",
    "total in inr",
    "total in usd",
    "grand total",
    "amount due",
    "total",
  ];

  for (const label of preferredLabels) {
    const found = matches.find((match) => match.label === label);
    if (found) {
      return found;
    }
  }

  const nonTax = matches.filter(
    (match) =>
      !match.label ||
      !["gst", "igst", "vat", "tax", "subtotal", "total excluding tax"].includes(
        match.label,
      ),
  );

  return nonTax.sort((a, b) => b.amountMinor - a.amountMinor)[0] ?? matches[0] ?? null;
}

function pickTax(matches: MoneyMatch[], totalMinor: number | null) {
  const tax = matches.find((match) =>
    match.label ? ["gst", "igst", "vat"].includes(match.label) : false,
  );
  if (tax && (totalMinor === null || tax.amountMinor < totalMinor)) {
    return tax.amountMinor;
  }

  return null;
}

function extractTaxAmount(text: string, totalMinor: number | null) {
  const labels = [...text.matchAll(/(?:gst|igst|vat)/gi)];

  for (const label of labels) {
    if (label.index === undefined) {
      continue;
    }

    // A GST line can mention the taxable base first: "18% on $5.00 $0.90".
    // The tax itself is the last amount in that short window, as long as it
    // is smaller than the invoice total.
    const window = text.slice(label.index, label.index + 120);
    const amounts = [
      ...window.matchAll(
        /(₹|\$|€|£|INR|USD|EUR|GBP)\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)|(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(INR|USD|EUR|GBP)/gi,
      ),
    ];
    for (const match of [...amounts].reverse()) {
      const currency = currencyFromToken(match[1] || match[4]);
      const rawAmount = match[2] || match[3];
      if (!currency || !rawAmount) {
        continue;
      }

      const taxAmountMinor = parseMajorAmount(rawAmount, currency);
      if (
        taxAmountMinor === null ||
        (totalMinor !== null && taxAmountMinor >= totalMinor)
      ) {
        continue;
      }

      return taxAmountMinor;
    }
  }

  return null;
}

function looksLikeDocumentNumber(value: string) {
  if (
    /^(invoice|receipt|from|transaction|payment|order|sequence|reference|number)$/i.test(
      value,
    )
  ) {
    return false;
  }

  return /\d/.test(value) || value.length >= 8;
}

function extractInvoiceNumber(text: string) {
  const patterns = [
    /(?:invoice(?:\s*(?:number|no\.?|reference|#))?|receipt(?:\s*(?:number|#))?|order id|sequence|payment id|transaction reference)\s*[:#]?\s*([A-Z0-9][A-Z0-9._\/-]{3,})/gi,
    /#\s*([0-9]{3,}(?:-[0-9A-Z]{3,})+)/gi,
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const value = match[1]?.replace(/[^\w./-]+$/g, "");
      if (value && looksLikeDocumentNumber(value)) {
        return value;
      }
    }
  }

  return null;
}

function cleanVendorName(value: string) {
  return value
    .replace(/\(.*?\)/g, "")
    .replace(/\[.*?\]/g, "")
    .replace(/["']/g, "")
    .replace(/\s+/g, " ")
    .replace(/[.#]+$/g, "")
    .trim();
}

function extractVendor(input: {
  from: string | null;
  subject: string | null;
  text: string;
}) {
  if (input.from) {
    const fromName = cleanVendorName(input.from.replace(/<[^>]+>/g, ""));
    if (fromName && !/^(noreply|no-reply|no_reply)$/i.test(fromName)) {
      return fromName;
    }
  }

  const named = `${input.subject ?? ""}\n${input.text}`.match(
    /(?:invoice|receipt) from\s+([A-Za-z0-9][A-Za-z0-9 .,&'-]{1,60}?)(?:\s+#|\s+Amount|\.|$|\n)/i,
  );
  if (named?.[1]) {
    return cleanVendorName(named[1]);
  }

  return null;
}

function paymentStatus(text: string, classificationHint: string): PaymentStatus {
  if (/\b(unpaid|amount due|payment due|please pay)\b/i.test(text) && !/\bpaid\b/i.test(text)) {
    return "unpaid";
  }

  if (
    /\b(paid|amount paid|paid successfully|paid in full|payment received|upi|mastercard|visa|billing and payment)\b/i.test(
      text,
    ) ||
    classificationHint === "receipt" ||
    classificationHint === "payment_confirmation"
  ) {
    return "paid";
  }

  if (/\bamount due\b/i.test(text)) {
    return "unpaid";
  }

  return "unknown";
}

function billingType(text: string) {
  return /\b(subscription|renews on|billing period|monthly|annual|yearly)\b/i.test(
    text,
  )
    ? "subscription"
    : "one_time";
}

export function extractFields(input: {
  from: string | null;
  subject: string | null;
  text: string;
  classification: string;
}): ExtractedFields {
  const haystack = `${input.subject ?? ""}\n${input.text}`;
  const money = collectMoneyMatches(haystack);
  const amount = pickAmount(money);

  return {
    vendor: extractVendor(input),
    expenseDate: labeledDate(haystack),
    invoiceNumber: extractInvoiceNumber(haystack),
    amountMinor: amount?.amountMinor ?? null,
    currency: amount?.currency ?? null,
    taxAmountMinor:
      extractTaxAmount(haystack, amount?.amountMinor ?? null) ??
      pickTax(money, amount?.amountMinor ?? null),
    paymentStatus: paymentStatus(haystack, input.classification),
    billingType: billingType(haystack),
    description: input.subject,
  };
}

export function amountsConflict(
  left: ExtractedFields,
  right: ExtractedFields,
) {
  if (
    left.amountMinor === null ||
    right.amountMinor === null ||
    !left.currency ||
    !right.currency
  ) {
    return false;
  }

  return left.currency !== right.currency || left.amountMinor !== right.amountMinor;
}

export function preferPdfFields(
  emailFields: ExtractedFields,
  pdfFields: ExtractedFields | null,
): ExtractedFields {
  if (!pdfFields) {
    return emailFields;
  }

  return {
    vendor: pdfFields.vendor || emailFields.vendor,
    expenseDate: pdfFields.expenseDate || emailFields.expenseDate,
    invoiceNumber: pdfFields.invoiceNumber || emailFields.invoiceNumber,
    amountMinor: pdfFields.amountMinor ?? emailFields.amountMinor,
    currency: pdfFields.currency || emailFields.currency,
    taxAmountMinor: pdfFields.taxAmountMinor ?? emailFields.taxAmountMinor,
    paymentStatus:
      pdfFields.paymentStatus !== "unknown"
        ? pdfFields.paymentStatus
        : emailFields.paymentStatus,
    billingType:
      pdfFields.billingType === "subscription" ||
      emailFields.billingType === "subscription"
        ? "subscription"
        : "one_time",
    description: emailFields.description || pdfFields.description,
  };
}
