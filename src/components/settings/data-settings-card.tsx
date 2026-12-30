"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const primaryButtonClass =
  "inline-flex items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white";

const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900";

const dangerButtonClass =
  "inline-flex items-center justify-center rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60";

export function DataSettingsCard() {
  const router = useRouter();
  const [backupBusy, setBackupBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function exportBackup() {
    setBackupBusy(true);
    setBackupMessage(null);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/backup", { method: "POST" });
      const payload = (await response.json()) as {
        ok: boolean;
        path?: string;
        message?: string;
      };

      if (!response.ok || !payload.ok || !payload.path) {
        setErrorMessage(payload.message || "Could not write a local backup.");
        return;
      }

      setBackupMessage(`Backup written to ${payload.path}`);
    } catch {
      setErrorMessage("Could not write a local backup.");
    } finally {
      setBackupBusy(false);
    }
  }

  async function deleteData() {
    setDeleteBusy(true);
    setDeleteMessage(null);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/data/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: confirmText }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        message?: string;
      };

      if (!response.ok || !payload.ok) {
        setErrorMessage(
          payload.message || "Could not delete financial data.",
        );
        return;
      }

      setConfirmText("");
      setDeleteMessage(
        "Financial data deleted. Gmail tokens are unchanged unless you disconnect.",
      );
      router.refresh();
    } catch {
      setErrorMessage("Could not delete financial data.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
      <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
        Backup and delete
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        Export writes a local backup under `data/backups`. Delete financial
        data wipes expenses, vendors, documents, processed IDs, and local
        files. Disconnect Gmail separately if you also want tokens removed.
      </p>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="button"
          disabled={backupBusy}
          onClick={() => {
            void exportBackup();
          }}
          className={primaryButtonClass}
        >
          {backupBusy ? "Writing backup..." : "Export local backup"}
        </button>
        <a href="/api/backup" className={secondaryButtonClass}>
          Download JSON backup
        </a>
      </div>

      {backupMessage ? (
        <p className="mt-4 text-sm text-emerald-700 dark:text-emerald-300">
          {backupMessage}
        </p>
      ) : null}

      <div className="mt-8 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
          Delete financial data
        </h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          This cannot be undone from the app. Type DELETE to confirm.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
            placeholder="DELETE"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 sm:max-w-xs dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
          />
          <button
            type="button"
            disabled={deleteBusy || confirmText !== "DELETE"}
            onClick={() => {
              void deleteData();
            }}
            className={dangerButtonClass}
          >
            {deleteBusy ? "Deleting..." : "Delete financial data"}
          </button>
        </div>
      </div>

      {deleteMessage ? (
        <p className="mt-4 text-sm text-emerald-700 dark:text-emerald-300">
          {deleteMessage}
        </p>
      ) : null}
      {errorMessage ? (
        <p className="mt-4 text-sm text-red-600 dark:text-red-400">
          {errorMessage}
        </p>
      ) : null}
    </section>
  );
}
