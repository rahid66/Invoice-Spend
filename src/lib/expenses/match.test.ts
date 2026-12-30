import { describe, expect, test } from "vitest";
import {
  datesWithinWindow,
  invoiceNumbersMatch,
  normalizeInvoiceNumber,
} from "@/lib/expenses/match";

describe("dedup matching", () => {
  test("treats invoice numbers as the same after spacing and case changes", () => {
    expect(normalizeInvoiceNumber(" inv-1001 ")).toBe("INV-1001");
    expect(invoiceNumbersMatch("INV-1001", "inv-1001")).toBe(true);
    expect(invoiceNumbersMatch("INV-1001", "INV-1002")).toBe(false);
    expect(invoiceNumbersMatch(null, "INV-1001")).toBe(false);
  });

  test("links dates inside the seven-day window and rejects dates outside it", () => {
    expect(datesWithinWindow("2026-03-12", "2026-03-12")).toBe(true);
    expect(datesWithinWindow("2026-03-12", "2026-03-18")).toBe(true);
    expect(datesWithinWindow("2026-03-12", "2026-03-20")).toBe(false);
    expect(datesWithinWindow("not-a-date", "2026-03-12")).toBe(false);
  });
});
