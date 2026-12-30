// Conversion is display-only. Original expense amounts stay as integer
// minor units in their own currency. The rate is stored as text so a
// value like 93.08 does not become a binary float in SQLite.

export function isIsoCurrency(value: string): boolean {
  return /^[A-Z]{3}$/.test(value);
}

export function parseRate(rateText: string): number | null {
  const rate = Number(rateText);
  if (!Number.isFinite(rate) || rate <= 0) {
    return null;
  }

  return rate;
}

// Multiply minor units by the FX rate, then round back to an integer.
// Example: 590 cents * 93.08 = 54917.2 → 54917 paise when converting USD to INR.
export function convertMinorUnits(
  amountMinor: number,
  rateText: string,
): number | null {
  if (!Number.isInteger(amountMinor)) {
    return null;
  }

  const rate = parseRate(rateText);
  if (rate === null) {
    return null;
  }

  return Math.round(amountMinor * rate);
}

export function frankfurterRateUrl(baseCurrency: string, quoteCurrency: string) {
  // Only currency codes go to Frankfurter. Invoice text, amounts, and
  // vendor names never leave this Mac.
  return `https://api.frankfurter.dev/v2/rate/${baseCurrency.toLowerCase()}/${quoteCurrency.toLowerCase()}`;
}

export const VENDOR_SPEND_CURRENCY = "INR";

type MoneyAmount = {
  amountMinor: number;
  currency: string;
};

// Convert one amount into the vendor display currency. INR stays INR.
// Other currencies need a stored rate, such as USD → INR.
export function convertAmountToCurrency(
  amount: MoneyAmount,
  targetCurrency: string,
  rates: Record<string, string>,
): number | null {
  const fromCurrency = amount.currency.trim().toUpperCase();
  const toCurrency = targetCurrency.trim().toUpperCase();

  if (fromCurrency === toCurrency) {
    return Number.isInteger(amount.amountMinor) ? amount.amountMinor : null;
  }

  const rate = rates[fromCurrency];
  if (!rate) {
    return null;
  }

  return convertMinorUnits(amount.amountMinor, rate);
}

// Add mixed-currency vendor spend into one INR total.
// Example: 415800 paise + 5900 cents at 93.08 → 964972 paise.
export function sumAmountsInCurrency(
  amounts: MoneyAmount[],
  targetCurrency: string,
  rates: Record<string, string>,
): number | null {
  let total = 0;

  for (const amount of amounts) {
    const converted = convertAmountToCurrency(amount, targetCurrency, rates);
    if (converted === null) {
      return null;
    }
    total += converted;
  }

  return total;
}
