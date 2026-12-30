type GmailSettingsCardProps = {
  status:
    | { state: "not_configured" }
    | { state: "disconnected" }
    | { state: "connected"; email: string }
    | { state: "needs_reconnect"; email: string | null }
    | { state: "api_disabled"; email: string };
  errorMessage: string | null;
  justConnected: boolean;
  gmailApiEnableUrl: string;
};

const primaryButtonClass =
  "inline-flex items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white";

const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900";

export function GmailSettingsCard({
  status,
  errorMessage,
  justConnected,
  gmailApiEnableUrl,
}: GmailSettingsCardProps) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
      <h2 className="text-lg font-medium text-zinc-950 dark:text-zinc-50">
        Gmail
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        Connect Gmail with read-only access so this app can find invoices and
        receipts. Tokens stay encrypted on this Mac. The app never sends,
        deletes, labels, or replies to mail.
      </p>

      {justConnected ? (
        <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          Gmail is connected.
        </p>
      ) : null}

      {errorMessage ? (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {errorMessage}
        </p>
      ) : null}

      <div className="mt-6">
        {status.state === "not_configured" ? (
          <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
            `ALLOWED_GOOGLE_EMAIL`, and `TOKEN_ENCRYPTION_KEY` to `.env.local`,
            then restart the app.
          </p>
        ) : null}

        {status.state === "disconnected" ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href="/api/gmail/connect" className={primaryButtonClass}>
              Connect Gmail
            </a>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Google will ask for read-only mail access.
            </p>
          </div>
        ) : null}

        {status.state === "connected" ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              Connected as{" "}
              <span className="font-medium text-zinc-950 dark:text-zinc-50">
                {status.email}
              </span>
            </p>
            <form action="/api/gmail/disconnect" method="post">
              <button type="submit" className={secondaryButtonClass}>
                Disconnect Gmail
              </button>
            </form>
          </div>
        ) : null}

        {status.state === "needs_reconnect" ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href="/api/gmail/connect" className={primaryButtonClass}>
              Reconnect Gmail
            </a>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {status.email
                ? `Access for ${status.email} expired or was revoked.`
                : "Stored Gmail tokens could not be used. Reconnect to continue."}
            </p>
          </div>
        ) : null}

        {status.state === "api_disabled" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm leading-6 text-zinc-700 dark:text-zinc-300">
              Connected as{" "}
              <span className="font-medium text-zinc-950 dark:text-zinc-50">
                {status.email}
              </span>
              . Google accepted the login, but the Gmail API is not enabled for
              this Cloud project yet.
            </p>
            <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Enable the Gmail API in the Google Cloud project that owns this
              app&apos;s OAuth client, then reload this page.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                href={gmailApiEnableUrl}
                className={primaryButtonClass}
                target="_blank"
                rel="noreferrer"
              >
                Enable Gmail API
              </a>
              <form action="/api/gmail/disconnect" method="post">
                <button type="submit" className={secondaryButtonClass}>
                  Disconnect Gmail
                </button>
              </form>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
