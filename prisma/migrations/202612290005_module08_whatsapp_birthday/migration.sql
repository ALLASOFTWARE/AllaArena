BEGIN;

ALTER TABLE "WhatsAppPreference"
  ADD COLUMN "birthdayConsentStatus"
    "WhatsAppConsentStatus" NOT NULL DEFAULT 'NOT_RECORDED',
  ADD COLUMN "birthdayConsentRecordedAt" TIMESTAMPTZ(3),
  ADD COLUMN "birthdayConsentSource" VARCHAR(200);

ALTER TABLE "WhatsAppPreference"
  ADD CONSTRAINT "WhatsAppPreference_birthday_consent_check"
  CHECK (
    (
      "birthdayConsentStatus" = 'NOT_RECORDED'
      AND "birthdayConsentRecordedAt" IS NULL
      AND "birthdayConsentSource" IS NULL
    )
    OR (
      "birthdayConsentStatus" IN ('GRANTED', 'REVOKED')
      AND "birthdayConsentRecordedAt" IS NOT NULL
      AND "birthdayConsentSource" IS NOT NULL
      AND btrim("birthdayConsentSource") <> ''
      AND (
        "birthdayConsentStatus" <> 'GRANTED'
        OR "consentStatus" = 'GRANTED'
      )
    )
  );

CREATE UNIQUE INDEX "WhatsAppMessage_birthday_year_key"
  ON "WhatsAppMessage"(
    "arenaId",
    "clientId",
    (EXTRACT(YEAR FROM "occurrenceDate"))
  )
  WHERE "kind" = 'BIRTHDAY';


CREATE FUNCTION "invalidate_whatsapp_phone_consent"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE "WhatsAppPreference"
  SET
    "enabled" = false,
    "consentStatus" = 'REVOKED',
    "consentRecordedAt" = clock_timestamp(),
    "consentSource" = 'Alteração do telefone cadastrado',

    "birthdayConsentStatus" = CASE
      WHEN "birthdayConsentStatus" = 'GRANTED'
      THEN 'REVOKED'::"WhatsAppConsentStatus"
      ELSE "birthdayConsentStatus"
    END,

    "birthdayConsentRecordedAt" = CASE
      WHEN "birthdayConsentStatus" = 'GRANTED'
      THEN clock_timestamp()
      ELSE "birthdayConsentRecordedAt"
    END,

    "birthdayConsentSource" = CASE
      WHEN "birthdayConsentStatus" = 'GRANTED'
      THEN 'Alteração do telefone cadastrado'
      ELSE "birthdayConsentSource"
    END,

    "updatedById" = NULL,
    "version" = "version" + 1,
    "updatedAt" = clock_timestamp()

  WHERE "arenaId" = NEW."arenaId"
    AND "clientId" = NEW."id"
    AND "consentStatus" = 'GRANTED';

  RETURN NEW;
END;
$$;

CREATE TRIGGER "Client_whatsapp_phone_changed"
AFTER UPDATE OF "phone" ON "Client"
FOR EACH ROW
WHEN (OLD."phone" IS DISTINCT FROM NEW."phone")
EXECUTE FUNCTION "invalidate_whatsapp_phone_consent"();

COMMIT;

