import { NextResponse } from "next/server";
import { getReviewItem, readReviewSource } from "@/lib/extract/review";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const item = getReviewItem(id);
  const source = readReviewSource(id);

  if (!item || !source) {
    return NextResponse.json(
      { ok: false, message: "Source files were not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    ok: true,
    source,
  });
}
