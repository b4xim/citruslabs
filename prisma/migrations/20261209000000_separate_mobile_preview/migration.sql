-- AlterTable
ALTER TABLE "wallpapers"
  ADD COLUMN IF NOT EXISTS "mobile_preview_key" TEXT,
  ADD COLUMN IF NOT EXISTS "mobile_thumbnail_key" TEXT;
