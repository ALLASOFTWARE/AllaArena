BEGIN;

ALTER TABLE "WhatsAppConnection"
  ADD COLUMN "monthlyBeforeDays" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN "monthlyAfterDays" INTEGER NOT NULL DEFAULT 3;

ALTER TABLE "WhatsAppConnection"
  ADD CONSTRAINT "WhatsAppConnection_monthly_days_check"
  CHECK (
    "monthlyBeforeDays" BETWEEN 1 AND 30
    AND "monthlyAfterDays" BETWEEN 1 AND 30
  );

COMMIT;
