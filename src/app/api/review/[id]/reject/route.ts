import { NextResponse } from "next/server";
import { rejectReviewItem } from "@/lib/extract/review";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const item = rejectReviewItem(id);

  if (!item) {
    return NextResponse.json(
      { ok: false, message: "Review item not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, item });
}
