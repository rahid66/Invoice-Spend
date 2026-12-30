import { describe, expect, test } from "vitest";
import {
  paidTotalsByCurrency,
  unpaidTotalsByCurrency,
} from "@/lib/money/totals";

describe("currency math", () => {
  test("adds paid amounts only inside the same currency", () => {
    const totals = paidTotalsByCurrency([
      { amountMinor: 1999, currency: "USD", paymentStatus: "paid" },
      { amountMinor: 500, currency: "USD", paymentStatus: "paid" },
      { amountMinor: 125050, currency: "INR", paymentStatus: "paid" },
      { amountMinor: 4000, currency: "USD", paymentStatus: "unpaid" },
    ]);

    expect(totals).toEqual([
      { currency: "INR", amountMinor: 125050, expenseCount: 1 },
      { currency: "USD", amountMinor: 2499, expenseCount: 2 },
    ]);
  });

  test("keeps unpaid invoices out of paid spend", () => {
    const unpaid = unpaidTotalsByCurrency([
      { amountMinor: 1999, currency: "USD", paymentStatus: "paid" },
      { amountMinor: 4000, currency: "USD", paymentStatus: "unpaid" },
    ]);

    expect(unpaid).toEqual([
      { currency: "USD", amountMinor: 4000, expenseCount: 1 },
    ]);
  });
});
