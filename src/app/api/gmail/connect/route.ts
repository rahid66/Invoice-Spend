import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  GMAIL_OAUTH_STATE_COOKIE,
  getGmailOAuthConfig,
} from "@/lib/gmail/config";
import { createGmailAuthUrl } from "@/lib/gmail/oauth";

function settingsRedirect(error?: string) {
  const url = new URL("http://127.0.0.1:3000/settings");
  if (error) {
    url.searchParams.set("error", error);
  }
  return NextResponse.redirect(url);
}

export async function GET() {
  if (!getGmailOAuthConfig()) {
    return settingsRedirect("missing_config");
  }

  // The state value is a CSRF check. Google must echo it back on callback.
  const state = randomBytes(24).toString("hex");
  const response = NextResponse.redirect(createGmailAuthUrl(state));

  response.cookies.set(GMAIL_OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: 60 * 10,
  });

  return response;
}
