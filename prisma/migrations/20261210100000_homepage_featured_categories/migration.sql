ALTER TABLE "site_settings"
ADD COLUMN IF NOT EXISTS "homepage_category_slugs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
