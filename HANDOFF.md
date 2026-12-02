# Kskinstudio — handoff for the next session

Read this first, then `README.md` and `AGENTS.md`.

## What this is
A Next.js rebuild of thekskinstudio.com, a Korean skincare store in Pakistan that was on Shopify. The developer is building it for the store owner (the client).

The client's rules:
- **No online checkout.** Many products are bought from abroad only after a customer asks. Stock and prices can change, so clicking a product opens **WhatsApp** with the owner, and the order is confirmed there.
- **The website tracks the finance.** It records enquiries, confirmed orders, costs, payments and profit.
- **Login is by email only.** SMS costs money, so there is no phone login.
- The client also wants products added by scanning a QR code. This is **not built**. The sample QR decoded to an anti-counterfeit per-unit URL, not product data.

## Stack
- Next.js 16.3.7 (App Router, Turbopack). It has breaking changes, so read `node_modules/next/dist/docs/` before using any Next API.
- React 19, TypeScript, Tailwind v4. CSS variables use `bg-(--x)`, not `bg-[--x]`.
- Database: libSQL via `@libsql/client`. Locally it uses the file `data/kskin.db`. In production it uses Turso when `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set (`src/lib/server/db.ts`). The schema is created automatically on first use.
- Login is email + password (scrypt in Node). Forgot password → emailed one-time link via SMTP/nodemailer (`SMTP_USER`/`SMTP_PASS`, Gmail App Password); `/account` has Update password. `ADMIN_EMAIL` + `ADMIN_PASSWORD` (env) opens `/admin`; everyone else is a customer.
- Web3Forms (optional, `NEXT_PUBLIC_WEB3FORMS_KEY`) emails the owner on each new enquiry, sent from the browser because the free plan blocks server-side calls. It cannot email customers.
- On Vercel the database comes from Storage → Create Database → Turso, which sets the two env vars automatically.

## Features built
**Storefront** (a copy of the Shopify site, redesigned)
- About 495 products, 160+ collections, brands, search, policies, sitemap and robots.
- The catalogue is scraped into `src/data/catalog.json` (server only) and `catalog-lite.json` (safe to use in client code).
- Images stay on Shopify's CDN and are resized with a custom loader (`src/lib/image-loader.ts`).

**Enquiry flow** (replaces cart and checkout)
- Each product has **Enquire on WhatsApp** and **Add to enquiry list** buttons.
- The customer enters name and email, and the site saves an enquiry `KS-1001…`. It then opens wa.me with a pre-filled message that includes the reference and a tracking link.
- Prices are taken from the server catalogue, so the customer can't tamper with them. The site never reads the WhatsApp chats.
- `/checkout` redirects to `/cart`.

**Customer portal**
- `/login` sends a magic link that works once and expires in 20 minutes.
- `/account` lists the customer's orders, and `/orders/[ref]` shows one order. Customers can only see their own orders; anything else returns 404.

**Admin panel** (`/admin`, only for emails listed in `ADMIN_EMAILS`)
- Overview of counts and this month's money.
- Orders list with filters and search.
- Order editor: status (enquiry → confirmed → ordered_abroad → arrived → delivered, or rejected / cancelled), lines, prices and availability, unit cost, delivery fee, discount, shipping, customs and other costs, payments and refunds, notes, and a history log.
- Finance page by month (revenue, cost, profit, received, still owed) with CSV export.
- Settings page.
- Security: rate limiting, a honeypot field, sessions stored in the database, and hashed tokens.

**Tools**
- `npm run db:check` tests the database connection without ever printing the token.
- `npm run scrape` refreshes the catalogue. It is currently broken; see open issues.

## Recent fixes (uncommitted)
- The logo, home banners and category tiles used `thekskinstudio.com/cdn/...`. That URL now returns 404 because the domain points at Vercel. They now use `cdn.shopify.com/s/files/1/0955/4526/2382/files/...` (`homepage.ts`, `navigation.ts`, `Logo.tsx`).
- The newsletter popup is hidden on `/login`, `/auth`, `/account` and `/orders`.

## Current state
- Git remote: `github.com/SyedAfzalHussain/kskinstudio`. The last commit is the UI update.
- **All the admin, enquiry and auth work and the fixes above are uncommitted.**
- The live site is on Vercel and runs an older build, which still has the broken images.
- `.env.local` has the dev admin `admin@kskinstudio.local` and a WhatsApp number. Turso is **not** configured yet.
- The local database has 3 test orders.
- Last verified: build, typecheck and lint pass, and all routes return the expected codes.

## Open issues / next steps
1. Commit and push. Before deploying, add these in Vercel: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ADMIN_EMAILS`, `NEXT_PUBLIC_SITE_URL`, `WHATSAPP_NUMBER`, `RESEND_API_KEY`, `EMAIL_FROM`. Resend needs a verified domain.
2. Without Turso, login and enquiries fail on Vercel, because its file system is read-only.
3. Product images depend on Shopify. Download them into the project before the Shopify store is closed.
4. `npm run scrape` reads from the domain that moved. Set `SHOP_ORIGIN` to the store's `*.myshopify.com` address.
5. The newsletter forms are fake: they show "thanks" but send and save nothing. Wire them up or remove them.
6. One product title is a sentence (Tirtir Waterism lip gloss). Fix it at the source.
7. QR-scan product entry is not built. Product data would need to be entered manually or come from a supplier source.

## How to run
```bash
cd /Users/truid/Desktop/kskinstudio && npm run dev
```
Then open `/login`, enter `admin@kskinstudio.local`, click the link shown on screen, and go to `/admin`.

## Notes on how the user works
- They prefer short, plain answers and options before code when they are deciding.
- They want minimal changes.
