BEGIN;

ALTER TABLE "ChargeOrigin"
  ADD COLUMN "lessonSessionDate" DATE,
  ADD COLUMN "lessonStartMinute" INTEGER;

ALTER TABLE "ChargeOrigin"
  DROP CONSTRAINT "ChargeOrigin_lesson_check";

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
      AND "lessonSessionDate" IS NULL
      AND "lessonStartMinute" IS NULL
    )
    OR (
      "kind" = 'LESSON_SESSION'
      AND "lessonEnrollmentId" IS NOT NULL
      AND "lessonCompetenceDate" IS NULL
      AND "lessonSessionDate" IS NOT NULL
      AND "lessonStartMinute" IS NOT NULL
      AND "lessonStartMinute" BETWEEN 0 AND 1439
      AND "createdById" IS NOT NULL
    )
    OR (
      "kind" NOT IN ('LESSON_ENROLLMENT', 'LESSON_SESSION')
      AND "lessonEnrollmentId" IS NULL
      AND "lessonCompetenceDate" IS NULL
      AND "lessonSessionDate" IS NULL
      AND "lessonStartMinute" IS NULL
    )
  );

CREATE UNIQUE INDEX "ChargeOrigin_lesson_session_key"
  ON "ChargeOrigin"(
    "arenaId",
    "lessonEnrollmentId",
    "lessonSessionDate",
    "lessonStartMinute"
  );

ALTER TABLE "Charge"
  ADD CONSTRAINT "Charge_lesson_session_category_check"
  CHECK (
    (
      "originKind" = 'LESSON_SESSION'
      AND "category" = 'LESSON'
      AND "clientId" IS NOT NULL
      AND "dueDate" IS NOT NULL
      AND "dueDate" >= "competenceDate"
      AND "installment" = 1
    )
    OR (
      "originKind" <> 'LESSON_SESSION'
      AND "category" <> 'LESSON'
    )
  );

CREATE UNIQUE INDEX "Charge_one_per_lesson_session_origin"
  ON "Charge"("arenaId", "originId")
  WHERE "originKind" = 'LESSON_SESSION';

CREATE FUNCTION "verify_lesson_session_origin"()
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
      AND c."originKind" = 'LESSON_SESSION'
      AND c."clientId" = e."clientId"
      AND c."amount" = e."amount"
      AND c."competenceDate" = NEW."lessonSessionDate"
      AND e."billingKind" = 'PER_CLASS'
      AND e."status" <> 'CANCELED'
      AND NEW."lessonSessionDate" >= e."startDate"
      AND (
        e."endDate" IS NULL
        OR NEW."lessonSessionDate" <= e."endDate"
      )
      AND (
        NEW."lessonSessionDate"::timestamp
          + NEW."lessonStartMinute" * INTERVAL '1 minute'
      ) <= (
        CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo'
      )

  ) THEN
    RAISE EXCEPTION 'Cobrança incompatível com a aula avulsa'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "ChargeOrigin_lesson_session_consistency"
AFTER INSERT OR UPDATE ON "ChargeOrigin"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
WHEN (NEW."kind" = 'LESSON_SESSION')
EXECUTE FUNCTION "verify_lesson_session_origin"();

CREATE TRIGGER "ChargeOrigin_lesson_session_immutable"
BEFORE UPDATE OR DELETE ON "ChargeOrigin"
FOR EACH ROW
WHEN (OLD."kind" = 'LESSON_SESSION')
EXECUTE FUNCTION "prevent_payment_history_change"();

CREATE TRIGGER "Charge_lesson_session_immutable"
BEFORE UPDATE OR DELETE ON "Charge"
FOR EACH ROW
WHEN (OLD."originKind" = 'LESSON_SESSION')
EXECUTE FUNCTION "guard_membership_charge"();

COMMIT;
