# CitrusLabs — Members-Only AI Oil-Painting Wallpaper Store

A self-hosted, production-ready wallpaper store for curated AI-generated oil-painting wallpapers with one-time membership tiers (**Starter** and **Pro**), passwordless magic-link authentication, private expiring downloads, and S3-compatible storage (local disk for dev, OCI Object Storage for prod).

## Stack

- **Framework:** Next.js (App Router, TypeScript, Tailwind CSS)
- **Database:** PostgreSQL 16 + Prisma ORM
- **Storage:** S3-compatible interface (`local` disk driver in dev, OCI Object Storage S3-compatible driver in prod)
- **Image Processing:** Sharp
- **Reverse Proxy:** Caddy 2 (automatic HTTPS in production)
- **Containers:** Docker Compose (`db`, `app`, `caddy`)

---

## Local Development Setup

### 1. Configure Environment Variables

```bash
cp .env.example .env
```

Generate secrets for `AUTH_SECRET` and `STORAGE_SIGNING_SECRET`:

```bash
openssl rand -hex 32
openssl rand -hex 32
```

Update those values (and `POSTGRES_PASSWORD` / `DATABASE_URL`) inside `.env`.

### 2. Install Dependencies

```bash
npm install
```

### 3. Start PostgreSQL with Docker Compose

Start just the database container for local development:

```bash
docker compose up -d db
```

### 4. Generate Prisma Client, Run Migrations, and Seed Data

```bash
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
```

*(During active schema development, you can also run `npm run db:migrate`.)*

### 5. Run the App

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and check `/api/health`.

---

## Full Docker Compose Stack (Local or Production)

Build and start `db`, `app`, and `caddy`:

```bash
docker compose up --build -d
```

Apply database migrations and seed data inside the running container:

```bash
docker compose exec app npx prisma migrate deploy
docker compose exec app npx tsx prisma/seed.ts
```

