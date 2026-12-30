import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { ReviewItemForm } from "@/components/review-item-form";
import { getReviewItem, readReviewSource } from "@/lib/extract/review";

export const metadata: Metadata = {
  title: "Review item · Expense Invoice Manager",
};

export default async function ReviewItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = getReviewItem(id);
  const source = readReviewSource(id);

  if (!item || !source) {
    notFound();
  }

  return (
    <>
      <PageHeader
        title={item.vendor || "Review item"}
        description="Check the extracted fields against the source email or PDF. Confirming saves an expense and teaches this vendor for later imports."
      />

      <p className="mb-6 text-sm">
        <Link
          href="/review"
          className="text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
        >
          Back to Review
        </Link>
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
            Extracted fields
          </h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Classified as {item.classification.replaceAll("_", " ")}. Confidence{" "}
            {item.confidence}. Status {item.status}.
            {item.amountConflict
              ? " The email amount and PDF amount do not match."
              : ""}
            {item.usedOcr ? " This PDF was read with local OCR." : ""}
          </p>
          <div className="mt-6">
            <ReviewItemForm
              id={item.gmailMessageId}
              vendor={item.vendor}
              expenseDate={item.expenseDate}
              invoiceNumber={item.invoiceNumber}
              amountMinor={item.amountMinor}
              currency={item.currency}
              taxAmountMinor={item.taxAmountMinor}
              paymentStatus={item.paymentStatus}
              billingType={item.billingType}
              description={item.description}
              status={item.status}
            />
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
            Source
          </h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div>
              <dt className="text-zinc-500">From</dt>
              <dd className="text-zinc-950 dark:text-zinc-50">
                {source.from || source.fromEmail || "—"}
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

          {source.attachments.length > 0 ? (
            <div className="mt-6 space-y-3">
              <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                Attachments
              </h3>
              {source.attachments.map((attachment) => (
                <div key={attachment.storedName}>
                  <a
                    href={`/api/review/files/${item.gmailMessageId}/${encodeURIComponent(attachment.storedName)}`}
                    className="text-sm text-zinc-800 underline-offset-2 hover:underline dark:text-zinc-200"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {attachment.filename}
                  </a>
                  {attachment.mimeType === "application/pdf" ||
                  attachment.storedName.toLowerCase().endsWith(".pdf") ? (
                    <iframe
                      title={attachment.filename}
                      src={`/api/review/files/${item.gmailMessageId}/${encodeURIComponent(attachment.storedName)}`}
                      className="mt-2 h-80 w-full rounded-lg border border-zinc-200 dark:border-zinc-800"
                    />
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          <div className="mt-6">
            <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
              Extracted text
            </h3>
            <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-xs leading-5 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              {source.sourceText || "No source text was extracted."}
            </pre>
          </div>
        </section>
      </div>
    </>
  );
}
