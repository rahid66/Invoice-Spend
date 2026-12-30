import { NextResponse } from "next/server";
import { buildBackupExport, writeLocalBackup } from "@/lib/data/backup";

export const runtime = "nodejs";

export async function GET() {
  const payload = buildBackupExport();
  const filename = `invoice-backup-${payload.exportedAt.slice(0, 10)}.json`;

  return new NextResponse(`${JSON.stringify(payload, null, 2)}\n`, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function POST() {
  try {
    const backup = await writeLocalBackup();
    return NextResponse.json({
      ok: true,
      folderName: backup.folderName,
      path: backup.backupDir,
      exportedAt: backup.exportedAt,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "Could not write a local backup.",
      },
      { status: 500 },
    );
  }
}
