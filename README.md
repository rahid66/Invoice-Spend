# Expense Invoice Manager

A private, single-user web app that runs only on this Mac at [http://127.0.0.1:3000](http://127.0.0.1:3000). It connects to Gmail with read-only access, finds billing emails, extracts invoices and receipts locally, and stores them in SQLite.

There is no login page. Google OAuth is used only when you click **Connect Gmail**.

## The problem

I want to automatically track all the money I spend on vendors.

Invoices and payment receipts arrive by email. Checking Gmail by hand, copying amounts, and adding them up is slow, and payments are easy to miss. I do not want manual entry to be the main workflow.

This app is built to:

- Connect to Gmail and find invoices, receipts, and payment confirmation emails
- Extract vendor, amount, date, and related details from those emails
- Organize spend by vendor so I can see what I paid
- Keep the data private on this Mac

Gmail access is read-only. The app never sends, deletes, labels, or replies to mail.

## Requirements

- Node.js 22 or newer
- npm

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

The dev and start scripts bind to `127.0.0.1`, so the app is reachable from this Mac only.

## Environment

Copy the template and fill in values when you are ready to connect Gmail:

```bash
cp .env.example .env.local
```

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

Do this once, before connecting Gmail. The first coding steps can run without it.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Configure the OAuth consent screen in **Personal** mode. Personal mode is locked to the Google account that created it and does not need app verification.
3. Enable the **Gmail API** in that same project. Enabling it in a different Cloud project does not help. Connect Gmail can store tokens before this is done, but Settings cannot talk to Gmail until the API is enabled.
4. Create an OAuth client of type **Web application**.
5. Add this authorized redirect URI:

   ```
   http://127.0.0.1:3000/api/gmail/callback
   ```

6. Copy the client ID, client secret, and your Gmail address into `.env.local`.

This OAuth client is for **Connect Gmail**, not for opening the app. The app requests `openid`, `email`, and `https://www.googleapis.com/auth/gmail.readonly`. It never sends, deletes, labels, or replies to mail.

## Database

Create or update the SQLite tables, then seed starter categories:

```bash
npm run db:setup
```

The app also applies migrations on startup. Amounts are stored as integer minor units (paise or cents) plus an ISO currency code such as `INR` or `USD`. That avoids floating-point rounding errors.

## Local data

- Database file: `data/app.db`
- Invoice and receipt files: `data/files/`
- Both paths are created at runtime and ignored by git

## Pages

- `/` Vendors
- `/vendors/[id]` One vendor's payments
- `/review` Review
- `/settings` Settings

The app opens on Vendors. There is no login screen. Old `/vendors` links go to `/`.

## Tests

```bash
npm test
```

These tests cover parser field extraction, duplicate matching, and currency math. They do not call Gmail or Frankfurter.

## Current status

The app opens on Vendors. Paid spend is shown in rupees, with USD converted through Frankfurter. Only currency codes are sent. Settings can export a local backup and delete financial data. Disconnect Gmail remains a separate action. Earlier work remains in place: local Next.js app, SQLite schema, app shell, Gmail connect/disconnect, billing search, local extraction with Review, and expense linking without double counting.
