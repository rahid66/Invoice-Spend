import "server-only";

import fs from "node:fs";
import { eq } from "drizzle-orm";
import {
  blockedSenders,
  db,
  documents,
  expenses,
  fxRates,
  processedMessages,
  reviewItems,
  syncRuns,
  usersSettings,
  vendors,
} from "@/lib/db";
import { filesRoot } from "@/lib/files/safe-path";

function nowIso() {
  return new Date().toISOString();
}

function wipeLocalFiles() {
  // Documents live under data/files, outside public/. Recreate the empty
  // folder so later imports still have a place to write.
  fs.rmSync(filesRoot, { recursive: true, force: true });
  fs.mkdirSync(filesRoot, { recursive: true });
}

// Delete financial data, not Gmail tokens. Disconnect is a separate action.
// Categories stay so the empty app still has Software, Cloud, and the rest.
export function deleteFinancialData() {
  db.transaction((tx) => {
    tx.delete(documents).run();
    tx.delete(reviewItems).run();
    tx.delete(expenses).run();
    tx.delete(vendors).run();
    tx.delete(processedMessages).run();
    tx.delete(blockedSenders).run();
    tx.delete(syncRuns).run();
    tx.delete(fxRates).run();
    tx.update(usersSettings)
      .set({
        lastSyncAt: null,
        updatedAt: nowIso(),
      })
      .where(eq(usersSettings.id, 1))
      .run();
  });

  wipeLocalFiles();
}
