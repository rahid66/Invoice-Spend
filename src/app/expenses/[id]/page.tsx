import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getExpenseDetail } from "@/lib/expenses/list";
import { formatAmount } from "@/lib/money/format";

export const metadata: Metadata = {
  title: "Expense · Expense Invoice Manager",
};

function billingTypeLabel(billingType: "subscription" | "one_time") {
  return billingType === "subscription" ? "Subscription" : "One-time";
}

export default async function ExpenseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const expenseId = Number(id);

  if (!Number.isInteger(expenseId) || expenseId <= 0) {
    notFound();
  }

  const expense = getExpenseDetail(expenseId);
  if (!expense) {
    notFound();
  }

  return (
    <>
      <PageHeader
        title={expense.vendorName || "Expense"}
        description="Amount, dates, source email metadata, and the invoice or receipt stored on this Mac."
      />

      <p className="mb-6 text-sm">
        <Link
          href={expense.vendorId ? `/vendors/${expense.vendorId}` : "/"}
          className="text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
        >
          {expense.vendorId
            ? `Back to ${expense.vendorName || "vendor"}`
            : "Back to Vendors"}
        </Link>
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
            Expense
          </h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-zinc-500">Amount</dt>
              <dd className="mt-1 font-medium text-zinc-950 dark:text-zinc-50">
                {formatAmount(expense.amountMinor, expense.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Tax</dt>
              <dd className="mt-1 text-zinc-950 dark:text-zinc-50">
                {expense.taxAmountMinor === null
                  ? "—"
                  : formatAmount(expense.taxAmountMinor, expense.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Expense date</dt>
              <dd className="mt-1 text-zinc-950 dark:text-zinc-50">
                {expense.expenseDate}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Saved</dt>
              <dd className="mt-1 text-zinc-950 dark:text-zinc-50">
                {expense.createdAt}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Invoice number</dt>
              <dd className="mt-1 text-zinc-950 dark:text-zinc-50">
                {expense.invoiceNumber || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Category</dt>
              <dd className="mt-1 text-zinc-950 dark:text-zinc-50">
                {expense.categoryName || "Uncategorized"}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Payment status</dt>
              <dd className="mt-1 text-zinc-950 dark:text-zinc-50">
                {expense.paymentStatus}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Type</dt>
              <dd className="mt-1 text-zinc-950 dark:text-zinc-50">
                {billingTypeLabel(expense.billingType)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-zinc-500">Description</dt>
              <dd className="mt-1 text-zinc-950 dark:text-zinc-50">
                {expense.description || "—"}
              </dd>
            </div>
            {expense.notes ? (
              <div className="sm:col-span-2">
                <dt className="text-zinc-500">Notes</dt>
                <dd className="mt-1 text-zinc-950 dark:text-zinc-50">
                  {expense.notes}
                </dd>
              </div>
            ) : null}
          </dl>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
            Source email
          </h2>
          {expense.sources.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">
              No source email metadata is linked to this expense.
            </p>
          ) : (
            <ul className="mt-4 space-y-4">
              {expense.sources.map((source) => (
                <li
                  key={source.gmailMessageId}
                  className="rounded-lg bg-zinc-50 p-4 text-sm dark:bg-zinc-900"
                >
                  <dl className="space-y-2">
                    <div>
                      <dt className="text-zinc-500">From</dt>
                      <dd className="text-zinc-950 dark:text-zinc-50">
                        {source.fromEmail || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Subject</dt>
                      <dd className="text-zinc-950 dark:text-zinc-50">
                        {source.subject || "(no subject)"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Received</dt>
                      <dd className="text-zinc-950 dark:text-zinc-50">
                        {source.receivedAt || "—"}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
        <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
          Attached documents
        </h2>
        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          Files stay in data/files and are opened through this app. They are
          not published from the public folder.
        </p>
        {expense.documents.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-500">
            No invoice or receipt is attached.
          </p>
        ) : (
          <div className="mt-4 space-y-6">
            {expense.documents.map((document) => (
              <div key={document.id}>
                <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                  {document.originalFilename || "Document"} · {document.type}
                </p>
                {document.canPreview ? (
                  <>
                    <a
                      href={`/api/files/${document.id}`}
                      className="mt-1 inline-block text-sm text-zinc-800 underline-offset-2 hover:underline dark:text-zinc-200"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open file
                    </a>
                    {document.mimeType === "application/pdf" ||
                    document.originalFilename?.toLowerCase().endsWith(".pdf") ? (
                      <iframe
                        title={document.originalFilename || "Invoice PDF"}
                        src={`/api/files/${document.id}`}
                        className="mt-2 h-96 w-full rounded-lg border border-zinc-200 dark:border-zinc-800"
                      />
                    ) : null}
                  </>
                ) : (
                  <p className="mt-1 text-sm text-zinc-500">
                    This source file is stored locally. Email details are shown
                    above.
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
