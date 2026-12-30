import path from "node:path";

export const filesRoot = path.join(process.cwd(), "data", "files");

export function safePathSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
}

export function candidateDirectory(messageId: string) {
  return path.join(filesRoot, safePathSegment(messageId));
}

function isInsideFilesRoot(resolved: string) {
  const resolvedRoot = path.resolve(filesRoot);
  return (
    resolved === resolvedRoot ||
    resolved.startsWith(`${resolvedRoot}${path.sep}`)
  );
}

// Resolve a path and refuse anything that escapes data/files.
export function resolveInsideFilesRoot(...segments: string[]) {
  const resolved = path.resolve(
    path.resolve(filesRoot),
    ...segments.map(safePathSegment),
  );

  return isInsideFilesRoot(resolved) ? resolved : null;
}

// Documents store a relative path such as data/files/<message-id>/invoice.pdf.
// Resolve it from the project root, then refuse anything outside data/files.
export function resolveStoredDocumentPath(filePath: string) {
  const resolved = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(process.cwd(), filePath);

  return isInsideFilesRoot(resolved) ? resolved : null;
}
