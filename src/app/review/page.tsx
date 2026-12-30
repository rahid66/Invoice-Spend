import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { saveReadyAndConfirmedItems } from "@/lib/expenses/save";
import { extractPendingCandidates } from "@/lib/extract/run";
import { listReviewItems } from "@/lib/extract/review";
import { formatAmount as formatStoredAmount } from "@/lib/money/format";

export const metadata: Metadata = {
  title: "Review · Expense Invoice Manager",
};

function formatAmount(amountMinor: number | null, currency: string | null) {
  if (amountMinor === null || !currency) {
    return "Amount missing";
  }

  return formatStoredAmount(amountMinor, currency);
}

function ReviewTable({
  items,
  empty,
}: {
  items: ReturnType<typeof listReviewItems>;
  empty: string;
}) {
  if (items.length === 0) {
    return (
      <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{empty}</p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="text-zinc-500">
          <tr>
            <th className="py-2 pr-4 font-medium">Vendor</th>
            <th className="py-2 pr-4 font-medium">Date</th>
            <th className="py-2 pr-4 font-medium">Amount</th>
            <th className="py-2 pr-4 font-medium">Confidence</th>
            <th className="py-2 pr-4 font-medium">Subject</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr
              key={item.gmailMessageId}
              className="border-t border-zinc-200 dark:border-zinc-800"
            >
              <td className="py-3 pr-4">
                <Link
                  href={`/review/${item.gmailMessageId}`}
                  className="font-medium text-zinc-950 underline-offset-2 hover:underline dark:text-zinc-50"
                >
                  {item.vendor || "Unknown vendor"}
                </Link>
              </td>
              <td className="py-3 pr-4 text-zinc-600 dark:text-zinc-400">
                {item.expenseDate || "—"}
              </td>
              <td className="py-3 pr-4 text-zinc-800 dark:text-zinc-200">
                {formatAmount(item.amountMinor, item.currency)}
              </td>
              <td className="py-3 pr-4 text-zinc-600 dark:text-zinc-400">
                {item.confidence}
                {item.amountConflict ? " · amount mismatch" : ""}
                {item.usedOcr ? " · OCR" : ""}
              </td>
              <td className="py-3 pr-4 text-zinc-600 dark:text-zinc-400">
                {item.subject || "(no subject)"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function ReviewPage() {
  await extractPendingCandidates();
  saveReadyAndConfirmedItems();

  const pending = listReviewItems("pending");
  const ready = listReviewItems("ready");
  const hasItems = pending.length + ready.length > 0;

  return (
    <>
      <PageHeader
        title="Review"
        description="Uncertain extracts wait here so you can confirm, edit, or reject them. High-confidence items save automatically as expenses."
      />

      {!hasItems ? (
        <EmptyState
          title="Nothing to review"
          description="When extraction is unsure about vendor, amount, currency, date, or category, the item will appear in this queue instead of being saved automatically."
        />
      ) : (
        <div className="space-y-8">
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
            <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
              Needs review
            </h2>
            <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Open an item to see the source email or PDF, then confirm, edit, or
              reject it. Confirming saves an expense. Rejecting blocks that
              sender on future imports.
            </p>
            <div className="mt-4">
              <ReviewTable
                items={pending}
                empty="No uncertain extracts right now."
              />
            </div>
          </section>

          {ready.length > 0 ? (
            <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
              <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
                High confidence, not saved yet
              </h2>
              <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                These extracts look complete but could not be saved. Open one to
                fill any missing fields, then confirm.
              </p>
              <div className="mt-4">
                <ReviewTable items={ready} empty="" />
              </div>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
