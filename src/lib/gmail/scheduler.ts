import "server-only";

import { eq } from "drizzle-orm";
import { db, oauthTokens, usersSettings } from "@/lib/db";
import { runGmailSync, isSyncRunning } from "@/lib/gmail/sync";

const SYNC_INTERVAL_MS = 30 * 60 * 1000;

const globalForScheduler = globalThis as unknown as {
  gmailSyncScheduler?: ReturnType<typeof setInterval>;
};

function canRunScheduledSync() {
  const tokens = db.select({ id: oauthTokens.id }).from(oauthTokens).limit(1).get();
  if (!tokens) {
    return false;
  }

  const settings = db
    .select({ lastSyncAt: usersSettings.lastSyncAt })
    .from(usersSettings)
    .where(eq(usersSettings.id, 1))
    .get();

  // The first 12-month import stays manual. Later syncs can run while
  // the local app is open.
  return Boolean(settings?.lastSyncAt);
}

async function runScheduledSync() {
  if (isSyncRunning() || !canRunScheduledSync()) {
    return;
  }

  try {
    await runGmailSync();
  } catch {
    // The failed run is already stored in sync_runs. Keep the server up.
  }
}

export function startGmailSyncScheduler() {
  if (globalForScheduler.gmailSyncScheduler) {
    return;
  }

  globalForScheduler.gmailSyncScheduler = setInterval(() => {
    void runScheduledSync();
  }, SYNC_INTERVAL_MS);

  globalForScheduler.gmailSyncScheduler.unref?.();
}
