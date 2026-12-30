import { NextRequest, NextResponse } from "next/server";
import {
  GMAIL_OAUTH_STATE_COOKIE,
  getGmailOAuthConfig,
} from "@/lib/gmail/config";
import { exchangeGmailAuthCode } from "@/lib/gmail/oauth";

function settingsRedirect(params?: Record<string, string>) {
  const url = new URL("http://127.0.0.1:3000/settings");

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
  }

  const response = NextResponse.redirect(url);
  response.cookies.set(GMAIL_OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
  if (!getGmailOAuthConfig()) {
    return settingsRedirect({ error: "missing_config" });
  }

  const error = request.nextUrl.searchParams.get("error");
  if (error === "access_denied") {
    return settingsRedirect({ error: "access_denied" });
  }
  if (error) {
    return settingsRedirect({ error: "oauth_error" });
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const storedState = request.cookies.get(GMAIL_OAUTH_STATE_COOKIE)?.value;

  if (!code || !state || !storedState || state !== storedState) {
    return settingsRedirect({ error: "invalid_state" });
  }

  try {
    const result = await exchangeGmailAuthCode(code);

    if (!result.ok) {
      return settingsRedirect({ error: result.reason });
    }

    return settingsRedirect({ connected: "1" });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "";

    if (message.includes("refresh token")) {
      return settingsRedirect({ error: "missing_refresh_token" });
    }

    return settingsRedirect({ error: "token_exchange_failed" });
  }
}
