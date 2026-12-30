import { NextResponse } from "next/server";
import { GmailAuthError } from "@/lib/gmail/oauth";
import { getSyncStatus, isSyncRunning, runGmailSync } from "@/lib/gmail/sync";

export const runtime = "nodejs";

function authErrorResponse(error: GmailAuthError) {
  const status = error.code === "not_connected" ? 409 : 401;
  return NextResponse.json(
    {
      ok: false,
      error: error.code,
      message: error.message,
    },
    { status },
  );
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    ...getSyncStatus(),
  });
}

export async function POST() {
  if (isSyncRunning()) {
    return NextResponse.json(
      {
        ok: false,
        error: "already_running",
        message: "A sync is already running.",
        ...getSyncStatus(),
      },
      { status: 409 },
    );
  }

  try {
    const result = await runGmailSync();
    return NextResponse.json({
      ok: true,
      result,
      ...getSyncStatus(),
    });
  } catch (error) {
    if (error instanceof GmailAuthError) {
      return authErrorResponse(error);
    }

    return NextResponse.json(
      {
        ok: false,
        error: "sync_failed",
        message: error instanceof Error ? error.message : "Gmail sync failed.",
        ...getSyncStatus(),
      },
      { status: 500 },
    );
  }
}
