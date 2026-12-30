"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ReviewItemFormProps = {
  id: string;
  vendor: string | null;
  expenseDate: string | null;
  invoiceNumber: string | null;
  amountMinor: number | null;
  currency: string | null;
  taxAmountMinor: number | null;
  paymentStatus: "paid" | "unpaid" | "unknown";
  billingType: "subscription" | "one_time";
  description: string | null;
  status: string;
};

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50";
const primaryButtonClass =
  "inline-flex items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white";
const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900";

function majorFromMinor(amountMinor: number | null) {
  if (amountMinor === null) {
    return "";
  }

  return (amountMinor / 100).toFixed(2);
}

export function ReviewItemForm(props: ReviewItemFormProps) {
  const router = useRouter();
  const [vendor, setVendor] = useState(props.vendor ?? "");
  const [expenseDate, setExpenseDate] = useState(props.expenseDate ?? "");
  const [invoiceNumber, setInvoiceNumber] = useState(props.invoiceNumber ?? "");
  const [amount, setAmount] = useState(majorFromMinor(props.amountMinor));
  const [currency, setCurrency] = useState(props.currency ?? "");
  const [taxAmount, setTaxAmount] = useState(majorFromMinor(props.taxAmountMinor));
  const [paymentStatus, setPaymentStatus] = useState(props.paymentStatus);
  const [billingType, setBillingType] = useState(props.billingType);
  const [description, setDescription] = useState(props.description ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function payload() {
    return {
      vendor,
      expenseDate,
      invoiceNumber,
      amount,
      currency,
      taxAmount,
      paymentStatus,
      billingType,
      description,
    };
  }

  async function send(url: string, method: string) {
    setBusy(true);
    setMessage(null);
    setErrorMessage(null);

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload()),
      });
      const data = (await response.json()) as { ok?: boolean; message?: string };

      if (!response.ok || !data.ok) {
        setErrorMessage(data.message ?? "The review action failed.");
        return false;
      }

      return true;
    } catch {
      setErrorMessage("The app could not reach the local review API.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const locked = props.status === "rejected";

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm text-zinc-600 dark:text-zinc-400">
          Vendor
          <input
            className={fieldClass}
            value={vendor}
            onChange={(event) => setVendor(event.target.value)}
            disabled={locked || busy}
          />
        </label>
        <label className="text-sm text-zinc-600 dark:text-zinc-400">
          Date
          <input
            className={fieldClass}
            type="date"
            value={expenseDate}
            onChange={(event) => setExpenseDate(event.target.value)}
            disabled={locked || busy}
          />
        </label>
        <label className="text-sm text-zinc-600 dark:text-zinc-400">
          Invoice or receipt number
          <input
            className={fieldClass}
            value={invoiceNumber}
            onChange={(event) => setInvoiceNumber(event.target.value)}
            disabled={locked || busy}
          />
        </label>
        <label className="text-sm text-zinc-600 dark:text-zinc-400">
          Amount
          <input
            className={fieldClass}
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            disabled={locked || busy}
          />
        </label>
        <label className="text-sm text-zinc-600 dark:text-zinc-400">
          Currency
          <input
            className={fieldClass}
            value={currency}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
            maxLength={3}
            disabled={locked || busy}
          />
        </label>
        <label className="text-sm text-zinc-600 dark:text-zinc-400">
          Tax
          <input
            className={fieldClass}
            inputMode="decimal"
            value={taxAmount}
            onChange={(event) => setTaxAmount(event.target.value)}
            disabled={locked || busy}
          />
        </label>
        <label className="text-sm text-zinc-600 dark:text-zinc-400">
          Payment status
          <select
            className={fieldClass}
            value={paymentStatus}
            onChange={(event) =>
              setPaymentStatus(event.target.value as typeof paymentStatus)
            }
            disabled={locked || busy}
          >
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>
        <label className="text-sm text-zinc-600 dark:text-zinc-400">
          Billing type
          <select
            className={fieldClass}
            value={billingType}
            onChange={(event) =>
              setBillingType(event.target.value as typeof billingType)
            }
            disabled={locked || busy}
          >
            <option value="one_time">One-time</option>
            <option value="subscription">Subscription</option>
          </select>
        </label>
      </div>

      <label className="block text-sm text-zinc-600 dark:text-zinc-400">
        Description
        <input
          className={fieldClass}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          disabled={locked || busy}
        />
      </label>

      {message ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          {message}
        </p>
      ) : null}
      {errorMessage ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {errorMessage}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={locked || busy}
          onClick={() => {
            void send(`/api/review/${props.id}`, "PATCH").then((ok) => {
              if (ok) {
                setMessage("Changes saved.");
                router.refresh();
              }
            });
          }}
        >
          Save edits
        </button>
        <button
          type="button"
          className={primaryButtonClass}
          disabled={locked || busy}
          onClick={() => {
            void send(`/api/review/${props.id}/confirm`, "POST").then((ok) => {
              if (ok) {
                setMessage("Saved as an expense.");
                router.push("/");
                router.refresh();
              }
            });
          }}
        >
          Confirm
        </button>
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={locked || busy}
          onClick={() => {
            void fetch(`/api/review/${props.id}/reject`, { method: "POST" })
              .then(async (response) => {
                const data = (await response.json()) as {
                  ok?: boolean;
                  message?: string;
                };
                if (!response.ok || !data.ok) {
                  setErrorMessage(data.message ?? "Reject failed.");
                  return;
                }
                router.push("/review");
                router.refresh();
              })
              .catch(() => {
                setErrorMessage("The app could not reach the local review API.");
              });
          }}
        >
          Reject and block sender
        </button>
      </div>
    </form>
  );
}
