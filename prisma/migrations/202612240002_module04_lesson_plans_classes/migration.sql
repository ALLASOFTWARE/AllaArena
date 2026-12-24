BEGIN;

CREATE TYPE "LessonBillingKind"
  AS ENUM ('MONTHLY', 'PER_CLASS');

CREATE TYPE "LessonClassKind"
  AS ENUM ('INDIVIDUAL', 'COLLECTIVE');

CREATE TABLE "LessonPlan" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" VARCHAR(500),
  "billingKind" "LessonBillingKind" NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "dueDay" INTEGER,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "LessonPlan_arenaId_fkey"
    FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonPlan_name_check"
    CHECK (btrim("name") <> ''),

  CONSTRAINT "LessonPlan_amount_check"
    CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric),

  CONSTRAINT "LessonPlan_dueDay_check"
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

  CONSTRAINT "LessonPlan_version_check"
    CHECK ("version" >= 1)
);

CREATE UNIQUE INDEX "LessonPlan_arenaId_id_key"
  ON "LessonPlan"("arenaId", "id");

CREATE UNIQUE INDEX "LessonPlan_arenaId_name_key"
  ON "LessonPlan"("arenaId", "name");

CREATE UNIQUE INDEX "LessonPlan_name_ci_key"
  ON "LessonPlan"("arenaId", lower(btrim("name")));

CREATE INDEX "LessonPlan_arenaId_active_idx"
  ON "LessonPlan"("arenaId", "active");

CREATE TABLE "LessonClass" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "teacherId" UUID,
  "name" VARCHAR(120) NOT NULL,
  "modality" VARCHAR(80) NOT NULL,
  "description" VARCHAR(500),
  "kind" "LessonClassKind" NOT NULL,
  "capacity" INTEGER,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "LessonClass_arenaId_fkey"
    FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonClass_arenaId_teacherId_fkey"
    FOREIGN KEY ("arenaId", "teacherId")
    REFERENCES "Teacher"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonClass_name_check"
    CHECK (
      btrim("name") <> ''
      AND btrim("modality") <> ''
    ),

  CONSTRAINT "LessonClass_capacity_check"
    CHECK (
      (
        "kind" = 'INDIVIDUAL'
        AND "capacity" IS NOT NULL
        AND "capacity" = 1
      )
      OR (
        "kind" = 'COLLECTIVE'
        AND ("capacity" IS NULL OR "capacity" >= 2)
      )
    ),

  CONSTRAINT "LessonClass_version_check"
    CHECK ("version" >= 1)
);

CREATE UNIQUE INDEX "LessonClass_arenaId_id_key"
  ON "LessonClass"("arenaId", "id");

CREATE INDEX "LessonClass_arenaId_active_name_idx"
  ON "LessonClass"("arenaId", "active", "name");

CREATE INDEX "LessonClass_arenaId_teacherId_idx"
  ON "LessonClass"("arenaId", "teacherId");

COMMIT;
