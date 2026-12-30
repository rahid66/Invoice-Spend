import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { db, fxRates } from "@/lib/db";
import { frankfurterRateUrl, isIsoCurrency } from "@/lib/money/convert";

export const FX_SOURCE = "frankfurter";

export type StoredFxRate = {
  baseCurrency: string;
  quoteCurrency: string;
  rate: string;
  rateDate: string;
  source: string;
  fetchedAt: string;
};

type FrankfurterRateResponse = {
  date?: unknown;
  base?: unknown;
  quote?: unknown;
  rate?: unknown;
};

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function nowIso() {
  return new Date().toISOString();
}

function asCurrency(value: unknown) {
  return typeof value === "string" ? value.trim().toUpperCase() : null;
}

export function getLatestStoredRate(
  baseCurrency: string,
  quoteCurrency: string,
): StoredFxRate | null {
  if (baseCurrency === quoteCurrency) {
    return {
      baseCurrency,
      quoteCurrency,
      rate: "1",
      rateDate: todayUtc(),
      source: FX_SOURCE,
      fetchedAt: nowIso(),
    };
  }

  const row = db
    .select()
    .from(fxRates)
    .where(
      and(
        eq(fxRates.baseCurrency, baseCurrency),
        eq(fxRates.quoteCurrency, quoteCurrency),
        eq(fxRates.source, FX_SOURCE),
      ),
    )
    .orderBy(desc(fxRates.rateDate), desc(fxRates.fetchedAt))
    .get();

  if (!row) {
    return null;
  }

  return {
    baseCurrency: row.baseCurrency,
    quoteCurrency: row.quoteCurrency,
    rate: row.rate,
    rateDate: row.rateDate,
    source: row.source,
    fetchedAt: row.fetchedAt,
  };
}

function storeRate(rate: StoredFxRate) {
  db.insert(fxRates)
    .values({
      baseCurrency: rate.baseCurrency,
      quoteCurrency: rate.quoteCurrency,
      rate: rate.rate,
      rateDate: rate.rateDate,
      source: rate.source,
      fetchedAt: rate.fetchedAt,
    })
    .onConflictDoUpdate({
      target: [
        fxRates.baseCurrency,
        fxRates.quoteCurrency,
        fxRates.rateDate,
        fxRates.source,
      ],
      set: {
        rate: rate.rate,
        fetchedAt: rate.fetchedAt,
      },
    })
    .run();
}

async function fetchFrankfurterRate(
  baseCurrency: string,
  quoteCurrency: string,
): Promise<StoredFxRate> {
  const response = await fetch(frankfurterRateUrl(baseCurrency, quoteCurrency), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Frankfurter could not return an exchange rate.");
  }

  const payload = (await response.json()) as FrankfurterRateResponse;
  const base = asCurrency(payload.base);
  const quote = asCurrency(payload.quote);
  const rateDate =
    typeof payload.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : null;
  const rateNumber =
    typeof payload.rate === "number"
      ? payload.rate
      : typeof payload.rate === "string"
        ? Number(payload.rate)
        : NaN;

  if (
    base !== baseCurrency ||
    quote !== quoteCurrency ||
    !rateDate ||
    !Number.isFinite(rateNumber) ||
    rateNumber <= 0
  ) {
    throw new Error("Frankfurter returned an unexpected rate payload.");
  }

  return {
    baseCurrency,
    quoteCurrency,
    rate: String(rateNumber),
    rateDate,
    source: FX_SOURCE,
    fetchedAt: nowIso(),
  };
}

export async function getRatesToCurrency(
  currencies: string[],
  quoteCurrency: string,
): Promise<Record<string, string>> {
  const quote = quoteCurrency.trim().toUpperCase();
  const rates: Record<string, string> = {};
  const unique = [
    ...new Set(currencies.map((currency) => currency.trim().toUpperCase())),
  ];

  for (const currency of unique) {
    const stored = await getRate(currency, quote);
    rates[currency] = stored.rate;
  }

  return rates;
}

export async function getRate(
  baseCurrency: string,
  quoteCurrency: string,
): Promise<StoredFxRate> {
  const base = baseCurrency.trim().toUpperCase();
  const quote = quoteCurrency.trim().toUpperCase();

  if (!isIsoCurrency(base) || !isIsoCurrency(quote)) {
    throw new Error("Currency codes must be three letters.");
  }

  if (base === quote) {
    return {
      baseCurrency: base,
      quoteCurrency: quote,
      rate: "1",
      rateDate: todayUtc(),
      source: FX_SOURCE,
      fetchedAt: nowIso(),
    };
  }

  const stored = getLatestStoredRate(base, quote);
  if (stored && stored.fetchedAt.slice(0, 10) === todayUtc()) {
    return stored;
  }

  const fetched = await fetchFrankfurterRate(base, quote);
  storeRate(fetched);
  return fetched;
}