For local HTTP testing, leave `SITE_ADDRESS=:80` in `.env` and open [http://localhost](http://localhost).  
For production on OCI with automatic Let's Encrypt HTTPS, set `SITE_ADDRESS=yourdomain.com` and `APP_URL=https://yourdomain.com`.

---

## Running Unit Tests

```bash
npm test
```

Current test coverage:
- `tests/storage-signed-url.test.ts`: key traversal protection, TTL clamping (60–600s), HMAC signed-URL token expiry & tamper rejection, and local private/public bucket separation.

---

## Upload Pipeline CLI (Admin)

Process a folder of source images + metadata CSV (`filename,title,category,tags,tier_required,description,orientation`) using `sharp` to generate all 5 device variants (`3840x2160`, `3440x1440`, `2160x3840`, `2732x2048`, `1290x2796`), watermarked WebP previews/thumbnails, and dominant colour classification:

```bash
# Dry-run without writing to storage or PostgreSQL
npm run upload:wallpapers -- --dir seed-assets/source --csv seed-assets/metadata.csv --dry-run

# Full idempotent upload (re-running skips unchanged images via SHA-256 checksum)
npm run upload:wallpapers -- --dir seed-assets/source --csv seed-assets/metadata.csv

# Force regeneration even if source checksum matches
npm run upload:wallpapers -- --dir seed-assets/source --csv seed-assets/metadata.csv --force
```

---

## Multi-Provider Payment Setup

CitrusLabs uses a `PaymentProvider` registry supporting:
- **Dodo Payments (`dodo`)** — Merchant of Record for international purchases (`USD`: Cards, Apple Pay, Google Pay, PayPal).
- **YouPI-PG (`youpi`)** — Self-hosted UPI gateway for Indian purchases (`INR`).
- **Razorpay (`razorpay`)** — Disabled adapter behind `PAYMENT_RAZORPAY_ENABLED=false` (returns `404` on `/api/webhooks/razorpay` unless explicitly enabled).

### Environment Variables

```env
REFUND_POLICY=revoke                # "revoke" or "flag"

# Dodo Payments
DODO_MODE=test                      # "test" or "live"
DODO_API_KEY=...
DODO_WEBHOOK_SECRET=whsec_...
DODO_STARTER_PRODUCT_ID=pdt_...
DODO_PRO_PRODUCT_ID=pdt_...

# YouPI-PG
YOUPI_API_URL=https://pay.yourdomain.in
YOUPI_MERCHANT_ID=...
YOUPI_API_KEY=...
YOUPI_WEBHOOK_SECRET=...
YOUPI_ALLOW_OBSERVED_SUCCESS=false  # Keep false in prod; requires bank CSV RECONCILED webhook

# Razorpay (disabled by default)
PAYMENT_RAZORPAY_ENABLED=false
```

---

## Payment Test Checklist

1. **Dodo Test-Mode End-to-End Purchase:**
   - Set `DODO_MODE=test`, test API key, `DODO_WEBHOOK_SECRET`, and test product IDs.
   - Open `/checkout?tier=PRO&method=dodo`, accept the digital delivery checkbox, submit, and complete payment on `test.checkout.dodopayments.com`.
   - Confirm `/checkout/success?orderId=...` stays on `"Payment still processing"` until Dodo delivers a signed `payment.succeeded` webhook to `POST /api/webhooks/dodo`, then switches to `"Payment confirmed"` and sends one confirmation email.
2. **YouPI-PG Sandbox / Test Purchase:**
   - Configure `YOUPI_*` env vars with `YOUPI_ALLOW_OBSERVED_SUCCESS=false`.
   - Start an INR checkout on `/checkout?tier=STARTER&method=youpi`.
   - Send an `OBSERVED_SUCCESS` webhook to `/api/webhooks/youpi` → verify `webhook_events` records status `ignored` and order stays `pending`.
   - Reconcile bank statement in YouPI-PG (emitting `RECONCILED` with `settlementState: "RECONCILED"`) → verify order flips to `paid` and entitlement is granted.
3. **Failed Payment:**
   - Trigger `payment.failed` (Dodo) or `FAILED` / `EXPIRED` (YouPI-PG) → verify order moves to `failed` and no entitlement is created.
4. **Abandoned Checkout:**
   - Submit `/checkout` and close the provider window without paying → verify order remains `pending` and `/checkout/success` never grants access.
5. **Duplicate Webhook Replay:**
   - Re-deliver the exact same `webhook-id` (Dodo) or `X-Gateway-Delivery-Id` (YouPI-PG) → verify HTTP `200` with `duplicate: true` and no duplicate entitlement or email.
6. **Refund / Dispute:**
   - Trigger `refund.succeeded` or `dispute.opened` → verify order status changes to `refunded` / `disputed` and entitlement is revoked (`REFUND_POLICY=revoke`) or flagged (`REFUND_POLICY=flag`).

---

## Payment Go-Live Checklist

- [ ] Switch `DODO_MODE=live` and replace test API keys, product IDs, and `whsec_` webhook secret.
- [ ] Verify `tier_prices` table amounts match live Dodo product prices (USD) and YouPI-PG INR prices.
- [ ] Confirm `YOUPI_ALLOW_OBSERVED_SUCCESS=false` in production (bank statement reconciliation required before unlocking) and review YouPI-PG legal/compliance caveats.
- [ ] Configure `RESEND_API_KEY` or `SMTP_*` (port 587/465, never port 25) and verify `EMAIL_FROM` SPF/DKIM records.
- [ ] Review template copy on `/terms`, `/privacy`, `/refund-policy`, `/licence`, `/contact`, and checkout EU withdrawal waiver with legal counsel.
- [ ] Keep `PAYMENT_RAZORPAY_ENABLED=false` unless actively switching to Razorpay.
- [ ] Set a strong 32+ char `ADMIN_ACCESS_TOKEN` (used by `/admin/payments` until full Admin Subdomain + TOTP Auth is enabled).

---

## Project Roadmap

- [x] **Phase 1:** Project scaffold, Docker Compose, Caddy, PostgreSQL/Prisma schema + migrations + seed data, S3-compatible & local storage driver abstraction.
- [x] **Phase 2:** Upload pipeline CLI (`sharp` resizing, watermarking, colour extraction), sample AI oil-painting assets, reference-styled landing page, and public gallery with filters.
- [x] **Payment Layer Phases 1–5:** Dodo Payments (USD), YouPI-PG (INR), Razorpay disabled stub, idempotent `grantEntitlement`, webhook audit/replay, `/checkout` + `/checkout/success` polling, confirmation emails, and legal pages.
- [x] **Core Member Store:** Passwordless magic-link auth (`/login`), DB sessions, server-enforced Vault (`/vault`) with device/colour/tag filters, expiring signed downloads, email-me-this (<10 MB attachment), favourites, account history (`/account`), and SEO (`sitemap.xml`, `robots.txt`, category landing pages).
- [ ] **Phase 3:** Passwordless magic-link auth, database sessions, entitlement enforcement, Pro Vault, signed downloads, and email-me-this flow.
- [ ] **Phase 4:** Razorpay integration (Orders API + Checkout + idempotent webhooks) behind a `PaymentProvider` interface, account page.
- [ ] **Phase 5:** Legal/policy pages for payment gateway approval, landing page polish, SEO, rate limiting, and logging.
- [ ] **Phase 6:** OCI Ubuntu VM deployment guide, firewall/security lists, backups, and production checklist.
