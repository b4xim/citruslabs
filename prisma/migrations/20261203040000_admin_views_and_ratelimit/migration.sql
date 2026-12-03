-- CreateTable
CREATE TABLE "rate_limit_hits" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "actor_key" TEXT NOT NULL,
    "ip" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rate_limit_hits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rate_limit_hits_scope_created_at_idx" ON "rate_limit_hits"("scope", "created_at");


-- Server-side SQL aggregation views for Admin Overview, Sales, and Downloads
CREATE OR REPLACE VIEW v_daily_revenue AS
SELECT
  DATE_TRUNC('day', COALESCE("paid_at", "created_at")) AS day,
  "currency",
  "provider"::text AS provider,
  "tier"::text AS tier,
  "status"::text AS status,
  COUNT(*)::int AS order_count,
  COALESCE(SUM("amount"), 0)::bigint AS total_amount
FROM "orders"
GROUP BY 1, 2, 3, 4, 5;

CREATE OR REPLACE VIEW v_daily_downloads AS
SELECT
  DATE_TRUNC('day', "timestamp") AS day,
  "delivery_method"::text AS delivery_method,
  COUNT(*)::int AS download_count,
  COUNT(DISTINCT "user_id")::int AS unique_users
FROM "downloads"
GROUP BY 1, 2;

CREATE OR REPLACE VIEW v_wallpaper_stats AS
SELECT
  w."id" AS wallpaper_id,
  w."title",
  w."slug",
  w."published",
  w."tier_required"::text AS tier_required,
  w."color_family"::text AS color_family,
  c."name" AS category_name,
  COALESCE(f_agg."storage_bytes", 0)::bigint AS storage_bytes,
  COALESCE(d_agg."download_count", 0)::int AS download_count
FROM "wallpapers" w
JOIN "categories" c ON c."id" = w."category_id"
LEFT JOIN (
  SELECT "wallpaper_id", SUM("size_bytes")::bigint AS storage_bytes
  FROM "wallpaper_files"
  GROUP BY "wallpaper_id"
) f_agg ON f_agg."wallpaper_id" = w."id"
LEFT JOIN (
  SELECT wf."wallpaper_id", COUNT(*)::int AS download_count
  FROM "downloads" d
  JOIN "wallpaper_files" wf ON wf."id" = d."file_id"
  GROUP BY wf."wallpaper_id"
) d_agg ON d_agg."wallpaper_id" = w."id";
