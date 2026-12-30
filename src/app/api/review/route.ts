import { NextResponse } from "next/server";
import { saveReadyAndConfirmedItems } from "@/lib/expenses/save";
import { extractPendingCandidates } from "@/lib/extract/run";
import { countReviewQueue, listReviewItems } from "@/lib/extract/review";

export const runtime = "nodejs";

export async function GET() {
  await extractPendingCandidates();
  saveReadyAndConfirmedItems();

  return NextResponse.json({
    ok: true,
    counts: countReviewQueue(),
    pending: listReviewItems("pending"),
    ready: listReviewItems("ready"),
    confirmed: listReviewItems("confirmed"),
  });
}
