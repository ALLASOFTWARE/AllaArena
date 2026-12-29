BEGIN;

CREATE TYPE "WhatsAppMessageKind" AS ENUM (
  'MONTHLY_BEFORE_DUE',
  'MONTHLY_DUE',
  'MONTHLY_OVERDUE',
  'CREDIT_REMINDER',
  'RESERVATION_CONFIRMATION',
  'RESERVATION_REMINDER',
  'PAYMENT_CONFIRMATION',
  'BIRTHDAY'
);

CREATE TYPE "WhatsAppMessageStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'RETRY_WAIT',
  'ACCEPTED',
  'DELIVERED',
  'READ',
  'FAILED',
  'UNKNOWN',
  'CANCELED'
);

CREATE TABLE "WhatsAppTemplate" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "kind" "WhatsAppMessageKind" NOT NULL,
  "providerName" VARCHAR(120) NOT NULL,
  "language" VARCHAR(10) NOT NULL DEFAULT 'pt_BR',
  "bodyParameters" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "WhatsAppTemplate_values_check"
    CHECK (
      "version" >= 1
      AND "providerName" ~ '^[a-z0-9_]{1,120}$'
      AND "language" ~ '^[a-z]{2,3}(_[A-Z]{2})?$'
      AND cardinality("bodyParameters") <= 12
      AND array_position("bodyParameters", NULL) IS NULL
      AND "bodyParameters" <@ ARRAY[
        'CLIENT_NAME',
        'ARENA_NAME',
        'DUE_DATE',
        'AMOUNT_DUE',
        'CREDIT_BALANCE',
        'RESERVATION_DATE',
        'RESERVATION_START',
        'RESERVATION_END',
        'COURT_NAME',
        'PAYMENT_AMOUNT',
        'PAYMENT_DATE'
      ]::TEXT[]
    )
);

CREATE UNIQUE INDEX "WhatsAppTemplate_arenaId_id_key"
  ON "WhatsAppTemplate"("arenaId", "id");

CREATE UNIQUE INDEX "WhatsAppTemplate_arenaId_id_kind_key"
  ON "WhatsAppTemplate"("arenaId", "id", "kind");

CREATE UNIQUE INDEX "WhatsAppTemplate_arenaId_kind_key"
  ON "WhatsAppTemplate"("arenaId", "kind");

CREATE TABLE "WhatsAppMessage" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "connectionId" UUID NOT NULL,
  "clientId" UUID NOT NULL,
  "templateId" UUID NOT NULL,
  "kind" "WhatsAppMessageKind" NOT NULL,
  "sourceId" UUID NOT NULL,
  "occurrenceDate" DATE NOT NULL,

  "recipientPhone" VARCHAR(16) NOT NULL,
  "templateName" VARCHAR(120) NOT NULL,
  "templateVersion" INTEGER NOT NULL,
  "language" VARCHAR(10) NOT NULL,

  "status" "WhatsAppMessageStatus" NOT NULL DEFAULT 'PENDING',
  "scheduledAt" TIMESTAMPTZ(3) NOT NULL,
  "nextAttemptAt" TIMESTAMPTZ(3),
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "leaseToken" UUID,
  "leaseExpiresAt" TIMESTAMPTZ(3),

  "providerMessageId" VARCHAR(255),
  "lastErrorCode" VARCHAR(64),
  "acceptedAt" TIMESTAMPTZ(3),
  "deliveredAt" TIMESTAMPTZ(3),
  "readAt" TIMESTAMPTZ(3),

  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  FOREIGN KEY ("arenaId", "connectionId")
    REFERENCES "WhatsAppConnection"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  FOREIGN KEY ("arenaId", "clientId")
    REFERENCES "Client"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  FOREIGN KEY ("arenaId", "templateId", "kind")
    REFERENCES "WhatsAppTemplate"("arenaId", "id", "kind")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "WhatsAppMessage_values_check"
    CHECK (
      "attemptCount" >= 0
      AND "templateVersion" >= 1
      AND "recipientPhone" ~ '^\+55[0-9]{10,11}$'
      AND "templateName" ~ '^[a-z0-9_]{1,120}$'
      AND "language" ~ '^[a-z]{2,3}(_[A-Z]{2})?$'
      AND (
        "lastErrorCode" IS NULL
        OR "lastErrorCode" ~ '^[A-Z0-9_]{1,64}$'
      )
    ),

  CONSTRAINT "WhatsAppMessage_lease_check"
    CHECK (
      (
        "status" = 'PROCESSING'
        AND "leaseToken" IS NOT NULL
        AND "leaseExpiresAt" IS NOT NULL
      )
      OR (
        "status" <> 'PROCESSING'
        AND "leaseToken" IS NULL
        AND "leaseExpiresAt" IS NULL
      )
    ),

  CONSTRAINT "WhatsAppMessage_schedule_check"
    CHECK (
      (
        "status" IN ('PENDING', 'RETRY_WAIT')
        AND "nextAttemptAt" IS NOT NULL
        AND "nextAttemptAt" >= "scheduledAt"
      )
      OR (
        "status" NOT IN ('PENDING', 'RETRY_WAIT')
        AND "nextAttemptAt" IS NULL
      )
    ),

  CONSTRAINT "WhatsAppMessage_receipt_check"
    CHECK (
      ("providerMessageId" IS NULL) = ("acceptedAt" IS NULL)
      AND (
        "status" NOT IN ('ACCEPTED', 'DELIVERED', 'READ')
        OR "acceptedAt" IS NOT NULL
      )
      AND (
        "status" <> 'DELIVERED' OR "deliveredAt" IS NOT NULL
      )
      AND (
        "status" <> 'READ' OR "readAt" IS NOT NULL
      )
      AND (
        "deliveredAt" IS NULL OR "acceptedAt" IS NOT NULL
      )
      AND (
        "readAt" IS NULL OR "acceptedAt" IS NOT NULL
      )
    )
);

CREATE UNIQUE INDEX "WhatsAppMessage_arenaId_id_key"
  ON "WhatsAppMessage"("arenaId", "id");

CREATE UNIQUE INDEX "WhatsAppMessage_occurrence_key"
  ON "WhatsAppMessage"(
    "arenaId", "kind", "sourceId", "clientId", "occurrenceDate"
  );

CREATE UNIQUE INDEX "WhatsAppMessage_provider_key"
  ON "WhatsAppMessage"(
    "arenaId", "connectionId", "providerMessageId"
  );

CREATE INDEX "WhatsAppMessage_status_nextAttemptAt_idx"
  ON "WhatsAppMessage"("status", "nextAttemptAt");

CREATE INDEX "WhatsAppMessage_arenaId_createdAt_idx"
  ON "WhatsAppMessage"("arenaId", "createdAt");

CREATE INDEX "WhatsAppMessage_arenaId_clientId_idx"
  ON "WhatsAppMessage"("arenaId", "clientId");

COMMIT;
