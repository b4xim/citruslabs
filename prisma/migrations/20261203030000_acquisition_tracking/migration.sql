-- CreateEnum
CREATE TYPE "AnalyticsEventType" AS ENUM ('page_view', 'signup', 'checkout_started', 'purchase', 'download');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "landing_page" TEXT,
ADD COLUMN     "referrer_domain" TEXT,
ADD COLUMN     "utm_campaign" TEXT,
ADD COLUMN     "utm_medium" TEXT,
ADD COLUMN     "utm_source" TEXT;

-- AlterTable
ALTER TABLE "email_signups" ADD COLUMN     "landing_page" TEXT,
ADD COLUMN     "referrer_domain" TEXT,
ADD COLUMN     "utm_campaign" TEXT,
ADD COLUMN     "utm_medium" TEXT,
ADD COLUMN     "utm_source" TEXT;

-- CreateTable
CREATE TABLE "events" (
    "id" TEXT NOT NULL,
    "event_type" "AnalyticsEventType" NOT NULL,
    "anon_session_id" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "utm_source" TEXT,
    "utm_medium" TEXT,
    "utm_campaign" TEXT,
    "referrer_domain" TEXT,
    "landing_page" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "events_event_type_created_at_idx" ON "events"("event_type", "created_at");

-- CreateIndex
CREATE INDEX "events_anon_session_id_created_at_idx" ON "events"("anon_session_id", "created_at");

-- CreateIndex
CREATE INDEX "events_utm_source_created_at_idx" ON "events"("utm_source", "created_at");

