ALTER TABLE "site_settings"
ADD COLUMN IF NOT EXISTS "offer_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "offer_badge" TEXT NOT NULL DEFAULT 'Earlybird Discount',
ADD COLUMN IF NOT EXISTS "offer_banner_text" TEXT NOT NULL DEFAULT 'Limited-Time Earlybird Offer — Save up to 40% on Starter & Pro Vault',
ADD COLUMN IF NOT EXISTS "offer_starter_compare_usd" INTEGER,
ADD COLUMN IF NOT EXISTS "offer_pro_compare_usd" INTEGER,
ADD COLUMN IF NOT EXISTS "offer_starter_compare_inr" INTEGER,
ADD COLUMN IF NOT EXISTS "offer_pro_compare_inr" INTEGER;
