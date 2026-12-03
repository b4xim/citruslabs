# CitrusLabs

CitrusLabs is a curated oil-painting wallpaper storefront and member vault built with Next.js App Router, TypeScript, Tailwind CSS, PostgreSQL, Prisma, Sharp, and an S3-compatible storage abstraction.

---

## Features

- **Public Gallery & Filtering (`/gallery`, `/gallery/[slug]`, `/gallery/category/[slug]`):** Browse wallpapers by category, orientation, dominant colour family, tags, and keyword search.
- **Asset Processing Pipeline (`scripts/upload-wallpapers.ts`):** Uses `sharp` to extract dominant colours and generate 5 device aspect variants (`3840x2160`, `3440x1440`, `2160x3840`, `2732x2048`, `1290x2796`) alongside watermarked WebP previews.
- **Member Vault & Authentication (`/login`, `/vault`, `/account`):** Passwordless magic-link login, database-backed sessions, tier-based access control (`free`, `starter`, `pro`), favourites, and expiring signed download links.
- **Storage Abstraction (`src/lib/storage/`):** Local filesystem driver for development (`STORAGE_DRIVER=local`) and S3-compatible driver (`STORAGE_DRIVER=s3`) for object storage.
- **Multi-Provider Payment Layer (`src/lib/payments/`):** Provider registry architecture with idempotent webhook handling and order status tracking (`/checkout`, `/checkout/success`).

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
- **Database:** PostgreSQL 16 + Prisma ORM
- **Image Processing:** Sharp
- **Testing:** Vitest
- **Containers / Proxy:** Docker Compose, Caddy

---

## Local Development

### 1. Configure Environment Variables

Copy the example environment file and replace the placeholder secrets locally:

```bash
cp .env.example .env
```

Generate random 32-byte secrets for `AUTH_SECRET` and `STORAGE_SIGNING_SECRET`:

```bash
openssl rand -hex 32
openssl rand -hex 32
```

> Never commit `.env`, `.env.*`, private keys, certificates, or local storage directories (`./.storage/`).

### 2. Install Dependencies

```bash
npm install
```

### 3. Start PostgreSQL

Start PostgreSQL via Docker Compose (set `POSTGRES_HOST_PORT` if port `5432` is already in use locally):

```bash
docker compose up -d db
```

*(Alternatively, point `DATABASE_URL` in `.env` at an existing local PostgreSQL 16 instance.)*

### 4. Apply Migrations and Seed Data

```bash
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
```

To process the included sample seed images into local storage (`./.storage`):

```bash
npm run upload:wallpapers -- --dir seed-assets/source --csv seed-assets/metadata.csv
```

### 5. Start the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Scripts

- `npm run dev` — Start the Next.js development server
- `npm run build` — Create a production build
- `npm run lint` — Run ESLint
- `npm test` — Run the Vitest unit and integration test suite
- `npm run db:migrate:deploy` — Apply Prisma database migrations
- `npm run db:seed` — Seed categories, tags, sample wallpapers, and tier prices
- `npm run upload:wallpapers` — Process and upload wallpaper assets from a source folder and CSV
