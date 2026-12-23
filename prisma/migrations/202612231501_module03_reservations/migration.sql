BEGIN;

CREATE TABLE "CourtReservation" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "courtId" UUID NOT NULL,
  "clientId" UUID,
  "name" VARCHAR(200) NOT NULL CHECK (btrim("name") <> ''),
  "note" VARCHAR(500),
  "date" DATE NOT NULL,
  "startMinute" INTEGER NOT NULL CHECK ("startMinute" BETWEEN 0 AND 1439),
  "endMinute" INTEGER NOT NULL CHECK ("endMinute" BETWEEN 1 AND 1440),
  "hourlyRate" DECIMAL(18,2) NOT NULL CHECK ("hourlyRate" >= 0 AND "hourlyRate" <> 'NaN'::numeric),
  "amount" DECIMAL(18,2) NOT NULL CHECK ("amount" >= 0 AND "amount" <> 'NaN'::numeric),
  "operationKey" VARCHAR(120) NOT NULL CHECK ("operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'),
  "batchIndex" INTEGER NOT NULL DEFAULT 0 CHECK ("batchIndex" BETWEEN 0 AND 51),
  "requestHash" VARCHAR(64) NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "createdById" UUID NOT NULL,
  "canceledById" UUID,
  "canceledAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  UNIQUE ("arenaId", "id"),

  CONSTRAINT "CourtReservation_batch_key"
    UNIQUE ("arenaId", "operationKey", "batchIndex"),

  CHECK ("endMinute" > "startMinute"),

  CHECK ("amount" = round("hourlyRate" * ("endMinute" - "startMinute") / 60, 2)),

  CHECK (
    ("canceledAt" IS NULL AND "canceledById" IS NULL)
    OR
    ("canceledAt" IS NOT NULL AND "canceledById" IS NOT NULL)
  )
);

ALTER TABLE "CourtReservation"
ADD CONSTRAINT "CourtReservation_arenaId_courtId_fkey"
FOREIGN KEY ("arenaId", "courtId")
REFERENCES "Court" ("arenaId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CourtReservation"
ADD CONSTRAINT "CourtReservation_arenaId_clientId_fkey"
FOREIGN KEY ("arenaId", "clientId")
REFERENCES "Client" ("arenaId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CourtReservation"
ADD CONSTRAINT "CourtReservation_arenaId_createdById_fkey"
FOREIGN KEY ("arenaId", "createdById")
REFERENCES "User" ("arenaId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CourtReservation"
ADD CONSTRAINT "CourtReservation_arenaId_canceledById_fkey"
FOREIGN KEY ("arenaId", "canceledById")
REFERENCES "User" ("arenaId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "CourtReservation_arenaId_courtId_date_idx"
ON "CourtReservation" ("arenaId", "courtId", "date");

CREATE INDEX "CourtReservation_arenaId_clientId_idx"
ON "CourtReservation" ("arenaId", "clientId");

CREATE TABLE "CourtGroupRelease" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "groupId" UUID NOT NULL,
  "courtId" UUID NOT NULL,
  "date" DATE NOT NULL,
  "startMinute" INTEGER NOT NULL CHECK ("startMinute" BETWEEN 0 AND 1439),
  "endMinute" INTEGER NOT NULL CHECK ("endMinute" BETWEEN 1 AND 1440),
  "released" BOOLEAN NOT NULL DEFAULT true,
  "updatedById" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  UNIQUE ("arenaId", "id"),

  CONSTRAINT "CourtGroupRelease_occurrence_key"
    UNIQUE ("arenaId", "groupId", "courtId", "date", "startMinute", "endMinute"),

  CHECK ("endMinute" > "startMinute"),

  CONSTRAINT "CourtGroupRelease_arenaId_groupId_fkey"
    FOREIGN KEY ("arenaId", "groupId")
    REFERENCES "AssociationGroup" ("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "CourtGroupRelease_arenaId_courtId_fkey"
    FOREIGN KEY ("arenaId", "courtId")
    REFERENCES "Court" ("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "CourtGroupRelease_arenaId_updatedById_fkey"
    FOREIGN KEY ("arenaId", "updatedById")
    REFERENCES "User" ("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "CourtGroupRelease_arenaId_courtId_date_idx"
ON "CourtGroupRelease" ("arenaId", "courtId", "date");

COMMIT;
