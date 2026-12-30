import "server-only";

import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, documents } from "@/lib/db";
import { resolveStoredDocumentPath } from "@/lib/files/safe-path";

const PREVIEWABLE_TYPES = new Map([
  [".pdf", "application/pdf"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
]);

export type ServedDocument =
  | {
      ok: true;
      bytes: Buffer;
      mimeType: string;
      filename: string;
    }
  | {
      ok: false;
      status: 400 | 404;
      message: string;
    };

function safeDownloadName(filename: string) {
  return filename.replace(/[\r\n"]/g, "_") || "document";
}

// Look up the file by document ID. The browser never sends a disk path,
// so a crafted URL cannot ask for files outside data/files.
export function readExpenseDocument(documentId: number): ServedDocument {
  const document = db
    .select()
    .from(documents)
    .where(eq(documents.id, documentId))
    .get();

  if (!document) {
    return { ok: false, status: 404, message: "File not found." };
  }

  const absolutePath = resolveStoredDocumentPath(document.filePath);
  if (!absolutePath || !fs.existsSync(absolutePath)) {
    return { ok: false, status: 404, message: "File not found." };
  }

  const extension = path.extname(absolutePath).toLowerCase();
  const mimeType = PREVIEWABLE_TYPES.get(extension);
  if (!mimeType) {
    return {
      ok: false,
      status: 400,
      message: "That file type cannot be opened here.",
    };
  }

  return {
    ok: true,
    bytes: fs.readFileSync(absolutePath),
    mimeType,
    filename: safeDownloadName(
      document.originalFilename || path.basename(absolutePath),
    ),
  };
}
