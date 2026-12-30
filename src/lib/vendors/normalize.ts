// Payment processors send mail for many merchants. Their domain must not
// become the vendor identity, or every Stripe receipt would collapse into
// one vendor named Stripe.
const PAYMENT_PROCESSOR_DOMAINS = new Set([
  "stripe.com",
  "razorpay.com",
  "paypal.com",
  "paypal.co.in",
  "squareup.com",
  "square.com",
  "checkout.stripe.com",
  "invoice.stripe.com",
  "pay.google.com",
  "billdesk.com",
  "ccavenue.com",
  "payu.in",
  "cashfree.com",
]);

export function normalizeVendorName(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const name = value.replace(/\s+/g, " ").trim();
  return name.length > 0 ? name : null;
}

export function vendorMatchKey(value: string | null | undefined) {
  const name = normalizeVendorName(value);
  return name ? name.toLowerCase() : null;
}

export function senderDomain(email: string | null | undefined) {
  if (!email) {
    return null;
  }

  const at = email.lastIndexOf("@");
  if (at < 0 || at === email.length - 1) {
    return null;
  }

  return email.slice(at + 1).trim().toLowerCase() || null;
}

export function isPaymentProcessorDomain(domain: string | null | undefined) {
  if (!domain) {
    return false;
  }

  const normalized = domain.toLowerCase();
  if (PAYMENT_PROCESSOR_DOMAINS.has(normalized)) {
    return true;
  }

  for (const processor of PAYMENT_PROCESSOR_DOMAINS) {
    if (normalized.endsWith(`.${processor}`)) {
      return true;
    }
  }

  return false;
}

export function learnableVendorDomain(email: string | null | undefined) {
  const domain = senderDomain(email);
  if (!domain || isPaymentProcessorDomain(domain)) {
    return null;
  }

  return domain;
}

export function parseVendorDomains(value: string | null | undefined) {
  if (!value) {
    return [] as string[];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function normalizeSender(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const sender = value.trim().toLowerCase();
  return sender.length > 0 ? sender : null;
}
