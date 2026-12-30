import { NextResponse } from "next/server";
import { confirmReviewItem, type ReviewEditInput } from "@/lib/extract/review";

export const runtime = "nodejs";

function parseAmountMinor(value: unknown) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "number" && Number.isInteger(value)) {
    return value;
  }

  if (typeof value === "string") {
    const major = Number(value.replace(/,/g, ""));
    if (!Number.isFinite(major)) {
      return undefined;
    }
    return Math.round(major * 100);
  }

  return undefined;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let input: ReviewEditInput | undefined;

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as Record<string, unknown>;
    const amountMinor = parseAmountMinor(body.amount);
    const taxAmountMinor = parseAmountMinor(body.taxAmount);

    if (amountMinor === undefined || taxAmountMinor === undefined) {
      return NextResponse.json(
        { ok: false, message: "Amount must be a number." },
        { status: 400 },
      );
    }

    input = {
      vendor: typeof body.vendor === "string" ? body.vendor : undefined,
      expenseDate:
        typeof body.expenseDate === "string" ? body.expenseDate : undefined,
      invoiceNumber:
        typeof body.invoiceNumber === "string" ? body.invoiceNumber : undefined,
      amountMinor: body.amount === undefined ? undefined : amountMinor,
      currency: typeof body.currency === "string" ? body.currency : undefined,
      taxAmountMinor: body.taxAmount === undefined ? undefined : taxAmountMinor,
      paymentStatus:
        body.paymentStatus === "paid" ||
        body.paymentStatus === "unpaid" ||
        body.paymentStatus === "unknown"
          ? body.paymentStatus
          : undefined,
      billingType:
        body.billingType === "subscription" || body.billingType === "one_time"
          ? body.billingType
          : undefined,
      description:
        typeof body.description === "string" ? body.description : undefined,
    };
  }

  const result = confirmReviewItem(id, input);
  if (!result) {
    return NextResponse.json(
      { ok: false, message: "Review item not found." },
      { status: 404 },
    );
  }

  if ("error" in result) {
    return NextResponse.json(
      { ok: false, message: result.error, item: result.item },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true, item: result.item, save: result.save });
}
