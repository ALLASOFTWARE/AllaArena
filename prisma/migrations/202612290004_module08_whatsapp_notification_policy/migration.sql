BEGIN;

ALTER TABLE "WhatsAppConnection"
  ADD COLUMN "creditWeekDay" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "reservationReminderDays" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "automationStartedAt" TIMESTAMPTZ(3);

ALTER TABLE "WhatsAppConnection"
  ADD CONSTRAINT "WhatsAppConnection_notification_policy_check"
  CHECK (
    "creditWeekDay" BETWEEN 0 AND 6
    AND "reservationReminderDays" BETWEEN 0 AND 7
  );

CREATE UNIQUE INDEX "WhatsAppMessage_confirmation_once_key"
  ON "WhatsAppMessage"(
    "arenaId",
    "kind",
    "sourceId",
    "clientId"
  )
  WHERE "kind" IN (
    'RESERVATION_CONFIRMATION',
    'PAYMENT_CONFIRMATION'
  );

COMMIT;
