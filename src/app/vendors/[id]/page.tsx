import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { getVendorDetail } from "@/lib/expenses/list";
import { saveReadyAndConfirmedItems } from "@/lib/expenses/save";
import {
  convertAmountToCurrency,
  VENDOR_SPEND_CURRENCY,
} from "@/lib/money/convert";
import { formatInr } from "@/lib/money/format";
import { getRatesToCurrency } from "@/lib/money/fx";
import { parseVendorDomains } from "@/lib/vendors/normalize";

type VendorDetailPageProps = {
  params: Promise<{ id: string }>;
};

function parseVendorId(id: string) {
  const vendorId = Number(id);
  if (!Number.isInteger(vendorId) || vendorId <= 0) {
    return null;
  }
  return vendorId;
}

// Vendor payment lists show a failed charge as "Failed".
// The stored status stays "unpaid" so spend totals still skip it.
function vendorPaymentStatusLabel(
  status: "paid" | "unpaid" | "unknown",
) {
  if (status === "unpaid") {
    return "Failed";
  }

  if (status === "paid") {
    return "Paid";
  }

  return "Unknown";
}

function vendorPaymentStatusDotClass(
  status: "paid" | "unpaid" | "unknown",
) {
  if (status === "paid") {
    return "bg-emerald-500";
  }

  if (status === "unpaid") {
    return "bg-red-500";
  }

  return "bg-zinc-400";
}

export async function generateMetadata({
  params,
}: VendorDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const vendorId = parseVendorId(id);
  const vendor = vendorId ? getVendorDetail(vendorId) : null;

  return {
    title: `${vendor?.name || "Vendor"} · Expense Invoice Manager`,
  };
}

export default async function VendorDetailPage({
  params,
}: VendorDetailPageProps) {
  saveReadyAndConfirmedItems();

  const { id } = await params;
  const vendorId = parseVendorId(id);

  if (!vendorId) {
    notFound();
  }

  const vendor = getVendorDetail(vendorId);
  if (!vendor) {
    notFound();
  }

  const domains = parseVendorDomains(vendor.domains);
  const currencies = vendor.expenses.map((expense) => expense.currency);

  let rates: Record<string, string> | null = null;
  let conversionError: string | null = null;

  try {
    rates = await getRatesToCurrency(currencies, VENDOR_SPEND_CURRENCY);
  } catch (error) {
    conversionError =
      error instanceof Error
        ? error.message
        : "Rupee conversion is unavailable right now.";
  }

  return (
    <>
      <PageHeader
        title={vendor.name}
        description="Each payment for this vendor, with the date, payment status, and amount in rupees."
      />
      {conversionError ? (
        <p className="mb-6 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {conversionError} USD payment amounts stay hidden until they can be
          converted to rupees.
        </p>
      ) : null}

      <p className="mb-6 text-sm">
        <Link
          href="/"
          className="text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
        >
          Back to Vendors
        </Link>
      </p>

      <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
        {domains.length > 0 ? domains.join(", ") : "No domain"}
        {" · "}
        {vendor.isSubscription ? "Subscription" : "One-time"}
      </p>

      {vendor.expenses.length === 0 ? (
        <EmptyState
          title="No payments yet"
          description="Saved expenses for this vendor will appear here with the date, status, and amount in rupees."
        />
      ) : (
        <section className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
          <table className="w-full text-left text-sm">
            <thead className="text-zinc-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Date</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Amount</th>
                <th className="py-2 px-4 text-center font-medium">Invoice</th>
              </tr>
            </thead>
            <tbody>
              {vendor.expenses.map((expense) => {
                const inrAmount = convertAmountToCurrency(
                  expense,
                  VENDOR_SPEND_CURRENCY,
                  rates ?? {},
                );

                return (
                  <tr
                    key={expense.id}
                    className="border-t border-zinc-200 align-top dark:border-zinc-800"
                  >
                    <td className="py-3 pr-4 text-zinc-800 dark:text-zinc-200">
                      <Link
                        href={`/expenses/${expense.id}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {expense.expenseDate}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-zinc-700 dark:text-zinc-300">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${vendorPaymentStatusDotClass(expense.paymentStatus)}`}
                          aria-hidden="true"
                        />
                        {vendorPaymentStatusLabel(expense.paymentStatus)}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-zinc-800 dark:text-zinc-200">
                      {inrAmount === null
                        ? "Rupee conversion unavailable"
                        : formatInr(inrAmount)}
                    </td>
                    <td className="py-3 px-4 text-center align-middle">
                      {expense.receiptDocumentId ? (
                        <a
                          href={`/api/files/${expense.receiptDocumentId}`}
                          className="inline-flex rounded-full bg-zinc-100 px-4 py-1.5 text-sm font-medium text-zinc-950 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-50 dark:hover:bg-zinc-700"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Receipt
                        </a>
                      ) : (
                        <span className="inline-block text-zinc-800 dark:text-zinc-200">
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
