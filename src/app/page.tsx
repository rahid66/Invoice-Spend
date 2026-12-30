import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { listVendorsWithSpend } from "@/lib/expenses/list";
import { saveReadyAndConfirmedItems } from "@/lib/expenses/save";
import {
  sumAmountsInCurrency,
  VENDOR_SPEND_CURRENCY,
} from "@/lib/money/convert";
import { formatInr } from "@/lib/money/format";
import { getRatesToCurrency } from "@/lib/money/fx";
import { parseVendorDomains } from "@/lib/vendors/normalize";

export const metadata: Metadata = {
  title: "Vendors · Expense Invoice Manager",
};

// Paid spend is stored in minor units. Convert first, then format once
// so the Total Spend card uses the same rupee math as each vendor row.
function vendorSpendLabel(paidSpendCount: number, inrSpend: number | null) {
  if (paidSpendCount === 0) {
    return "None";
  }

  if (inrSpend === null) {
    return "Rupee conversion unavailable";
  }

  return formatInr(inrSpend);
}

export default async function VendorsPage() {
  saveReadyAndConfirmedItems();
  const vendors = listVendorsWithSpend();
  const currencies = vendors.flatMap((vendor) =>
    vendor.paidSpend.map((total) => total.currency),
  );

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

  const vendorRows = vendors.map((vendor) => ({
    ...vendor,
    domains: parseVendorDomains(vendor.domains),
    inrSpend: sumAmountsInCurrency(
      vendor.paidSpend,
      VENDOR_SPEND_CURRENCY,
      rates ?? {},
    ),
  }));

  // Add every vendor's paid amounts, including USD after conversion.
  const allPaidSpend = vendors.flatMap((vendor) => vendor.paidSpend);
  const totalInrSpend = sumAmountsInCurrency(
    allPaidSpend,
    VENDOR_SPEND_CURRENCY,
    rates ?? {},
  );

  return (
    <>
      <PageHeader
        title="Vendors"
        description="Each vendor shows subscription status, transaction count, and total spend in rupees. USD payments are converted, then added into one amount. Click a vendor to see each payment date, status, and amount."
      />
      {conversionError ? (
        <p className="mb-6 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {conversionError} USD amounts stay hidden until they can be converted
          to rupees.
        </p>
      ) : null}

      {vendors.length === 0 ? (
        <EmptyState
          title="No vendors yet"
          description="After the first successful import, each vendor will show subscription status, transaction count, and total spend in rupees. Click a vendor to see each payment."
        />
      ) : (
        <div className="space-y-6">
          <section className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-zinc-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Vendor</th>
                  <th className="py-2 pr-4 font-medium">Type</th>
                  <th className="py-2 pr-4 font-medium">Transactions</th>
                  <th className="py-2 pr-4 font-medium">Total Paid</th>
                </tr>
              </thead>
              <tbody>
                {vendorRows.map((vendor) => (
                  <tr
                    key={vendor.id}
                    className="relative border-t border-zinc-200 align-top hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                  >
                    <td className="py-3 pr-4">
                      <Link
                        href={`/vendors/${vendor.id}`}
                        className="font-medium text-zinc-950 after:absolute after:inset-0 dark:text-zinc-50"
                      >
                        {vendor.name}
                      </Link>
                      <p className="mt-1 text-xs text-zinc-500">
                        {vendor.domains.length > 0
                          ? vendor.domains.join(", ")
                          : "No domain"}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-zinc-600 dark:text-zinc-400">
                      {vendor.isSubscription ? "Subscription" : "One-time"}
                    </td>
                    <td className="py-3 pr-4 text-zinc-800 dark:text-zinc-200">
                      {vendor.expenseCount}
                    </td>
                    <td className="py-3 pr-4 text-zinc-800 dark:text-zinc-200">
                      {vendorSpendLabel(vendor.paidSpend.length, vendor.inrSpend)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <StatCard
            label="Total Spend"
            value={vendorSpendLabel(allPaidSpend.length, totalInrSpend)}
            hint="All vendor paid amounts added together in rupees. Failed payments are not included."
          />
        </div>
      )}
    </>
  );
}
