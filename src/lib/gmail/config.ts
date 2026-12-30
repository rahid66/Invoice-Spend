import "server-only";

import { isTokenEncryptionConfigured } from "@/lib/crypto/tokens";

// This is the only Google OAuth flow in the app. It is used to connect
// Gmail, not to log into the local app.
export const GMAIL_OAUTH_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.readonly",
] as const;

export const GMAIL_OAUTH_REDIRECT_URI =
  "http://127.0.0.1:3000/api/gmail/callback";

export const GMAIL_OAUTH_STATE_COOKIE = "gmail_oauth_state";

export type GmailOAuthConfig = {
  clientId: string;
  clientSecret: string;
  allowedEmail: string;
};

export function getGmailOAuthConfig(): GmailOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  const allowedEmail = process.env.ALLOWED_GOOGLE_EMAIL?.trim() ?? "";

  if (
    !clientId ||
    !clientSecret ||
    !allowedEmail ||
    !isTokenEncryptionConfigured()
  ) {
    return null;
  }

  return { clientId, clientSecret, allowedEmail };
}

export function emailsMatch(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

// Google OAuth client IDs start with the Cloud project number.
export function getGoogleCloudProjectNumber() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const projectNumber = clientId.split("-")[0] ?? "";
  return /^\d+$/.test(projectNumber) ? projectNumber : null;
}

export function getGmailApiEnableUrl() {
  const projectNumber = getGoogleCloudProjectNumber();

  if (!projectNumber) {
    return "https://console.cloud.google.com/apis/library/gmail.googleapis.com";
  }

  return `https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=${projectNumber}`;
}
