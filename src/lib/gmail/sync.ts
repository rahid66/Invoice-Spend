import "server-only";

import { desc, eq, sql } from "drizzle-orm";
import {
  db,
  processedMessages,
  syncRuns,
  usersSettings,
} from "@/lib/db";
import { saveReadyAndConfirmedItems } from "@/lib/expenses/save";
import {
  extractAndStoreCandidate,
  extractPendingCandidates,
} from "@/lib/extract/run";
import { fetchBillingCandidate } from "@/lib/gmail/fetch";
import {
  GmailAuthError,
  getAuthorizedGmailClient,
} from "@/lib/gmail/oauth";
import { searchBillingMessageIds } from "@/lib/gmail/search";

const STALE_RUNNING_MS = 60 * 60 * 1000;

export type SyncRunSummary = {
  id: number;
  startedAt: string;
  finishedAt: string | null;
  status: "running" | "success" | "error";
  foundCount: number;
  processedCount: number;
  importedCount: number;
  skippedCount: number;
  reviewCount: number;
  errorCount: number;
  errorMessage: string | null;
};

export type SyncStatus = {
  lastSyncAt: string | null;
  running: boolean;
  lastRun: SyncRunSummary | null;
  processedCount: number;
  candidateCount: number;
};

export type SyncResult = SyncRunSummary & {
  lastSyncAt: string | null;
};

const globalForSync = globalThis as unknown as {
  gmailSyncInFlight?: Promise<SyncResult>;
};

function nowIso() {
  return new Date().toISOString();
}

function readLastSyncAt() {
  const row = db
    .select({ lastSyncAt: usersSettings.lastSyncAt })
    .from(usersSettings)
    .where(eq(usersSettings.id, 1))
    .get();

  return row?.lastSyncAt ?? null;
}

function toSummary(row: typeof syncRuns.$inferSelect): SyncRunSummary {
  return {
    id: row.id,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    status: row.status,
    foundCount: row.foundCount,
    processedCount: row.processedCount,
    importedCount: row.importedCount,
    skippedCount: row.skippedCount,
    reviewCount: row.reviewCount,
    errorCount: row.errorCount,
    errorMessage: row.errorMessage,
  };
}

function markStaleRuns() {
  const cutoff = new Date(Date.now() - STALE_RUNNING_MS).toISOString();
  db.update(syncRuns)
    .set({
      status: "error",
      finishedAt: nowIso(),
      errorMessage: "Sync stopped before it finished.",
    })
    .where(
      sql`${syncRuns.status} = 'running' and ${syncRuns.startedAt} < ${cutoff}`,
    )
    .run();
}

function processedIdSet() {
  const rows = db
    .select({ gmailMessageId: processedMessages.gmailMessageId })
    .from(processedMessages)
    .all();

  return new Set(rows.map((row) => row.gmailMessageId));
}

function rememberProcessedMessage(input: {
  gmailMessageId: string;
  threadId: string | null;
  status: "needs_review" | "skipped" | "error";
  reason: string;
  fromEmail: string | null;
  subject: string | null;
  receivedAt: string | null;
}) {
  db.insert(processedMessages)
    .values({
      gmailMessageId: input.gmailMessageId,
      threadId: input.threadId,
      status: input.status,
      reason: input.reason,
      fromEmail: input.fromEmail,
      subject: input.subject,
      receivedAt: input.receivedAt,
      processedAt: nowIso(),
    })
    .onConflictDoNothing()
    .run();
}

