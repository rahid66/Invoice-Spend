import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { resolveInsideFilesRoot } from "@/lib/files/safe-path";

export const runtime = "nodejs";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".png", ".jpg", ".jpeg"]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ messageId: string; filename: string }> },
) {
  const { messageId, filename } = await context.params;
  const decodedName = decodeURIComponent(filename);
  const extension = path.extname(decodedName).toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return NextResponse.json(
      { ok: false, message: "That file type cannot be opened here." },
      { status: 400 },
    );
  }

  const absolutePath = resolveInsideFilesRoot(messageId, decodedName);
  if (!absolutePath || !fs.existsSync(absolutePath)) {
    return NextResponse.json(
      { ok: false, message: "File not found." },
      { status: 404 },
    );
  }

  const bytes = fs.readFileSync(absolutePath);
  const mimeType =
    extension === ".pdf"
      ? "application/pdf"
      : extension === ".png"
        ? "image/png"
        : "image/jpeg";

  return new NextResponse(bytes, {
    headers: {
      "Content-Type": mimeType,
      "Content-Disposition": `inline; filename="${path.basename(absolutePath)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
