import type { expenses } from "@/lib/db/schema";

export type CurrencyTotal = {
  currency: string;
  amountMinor: number;
  expenseCount: number;
};

type ExpenseAmount = {
  amountMinor: number;
  currency: string;
  paymentStatus: (typeof expenses.$inferSelect)["paymentStatus"];
};

type SubscriptionExpenseAmount = ExpenseAmount & {
  billingType: (typeof expenses.$inferSelect)["billingType"];
};

function addCurrencyTotal(
  totals: Map<string, CurrencyTotal>,
  row: ExpenseAmount,
) {
  const current = totals.get(row.currency) ?? {
    currency: row.currency,
    amountMinor: 0,
    expenseCount: 0,
  };
  current.amountMinor += row.amountMinor;
  current.expenseCount += 1;
  totals.set(row.currency, current);
}

function sortByCurrency(totals: CurrencyTotal[]) {
  return totals.sort((left, right) => left.currency.localeCompare(right.currency));
}

// Spend is money that left the account. Unpaid invoices stay visible
// elsewhere, but they are not added here. Currencies are never mixed.
export function paidTotalsByCurrency(rows: ExpenseAmount[]): CurrencyTotal[] {
  const totals = new Map<string, CurrencyTotal>();

  for (const row of rows) {
    if (row.paymentStatus !== "paid") {
      continue;
    }

    addCurrencyTotal(totals, row);
  }

  return sortByCurrency([...totals.values()]);
}

export function unpaidTotalsByCurrency(rows: ExpenseAmount[]): CurrencyTotal[] {
  const totals = new Map<string, CurrencyTotal>();

  for (const row of rows) {
    if (row.paymentStatus !== "unpaid") {
      continue;
    }

    addCurrencyTotal(totals, row);
  }

  return sortByCurrency([...totals.values()]);
}

export function paidSubscriptionTotalsByCurrency(
  rows: SubscriptionExpenseAmount[],
): CurrencyTotal[] {
  return paidTotalsByCurrency(
    rows.filter((row) => row.billingType === "subscription"),
  );
}
