# Invoice Spend

Track vendor spend from Gmail invoices. A private local app. Data stays on my Mac.

![Invoice Spend preview](docs/invoice-spend-preview.png)

Invoice Spend is a single-user web app that finds invoices, receipts, and payment emails in Gmail, extracts the billing details locally, and shows what I paid each vendor.

There is no hosted demo and no app login. The app runs only at [http://127.0.0.1:3000](http://127.0.0.1:3000).

## The problem

Invoices and payment receipts arrive by email. Checking Gmail by hand, copying amounts, and adding them up is slow, and payments are easy to miss. I built Invoice Spend to track that spend without the manual work.

Invoice Spend is built to:

- Find invoice emails without reading the rest of the inbox
- Extract vendor, amount, date, and related details
- Organize paid spend by vendor
- Keep financial data private on my Mac

## Features

- **Read-only Gmail connect.** Google OAuth is used only when you click **Connect Gmail**. The app requests `openid`, `email`, and `gmail.readonly`. It never sends, deletes, labels, or replies to mail.
- **Billing search.** Gmail returns only messages that look like invoices, receipts, or payment confirmations. Unrelated mail is never fetched or stored.
- **Local extraction.** Email HTML, PDF text, and scanned PDFs are parsed on my Mac. OCR runs locally with Tesseract when a PDF has no useful text layer.
- **Review queue.** High-confidence extracts save automatically. Uncertain items wait in Review so I can confirm, edit, or reject them.
- **Vendor spend.** The home page lists each vendor, subscription or one-time type, transaction count, and total paid spend in rupees. USD payments are converted, then added into one amount.
- **Duplicate protection.** The same payment is not counted twice when an invoice and a receipt both arrive.
- **Local backup and delete.** Settings can export a local backup and delete financial data. Disconnect Gmail is a separate action.

## Privacy

- The dev and start scripts bind to `127.0.0.1`, so the app is reachable from my Mac only.
- Invoices, receipts, and the SQLite database stay in the local `data/` folder. Git ignores that folder.
- Gmail tokens are encrypted at rest with AES-256-GCM. A stolen database file is not enough to read those tokens without `TOKEN_ENCRYPTION_KEY`.
- Only the Gmail address in `ALLOWED_GOOGLE_EMAIL` can connect.
- Currency conversion sends only currency codes to Frankfurter. Invoice text, amounts, and vendor names never leave this Mac.

## How it works

1. Connect Gmail from Settings.
2. Run the first sync. That import looks back 12 months.
3. The app classifies each candidate, extracts fields, and scores confidence.
4. Clear items become expenses. Unclear items go to Review.
5. Open Vendors to see paid spend by vendor. Click a vendor to see each payment.

After the first sync, later syncs can run every 30 minutes while the local app is open.

## Tech stack

| Layer | Choice |
| --- | --- |
| App | Next.js, React, TypeScript |
| UI | Tailwind CSS |
| Database | SQLite with Drizzle ORM |
| Email | Gmail API, Google OAuth, Mailparser |
| Documents | unpdf, Tesseract.js |
| Money | Integer minor units, Frankfurter rates |
| Tests | Vitest |

Amounts are stored as integer minor units (paise or cents) plus an ISO currency code such as `INR` or `USD`. That avoids floating-point rounding errors.

## Requirements

- Node.js 22 or newer
- npm
- A Google Cloud project, when you are ready to connect Gmail

## Run locally

```bash
npm install
cp .env.example .env.local
npm run db:setup
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

The first screens can run before Gmail is connected. Fill in `.env.local` before you click **Connect Gmail**.

## Environment

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `ALLOWED_GOOGLE_EMAIL` | The only Gmail address allowed to connect |
| `TOKEN_ENCRYPTION_KEY` | Key used to encrypt stored Gmail tokens |

Generate an encryption key:

```bash
openssl rand -hex 32
```

Never commit `.env.local`.

## Google Cloud setup

Do this once, before connecting Gmail.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Configure the OAuth consent screen in **Personal** mode. Personal mode is locked to the Google account that created it and does not need app verification.
3. Enable the **Gmail API** in that same project.
4. Create an OAuth client of type **Web application**.
5. Add this authorized redirect URI:

   ```
   http://127.0.0.1:3000/api/gmail/callback
   ```

6. Copy the client ID, client secret, and your Gmail address into `.env.local`.

This OAuth client is for **Connect Gmail**, not for opening the app.

## Pages

| Path | Purpose |
| --- | --- |
| `/` | Vendors and total paid spend |
| `/vendors/[id]` | One vendor's payments |
| `/review` | Confirm, edit, or reject uncertain extracts |
| `/settings` | Connect Gmail, sync, backup, and delete local data |

## Local data

- Database file: `data/app.db`
- Invoice and receipt files: `data/files/`
- Backups: `data/backups/`

These paths are created at runtime and ignored by git.

## Tests

```bash
npm test
```

These tests cover parser field extraction, duplicate matching, and currency math. They do not call Gmail or Frankfurter.

## Current limits

- One user, one Mac, no hosted version
- First import covers the last 12 months
- Vendor totals are shown in rupees
- Extraction is local and rule-based, so some emails still need Review
