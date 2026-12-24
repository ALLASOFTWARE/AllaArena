BEGIN;

ALTER TABLE "AuditEvent"
  DROP CONSTRAINT "AuditEvent_one_actor_check";

ALTER TABLE "AuditEvent"
ADD CONSTRAINT "AuditEvent_one_actor_check"
CHECK (
    (
        "systemActor" IS NULL
        AND (
            (
                "userId" IS NOT NULL
                AND "arenaId" IS NOT NULL
                AND "platformUserId" IS NULL
            )
            OR (
                "userId" IS NULL
                AND "platformUserId" IS NOT NULL
            )
        )
    )
    OR (
        "systemActor" IS NOT NULL
        AND "arenaId" IS NOT NULL
        AND "userId" IS NULL
        AND "platformUserId" IS NULL
        AND "action" = 'CREATE'
        AND (
            (
                "systemActor" = 'EXPENSE_RECURRENCE'
                AND "entity" IN ('ExpenseOccurrence', 'Payable')
            )
            OR (
                "systemActor" IN ('MEMBERSHIP_RECURRENCE', 'LESSON_RECURRENCE')
                AND "entity" = 'Charge'
            )
        )
    )
);

COMMIT;
