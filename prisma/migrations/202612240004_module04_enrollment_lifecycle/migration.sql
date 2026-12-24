BEGIN;

ALTER TYPE "LessonEnrollmentStatus"
  ADD VALUE 'CANCELED';

ALTER TABLE "LessonEnrollment"
  ADD COLUMN "canceledAt" TIMESTAMPTZ(3);

ALTER TABLE "LessonEnrollment"
  DROP CONSTRAINT "LessonEnrollment_status_dates_check";

-- A comparacao textual evita usar o novo valor do enum
-- antes do commit que o disponibiliza.

ALTER TABLE "LessonEnrollment"
  ADD CONSTRAINT "LessonEnrollment_status_dates_check"
  CHECK (
    (
      "status" = 'ACTIVE'
      AND "canceledAt" IS NULL
      AND (
        "endDate" IS NULL
        OR "endDate" >= "startDate"
      )
    )
    OR (
      "status" = 'ENDED'
      AND "canceledAt" IS NULL
      AND "endDate" IS NOT NULL
      AND "endDate" >= "startDate"
    )
    OR (
      "status"::text = 'CANCELED'
      AND "canceledAt" IS NOT NULL
      AND "endDate" IS NULL
    )
  );

DROP INDEX "LessonEnrollment_open_client_class_key";

CREATE UNIQUE INDEX "LessonEnrollment_open_client_class_key"
  ON "LessonEnrollment"(
    "arenaId", "clientId", "lessonClassId"
  )
  WHERE "status" = 'ACTIVE'
    AND "endDate" IS NULL;

COMMIT;
