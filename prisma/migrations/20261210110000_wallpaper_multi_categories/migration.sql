-- Support assigning multiple categories per wallpaper while keeping primary category_id
CREATE TABLE IF NOT EXISTS "wallpaper_categories" (
    "wallpaper_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,

    CONSTRAINT "wallpaper_categories_pkey" PRIMARY KEY ("wallpaper_id","category_id")
);

CREATE INDEX IF NOT EXISTS "wallpaper_categories_category_id_idx" ON "wallpaper_categories"("category_id");

DO $$ BEGIN
    ALTER TABLE "wallpaper_categories"
        ADD CONSTRAINT "wallpaper_categories_wallpaper_id_fkey"
        FOREIGN KEY ("wallpaper_id") REFERENCES "wallpapers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "wallpaper_categories"
        ADD CONSTRAINT "wallpaper_categories_category_id_fkey"
        FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Backfill every existing wallpaper's primary category into wallpaper_categories
INSERT INTO "wallpaper_categories" ("wallpaper_id", "category_id")
SELECT "id", "category_id" FROM "wallpapers"
ON CONFLICT ("wallpaper_id", "category_id") DO NOTHING;
