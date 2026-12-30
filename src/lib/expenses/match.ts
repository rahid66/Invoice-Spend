export const DATE_WINDOW_DAYS = 7;

export function normalizeInvoiceNumber(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const normalized = value.replace(/\s+/g, "").trim().toUpperCase();
  return normalized.length > 0 ? normalized : null;
}

export function parseIsoDate(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function datesWithinWindow(
  left: string | null | undefined,
  right: string | null | undefined,
  windowDays = DATE_WINDOW_DAYS,
) {
  const leftDate = parseIsoDate(left);
  const rightDate = parseIsoDate(right);
  if (!leftDate || !rightDate) {
    return false;
  }

  const diffMs = Math.abs(leftDate.getTime() - rightDate.getTime());
  return diffMs <= windowDays * 24 * 60 * 60 * 1000;
}

export function invoiceNumbersMatch(
  left: string | null | undefined,
  right: string | null | undefined,
) {
  const a = normalizeInvoiceNumber(left);
  const b = normalizeInvoiceNumber(right);
  return Boolean(a && b && a === b);
}
