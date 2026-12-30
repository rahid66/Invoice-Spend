import "server-only";

import fs from "node:fs";
import path from "node:path";
import { simpleParser } from "mailparser";
import type { CandidateMetadata } from "@/lib/gmail/fetch";
import { candidateDirectory } from "@/lib/files/safe-path";
import { htmlToPlainText, normalizeExtractedText } from "@/lib/extract/html";
import type { ParsedEmail } from "@/lib/extract/types";

function extractEmailAddress(fromHeader: string | null) {
  if (!fromHeader) {
    return null;
  }

  const angled = fromHeader.match(/<([^>]+)>/);
  if (angled?.[1]) {
    return angled[1].trim().toLowerCase();
  }

  if (fromHeader.includes("@")) {
    return fromHeader.trim().toLowerCase();
  }

  return fromHeader;
}

function displayName(fromHeader: string | null) {
  if (!fromHeader) {
    return null;
  }

  const named = fromHeader.match(/^(?:"?([^"<]+)"?\s*)?</);
  if (named?.[1]?.trim()) {
    return named[1].trim().replace(/^"|"$/g, "");
  }

  return fromHeader.replace(/<[^>]+>/g, "").trim() || fromHeader;
}

function reconstructRawMessage(candidate: CandidateMetadata) {
  const body = candidate.textHtml || candidate.textPlain || candidate.snippet || "";
  const contentType = candidate.textHtml
    ? "text/html; charset=utf-8"
    : "text/plain; charset=utf-8";

  return [
    `From: ${candidate.from ?? ""}`,
    `Subject: ${candidate.subject ?? ""}`,
    `Date: ${candidate.receivedAt ?? ""}`,
    "MIME-Version: 1.0",
    `Content-Type: ${contentType}`,
    "",
    body,
  ].join("\r\n");
}

function textFromParsedMail(parsed: {
  text?: string | false;
  html?: string | false;
}) {
  // HTML invoices often hide labels in tables. Convert HTML ourselves so
  // field rules see "Invoice date" instead of leftover markup or links.
  if (typeof parsed.html === "string" && parsed.html.trim()) {
    return normalizeExtractedText(htmlToPlainText(parsed.html));
  }

  const plain = typeof parsed.text === "string" ? parsed.text.trim() : "";
  return normalizeExtractedText(plain);
}

export async function parseEmailCandidate(
  candidate: CandidateMetadata,
): Promise<ParsedEmail> {
  const rawPath = path.join(candidateDirectory(candidate.messageId), "raw.eml");
  const source = fs.existsSync(rawPath)
    ? fs.readFileSync(rawPath)
    : reconstructRawMessage(candidate);

  // mailparser reads MIME headers and body parts. HTML is converted to text
  // so later field rules can run on one plain string.
  const parsed = await simpleParser(source);
  const fromHeader =
    parsed.from?.text?.trim() || candidate.from || parsed.from?.value?.[0]?.address || null;

  return {
    from: displayName(fromHeader) ?? candidate.from,
    fromEmail:
      parsed.from?.value?.[0]?.address?.toLowerCase() ??
      candidate.fromEmail ??
      extractEmailAddress(fromHeader),
    subject: parsed.subject?.trim() || candidate.subject,
    date: parsed.date?.toISOString() ?? candidate.receivedAt,
    text: textFromParsedMail(parsed),
  };
}
