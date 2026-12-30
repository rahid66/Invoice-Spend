import { NextResponse } from "next/server";
import { readExpenseDocument } from "@/lib/files/serve-document";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const documentId = Number(id);

  if (!Number.isInteger(documentId) || documentId <= 0) {
    return NextResponse.json(
      { ok: false, message: "File not found." },
      { status: 404 },
    );
  }

  const file = readExpenseDocument(documentId);
  if (!file.ok) {
    return NextResponse.json(
      { ok: false, message: file.message },
      { status: file.status },
    );
  }

  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `inline; filename="${file.filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
