import { NextResponse } from "next/server";
import {
  getReviewItem,
  updateReviewItem,
  type ReviewEditInput,
} from "@/lib/extract/review";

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

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const item = getReviewItem(id);

  if (!item) {
    return NextResponse.json(
      { ok: false, message: "Review item not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, item });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json()) as Record<string, unknown>;
  const amountMinor = parseAmountMinor(body.amount);
  const taxAmountMinor = parseAmountMinor(body.taxAmount);

  if (amountMinor === undefined || taxAmountMinor === undefined) {
    return NextResponse.json(
      { ok: false, message: "Amount must be a number." },
      { status: 400 },
    );
  }

  const input: ReviewEditInput = {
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

  const item = updateReviewItem(id, input);
  if (!item) {
    return NextResponse.json(
      { ok: false, message: "Review item not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, item });
}
