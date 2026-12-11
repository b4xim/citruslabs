-- Track explicit promotional email opt-in consent on users and signup leads
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "marketing_opt_in" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "marketing_opt_in_at" TIMESTAMP(3);
ALTER TABLE "email_signups" ADD COLUMN IF NOT EXISTS "marketing_opt_in" BOOLEAN NOT NULL DEFAULT false;
