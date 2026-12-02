# Kskinstudio — Next.js rebuild

A Next.js 16 (App Router) rebuild of **thekskinstudio.com**, the Shopify storefront.
Same information architecture, same design system, same section order — rendered
from a locally scraped snapshot of the store's own catalog.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # 677 prerendered pages
```

## What's here

| Route | Notes |
| --- | --- |
| `/` | All 17 homepage sections, in the live theme's order |
| `/collections` | Index of every non-empty collection |
| `/collections/[handle]` | 163 collections (incl. virtual `all`), with sort + filters |
| `/products/[handle]` | 495 products — gallery, variants, related, JSON-LD |
| `/brands` | A–Z brand index with letter jump-nav |
| `/search` | Server-rendered results; drawer search is client-side |
| `/cart`, `/checkout` | Local cart; checkout is a stub (see below) |
| `/pages/contact` | Contact form + FAQ |
| `/policies/[slug]` | 5 policy pages |
| `/sitemap.xml`, `/robots.txt` | Generated from the catalog |

Plus: sticky header with hover mega menu, mobile drawer nav, cart drawer with a
free-shipping progress bar, search drawer with live suggestions, quick view,
newsletter popup, and scroll-reveal animations.

## Data

The catalog is a **snapshot**, not a live connection. Two scripts own it:

```bash
npm run scrape   # re-pull the catalog, then rebuild the client index
npm run index    # rebuild only the client index from catalog.json
```

- `scripts/scrape.mjs` pulls `/products.json`, `/collections.json` and each
  collection's membership from the storefront's public JSON endpoints into
  `src/data/catalog.json` (~1.7 MB). Point it elsewhere with `SHOP_ORIGIN=…`.
- `scripts/build-lite-index.mjs` derives `src/data/catalog-lite.json` (~207 KB).

**Why two files.** `catalog.json` is server-only — importing it from a client
component would ship 1.7 MB to the browser. Anything running in the browser
(cart drawer, search drawer) reads the lite index via `src/lib/catalog-lite.ts`;
server components use the full catalog via `src/lib/catalog.ts`. Keep that split.

Images are served from the store's own Shopify CDN, allow-listed in
`next.config.ts` and sized through `cdnImage()`. Nothing is copied into `public/`.

## Orders, admin panel and customer portal

Customers no longer check out on the site. They send an enquiry to WhatsApp, and the
owner confirms price and availability in the chat. The site records everything:

1. **Enquire.** "Enquire on WhatsApp" (or the enquiry list) asks for name + email, saves the
   enquiry as `KS-1001`, `KS-1002`…, and opens WhatsApp with the items, estimate, ref and a tracking link.
2. **Admin** (`/admin`): inbox of enquiries; edit items, final prices, quantities, availability,
   delivery fee/discount, your costs and notes; **Confirm / Reject** / Ordered abroad / Arrived /
   Delivered / Cancelled; record advance/balance/refund payments; full edit history.
3. **Finance** (`/admin/finance`): revenue, cost, profit, cash received, amount still to collect,
   per month, with CSV export. Only confirmed-and-later orders count as sales.
4. **Customer portal** (`/account`, `/orders/KS-1001`): status progress, the owner's final price and
   message, availability per item, payments and balance due. Costs and profit are never shown.

**Sign-in is email + password, no SMS, no emails sent to customers.** Signing in with
`ADMIN_EMAIL` + `ADMIN_PASSWORD` opens `/admin`; everyone else creates an account with their own
password and lands on `/account`, where they only see their own orders and can update their
password. **Forgot password** emails a one-time reset link (30 min) through SMTP — a Gmail address
with an App Password is enough. Customers who only enquired set their first password the same way,
which proves the email is theirs.
Each new enquiry also emails the owner through Web3Forms (optional).

```bash
cp .env.example .env.local     # then edit
npm run dev
```

Sign in at `/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env.local` to open the admin.

| Variable | Purpose |
| --- | --- |
| `ADMIN_EMAIL` | The one admin login (required) |
| `ADMIN_PASSWORD` | Its password (required) |
| `NEXT_PUBLIC_SITE_URL` | Public URL for the tracking link in WhatsApp messages |
| `WHATSAPP_NUMBER` | Default WhatsApp number; Admin → Settings overrides it |
| `SMTP_USER`, `SMTP_PASS` | Reset emails: a Gmail address + Google App Password (`SMTP_HOST`/`SMTP_PORT` for others) |
| `NEXT_PUBLIC_WEB3FORMS_KEY` | Optional: email the owner on each new enquiry (web3forms.com access key) |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Database on Vercel — set automatically, see below |

Data lives in SQLite: `data/kskin.db` locally. The schema is created automatically on first use.

**On Vercel** there is no lasting disk, so a file database would be wiped. Add one in two clicks:
Vercel project → **Storage** → **Create Database** → **Turso** → connect to this project. Vercel
adds `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` itself; redeploy and it works (same SQL, no code
change).

## Going live

Two things are deliberately stubbed, because a static snapshot can't do them:

1. **Checkout** — removed by design; `/checkout` redirects to the enquiry list.
2. **Forms** — the newsletter and contact forms resolve optimistically in local
   state; point them at your ESP and inbox.

For a genuinely live catalog, swap `src/lib/catalog.ts` for Storefront API calls.
Every page reads the catalog through that one module, so the page components
should not need to change.

## Content

Product copy, imagery and store text belong to the merchant and are reused here
with the store owner's authorization. Policy page copy in `src/data/policies.ts`
is placeholder text — replace it with the merchant's reviewed wording before
launch.

## Layout parity

Measured against the live site at 1440px: logo 165×165, nav origin x≈240,
DM Sans throughout, accent `#d63a2f`, 1700px page width, 2.4rem pill buttons,
2rem card radius. Tokens live in `src/app/globals.css`.
