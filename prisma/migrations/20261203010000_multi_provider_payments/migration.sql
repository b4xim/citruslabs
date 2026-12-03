-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('dodo', 'youpi', 'razorpay');

-- CreateEnum
CREATE TYPE "WebhookEventStatus" AS ENUM ('received', 'processed', 'failed', 'ignored');

-- AlterEnum (backwards-compatible mapping from old OrderStatus values)
BEGIN;
CREATE TYPE "OrderStatus_new" AS ENUM ('pending', 'paid', 'failed', 'refunded', 'disputed');
ALTER TABLE "orders" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "orders" ALTER COLUMN "status" TYPE "OrderStatus_new" USING (
  CASE "status"::text
    WHEN 'CREATED' THEN 'pending'::"OrderStatus_new"
    WHEN 'PAID' THEN 'paid'::"OrderStatus_new"
    WHEN 'FAILED' THEN 'failed'::"OrderStatus_new"
    WHEN 'REFUNDED' THEN 'refunded'::"OrderStatus_new"
    ELSE 'pending'::"OrderStatus_new"
  END
);
ALTER TYPE "OrderStatus" RENAME TO "OrderStatus_old";
ALTER TYPE "OrderStatus_new" RENAME TO "OrderStatus";
DROP TYPE "OrderStatus_old";
ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'pending';
COMMIT;

-- DropIndex
DROP INDEX IF EXISTS "orders_gateway_order_id_key";
DROP INDEX IF EXISTS "orders_gateway_payment_id_key";
DROP INDEX IF EXISTS "webhook_events_event_id_key";

-- AlterTable orders (preserve any existing rows while migrating columns)
ALTER TABLE "orders"
ADD COLUMN "confirmation_email_sent_at" TIMESTAMP(3),
ADD COLUMN "customer_email" TEXT,
ADD COLUMN "paid_at" TIMESTAMP(3),
ADD COLUMN "provider" "PaymentProvider",
ADD COLUMN "provider_order_id" TEXT,
ADD COLUMN "provider_payment_id" TEXT;

UPDATE "orders" o
SET
  "customer_email" = COALESCE((SELECT u."email" FROM "users" u WHERE u."id" = o."user_id"), ''),
  "provider" = CASE o."gateway"::text
    WHEN 'RAZORPAY' THEN 'razorpay'::"PaymentProvider"
    ELSE 'dodo'::"PaymentProvider"
  END,
  "provider_order_id" = o."gateway_order_id",
  "provider_payment_id" = o."gateway_payment_id",
  "paid_at" = CASE WHEN o."status" = 'paid' THEN o."updated_at" ELSE NULL END;

ALTER TABLE "orders"
ALTER COLUMN "customer_email" SET NOT NULL,
ALTER COLUMN "provider" SET NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'pending',
DROP COLUMN "gateway",
DROP COLUMN "gateway_order_id",
DROP COLUMN "gateway_payment_id";

-- AlterTable webhook_events
ALTER TABLE "webhook_events"
ADD COLUMN "error" TEXT,
ADD COLUMN "provider" "PaymentProvider",
ADD COLUMN "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "status" "WebhookEventStatus" NOT NULL DEFAULT 'processed',
ALTER COLUMN "processed_at" DROP NOT NULL,
ALTER COLUMN "processed_at" DROP DEFAULT;

UPDATE "webhook_events"
SET "provider" = CASE "gateway"::text
  WHEN 'RAZORPAY' THEN 'razorpay'::"PaymentProvider"
  ELSE 'dodo'::"PaymentProvider"
END;

ALTER TABLE "webhook_events"
ALTER COLUMN "provider" SET NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'received',
DROP COLUMN "gateway";

-- AlterTable entitlements
ALTER TABLE "entitlements"
ADD COLUMN "flag_reason" TEXT,
ADD COLUMN "flagged_for_review" BOOLEAN NOT NULL DEFAULT false;

-- DropEnum
DROP TYPE "PaymentGateway";

-- CreateTable
CREATE TABLE "tier_prices" (
    "id" TEXT NOT NULL,
    "tier" "MembershipTier" NOT NULL,
    "currency" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tier_prices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tier_prices_tier_currency_key" ON "tier_prices"("tier", "currency");
CREATE INDEX "orders_customer_email_idx" ON "orders"("customer_email");
CREATE UNIQUE INDEX "orders_provider_provider_order_id_key" ON "orders"("provider", "provider_order_id");
CREATE UNIQUE INDEX "orders_provider_provider_payment_id_key" ON "orders"("provider", "provider_payment_id");
CREATE INDEX "webhook_events_provider_status_idx" ON "webhook_events"("provider", "status");
CREATE UNIQUE INDEX "webhook_events_provider_event_id_key" ON "webhook_events"("provider", "event_id");
