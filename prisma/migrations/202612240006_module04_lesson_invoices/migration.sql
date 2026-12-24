BEGIN;

ALTER TABLE "LessonEnrollment"
  ADD COLUMN "firstMonthAmount" DECIMAL(18,2);

ALTER TABLE "LessonEnrollment"
  ADD CONSTRAINT "LessonEnrollment_firstMonthAmount_check"
  CHECK (
    "firstMonthAmount" IS NULL
    OR (
      "billingKind" = 'MONTHLY'
      AND "firstMonthAmount" > 0
      AND "firstMonthAmount" <> 'NaN'::numeric
    )
  );

ALTER TABLE "ChargeOrigin"
  ADD COLUMN "lessonEnrollmentId" UUID,
  ADD COLUMN "lessonCompetenceDate" DATE;

ALTER TABLE "ChargeOrigin"
  ADD CONSTRAINT "ChargeOrigin_arenaId_lessonEnrollmentId_fkey"
  FOREIGN KEY ("arenaId", "lessonEnrollmentId")
  REFERENCES "LessonEnrollment"("arenaId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "ChargeOrigin_lesson_month_key"
  ON "ChargeOrigin"(
    "arenaId",
    "lessonEnrollmentId",
    "lessonCompetenceDate"
  );

ALTER TABLE "ChargeOrigin"
  ADD CONSTRAINT "ChargeOrigin_lesson_check"
  CHECK (
    (
      "kind" = 'LESSON_ENROLLMENT'
      AND "lessonEnrollmentId" IS NOT NULL
      AND "lessonCompetenceDate" IS NOT NULL
      AND "lessonCompetenceDate" =
        date_trunc(
          'month',
          "lessonCompetenceDate"::timestamp
        )::date
    )
    OR (
      "kind" <> 'LESSON_ENROLLMENT'
      AND "lessonEnrollmentId" IS NULL
      AND "lessonCompetenceDate" IS NULL
    )
  );

ALTER TABLE "Charge"
  ADD CONSTRAINT "Charge_lesson_category_check"
  CHECK (
    "originKind" <> 'LESSON_ENROLLMENT'
    OR (
      "category" = 'TUITION'
      AND "clientId" IS NOT NULL
      AND "dueDate" IS NOT NULL
      AND "installment" = 1
      AND "competenceDate" =
        date_trunc(
          'month',
          "competenceDate"::timestamp
        )::date
    )
  );

CREATE UNIQUE INDEX "Charge_one_per_lesson_origin"
  ON "Charge"("arenaId", "originId")
  WHERE "originKind" = 'LESSON_ENROLLMENT';

CREATE FUNCTION "verify_lesson_enrollment_origin"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "Charge" c
    JOIN "LessonEnrollment" e
      ON e."arenaId" = NEW."arenaId"
      AND e."id" = NEW."lessonEnrollmentId"
    WHERE c."arenaId" = NEW."arenaId"
      AND c."originId" = NEW."id"
      AND c."clientId" = e."clientId"
      AND c."competenceDate" = NEW."lessonCompetenceDate"
      AND e."billingKind" = 'MONTHLY'
      AND e."status" <> 'CANCELED'
      AND NEW."lessonCompetenceDate" >=
        date_trunc('month', e."startDate"::timestamp)::date
      AND (
        e."endDate" IS NULL
        OR NEW."lessonCompetenceDate" <=
          date_trunc('month', e."endDate"::timestamp)::date
      )
  ) THEN
    RAISE EXCEPTION 'Mensalidade de aula sem cobrança correspondente'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "ChargeOrigin_lesson_consistency"
AFTER INSERT ON "ChargeOrigin"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
WHEN (NEW."kind" = 'LESSON_ENROLLMENT')
EXECUTE FUNCTION "verify_lesson_enrollment_origin"();

CREATE TRIGGER "ChargeOrigin_lesson_immutable"
BEFORE UPDATE OR DELETE ON "ChargeOrigin"
FOR EACH ROW
WHEN (OLD."kind" = 'LESSON_ENROLLMENT')
EXECUTE FUNCTION "prevent_payment_history_change"();

CREATE TRIGGER "Charge_lesson_immutable"
BEFORE UPDATE OR DELETE ON "Charge"
FOR EACH ROW
WHEN (OLD."originKind" = 'LESSON_ENROLLMENT')
EXECUTE FUNCTION "guard_membership_charge"();

COMMIT;
