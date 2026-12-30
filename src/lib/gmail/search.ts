import "server-only";

import type { gmail_v1 } from "googleapis";

// These queries are the first privacy filter. Gmail returns only matching
// IDs. Unrelated mail is never fetched or stored.
export const BILLING_SEARCH_QUERIES = [
  'subject:(invoice OR receipt OR "tax invoice" OR "payment confirmation" OR "payment received" OR "billing statement") -category:promotions',
  "has:attachment filename:pdf (invoice OR receipt OR bill OR payment)",
] as const;

const PAGE_SIZE = 100;
const FIRST_SYNC_WINDOW = "newer_than:12m";
// Gmail `after:` is exclusive, and clocks can drift. Overlap one day and
// let processed-ID tracking drop messages we already saw.
const INCREMENTAL_OVERLAP_SECONDS = 24 * 60 * 60;

export type SearchWindow =
  | { kind: "first"; querySuffix: string }
  | { kind: "incremental"; querySuffix: string; sinceIso: string };

export function buildSearchWindow(lastSyncAt: string | null): SearchWindow {
  if (!lastSyncAt) {
    return { kind: "first", querySuffix: FIRST_SYNC_WINDOW };
  }

  const lastSyncMs = Date.parse(lastSyncAt);
  if (Number.isNaN(lastSyncMs)) {
    return { kind: "first", querySuffix: FIRST_SYNC_WINDOW };
  }

  const afterUnix =
    Math.floor(lastSyncMs / 1000) - INCREMENTAL_OVERLAP_SECONDS;

  return {
    kind: "incremental",
    querySuffix: `after:${afterUnix}`,
    sinceIso: lastSyncAt,
  };
}

export function buildBillingQueries(window: SearchWindow) {
  return BILLING_SEARCH_QUERIES.map(
    (query) => `${query} ${window.querySuffix}`,
  );
}

async function listMessageIdsForQuery(
  gmail: gmail_v1.Gmail,
  query: string,
) {
  const ids: string[] = [];
  let pageToken: string | undefined;

  do {
    const response = await gmail.users.messages.list({
      userId: "me",
      q: query,
      maxResults: PAGE_SIZE,
      pageToken,
    });

    for (const message of response.data.messages ?? []) {
      if (message.id) {
        ids.push(message.id);
      }
    }

    pageToken = response.data.nextPageToken ?? undefined;
  } while (pageToken);

  return ids;
}

export async function searchBillingMessageIds(
  gmail: gmail_v1.Gmail,
  lastSyncAt: string | null,
) {
  const window = buildSearchWindow(lastSyncAt);
  const queries = buildBillingQueries(window);
  const uniqueIds = new Set<string>();

  for (const query of queries) {
    const ids = await listMessageIdsForQuery(gmail, query);
    for (const id of ids) {
      uniqueIds.add(id);
    }
  }

  return {
    window,
    queries,
    messageIds: [...uniqueIds],
  };
}
