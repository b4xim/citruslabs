-- AlterTable
ALTER TABLE "wallpapers"
  ADD COLUMN IF NOT EXISTS "mobile_only" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "wallpapers_mobile_only_published_created_at_idx"
  ON "wallpapers"("mobile_only", "published", "created_at");
