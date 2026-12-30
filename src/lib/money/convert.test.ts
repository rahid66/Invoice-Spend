import { describe, expect, test } from "vitest";
import {
  convertAmountToCurrency,
  convertMinorUnits,
  frankfurterRateUrl,
  parseRate,
  sumAmountsInCurrency,
} from "@/lib/money/convert";

describe("FX conversion math", () => {
  test("converts minor units with a stored text rate", () => {
    expect(parseRate("93.08")).toBe(93.08);
    expect(convertMinorUnits(590, "93.08")).toBe(54917);
    expect(convertMinorUnits(1999, "1")).toBe(1999);
  });

  test("rejects invalid rates and non-integer amounts", () => {
    expect(convertMinorUnits(590, "0")).toBeNull();
    expect(convertMinorUnits(10.5, "93.08")).toBeNull();
  });

  test("sends only currency codes to Frankfurter", () => {
    expect(frankfurterRateUrl("USD", "INR")).toBe(
      "https://api.frankfurter.dev/v2/rate/usd/inr",
    );
  });

  test("converts a USD vendor amount into INR", () => {
    expect(
      convertAmountToCurrency(
        { amountMinor: 590, currency: "USD" },
        "INR",
        { USD: "93.08" },
      ),
    ).toBe(54917);
  });

  test("adds mixed INR and USD vendor spend into one INR total", () => {
    expect(
      sumAmountsInCurrency(
        [
          { amountMinor: 415800, currency: "INR" },
          { amountMinor: 5900, currency: "USD" },
        ],
        "INR",
        { USD: "93.08" },
      ),
    ).toBe(964972);
  });
});
