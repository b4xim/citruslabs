-- AlterTable
ALTER TABLE "site_settings"
  ADD COLUMN IF NOT EXISTS "hero_image_url" TEXT,
  ADD COLUMN IF NOT EXISTS "hero_image_key" TEXT,
  ADD COLUMN IF NOT EXISTS "showcase_wallpaper_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
