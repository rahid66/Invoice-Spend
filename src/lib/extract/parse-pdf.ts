import "server-only";

import fs from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";
import { ocrPdfFile } from "@/lib/extract/ocr";
import { normalizeExtractedText } from "@/lib/extract/html";
import type { ParsedPdf } from "@/lib/extract/types";

const MIN_TEXT_CHARS = 40;

function hasUsefulText(text: string) {
  const letters = text.replace(/[^a-zA-Z0-9]/g, "");
  return letters.length >= MIN_TEXT_CHARS;
}

export async function parsePdfFile(
  absolutePath: string,
  filename: string,
): Promise<ParsedPdf> {
  const bytes = new Uint8Array(fs.readFileSync(absolutePath));
  const pdf = await getDocumentProxy(bytes);

  try {
    const extracted = await extractText(pdf, { mergePages: true });
    const text = normalizeExtractedText(
      Array.isArray(extracted.text) ? extracted.text.join("\n") : extracted.text,
    );

    if (hasUsefulText(text)) {
      return { filename, text, usedOcr: false };
    }
  } finally {
    await pdf.loadingTask.destroy();
  }

  // Scanned PDFs have pictures of text, not a text layer. OCR runs locally.
  const ocrText = normalizeExtractedText(await ocrPdfFile(absolutePath));
  return {
    filename,
    text: ocrText,
    usedOcr: true,
  };
}
