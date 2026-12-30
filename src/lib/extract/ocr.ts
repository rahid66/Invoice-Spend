import "server-only";

import { spawn } from "node:child_process";
import path from "node:path";

// unpdf and pdf-to-img bundle different PDF.js workers. Running OCR in a
// child process keeps those workers from colliding inside Next.js.
export async function ocrPdfFile(absolutePath: string) {
  const workerPath = path.join(process.cwd(), "src/lib/extract/ocr-worker.mjs");

  const text = await new Promise<string>((resolve, reject) => {
    const child = spawn(process.execPath, [workerPath, absolutePath], {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve(stdout);
        return;
      }

      reject(new Error(stderr.trim() || "Local OCR failed."));
    });
  });

  return text.trim();
}
