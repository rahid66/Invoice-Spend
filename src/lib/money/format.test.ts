import { describe, expect, test } from "vitest";
import { formatAmount, formatInr } from "@/lib/money/format";

describe("amount display", () => {
  test("shows whole stored amounts without decimals", () => {
    expect(formatAmount(75900, "INR")).toBe("759 INR");
    expect(formatAmount(2000, "USD")).toBe("20 USD");
  });

  test("rounds leftover paise or cents to the nearest whole unit", () => {
    expect(formatAmount(54917, "INR")).toBe("549 INR");
    expect(formatAmount(590, "USD")).toBe("6 USD");
    expect(formatAmount(1180, "USD")).toBe("12 USD");
  });

  test("shows vendor rupee amounts with the rupee symbol", () => {
    expect(formatInr(75900)).toBe("₹759");
    expect(formatInr(54917)).toBe("₹549");
  });

  test("puts commas in big rupee amounts and hides decimals", () => {
    expect(formatInr(339900)).toBe("₹3,399");
    expect(formatInr(964972)).toBe("₹9,650");
    expect(formatInr(870000)).toBe("₹8,700");
  });
});
