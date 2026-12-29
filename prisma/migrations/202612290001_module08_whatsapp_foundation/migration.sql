BEGIN;

CREATE TYPE "WhatsAppConnectionStatus" AS ENUM (
  'NOT_CONFIGURED',
  'CONNECTING',
  'CONNECTED',
  'DISCONNECTED',
  'ERROR'
);

CREATE TYPE "WhatsAppConsentStatus" AS ENUM (
  'NOT_RECORDED',
  'GRANTED',
  'REVOKED'
);

CREATE TABLE "WhatsAppConnection" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,

  "instanceName" VARCHAR(100) NOT NULL,
  "baseUrl" VARCHAR(500),
  "apiKeyCiphertext" TEXT,
  "providerVersion" VARCHAR(40),

  "status" "WhatsAppConnectionStatus"
    NOT NULL DEFAULT 'NOT_CONFIGURED',

  "active" BOOLEAN NOT NULL DEFAULT false,
  "automationEnabled" BOOLEAN NOT NULL DEFAULT false,

  "windowStartMinute" INTEGER NOT NULL DEFAULT 480,
  "windowEndMinute" INTEGER NOT NULL DEFAULT 1080,
  "defaultSendMinute" INTEGER NOT NULL DEFAULT 540,

  "lastCheckedAt" TIMESTAMPTZ(3),
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "WhatsAppConnection_arenaId_fkey"
    FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "WhatsAppConnection_instance_check"
    CHECK (
      "instanceName" ~ '^[a-z0-9][a-z0-9_-]{0,99}$'
    ),

  CONSTRAINT "WhatsAppConnection_window_check"
    CHECK (
      "windowStartMinute" >= 0
      AND "windowEndMinute" <= 1440
      AND "windowStartMinute" < "windowEndMinute"
      AND "defaultSendMinute" >= "windowStartMinute"
      AND "defaultSendMinute" < "windowEndMinute"
    ),

  CONSTRAINT "WhatsAppConnection_active_check"
    CHECK (
      NOT "active"
      OR (
        "baseUrl" IS NOT NULL
        AND btrim("baseUrl") <> ''
        AND "apiKeyCiphertext" IS NOT NULL
        AND btrim("apiKeyCiphertext") <> ''
      )
    ),

  CONSTRAINT "WhatsAppConnection_automation_check"
    CHECK (
      NOT "automationEnabled" OR "active"
    ),

  CONSTRAINT "WhatsAppConnection_version_check"
    CHECK ("version" >= 1)
);

CREATE UNIQUE INDEX "WhatsAppConnection_arenaId_key"
  ON "WhatsAppConnection"("arenaId");

CREATE UNIQUE INDEX "WhatsAppConnection_instanceName_key"
  ON "WhatsAppConnection"("instanceName");

CREATE UNIQUE INDEX "WhatsAppConnection_arenaId_id_key"
  ON "WhatsAppConnection"("arenaId", "id");


CREATE TABLE "WhatsAppPreference" (
  "arenaId" UUID NOT NULL,
  "clientId" UUID NOT NULL,

  "enabled" BOOLEAN NOT NULL DEFAULT false,

  "consentStatus" "WhatsAppConsentStatus"
    NOT NULL DEFAULT 'NOT_RECORDED',

  "consentPhone" VARCHAR(16),
  "consentRecordedAt" TIMESTAMPTZ(3),
  "consentSource" VARCHAR(200),

  "updatedById" UUID,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "WhatsAppPreference_pkey"
    PRIMARY KEY ("arenaId", "clientId"),

  CONSTRAINT "WhatsAppPreference_arenaId_fkey"
    FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "WhatsAppPreference_arenaId_clientId_fkey"
    FOREIGN KEY ("arenaId", "clientId")
    REFERENCES "Client"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "WhatsAppPreference_arenaId_updatedById_fkey"
    FOREIGN KEY ("arenaId", "updatedById")
    REFERENCES "User"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "WhatsAppPreference_phone_check"
    CHECK (
      "consentPhone" IS NULL
      OR "consentPhone" ~ '^[+][1-9][0-9]{7,14}$'
    ),

  CONSTRAINT "WhatsAppPreference_consent_check"
    CHECK (
      (
        "consentStatus" = 'NOT_RECORDED'
        AND "consentPhone" IS NULL
        AND "consentRecordedAt" IS NULL
        AND "consentSource" IS NULL
      )
      OR (
        "consentStatus" = 'GRANTED'
        AND "consentPhone" IS NOT NULL
        AND "consentRecordedAt" IS NOT NULL
        AND "consentSource" IS NOT NULL
        AND btrim("consentSource") <> ''
      )
      OR (
        "consentStatus" = 'REVOKED'
        AND "consentRecordedAt" IS NOT NULL
        AND "consentSource" IS NOT NULL
        AND btrim("consentSource") <> ''
      )
    ),

  CONSTRAINT "WhatsAppPreference_enabled_check"
    CHECK (
      NOT "enabled" OR "consentStatus" = 'GRANTED'
    ),

  CONSTRAINT "WhatsAppPreference_version_check"
    CHECK ("version" >= 1)
);

CREATE INDEX "WhatsAppPreference_arenaId_enabled_idx"
  ON "WhatsAppPreference"("arenaId", "enabled");


-- Permissões iniciais para proprietários existentes.

INSERT INTO "RolePermission" (
  "id",
  "arenaId",
  "roleId",
  "permission"
)
SELECT
  gen_random_uuid(),
  r."arenaId",
  r."id",
  p.permission
FROM "Role" r
CROSS JOIN (
  VALUES
    ('whatsapp.read'),
    ('whatsapp.manage')
) AS p(permission)
WHERE r."kind" = 'OWNER'
ON CONFLICT ("arenaId", "roleId", "permission")
DO NOTHING;

COMMIT;
