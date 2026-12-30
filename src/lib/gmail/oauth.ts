import "server-only";

import { eq } from "drizzle-orm";
import { google } from "googleapis";
import { decryptSecret, encryptSecret } from "@/lib/crypto/tokens";
import { db, oauthTokens, usersSettings } from "@/lib/db";
import {
  emailsMatch,
  GMAIL_OAUTH_REDIRECT_URI,
  GMAIL_OAUTH_SCOPES,
  getGmailOAuthConfig,
} from "@/lib/gmail/config";

const ACCESS_TOKEN_REFRESH_SKEW_MS = 60_000;

export class GmailAuthError extends Error {
  readonly code: "not_connected" | "needs_reconnect" | "not_configured";

  constructor(
    code: "not_connected" | "needs_reconnect" | "not_configured",
    message: string,
  ) {
    super(message);
    this.name = "GmailAuthError";
    this.code = code;
  }
}

export type GmailConnectionStatus =
  | { state: "not_configured" }
  | { state: "disconnected" }
  | { state: "connected"; email: string }
  | { state: "needs_reconnect"; email: string | null }
  | { state: "api_disabled"; email: string };

type StoredTokens = {
  id: number;
  email: string;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string | null;
  scopes: string;
};

function nowIso() {
  return new Date().toISOString();
}

function expiryIso(expiresInSeconds?: number | null, expiryDateMs?: number | null) {
  if (typeof expiryDateMs === "number" && Number.isFinite(expiryDateMs)) {
    return new Date(expiryDateMs).toISOString();
  }

  const seconds = expiresInSeconds && expiresInSeconds > 0 ? expiresInSeconds : 3600;
  return new Date(Date.now() + seconds * 1000).toISOString();
}

function createOAuthClient() {
  const config = getGmailOAuthConfig();

  if (!config) {
    throw new GmailAuthError(
      "not_configured",
      "Google OAuth is not configured in .env.local.",
    );
  }

  return new google.auth.OAuth2(
    config.clientId,
    config.clientSecret,
    GMAIL_OAUTH_REDIRECT_URI,
  );
}

function readStoredTokens(): StoredTokens | null {
  const row = db.select().from(oauthTokens).limit(1).get();

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    accessToken: decryptSecret(row.encryptedAccessToken),
    refreshToken: decryptSecret(row.encryptedRefreshToken),
    accessTokenExpiresAt: row.accessTokenExpiresAt,
    scopes: row.scopes,
  };
}

function saveEncryptedTokens(input: {
  email: string;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  scopes: string;
}) {
  const encryptedAccessToken = encryptSecret(input.accessToken);
  const encryptedRefreshToken = encryptSecret(input.refreshToken);
  const timestamp = nowIso();

  db.delete(oauthTokens).run();
  db.insert(oauthTokens)
    .values({
      provider: "google",
      email: input.email,
      encryptedAccessToken,
      encryptedRefreshToken,
      accessTokenExpiresAt: input.accessTokenExpiresAt,
      scopes: input.scopes,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .run();

  db.update(usersSettings)
    .set({
      gmailAddress: input.email,
      updatedAt: timestamp,
    })
    .where(eq(usersSettings.id, 1))
    .run();
}

function accessTokenNeedsRefresh(expiresAt: string | null) {
  if (!expiresAt) {
    return true;
  }

  const expiryMs = Date.parse(expiresAt);
  if (Number.isNaN(expiryMs)) {
    return true;
  }

  return expiryMs - Date.now() <= ACCESS_TOKEN_REFRESH_SKEW_MS;
}

function isInvalidGrant(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const maybeError = error as {
    message?: string;
    response?: { data?: { error?: string } };
  };

  return (
    maybeError.response?.data?.error === "invalid_grant" ||
    maybeError.message?.includes("invalid_grant") === true
  );
}

function getGoogleErrorStatus(error: unknown) {
  if (!error || typeof error !== "object") {
    return undefined;
  }

  const maybeError = error as {
    code?: number | string;
    status?: number | string;
    response?: { status?: number | string };
  };

  const raw = maybeError.status ?? maybeError.response?.status ?? maybeError.code;
  const status = Number(raw);
  return Number.isFinite(status) ? status : undefined;
}

function getGoogleErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return "";
}

function isGmailApiDisabled(error: unknown) {
  const message = getGoogleErrorMessage(error).toLowerCase();
  return (
    message.includes("gmail api has not been used") ||
    message.includes("accessnotconfigured") ||
    (message.includes("gmail api") && message.includes("disabled"))
  );
}

async function refreshStoredTokens(stored: StoredTokens) {
  const client = createOAuthClient();
  client.setCredentials({ refresh_token: stored.refreshToken });

  try {
    const { credentials } = await client.refreshAccessToken();

    if (!credentials.access_token) {
      throw new GmailAuthError(
        "needs_reconnect",
        "Google did not return a new access token.",
      );
    }

    const refreshToken = credentials.refresh_token ?? stored.refreshToken;
    const accessTokenExpiresAt = expiryIso(
      credentials.expiry_date ? undefined : 3600,
      credentials.expiry_date,
    );

    saveEncryptedTokens({
      email: stored.email,
      accessToken: credentials.access_token,
      refreshToken,
      accessTokenExpiresAt,
      scopes: stored.scopes,
    });

    return {
      ...stored,
      accessToken: credentials.access_token,
      refreshToken,
      accessTokenExpiresAt,
    };
  } catch (error) {
    if (error instanceof GmailAuthError) {
      throw error;
    }

    if (isInvalidGrant(error)) {
      throw new GmailAuthError(
        "needs_reconnect",
        "Gmail access was revoked or expired. Reconnect Gmail.",
      );
    }

    throw error;
  }
}

export function createGmailAuthUrl(state: string) {
  const client = createOAuthClient();

  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: false,
    scope: [...GMAIL_OAUTH_SCOPES],
    state,
  });
}

