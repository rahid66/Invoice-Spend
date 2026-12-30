import "server-only";

import fs from "node:fs";
import path from "node:path";
import {
  blockedSenders,
  categories,
  db,
  documents,
  expenses,
  fxRates,
  processedMessages,
  reviewItems,
  sqlite,
  syncRuns,
  usersSettings,
  vendors,
} from "@/lib/db";
import { filesRoot } from "@/lib/files/safe-path";

const backupsRoot = path.join(process.cwd(), "data", "backups");

export type BackupExport = {
  exportedAt: string;
  settings: unknown;
  categories: unknown;
  vendors: unknown;
  expenses: unknown;
  documents: unknown;
  reviewItems: unknown;
  processedMessages: unknown;
  blockedSenders: unknown;
  fxRates: unknown;
  syncRuns: unknown;
};

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

// OAuth tokens stay out of the JSON export. The SQLite copy is a local
// restore file on this Mac, not something to email or upload.
export function buildBackupExport(): BackupExport {
  return {
    exportedAt: new Date().toISOString(),
    settings: db.select().from(usersSettings).all(),
    categories: db.select().from(categories).all(),
    vendors: db.select().from(vendors).all(),
    expenses: db.select().from(expenses).all(),
    documents: db.select().from(documents).all(),
    reviewItems: db.select().from(reviewItems).all(),
    processedMessages: db.select().from(processedMessages).all(),
    blockedSenders: db.select().from(blockedSenders).all(),
    fxRates: db.select().from(fxRates).all(),
    syncRuns: db.select().from(syncRuns).all(),
  };
}

export async function writeLocalBackup() {
  fs.mkdirSync(backupsRoot, { recursive: true });

  const folderName = `backup-${stamp()}`;
  const backupDir = path.join(backupsRoot, folderName);
  fs.mkdirSync(backupDir, { recursive: true });

  const exportPayload = buildBackupExport();
  fs.writeFileSync(
    path.join(backupDir, "export.json"),
    `${JSON.stringify(exportPayload, null, 2)}\n`,
  );

  await sqlite.backup(path.join(backupDir, "app.db"));

  const filesBackupDir = path.join(backupDir, "files");
  if (fs.existsSync(filesRoot)) {
    fs.cpSync(filesRoot, filesBackupDir, { recursive: true });
  } else {
    fs.mkdirSync(filesBackupDir, { recursive: true });
  }

  return {
    folderName,
    backupDir,
    exportedAt: exportPayload.exportedAt,
  };
}
