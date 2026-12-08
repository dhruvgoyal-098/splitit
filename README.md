# Split-It

A full-stack expense-splitting web application built with **React**, **Chart.js**, **Node.js / Express**, **CSS**, and **PostgreSQL**.

## Features

- **Complete Authentication & Profile**: Register, login, JWT sessions, password change, currency preference, and avatar customization.
- **Group Payment QR Sharing**: Any user can upload their UPI / Venmo / PayPal QR code image + payment handle. Every member in a group can view each other's QR codes in the **Members & Payment QRs** tab or directly inside **Settle Up** to scan and pay.
- **5 Expense Split Types + Multi-Payer**:
  - **Equal Split** (exact penny-safe distribution)
  - **Exact Amounts**
  - **Percentage Split** (must sum to 100%)
  - **Shares / Ratio Split** (supports fractional weights like `1.5`)
  - **Itemized Receipt Split** (assign line items to specific members + proportional tax & tip)
  - **Single or Multi-Payer** support, categories, notes, receipt attachment, recurring expenses, and expense comments.
- **Greedy Debt Minimization Algorithm**:
  - Collapses circular and chained group debts into the minimum number of transfers by iteratively matching the largest debtor with the largest creditor.
  - Compares **Direct Pairwise Debts** vs **Greedy Optimal Transfers** with transaction savings % and a step-by-step trace.
- **Chart.js Visualizations**:
  - Spending by Category (Doughnut)
  - Member Paid vs. Fair Share (Grouped Bar)
  - Net Member Balances (Horizontal Bar)
  - Greedy Transaction Reduction Comparison (Bar)
  - Daily Spending Trend (Area Line)
- **CSV Export, Search & Filters, Light/Dark Theme, Mobile-Responsive UI**.

## Quick Start (Local)

```bash
npm install
npm run build
npm start
```

Open `http://localhost:5000`.
If `DATABASE_URL` is not set, Split-It automatically runs an embedded PostgreSQL instance (`PGlite`) in `./data/pglite` and seeds 4 demo accounts (`alex@splitit.app` / `demo1234`, etc.) with sample groups and QR codes.

### Development Mode (Hot Reload)

Terminal 1 (Backend on port 5000):
```bash
npm run dev
```
Terminal 2 (React Vite dev server on port 5173):
```bash
npm --prefix client run dev
```

## Deploying 100% Free (Neon PostgreSQL + Render)

1. Push this repository to GitHub.
2. Create a free PostgreSQL database at [neon.tech](https://neon.tech) (never expires) and copy its `DATABASE_URL` connection string.
3. On [render.com](https://render.com), click **New + → Blueprint** (uses `render.yaml`) or **New + → Web Service** (Free plan):
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Environment Variables**:
     - `NODE_ENV=production`
     - `DATABASE_URL=<your-neon-connection-string>`
     - `PG_SSL=true`
     - `JWT_SECRET=<strong-random-string>`
     - `SEED_DEMO=true` (optional; set `false` for an empty database)
4. On startup, `server/db/schema.sql` runs automatically to initialize all tables in PostgreSQL.

## Running Tests

```bash
npm test
```
