BEGIN;

CREATE TYPE "LessonEnrollmentStatus"
  AS ENUM ('ACTIVE', 'ENDED');

CREATE TABLE "LessonEnrollment" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "clientId" UUID NOT NULL,
  "lessonClassId" UUID NOT NULL,
  "lessonPlanId" UUID NOT NULL,
  "billingKind" "LessonBillingKind" NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "dueDay" INTEGER,
  "startDate" DATE NOT NULL,
  "endDate" DATE,
  "status" "LessonEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "LessonEnrollment_arenaId_fkey"
    FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonEnrollment_arenaId_clientId_fkey"
    FOREIGN KEY ("arenaId", "clientId")
    REFERENCES "Client"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonEnrollment_arenaId_lessonClassId_fkey"
    FOREIGN KEY ("arenaId", "lessonClassId")
    REFERENCES "LessonClass"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonEnrollment_arenaId_lessonPlanId_fkey"
    FOREIGN KEY ("arenaId", "lessonPlanId")
    REFERENCES "LessonPlan"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonEnrollment_amount_check"
    CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric),

  CONSTRAINT "LessonEnrollment_dueDay_check"
    CHECK (
      (
        "billingKind" = 'MONTHLY'
        AND "dueDay" IS NOT NULL
        AND "dueDay" BETWEEN 1 AND 31
      )
      OR (
        "billingKind" = 'PER_CLASS'
        AND "dueDay" IS NULL
      )
    ),

  CONSTRAINT "LessonEnrollment_status_dates_check"
    CHECK (
      (
        "status" = 'ACTIVE'
        AND "endDate" IS NULL
      )
      OR (
        "status" = 'ENDED'
        AND "endDate" IS NOT NULL
        AND "endDate" >= "startDate"
      )
    ),

  CONSTRAINT "LessonEnrollment_version_check"
    CHECK ("version" >= 1)
);

CREATE UNIQUE INDEX "LessonEnrollment_arenaId_id_key"
  ON "LessonEnrollment"("arenaId", "id");

CREATE UNIQUE INDEX "LessonEnrollment_open_client_class_key"
  ON "LessonEnrollment"(
    "arenaId", "clientId", "lessonClassId"
  )
  WHERE "status" = 'ACTIVE';

CREATE INDEX "LessonEnrollment_arenaId_status_startDate_idx"
  ON "LessonEnrollment"(
    "arenaId", "status", "startDate"
  );

CREATE INDEX "LessonEnrollment_arenaId_clientId_status_idx"
  ON "LessonEnrollment"(
    "arenaId", "clientId", "status"
  );

CREATE INDEX "LessonEnrollment_arenaId_lessonClassId_status_idx"
  ON "LessonEnrollment"(
    "arenaId", "lessonClassId", "status"
  );

CREATE INDEX "LessonEnrollment_arenaId_lessonPlanId_idx"
  ON "LessonEnrollment"(
    "arenaId", "lessonPlanId"
  );

COMMIT;
