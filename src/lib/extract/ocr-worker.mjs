import { pdf } from "pdf-to-img";
import { createWorker } from "tesseract.js";
import fs from "node:fs";
import path from "node:path";

const pdfPath = process.argv[2];
if (!pdfPath) {
  console.error("Missing PDF path.");
  process.exit(1);
}

const cachePath = path.join(process.cwd(), "data", "tesseract");
fs.mkdirSync(cachePath, { recursive: true });

const document = await pdf(pdfPath, { scale: 2 });
const worker = await createWorker("eng", 1, {
  cachePath,
  logger: () => undefined,
});

const pages = [];
let pageNumber = 0;

for await (const image of document) {
  pageNumber += 1;
  if (pageNumber > 3) {
    break;
  }

  const result = await worker.recognize(image);
  const text = result.data.text?.trim();
  if (text) {
    pages.push(text);
  }
}

await worker.terminate();
process.stdout.write(pages.join("\n\n"));
