BEGIN;

-- Não inventar períodos anteriores de inatividade.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "ExpenseRule" WHERE NOT "active"
    ) THEN
        RAISE EXCEPTION
            'Existem recorrências inativas sem histórico de pausas';
    END IF;
END;
$$;

CREATE TABLE "ExpenseRulePause" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "pausedOn" DATE NOT NULL,
    "resumedOn" DATE,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseRulePause_pkey"
        PRIMARY KEY ("id"),

    CONSTRAINT "ExpenseRulePause_rule_fkey"
        FOREIGN KEY ("arenaId", "ruleId")
        REFERENCES "ExpenseRule" ("arenaId", "id")
        ON DELETE RESTRICT ON UPDATE CASCADE,

    CONSTRAINT "ExpenseRulePause_dates_check"
        CHECK (
            "resumedOn" IS NULL
            OR "resumedOn" >= "pausedOn"
        )
);

CREATE UNIQUE INDEX "ExpenseRulePause_arenaId_id_key"
ON "ExpenseRulePause" ("arenaId", "id");

CREATE INDEX "ExpenseRulePause_arenaId_ruleId_pausedOn_idx"
ON "ExpenseRulePause" ("arenaId", "ruleId", "pausedOn");

-- Somente uma pausa aberta por recorrência.
CREATE UNIQUE INDEX "ExpenseRulePause_open_key"
ON "ExpenseRulePause" ("arenaId", "ruleId")
WHERE "resumedOn" IS NULL;

CREATE TRIGGER "ExpenseRulePause_00_lock"
BEFORE INSERT OR UPDATE ON "ExpenseRulePause"
FOR EACH ROW
EXECUTE FUNCTION "lock_payable_write"();

CREATE TRIGGER "ExpenseRulePause_no_delete"
BEFORE DELETE ON "ExpenseRulePause"
FOR EACH ROW
EXECUTE FUNCTION "deny_payable_history_change"();

-- Preserva o histórico dos períodos de inatividade.
CREATE FUNCTION "guard_expense_rule_pause"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW."resumedOn" IS NOT NULL OR EXISTS (
            SELECT 1
            FROM "ExpenseRulePause" p
            WHERE p."arenaId" = NEW."arenaId"
              AND p."ruleId" = NEW."ruleId"
              AND (
                  p."resumedOn" IS NULL
                  OR p."resumedOn" > NEW."pausedOn"
              )
        ) THEN
            RAISE EXCEPTION 'Período de inatividade inválido'
            USING ERRCODE = '23514';
        END IF;
    ELSE
        IF ROW(
            NEW."id", NEW."arenaId", NEW."ruleId",
            NEW."pausedOn", NEW."createdAt"
        ) IS DISTINCT FROM ROW(
            OLD."id", OLD."arenaId", OLD."ruleId",
            OLD."pausedOn", OLD."createdAt"
        )
        OR OLD."resumedOn" IS NOT NULL
        OR NEW."resumedOn" IS NULL THEN
            RAISE EXCEPTION 'Histórico de pausa imutável'
            USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER "ExpenseRulePause_guard"
BEFORE INSERT OR UPDATE ON "ExpenseRulePause"
FOR EACH ROW
EXECUTE FUNCTION "guard_expense_rule_pause"();

-- Situação da recorrência e pausa devem ser coerentes.
CREATE FUNCTION "check_expense_rule_pause_state"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    target_rule UUID;
    rule_active BOOLEAN;
    has_open_pause BOOLEAN;
BEGIN
    IF TG_TABLE_NAME = 'ExpenseRule' THEN
        target_rule := NEW."id";
    ELSE
        target_rule := NEW."ruleId";
    END IF;

    SELECT "active" INTO rule_active
    FROM "ExpenseRule"
    WHERE "arenaId" = NEW."arenaId"
      AND "id" = target_rule;

    SELECT EXISTS (
        SELECT 1 FROM "ExpenseRulePause"
        WHERE "arenaId" = NEW."arenaId"
          AND "ruleId" = target_rule
          AND "resumedOn" IS NULL
    ) INTO has_open_pause;

    IF rule_active = has_open_pause THEN
        RAISE EXCEPTION 'Situação incompatível com período de inatividade'
        USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "ExpenseRule_pause_state"
AFTER INSERT OR UPDATE ON "ExpenseRule"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "check_expense_rule_pause_state"();

CREATE CONSTRAINT TRIGGER "ExpenseRulePause_state"
AFTER INSERT OR UPDATE ON "ExpenseRulePause"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "check_expense_rule_pause_state"();

-- Impede geração de novas ocorrências em períodos inativos.
CREATE FUNCTION "guard_expense_occurrence_pause"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "ExpenseRulePause" p
        WHERE p."arenaId" = NEW."arenaId"
          AND p."ruleId" = NEW."ruleId"
          AND NEW."scheduledDue" >= p."pausedOn"
          AND (
              p."resumedOn" IS NULL
              OR NEW."scheduledDue" < p."resumedOn"
          )
    ) THEN
        RAISE EXCEPTION 'Vencimento em período de recorrência inativa'
        USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER "ExpenseOccurrence_01_pause_guard"
BEFORE INSERT ON "ExpenseOccurrence"
FOR EACH ROW
EXECUTE FUNCTION "guard_expense_occurrence_pause"();

COMMIT;