"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type SyncRunSummary = {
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

type ProcessedMessageRow = {
  gmailMessageId: string;
  status: string;
  reason: string | null;
  fromEmail: string | null;
  subject: string | null;
  receivedAt: string | null;
  processedAt: string;
};

type SyncSettingsCardProps = {
  canSync: boolean;
  lastSyncLabel: string;
  lastRun: SyncRunSummary | null;
  processedCount: number;
  candidateCount: number;
  recentMessages: ProcessedMessageRow[];
};

const primaryButtonClass =
  "inline-flex items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white";

export function SyncSettingsCard({
  canSync,
  lastSyncLabel,
  lastRun,
  processedCount,
  candidateCount,
  recentMessages,
}: SyncSettingsCardProps) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resultMessage, setResultMessage] = useState<string | null>(null);

  async function syncNow() {
    setSyncing(true);
    setErrorMessage(null);
    setResultMessage(null);

    try {
      const response = await fetch("/api/sync", { method: "POST" });
      const payload = (await response.json()) as {
        ok?: boolean;
        message?: string;
        result?: SyncRunSummary;
      };

      if (!response.ok || !payload.ok) {
        setErrorMessage(payload.message ?? "Sync failed. Try again.");
        return;
      }

      const result = payload.result;
      if (result) {
        setResultMessage(
          `Found ${result.foundCount}, imported ${result.importedCount}, review ${result.reviewCount}, skipped ${result.skippedCount}, errors ${result.errorCount}.`,
        );
      }

      router.refresh();
    } catch {
      setErrorMessage("The app could not reach the local sync API.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
      <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
        Sync
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        Search Gmail for billing candidates, skip messages already seen, and
        extract invoice fields locally. High-confidence items save as expenses.
        Uncertain extracts go to Review. The first sync looks back 12 months.
        Later syncs look at mail since the last successful run.
      </p>

      <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-zinc-500">Last successful sync</dt>
          <dd className="mt-1 font-medium text-zinc-950 dark:text-zinc-50">
            {lastSyncLabel}
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500">Processed message IDs</dt>
          <dd className="mt-1 font-medium text-zinc-950 dark:text-zinc-50">
            {processedCount}
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500">Messages waiting in Review</dt>
          <dd className="mt-1 font-medium text-zinc-950 dark:text-zinc-50">
            {candidateCount}
          </dd>
        </div>
      </dl>

      {lastRun ? (
        <p className="mt-4 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          Last run: {lastRun.status}. Found {lastRun.foundCount}, processed{" "}
          {lastRun.processedCount}, skipped {lastRun.skippedCount}, errors{" "}
          {lastRun.errorCount}.
          {lastRun.errorMessage ? ` ${lastRun.errorMessage}` : ""}
        </p>
      ) : (
        <p className="mt-4 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          No sync has run yet.
        </p>
      )}

      {resultMessage ? (
        <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          {resultMessage}
        </p>
      ) : null}

      {errorMessage ? (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {errorMessage}
        </p>
      ) : null}

      <div className="mt-6">
        <button
          type="button"
          className={primaryButtonClass}
          onClick={() => {
            void syncNow();
          }}
          disabled={!canSync || syncing}
        >
          {syncing ? "Syncing…" : "Sync now"}
        </button>
        {!canSync ? (
          <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
            Connect Gmail before syncing.
          </p>
        ) : null}
      </div>

      {recentMessages.length > 0 ? (
        <div className="mt-8 overflow-x-auto">
          <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
            Recently processed messages
          </h3>
          <table className="mt-3 w-full min-w-[36rem] text-left text-sm">
            <thead className="text-zinc-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Subject</th>
                <th className="py-2 pr-4 font-medium">From</th>
                <th className="py-2 pr-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {recentMessages.map((message) => (
                <tr
                  key={message.gmailMessageId}
                  className="border-t border-zinc-200 dark:border-zinc-800"
                >
                  <td className="py-2 pr-4 text-zinc-800 dark:text-zinc-200">
                    {message.subject || "(no subject)"}
                  </td>
                  <td className="py-2 pr-4 text-zinc-600 dark:text-zinc-400">
                    {message.fromEmail || "—"}
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap text-zinc-600 dark:text-zinc-400">
                    {message.status}
                    {message.reason ? ` · ${message.reason}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
