BEGIN;

CREATE TABLE "LessonSchedule" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "lessonClassId" UUID NOT NULL,
  "courtId" UUID NOT NULL,
  "weekDay" INTEGER NOT NULL,
  "startMinute" INTEGER NOT NULL,
  "endMinute" INTEGER NOT NULL,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE,
  "canceledBeforeStart" BOOLEAN NOT NULL DEFAULT false,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "LessonSchedule_arenaId_lessonClassId_fkey"
    FOREIGN KEY ("arenaId", "lessonClassId")
    REFERENCES "LessonClass"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonSchedule_arenaId_courtId_fkey"
    FOREIGN KEY ("arenaId", "courtId")
    REFERENCES "Court"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonSchedule_weekDay_check"
    CHECK ("weekDay" BETWEEN 0 AND 6),

  CONSTRAINT "LessonSchedule_minutes_check"
    CHECK (
      "startMinute" >= 0
      AND "startMinute" < "endMinute"
      AND "endMinute" <= 1440
    ),

  CONSTRAINT "LessonSchedule_dates_check"
    CHECK (
      ("endsOn" IS NULL OR "endsOn" >= "startsOn")
      AND (
        NOT "canceledBeforeStart"
        OR "endsOn" IS NULL
      )
    ),

  CONSTRAINT "LessonSchedule_version_check"
    CHECK ("version" >= 1)
);

CREATE UNIQUE INDEX "LessonSchedule_arenaId_id_key"
  ON "LessonSchedule"("arenaId", "id");

CREATE INDEX "LessonSchedule_arenaId_lessonClassId_weekDay_idx"
  ON "LessonSchedule"("arenaId", "lessonClassId", "weekDay");

CREATE INDEX "LessonSchedule_arenaId_courtId_weekDay_idx"
  ON "LessonSchedule"("arenaId", "courtId", "weekDay");

CREATE UNIQUE INDEX "LessonSchedule_active_occurrence_key"
  ON "LessonSchedule"(
    "arenaId",
    "lessonClassId",
    "courtId",
    "weekDay",
    "startMinute",
    "endMinute",
    "startsOn"
  )
  WHERE NOT "canceledBeforeStart";

CREATE TABLE "LessonOccurrenceRelease" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "scheduleId" UUID NOT NULL,
  "date" DATE NOT NULL,
  "released" BOOLEAN NOT NULL DEFAULT true,
  "updatedById" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "LessonOccurrenceRelease_arenaId_scheduleId_fkey"
    FOREIGN KEY ("arenaId", "scheduleId")
    REFERENCES "LessonSchedule"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "LessonOccurrenceRelease_arenaId_updatedById_fkey"
    FOREIGN KEY ("arenaId", "updatedById")
    REFERENCES "User"("arenaId", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "LessonOccurrenceRelease_arenaId_id_key"
  ON "LessonOccurrenceRelease"("arenaId", "id");

CREATE UNIQUE INDEX "LessonOccurrenceRelease_arenaId_scheduleId_date_key"
  ON "LessonOccurrenceRelease"("arenaId", "scheduleId", "date");

CREATE INDEX "LessonOccurrenceRelease_arenaId_date_idx"
  ON "LessonOccurrenceRelease"("arenaId", "date");

CREATE FUNCTION validate_lesson_occurrence_release()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "LessonSchedule" s
    WHERE s."arenaId" = NEW."arenaId"
      AND s."id" = NEW."scheduleId"
      AND NOT s."canceledBeforeStart"
      AND NEW."date" >= s."startsOn"
      AND (
        s."endsOn" IS NULL
        OR NEW."date" <= s."endsOn"
      )
      AND EXTRACT(DOW FROM NEW."date")::integer = s."weekDay"
  ) THEN
    RAISE EXCEPTION 'Data não corresponde ao horário da aula'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "LessonOccurrenceRelease_validate"
BEFORE INSERT OR UPDATE
ON "LessonOccurrenceRelease"
FOR EACH ROW
EXECUTE FUNCTION validate_lesson_occurrence_release();

COMMIT;