export async function exchangeGmailAuthCode(code: string) {
  const config = getGmailOAuthConfig();

  if (!config) {
    throw new GmailAuthError(
      "not_configured",
      "Google OAuth is not configured in .env.local.",
    );
  }

  const client = createOAuthClient();
  const { tokens } = await client.getToken(code);

  if (!tokens.access_token) {
    throw new Error("Google did not return an access token.");
  }

  client.setCredentials(tokens);

  let email: string | undefined;

  if (tokens.id_token) {
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: config.clientId,
    });
    email = ticket.getPayload()?.email;
  }

  if (!email) {
    const oauth2 = google.oauth2({ version: "v2", auth: client });
    const profile = await oauth2.userinfo.get();
    email = profile.data.email ?? undefined;
  }

  if (!email) {
    throw new Error("Google did not return an email address.");
  }

  if (!emailsMatch(email, config.allowedEmail)) {
    if (tokens.access_token) {
      await revokeGoogleToken(tokens.access_token);
    }

    return { ok: false as const, reason: "email_mismatch" as const };
  }

  const existing = db.select().from(oauthTokens).limit(1).get();
  const refreshToken =
    tokens.refresh_token ??
    (existing ? decryptSecret(existing.encryptedRefreshToken) : null);

  if (!refreshToken) {
    throw new Error("Google did not return a refresh token.");
  }

  saveEncryptedTokens({
    email,
    accessToken: tokens.access_token,
    refreshToken,
    accessTokenExpiresAt: expiryIso(undefined, tokens.expiry_date),
    scopes: tokens.scope ?? GMAIL_OAUTH_SCOPES.join(" "),
  });

  return { ok: true as const, email };
}

export async function getValidAccessToken() {
  const stored = readStoredTokens();

  if (!stored) {
    throw new GmailAuthError("not_connected", "Gmail is not connected.");
  }

  const current = accessTokenNeedsRefresh(stored.accessTokenExpiresAt)
    ? await refreshStoredTokens(stored)
    : stored;

  return current.accessToken;
}

export async function getAuthorizedGmailClient() {
  const accessToken = await getValidAccessToken();
  const client = createOAuthClient();
  client.setCredentials({ access_token: accessToken });
  return google.gmail({ version: "v1", auth: client });
}

export async function getGmailConnectionStatus(): Promise<GmailConnectionStatus> {
  if (!getGmailOAuthConfig()) {
    return { state: "not_configured" };
  }

  let stored: StoredTokens | null;

  try {
    stored = readStoredTokens();
  } catch {
    return { state: "needs_reconnect", email: null };
  }

  if (!stored) {
    return { state: "disconnected" };
  }

  try {
    const accessToken = await getValidAccessToken();
    const client = createOAuthClient();
    client.setCredentials({ access_token: accessToken });
    const gmail = google.gmail({ version: "v1", auth: client });
    await gmail.users.getProfile({ userId: "me" });
    return { state: "connected", email: stored.email };
  } catch (error) {
    if (error instanceof GmailAuthError && error.code === "needs_reconnect") {
      return { state: "needs_reconnect", email: stored.email };
    }

    if (isInvalidGrant(error)) {
      return { state: "needs_reconnect", email: stored.email };
    }

    if (isGmailApiDisabled(error)) {
      return { state: "api_disabled", email: stored.email };
    }

    const status = getGoogleErrorStatus(error);

    if (status === 401) {
      return { state: "needs_reconnect", email: stored.email };
    }

    // A temporary Google or network error should not look like a disconnect.
    return { state: "connected", email: stored.email };
  }
}

export async function disconnectGmail() {
  let stored: StoredTokens | null = null;

  try {
    stored = readStoredTokens();
  } catch {
    stored = null;
  }

  if (stored) {
    await revokeGoogleToken(stored.refreshToken);
  }

  db.delete(oauthTokens).run();
  db.update(usersSettings)
    .set({
      gmailAddress: null,
      updatedAt: nowIso(),
    })
    .where(eq(usersSettings.id, 1))
    .run();
}

async function revokeGoogleToken(token: string) {
  try {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    });
  } catch {
    // Local disconnect still succeeds if Google cannot be reached.
  }
}
