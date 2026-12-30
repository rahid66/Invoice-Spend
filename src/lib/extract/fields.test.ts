import { describe, expect, test } from "vitest";
import { classifyBillingDocument } from "@/lib/extract/classify";
import { extractFields } from "@/lib/extract/fields";

describe("parser field extraction", () => {
  test("reads vendor, date, invoice number, amount, and currency from an invoice", () => {
    const text = [
      "Tax Invoice",
      "Invoice from Acme Cloud",
      "Invoice number: INV-1001",
      "Invoice date: 12 March 2026",
      "Amount paid: $19.99",
      "GST $1.80",
      "Paid successfully",
      "Monthly subscription",
    ].join("\n");

    const classification = classifyBillingDocument({
      subject: "Your Acme Cloud invoice",
      text,
    });
    const fields = extractFields({
      from: "Acme Cloud <billing@acme.example>",
      subject: "Your Acme Cloud invoice",
      text,
      classification,
    });

    expect(classification).toBe("invoice");
    expect(fields.vendor).toBe("Acme Cloud");
    expect(fields.expenseDate).toBe("2026-03-12");
    expect(fields.invoiceNumber).toBe("INV-1001");
    expect(fields.amountMinor).toBe(1999);
    expect(fields.currency).toBe("USD");
    expect(fields.taxAmountMinor).toBe(180);
    expect(fields.paymentStatus).toBe("paid");
    expect(fields.billingType).toBe("subscription");
  });

  test("reads an INR receipt amount in minor units", () => {
    const text = [
      "Receipt",
      "Amount paid: ₹1,250.50",
      "Date paid: 5 April 2026",
      "Paid on UPI",
    ].join("\n");

    const classification = classifyBillingDocument({
      subject: "Payment receipt",
      text,
    });
    const fields = extractFields({
      from: "Local Utility <bills@utility.example>",
      subject: "Payment receipt",
      text,
      classification,
    });

    expect(classification).toBe("receipt");
    expect(fields.amountMinor).toBe(125050);
    expect(fields.currency).toBe("INR");
    expect(fields.expenseDate).toBe("2026-04-05");
    expect(fields.paymentStatus).toBe("paid");
  });

  test("marks an unpaid invoice without treating it as paid", () => {
    const text = [
      "Invoice",
      "Invoice number: INV-2044",
      "Invoice date: 2026-05-01",
      "Amount due: $40.00",
      "Please pay",
    ].join("\n");

    const fields = extractFields({
      from: "Studio Tools <hello@studio.example>",
      subject: "Invoice INV-2044",
      text,
      classification: "invoice",
    });

    expect(fields.amountMinor).toBe(4000);
    expect(fields.currency).toBe("USD");
    expect(fields.paymentStatus).toBe("unpaid");
  });
});
