import "server-only";

import fs from "node:fs";
import path from "node:path";
import type { gmail_v1 } from "googleapis";

const filesRoot = path.join(process.cwd(), "data", "files");

export type CandidateAttachment = {
  filename: string;
  mimeType: string;
  size: number;
  relativePath: string;
};

export type CandidateMetadata = {
  messageId: string;
  threadId: string | null;
  from: string | null;
  fromEmail: string | null;
  subject: string | null;
  receivedAt: string | null;
  snippet: string | null;
  labelIds: string[];
  attachments: CandidateAttachment[];
  textPlain: string | null;
  textHtml: string | null;
};

function decodeBase64Url(data: string) {
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized, "base64");
}

function headerValue(
  headers: gmail_v1.Schema$MessagePartHeader[] | undefined,
  name: string,
) {
  const match = headers?.find(
    (header) => header.name?.toLowerCase() === name.toLowerCase(),
  );
  return match?.value?.trim() || null;
}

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

function receivedAtIso(message: gmail_v1.Schema$Message) {
  if (message.internalDate) {
    const ms = Number(message.internalDate);
    if (Number.isFinite(ms)) {
      return new Date(ms).toISOString();
    }
  }

  const dateHeader = headerValue(message.payload?.headers, "Date");
  if (!dateHeader) {
    return null;
  }

  const parsed = Date.parse(dateHeader);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function safePathSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
}

function isPdfPart(part: gmail_v1.Schema$MessagePart) {
  const filename = part.filename?.toLowerCase() ?? "";
  const mimeType = part.mimeType?.toLowerCase() ?? "";
  return mimeType === "application/pdf" || filename.endsWith(".pdf");
}

function walkParts(
  part: gmail_v1.Schema$MessagePart | undefined,
  visit: (part: gmail_v1.Schema$MessagePart) => void,
) {
  if (!part) {
    return;
  }

  visit(part);
  for (const child of part.parts ?? []) {
    walkParts(child, visit);
  }
}

async function readPartBytes(
  gmail: gmail_v1.Gmail,
  messageId: string,
  part: gmail_v1.Schema$MessagePart,
) {
  if (part.body?.data) {
    return decodeBase64Url(part.body.data);
  }

  if (!part.body?.attachmentId) {
    return null;
  }

  const attachment = await gmail.users.messages.attachments.get({
    userId: "me",
    messageId,
    id: part.body.attachmentId,
  });

  if (!attachment.data.data) {
    return null;
  }

  return decodeBase64Url(attachment.data.data);
}

function uniqueFilename(directory: string, filename: string) {
  const safeName = safePathSegment(filename);
  const parsed = path.parse(safeName);
  let candidate = safeName;
  let index = 1;

  while (fs.existsSync(path.join(directory, candidate))) {
    candidate = `${parsed.name}-${index}${parsed.ext}`;
    index += 1;
  }

  return candidate;
}

export function candidateDirectory(messageId: string) {
  return path.join(filesRoot, safePathSegment(messageId));
}

export async function fetchBillingCandidate(
  gmail: gmail_v1.Gmail,
  messageId: string,
): Promise<CandidateMetadata> {
  const response = await gmail.users.messages.get({
    userId: "me",
    id: messageId,
    format: "full",
  });

  const message = response.data;
  const headers = message.payload?.headers;
  const from = headerValue(headers, "From");
  const directory = candidateDirectory(messageId);
  fs.mkdirSync(directory, { recursive: true });

  const attachments: CandidateAttachment[] = [];
  let textPlain: string | null = null;
  let textHtml: string | null = null;

  const parts: gmail_v1.Schema$MessagePart[] = [];
  walkParts(message.payload, (part) => {
    parts.push(part);
  });

  for (const part of parts) {
    const mimeType = part.mimeType?.toLowerCase() ?? "";
    const filename = part.filename?.trim() ?? "";

    if (isPdfPart(part)) {
      const bytes = await readPartBytes(gmail, messageId, part);
      if (!bytes) {
        continue;
      }

      const storedName = uniqueFilename(
        directory,
        filename || "attachment.pdf",
      );
      const absolutePath = path.join(directory, storedName);
      fs.writeFileSync(absolutePath, bytes);

      attachments.push({
        filename: filename || storedName,
        mimeType: part.mimeType || "application/pdf",
        size: bytes.length,
        relativePath: path.posix.join(
          "data/files",
          safePathSegment(messageId),
          storedName,
        ),
      });
      continue;
    }

    if (filename) {
      continue;
    }

    if (mimeType === "text/plain" && !textPlain) {
      const bytes = await readPartBytes(gmail, messageId, part);
      textPlain = bytes ? bytes.toString("utf8") : null;
    }

    if (mimeType === "text/html" && !textHtml) {
      const bytes = await readPartBytes(gmail, messageId, part);
      textHtml = bytes ? bytes.toString("utf8") : null;
    }
  }

  const metadata: CandidateMetadata = {
    messageId,
    threadId: message.threadId ?? null,
    from,
    fromEmail: extractEmailAddress(from),
    subject: headerValue(headers, "Subject"),
    receivedAt: receivedAtIso(message),
    snippet: message.snippet ?? null,
    labelIds: message.labelIds ?? [],
    attachments,
    textPlain,
    textHtml,
  };

  // Keep the raw candidate on disk for the extraction step. Do not log it.
  fs.writeFileSync(
    path.join(directory, "candidate.json"),
    JSON.stringify(metadata, null, 2),
  );

  try {
    const rawResponse = await gmail.users.messages.get({
      userId: "me",
      id: messageId,
      format: "raw",
    });
    if (rawResponse.data.raw) {
      fs.writeFileSync(
        path.join(directory, "raw.eml"),
        decodeBase64Url(rawResponse.data.raw),
      );
    }
  } catch {
    // Extraction can still parse candidate.json if the raw MIME is missing.
  }

  return metadata;
}