function googleErrorMessage(error: unknown) {
  if (error instanceof GmailAuthError) {
    return error.message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Gmail sync failed.";
}

async function executeSync(): Promise<SyncResult> {
  markStaleRuns();

  const startedAt = nowIso();
  const inserted = db
    .insert(syncRuns)
    .values({
      startedAt,
      status: "running",
    })
    .returning()
    .get();

  const counts = {
    foundCount: 0,
    processedCount: 0,
    importedCount: 0,
    skippedCount: 0,
    reviewCount: 0,
    errorCount: 0,
  };

  try {
    const pending = await extractPendingCandidates();
    counts.reviewCount += pending.review;
    counts.skippedCount += pending.skipped;
    counts.errorCount += pending.errors;
    counts.importedCount += pending.saved;

    const leftover = saveReadyAndConfirmedItems();
    counts.importedCount += leftover.saved + leftover.linked;
    counts.errorCount += leftover.failed;

    const gmail = await getAuthorizedGmailClient();
    const lastSyncAt = readLastSyncAt();
    const search = await searchBillingMessageIds(gmail, lastSyncAt);
    const seenIds = processedIdSet();

    counts.foundCount = search.messageIds.length;

    for (const messageId of search.messageIds) {
      if (seenIds.has(messageId)) {
        counts.skippedCount += 1;
        continue;
      }

      try {
        const candidate = await fetchBillingCandidate(gmail, messageId);
        rememberProcessedMessage({
          gmailMessageId: messageId,
          threadId: candidate.threadId,
          status: "needs_review",
          reason: "pending_extraction",
          fromEmail: candidate.fromEmail,
          subject: candidate.subject,
          receivedAt: candidate.receivedAt,
        });
        seenIds.add(messageId);
        counts.processedCount += 1;

        try {
          const extracted = await extractAndStoreCandidate(messageId);
          if (extracted.saved) {
            counts.importedCount += 1;
          } else if (extracted.reviewStatus === "pending") {
            counts.reviewCount += 1;
          } else if (extracted.reviewStatus === "ready") {
            counts.reviewCount += 1;
          } else if (extracted.reviewStatus === "rejected") {
            counts.skippedCount += 1;
          }
        } catch {
          db.update(processedMessages)
            .set({
              status: "error",
              reason: "extract_failed",
            })
            .where(eq(processedMessages.gmailMessageId, messageId))
            .run();
          counts.errorCount += 1;
        }
      } catch (error) {
        if (error instanceof GmailAuthError) {
          throw error;
        }

        rememberProcessedMessage({
          gmailMessageId: messageId,
          threadId: null,
          status: "error",
          reason: "fetch_failed",
          fromEmail: null,
          subject: null,
          receivedAt: null,
        });
        seenIds.add(messageId);
        counts.processedCount += 1;
        counts.errorCount += 1;
      }
    }

    const finishedAt = nowIso();
    db.update(syncRuns)
      .set({
        finishedAt,
        status: "success",
        ...counts,
      })
      .where(eq(syncRuns.id, inserted.id))
      .run();

    db.update(usersSettings)
      .set({
        lastSyncAt: finishedAt,
        updatedAt: finishedAt,
      })
      .where(eq(usersSettings.id, 1))
      .run();

    return {
      id: inserted.id,
      startedAt,
      finishedAt,
      status: "success",
      errorMessage: null,
      lastSyncAt: finishedAt,
      ...counts,
    };
  } catch (error) {
    const finishedAt = nowIso();
    const errorMessage = googleErrorMessage(error);

    db.update(syncRuns)
      .set({
        finishedAt,
        status: "error",
        errorMessage,
        ...counts,
      })
      .where(eq(syncRuns.id, inserted.id))
      .run();

    throw error;
  }
}

export function isSyncRunning() {
  return Boolean(globalForSync.gmailSyncInFlight);
}

export async function runGmailSync() {
  if (globalForSync.gmailSyncInFlight) {
    return globalForSync.gmailSyncInFlight;
  }

  const inFlight = executeSync().finally(() => {
    globalForSync.gmailSyncInFlight = undefined;
  });

  globalForSync.gmailSyncInFlight = inFlight;
  return inFlight;
}

export function getSyncStatus(): SyncStatus {
  markStaleRuns();

  const lastRunRow = db
    .select()
    .from(syncRuns)
    .orderBy(desc(syncRuns.id))
    .limit(1)
    .get();

  const processedCount =
    db
      .select({ count: sql<number>`count(*)` })
      .from(processedMessages)
      .get()?.count ?? 0;

  const candidateCount =
    db
      .select({ count: sql<number>`count(*)` })
      .from(processedMessages)
      .where(eq(processedMessages.status, "needs_review"))
      .get()?.count ?? 0;

  return {
    lastSyncAt: readLastSyncAt(),
    running: isSyncRunning() || lastRunRow?.status === "running",
    lastRun: lastRunRow ? toSummary(lastRunRow) : null,
    processedCount,
    candidateCount,
  };
}

export function listRecentProcessedMessages(limit = 12) {
  return db
    .select({
      gmailMessageId: processedMessages.gmailMessageId,
      status: processedMessages.status,
      reason: processedMessages.reason,
      fromEmail: processedMessages.fromEmail,
      subject: processedMessages.subject,
      receivedAt: processedMessages.receivedAt,
      processedAt: processedMessages.processedAt,
    })
    .from(processedMessages)
    .orderBy(desc(processedMessages.processedAt))
    .limit(limit)
    .all();
}
