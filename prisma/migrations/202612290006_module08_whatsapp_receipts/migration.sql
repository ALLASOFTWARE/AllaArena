BEGIN;

CREATE TYPE "WhatsAppReceiptStatus" AS ENUM (
  'DELIVERED',
  'READ',
  'FAILED'
);

CREATE TABLE "WhatsAppReceipt" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "connectionId" UUID NOT NULL,
  "providerMessageId" VARCHAR(255) NOT NULL,
  "recipientPhoneHash" VARCHAR(64) NOT NULL,
  "status" "WhatsAppReceiptStatus" NOT NULL,
  "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMPTZ(3),

  FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  FOREIGN KEY ("arenaId", "connectionId")
    REFERENCES "WhatsAppConnection"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "WhatsAppReceipt_values_check"
    CHECK (
      "providerMessageId" ~ '^wamid[.][!-~]{1,240}$'
      AND "recipientPhoneHash" ~ '^[a-f0-9]{64}$'
      AND (
        "processedAt" IS NULL
        OR "processedAt" >= "receivedAt"
      )
    )
);

CREATE UNIQUE INDEX "WhatsAppReceipt_event_key"
  ON "WhatsAppReceipt"(
    "arenaId",
    "connectionId",
    "providerMessageId",
    "recipientPhoneHash",
    "status"
  );

CREATE INDEX "WhatsAppReceipt_receivedAt_idx"
  ON "WhatsAppReceipt"("receivedAt");

COMMIT;
