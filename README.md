# MDS Pharmaceutical — Collection Reports

Cash collector-wise collection reporting for M.D.S Pharmaceutical (Pvt) Ltd, replacing the Google Sheets monthly collection report.

Built with Next.js 16 (App Router), React 19, Tailwind CSS v4 and Neon serverless Postgres — the same stack and design as the MDS Cheque Management system.

## Setup

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` (Neon connection string) and `SESSION_SECRET` (32+ characters).
3. Create the database schema: `node --env-file=.env.local scripts/migrate.mjs`
4. Create the first administrator: `node --env-file=.env.local scripts/create-user.mjs admin --admin`
5. Run: `npm run dev`

## Features

| Area | What it does |
| --- | --- |
| Dashboard | Total monthly, cash and cheque collection; monthly graph for all or one cash collector; collector ranking; month-wise summary with month-on-month change |
| Collections | Header (collection date, reference number, cash collector) with an invoice grid in the required column order, customer autocomplete, Excel-like fill handle, automatic credit days (over 80 days bold and highlighted) |
| Customers / Cash Collectors | Add and edit; per-collector daily, monthly and date-range reports |
| Reports | Collector-wise monthly, customer-wise, date-range, monthly master, cash and cheque, individual collector — preview, Excel, PDF and print |
| Users | Administrators and standard users; a standard user can be limited to one cash collector |

### Fill handle

Select a cell and drag the small square at its corner down (or up) to copy the value. Hold Ctrl while dragging to continue a number series (INV-001, INV-002…). Double-click the square to fill to the last row, or press Ctrl+D to copy from the row above.
