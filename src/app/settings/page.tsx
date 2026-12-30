import type { Metadata } from "next";
import { GmailSettingsCard } from "@/components/gmail-settings-card";
import { PageHeader } from "@/components/page-header";
import { DataSettingsCard } from "@/components/settings/data-settings-card";
import { SyncSettingsCard } from "@/components/sync-settings-card";
import { getGmailApiEnableUrl } from "@/lib/gmail/config";
import { getGmailConnectionStatus } from "@/lib/gmail/oauth";
import {
  getSyncStatus,
  listRecentProcessedMessages,
} from "@/lib/gmail/sync";

export const metadata: Metadata = {
  title: "Settings · Expense Invoice Manager",
};

function formatSyncTime(value: string | null) {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  // Format on the server with a fixed locale and time zone so the
  // browser does not rewrite the timestamp during hydration.
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

const errorMessages: Record<string, string> = {
  missing_config:
    "Google OAuth is not configured. Fill in .env.local and restart the app.",
  invalid_state:
    "The Gmail connect request expired or was invalid. Try Connect Gmail again.",
  access_denied: "Google access was cancelled. Gmail is still disconnected.",
  oauth_error: "Google could not complete the Gmail connect request.",
  email_mismatch:
    "That Google account is not allowed. Connect the Gmail address in ALLOWED_GOOGLE_EMAIL.",
  missing_refresh_token:
    "Google did not return a refresh token. Try Connect Gmail again and approve access.",
  token_exchange_failed:
    "The app could not finish connecting Gmail. Try again.",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; connected?: string }>;
}) {
  const params = await searchParams;
  const status = await getGmailConnectionStatus();
  const syncStatus = getSyncStatus();
  const recentMessages = listRecentProcessedMessages();
  const errorMessage = params.error
    ? (errorMessages[params.error] ?? "Gmail connect failed. Try again.")
    : null;

  return (
    <>
      <PageHeader
        title="Settings"
        description="Connect Gmail, sync billing mail, and manage local backup or delete. There is no app login."
      />
      <GmailSettingsCard
        status={status}
        errorMessage={errorMessage}
        justConnected={
          params.connected === "1" &&
          (status.state === "connected" || status.state === "api_disabled")
        }
        gmailApiEnableUrl={getGmailApiEnableUrl()}
      />
      <SyncSettingsCard
        canSync={status.state === "connected"}
        lastSyncLabel={formatSyncTime(syncStatus.lastSyncAt)}
        lastRun={syncStatus.lastRun}
        processedCount={syncStatus.processedCount}
        candidateCount={syncStatus.candidateCount}
        recentMessages={recentMessages}
      />
      <DataSettingsCard />
    </>
  );
}
