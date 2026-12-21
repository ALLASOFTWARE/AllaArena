BEGIN;

-- Estrutura aditiva. As migrations anteriores permanecem intactas.

CREATE TYPE "ExpenseRecurrenceMode" AS ENUM ('FIXED', 'VARIABLE');

CREATE TYPE "ExpenseFrequency" AS ENUM ('WEEKLY', 'MONTHLY', 'YEARLY');

CREATE TYPE "PayableStatus" AS ENUM ('ACTIVE', 'CANCELED');

CREATE TYPE "PayablePaymentSource" AS ENUM ('CASH_SESSION', 'EXTERNAL');

CREATE TABLE "ExpenseCategory" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExpenseRule" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "description" VARCHAR(300) NOT NULL,
    "beneficiary" VARCHAR(200),
    "mode" "ExpenseRecurrenceMode" NOT NULL,
    "frequency" "ExpenseFrequency" NOT NULL,
    "fixedAmount" DECIMAL(18,2),
    "firstDueDate" DATE NOT NULL,
    "anchorDay" INTEGER,
    "endDate" DATE,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "operationKey" VARCHAR(120) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "ExpenseRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExpenseOccurrence" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "description" VARCHAR(300) NOT NULL,
    "beneficiary" VARCHAR(200),
    "mode" "ExpenseRecurrenceMode" NOT NULL,
    "expectedAmount" DECIMAL(18,2),
    "competenceDate" DATE NOT NULL,
    "scheduledDue" DATE NOT NULL,
    "skippedAt" TIMESTAMPTZ(3),
    "skippedById" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExpenseOccurrence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payable" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "occurrenceId" UUID,
    "createdById" UUID,
    "description" VARCHAR(300) NOT NULL,
    "beneficiary" VARCHAR(200),
    "amount" DECIMAL(18,2) NOT NULL,
    "competenceDate" DATE NOT NULL,
    "dueDate" DATE,
    "status" "PayableStatus" NOT NULL DEFAULT 'ACTIVE',
    "operationKey" VARCHAR(120) NOT NULL,
    "canceledAt" TIMESTAMPTZ(3),
    "canceledById" UUID,
    "cancelReason" TEXT,
    "cancelKey" VARCHAR(120),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "Payable_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayablePayment" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "source" "PayablePaymentSource" NOT NULL,
    "sessionId" UUID,
    "cashMovementId" UUID,
    "movementType" "CashMovementType",
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "note" TEXT,
    "operationKey" VARCHAR(120) NOT NULL,
    "paidAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayablePayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayablePaymentAllocation" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "payableId" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayablePaymentAllocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ExpenseCategory_arenaId_id_key" ON "ExpenseCategory" ("arenaId", "id");

CREATE UNIQUE INDEX "ExpenseCategory_arenaId_name_key" ON "ExpenseCategory" ("arenaId", "name");

CREATE INDEX "ExpenseCategory_arenaId_active_idx" ON "ExpenseCategory" ("arenaId", "active");

CREATE UNIQUE INDEX "ExpenseRule_arenaId_id_key" ON "ExpenseRule" ("arenaId", "id");

CREATE UNIQUE INDEX "ExpenseRule_arenaId_operationKey_key" ON "ExpenseRule" ("arenaId", "operationKey");

CREATE INDEX "ExpenseRule_arenaId_active_firstDueDate_idx" ON "ExpenseRule" ("arenaId", "active", "firstDueDate");

CREATE UNIQUE INDEX "ExpenseOccurrence_arenaId_id_key" ON "ExpenseOccurrence" ("arenaId", "id");

CREATE UNIQUE INDEX "ExpenseOccurrence_rule_period_key" ON "ExpenseOccurrence" ("arenaId", "ruleId", "competenceDate");

CREATE INDEX "ExpenseOccurrence_arenaId_scheduledDue_idx" ON "ExpenseOccurrence" ("arenaId", "scheduledDue");

CREATE UNIQUE INDEX "Payable_arenaId_id_key" ON "Payable" ("arenaId", "id");

CREATE UNIQUE INDEX "Payable_arenaId_operationKey_key" ON "Payable" ("arenaId", "operationKey");

CREATE UNIQUE INDEX "Payable_arenaId_cancelKey_key" ON "Payable" ("arenaId", "cancelKey");

CREATE UNIQUE INDEX "Payable_arenaId_occurrenceId_key" ON "Payable" ("arenaId", "occurrenceId");

CREATE INDEX "Payable_arenaId_status_dueDate_idx" ON "Payable" ("arenaId", "status", "dueDate");

CREATE INDEX "Payable_category_date_idx" ON "Payable" ("arenaId", "categoryId", "competenceDate");

CREATE UNIQUE INDEX "PayablePayment_arenaId_id_key" ON "PayablePayment" ("arenaId", "id");

CREATE UNIQUE INDEX "PayablePayment_arenaId_operationKey_key" ON "PayablePayment" ("arenaId", "operationKey");

CREATE UNIQUE INDEX "PayablePayment_cash_key" ON "PayablePayment" ("arenaId", "cashMovementId");

CREATE UNIQUE INDEX "PayablePayment_cash_identity_key" ON "PayablePayment" ("arenaId", "cashMovementId", "sessionId", "actorId", "method", "amount", "movementType");

CREATE INDEX "PayablePayment_arenaId_paidAt_idx" ON "PayablePayment" ("arenaId", "paidAt");

CREATE INDEX "PayablePayment_session_date_idx" ON "PayablePayment" ("arenaId", "sessionId", "paidAt");

CREATE UNIQUE INDEX "PayableAllocation_arena_id_key" ON "PayablePaymentAllocation" ("arenaId", "id");

CREATE UNIQUE INDEX "PayableAllocation_payment_payable_key" ON "PayablePaymentAllocation" ("arenaId", "paymentId", "payableId");

CREATE INDEX "PayableAllocation_payable_date_idx" ON "PayablePaymentAllocation" ("arenaId", "payableId", "createdAt");

ALTER TABLE "ExpenseCategory" ADD CONSTRAINT "ExpenseCategory_arena_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ExpenseRule" ADD CONSTRAINT "ExpenseRule_arena_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ExpenseRule" ADD CONSTRAINT "ExpenseRule_category_fkey" FOREIGN KEY ("arenaId", "categoryId") REFERENCES "ExpenseCategory" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ExpenseRule" ADD CONSTRAINT "ExpenseRule_creator_fkey" FOREIGN KEY ("arenaId", "createdById") REFERENCES "User" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ExpenseOccurrence" ADD CONSTRAINT "ExpenseOccurrence_rule_fkey" FOREIGN KEY ("arenaId", "ruleId") REFERENCES "ExpenseRule" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ExpenseOccurrence" ADD CONSTRAINT "ExpenseOccurrence_category_fkey" FOREIGN KEY ("arenaId", "categoryId") REFERENCES "ExpenseCategory" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ExpenseOccurrence" ADD CONSTRAINT "ExpenseOccurrence_skip_actor_fkey" FOREIGN KEY ("arenaId", "skippedById") REFERENCES "User" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payable" ADD CONSTRAINT "Payable_arena_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payable" ADD CONSTRAINT "Payable_category_fkey" FOREIGN KEY ("arenaId", "categoryId") REFERENCES "ExpenseCategory" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payable" ADD CONSTRAINT "Payable_occurrence_fkey" FOREIGN KEY ("arenaId", "occurrenceId") REFERENCES "ExpenseOccurrence" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payable" ADD CONSTRAINT "Payable_creator_fkey" FOREIGN KEY ("arenaId", "createdById") REFERENCES "User" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payable" ADD CONSTRAINT "Payable_canceled_by_fkey" FOREIGN KEY ("arenaId", "canceledById") REFERENCES "User" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayablePayment" ADD CONSTRAINT "PayablePayment_arena_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayablePayment" ADD CONSTRAINT "PayablePayment_actor_fkey" FOREIGN KEY ("arenaId", "actorId") REFERENCES "User" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayablePayment" ADD CONSTRAINT "PayablePayment_session_fkey" FOREIGN KEY ("arenaId", "sessionId") REFERENCES "CashSession" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayablePayment" ADD CONSTRAINT "PayablePayment_cash_fkey" FOREIGN KEY ("arenaId", "cashMovementId", "sessionId", "actorId", "method", "amount", "movementType") REFERENCES "CashMovement" ("arenaId", "id", "sessionId", "actorId", "method", "amount", "type") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayablePaymentAllocation" ADD CONSTRAINT "PayableAllocation_payment_fkey" FOREIGN KEY ("arenaId", "paymentId") REFERENCES "PayablePayment" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PayablePaymentAllocation" ADD CONSTRAINT "PayableAllocation_payable_fkey" FOREIGN KEY ("arenaId", "payableId") REFERENCES "Payable" ("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Invariantes comerciais; não há exclusões ou atualizações retroativas.
ALTER TABLE "ExpenseCategory" ADD CONSTRAINT "ExpenseCategory_name_check"
    CHECK (btrim("name") <> '');

ALTER TABLE "ExpenseRule" ADD CONSTRAINT "ExpenseRule_fields_check"
    CHECK (btrim("description") <> ''
       AND ("beneficiary" IS NULL OR btrim("beneficiary") <> '')
       AND ("endDate" IS NULL OR "endDate" >= "firstDueDate")
       AND (("frequency" = 'WEEKLY' AND "anchorDay" IS NULL)
         OR ("frequency" IN ('MONTHLY', 'YEARLY') AND "anchorDay" IS NOT NULL
             AND "anchorDay" BETWEEN 1 AND 31
             AND EXTRACT(DAY FROM "firstDueDate")::integer = LEAST(
                 "anchorDay", EXTRACT(DAY FROM (date_trunc('month', "firstDueDate"::timestamp) + interval '1 month' - interval '1 day'))::integer
             )))
       AND "operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'
       AND (
           ("mode" = 'FIXED' AND "fixedAmount" IS NOT NULL AND "fixedAmount" > 0 AND "fixedAmount" <> 'NaN'::numeric)
           OR ("mode" = 'VARIABLE' AND "fixedAmount" IS NULL)
       ));

ALTER TABLE "ExpenseOccurrence" ADD CONSTRAINT "ExpenseOccurrence_fields_check"
    CHECK (btrim("description") <> ''
       AND ("beneficiary" IS NULL OR btrim("beneficiary") <> '')
       AND (
           ("mode" = 'FIXED' AND "expectedAmount" IS NOT NULL AND "expectedAmount" > 0 AND "expectedAmount" <> 'NaN'::numeric)
           OR ("mode" = 'VARIABLE' AND "expectedAmount" IS NULL)
       )
       AND (("skippedAt" IS NULL AND "skippedById" IS NULL)
          OR ("skippedAt" IS NOT NULL AND "skippedById" IS NOT NULL))
       AND ("skippedAt" IS NULL OR "skippedAt" >= "createdAt"));

ALTER TABLE "Payable" ADD CONSTRAINT "Payable_fields_check"
    CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric
       AND btrim("description") <> ''
       AND ("beneficiary" IS NULL OR btrim("beneficiary") <> '')
       AND ("occurrenceId" IS NOT NULL OR "createdById" IS NOT NULL)
       AND "operationKey" ~ '^[A-Za-z0-9_-]{8,120}$');

ALTER TABLE "Payable" ADD CONSTRAINT "Payable_cancellation_check"
    CHECK (
      ("status" = 'ACTIVE' AND "canceledAt" IS NULL AND "canceledById" IS NULL
         AND "cancelReason" IS NULL AND "cancelKey" IS NULL)
      OR
      ("status" = 'CANCELED' AND "canceledAt" IS NOT NULL AND "canceledById" IS NOT NULL
         AND "cancelKey" IS NOT NULL AND "cancelKey" ~ '^[A-Za-z0-9_-]{8,120}$'
         AND "canceledAt" >= "createdAt")
    );

ALTER TABLE "PayablePayment" ADD CONSTRAINT "PayablePayment_fields_check"
    CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric
       AND "operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'
       AND "paidAt" <= "createdAt"
       AND (
          ("source" = 'EXTERNAL' AND "cashMovementId" IS NULL AND "sessionId" IS NULL AND "movementType" IS NULL)
          OR
          ("source" = 'CASH_SESSION' AND "cashMovementId" IS NOT NULL AND "sessionId" IS NOT NULL
             AND "movementType" IS NOT NULL AND "movementType" = 'PAYMENT')
       ));

ALTER TABLE "PayablePaymentAllocation" ADD CONSTRAINT "PayableAllocation_amount_check"
    CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric);

-- Mesmo lock financeiro por arena do núcleo de recebimentos.
-- O serviço futuro também deverá bloquear a arena ANTES de escrever no caixa.
CREATE FUNCTION "lock_payable_write"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('transaction_isolation') <> 'read committed' THEN
        RAISE EXCEPTION 'Conta a pagar exige transação ReadCommitted' USING ERRCODE = '23514';
    END IF;
    PERFORM 1 FROM "Arena" WHERE "id" = NEW."arenaId" FOR NO KEY UPDATE;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "ExpenseRule_00_lock" BEFORE INSERT OR UPDATE ON "ExpenseRule"
FOR EACH ROW EXECUTE FUNCTION "lock_payable_write"();
CREATE TRIGGER "ExpenseOccurrence_00_lock" BEFORE INSERT OR UPDATE ON "ExpenseOccurrence"
FOR EACH ROW EXECUTE FUNCTION "lock_payable_write"();
CREATE TRIGGER "Payable_00_lock" BEFORE INSERT OR UPDATE ON "Payable"
FOR EACH ROW EXECUTE FUNCTION "lock_payable_write"();
CREATE TRIGGER "PayablePayment_00_lock" BEFORE INSERT ON "PayablePayment"
FOR EACH ROW EXECUTE FUNCTION "lock_payable_write"();
CREATE TRIGGER "PayableAllocation_00_lock" BEFORE INSERT ON "PayablePaymentAllocation"
FOR EACH ROW EXECUTE FUNCTION "lock_payable_write"();

CREATE FUNCTION "deny_payable_history_change"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Histórico de contas a pagar não pode ser excluído ou alterado diretamente' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER "PayablePayment_immutable" BEFORE UPDATE OR DELETE ON "PayablePayment"
FOR EACH ROW EXECUTE FUNCTION "deny_payable_history_change"();
CREATE TRIGGER "PayableAllocation_immutable" BEFORE UPDATE OR DELETE ON "PayablePaymentAllocation"
FOR EACH ROW EXECUTE FUNCTION "deny_payable_history_change"();
CREATE TRIGGER "Payable_no_delete" BEFORE DELETE ON "Payable"
FOR EACH ROW EXECUTE FUNCTION "deny_payable_history_change"();
CREATE TRIGGER "ExpenseOccurrence_no_delete" BEFORE DELETE ON "ExpenseOccurrence"
FOR EACH ROW EXECUTE FUNCTION "deny_payable_history_change"();
CREATE TRIGGER "ExpenseRule_no_delete" BEFORE DELETE ON "ExpenseRule"
FOR EACH ROW EXECUTE FUNCTION "deny_payable_history_change"();

-- A identidade temporal da série é estável depois da primeira ocorrência;
-- mudanças de calendário são tratadas em uma nova série, sem reescrever períodos.
CREATE FUNCTION "guard_expense_rule_identity"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF ROW(NEW."id", NEW."arenaId", NEW."createdById", NEW."operationKey", NEW."createdAt")
       IS DISTINCT FROM
       ROW(OLD."id", OLD."arenaId", OLD."createdById", OLD."operationKey", OLD."createdAt") THEN
        RAISE EXCEPTION 'Identidade da recorrência imutável' USING ERRCODE = '23514';
    END IF;
    IF ROW(NEW."frequency", NEW."firstDueDate", NEW."anchorDay") IS DISTINCT FROM ROW(OLD."frequency", OLD."firstDueDate", OLD."anchorDay")
       AND EXISTS (SELECT 1 FROM "ExpenseOccurrence" WHERE "arenaId" = OLD."arenaId" AND "ruleId" = OLD."id") THEN
        RAISE EXCEPTION 'Recorrência com histórico exige nova série para alterar calendário' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "ExpenseRule_guard_identity" BEFORE UPDATE ON "ExpenseRule"
FOR EACH ROW EXECUTE FUNCTION "guard_expense_rule_identity"();

-- Confere a chave canônica da competência e o vencimento ancorado.
CREATE FUNCTION "validate_expense_occurrence"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    rule_row "ExpenseRule"%ROWTYPE;
    period_start date;
    anchor_day integer;
    last_day integer;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF ROW(NEW."id", NEW."arenaId", NEW."ruleId", NEW."categoryId", NEW."description",
               NEW."beneficiary", NEW."mode", NEW."expectedAmount", NEW."competenceDate", NEW."scheduledDue", NEW."createdAt")
           IS DISTINCT FROM
           ROW(OLD."id", OLD."arenaId", OLD."ruleId", OLD."categoryId", OLD."description",
               OLD."beneficiary", OLD."mode", OLD."expectedAmount", OLD."competenceDate", OLD."scheduledDue", OLD."createdAt")
           OR OLD."skippedAt" IS NOT NULL OR NEW."skippedAt" IS NULL
           OR EXISTS (SELECT 1 FROM "Payable" WHERE "arenaId" = OLD."arenaId" AND "occurrenceId" = OLD."id") THEN
            RAISE EXCEPTION 'Ocorrência histórica não pode ser alterada ou ignorada após gerar conta' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;
    SELECT * INTO rule_row FROM "ExpenseRule" WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."ruleId";
    IF NOT FOUND OR NOT rule_row."active"
        OR ROW(NEW."categoryId", NEW."description", NEW."beneficiary", NEW."mode", NEW."expectedAmount")
            IS DISTINCT FROM ROW(rule_row."categoryId", rule_row."description", rule_row."beneficiary", rule_row."mode", rule_row."fixedAmount")
        OR NEW."scheduledDue" < rule_row."firstDueDate"
        OR (rule_row."endDate" IS NOT NULL AND NEW."scheduledDue" > rule_row."endDate") THEN
        RAISE EXCEPTION 'Ocorrência incompatível com a regra ativa' USING ERRCODE = '23514';
    END IF;

    IF rule_row."frequency" = 'WEEKLY' THEN
        period_start := date_trunc('week', NEW."scheduledDue"::timestamp)::date;
        IF (NEW."scheduledDue" - rule_row."firstDueDate") % 7 <> 0 THEN
            RAISE EXCEPTION 'Dia semanal inválido' USING ERRCODE = '23514';
        END IF;
    ELSE
        period_start := CASE WHEN rule_row."frequency" = 'MONTHLY'
            THEN date_trunc('month', NEW."scheduledDue"::timestamp)::date
            ELSE date_trunc('year', NEW."scheduledDue"::timestamp)::date END;
        anchor_day := rule_row."anchorDay";
        last_day := EXTRACT(DAY FROM (date_trunc('month', NEW."scheduledDue"::timestamp) + interval '1 month' - interval '1 day'))::integer;
        IF EXTRACT(DAY FROM NEW."scheduledDue")::integer <> LEAST(anchor_day, last_day)
           OR (rule_row."frequency" = 'YEARLY' AND EXTRACT(MONTH FROM NEW."scheduledDue") <> EXTRACT(MONTH FROM rule_row."firstDueDate")) THEN
            RAISE EXCEPTION 'Vencimento fora do calendário ancorado' USING ERRCODE = '23514';
        END IF;
    END IF;
    IF NEW."competenceDate" <> period_start THEN
        RAISE EXCEPTION 'Competência de recorrência inválida' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "ExpenseOccurrence_validate" BEFORE INSERT OR UPDATE ON "ExpenseOccurrence"
FOR EACH ROW EXECUTE FUNCTION "validate_expense_occurrence"();

CREATE FUNCTION "guard_payable_write"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    occurrence_row "ExpenseOccurrence"%ROWTYPE;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF ROW(NEW."id", NEW."arenaId", NEW."createdById", NEW."operationKey", NEW."occurrenceId", NEW."createdAt")
           IS DISTINCT FROM
           ROW(OLD."id", OLD."arenaId", OLD."createdById", OLD."operationKey", OLD."occurrenceId", OLD."createdAt")
           OR OLD."status" = 'CANCELED'
           OR EXISTS (SELECT 1 FROM "PayablePaymentAllocation" WHERE "arenaId" = OLD."arenaId" AND "payableId" = OLD."id") THEN
            RAISE EXCEPTION 'Conta a pagar com histórico de pagamento ou cancelamento não pode ser alterada diretamente' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;
    IF NEW."status" <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Conta deve ser criada ativa' USING ERRCODE = '23514';
    END IF;
    IF NEW."occurrenceId" IS NOT NULL THEN
        SELECT * INTO occurrence_row FROM "ExpenseOccurrence" WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."occurrenceId";
        IF NOT FOUND OR occurrence_row."skippedAt" IS NOT NULL
            OR NEW."competenceDate" <> occurrence_row."competenceDate"
            OR NEW."categoryId" <> occurrence_row."categoryId"
            OR (occurrence_row."mode" = 'FIXED' AND NEW."amount" <> occurrence_row."expectedAmount")
            OR (occurrence_row."mode" = 'VARIABLE' AND NEW."createdById" IS NULL) THEN
            RAISE EXCEPTION 'Conta incompatível com a ocorrência' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "Payable_guard" BEFORE INSERT OR UPDATE ON "Payable"
FOR EACH ROW EXECUTE FUNCTION "guard_payable_write"();

-- Regra fixa gera a obrigação no mesmo commit. Lembrete variável não gera
-- Payable nem movimento financeiro enquanto não houver um valor informado.
CREATE FUNCTION "check_fixed_expense_occurrence"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "ExpenseOccurrence" o
        WHERE o."arenaId" = NEW."arenaId" AND o."id" = NEW."id"
            AND o."mode" = 'FIXED' AND o."skippedAt" IS NULL
    ) AND NOT EXISTS (
        SELECT 1 FROM "Payable" p WHERE p."arenaId" = NEW."arenaId" AND p."occurrenceId" = NEW."id"
    ) THEN
        RAISE EXCEPTION 'Ocorrência fixa precisa da conta a pagar correspondente' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE CONSTRAINT TRIGGER "ExpenseOccurrence_fixed_payable_check"
AFTER INSERT OR UPDATE ON "ExpenseOccurrence" DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "check_fixed_expense_occurrence"();

CREATE FUNCTION "validate_payable_payment_cash"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    operator_id uuid;
    closed_at timestamptz;
    movement_at timestamptz;
    balance numeric;
BEGIN
    IF NEW."source" = 'EXTERNAL' THEN RETURN NEW; END IF;
    SELECT "operatorId", "closedAt" INTO operator_id, closed_at FROM "CashSession"
      WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."sessionId" FOR NO KEY UPDATE;
    IF NOT FOUND OR operator_id IS DISTINCT FROM NEW."actorId" OR closed_at IS NOT NULL THEN
        RAISE EXCEPTION 'Pagamento de despesa exige caixa aberto do operador' USING ERRCODE = '23514';
    END IF;
    SELECT "createdAt" INTO movement_at FROM "CashMovement" WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."cashMovementId";
    IF NOT FOUND OR NEW."paidAt" IS DISTINCT FROM movement_at THEN
        RAISE EXCEPTION 'Data de pagamento pelo caixa deve ser a data do movimento' USING ERRCODE = '23514';
    END IF;
    IF NEW."method" = 'CASH' THEN
        SELECT s."openingAmount" + COALESCE((
            SELECT SUM(CASE WHEN m."type" IN ('RECEIPT','SUPPLY','REVERSAL_IN')
                           THEN m."amount" ELSE -m."amount" END)
              FROM "CashMovement" m WHERE m."arenaId" = s."arenaId"
                AND m."sessionId" = s."id" AND m."method" = 'CASH'
        ),0) INTO balance FROM "CashSession" s
        WHERE s."arenaId" = NEW."arenaId" AND s."id" = NEW."sessionId";
        IF balance IS NULL OR balance < 0 THEN
            RAISE EXCEPTION 'Saldo em dinheiro insuficiente para pagar despesa' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "PayablePayment_validate_cash" BEFORE INSERT ON "PayablePayment"
FOR EACH ROW EXECUTE FUNCTION "validate_payable_payment_cash"();

-- Protege movimentos de despesa vinculados, sem alterar os demais tipos
-- ou impor nova política aos movimentos genéricos já existentes.
CREATE FUNCTION "guard_linked_payable_cash_movement"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM "PayablePayment" WHERE "arenaId" = OLD."arenaId" AND "cashMovementId" = OLD."id") THEN
        RAISE EXCEPTION 'Movimento vinculado a pagamento de despesa é imutável' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "CashMovement_payable_immutable" BEFORE UPDATE OR DELETE ON "CashMovement"
FOR EACH ROW EXECUTE FUNCTION "guard_linked_payable_cash_movement"();

-- Pagamento e alocações são escritos atomicamente; valor recebido/pago
-- não é mantido como coluna duplicada na obrigação.
CREATE FUNCTION "check_payable_payment_allocations"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    payment_id uuid;
    payment_amount numeric;
    allocated_amount numeric;
    payable_amount numeric;
    payable_status "PayableStatus";
    total_paid numeric;
BEGIN
    IF TG_TABLE_NAME = 'PayablePayment' THEN
        payment_id := NEW."id";
    ELSE
        payment_id := NEW."paymentId";
    END IF;

    SELECT "amount" INTO payment_amount FROM "PayablePayment"
        WHERE "arenaId" = NEW."arenaId" AND "id" = payment_id FOR NO KEY UPDATE;
    SELECT COALESCE(SUM("amount"),0) INTO allocated_amount FROM "PayablePaymentAllocation"
        WHERE "arenaId" = NEW."arenaId" AND "paymentId" = payment_id;
    IF payment_amount IS NULL OR allocated_amount <> payment_amount THEN
        RAISE EXCEPTION 'Total alocado deve corresponder ao pagamento de despesa' USING ERRCODE = '23514';
    END IF;

    IF TG_TABLE_NAME = 'PayablePaymentAllocation' THEN
        SELECT "amount","status" INTO payable_amount,payable_status FROM "Payable"
            WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."payableId" FOR NO KEY UPDATE;
        SELECT COALESCE(SUM("amount"),0) INTO total_paid FROM "PayablePaymentAllocation"
            WHERE "arenaId" = NEW."arenaId" AND "payableId" = NEW."payableId";
        IF payable_amount IS NULL OR payable_status <> 'ACTIVE' OR total_paid > payable_amount THEN
            RAISE EXCEPTION 'Pagamento de despesa excede saldo ou conta está cancelada' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE CONSTRAINT TRIGGER "PayablePayment_total_check" AFTER INSERT ON "PayablePayment"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_payable_payment_allocations"();
CREATE CONSTRAINT TRIGGER "PayableAllocation_total_check" AFTER INSERT ON "PayablePaymentAllocation"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_payable_payment_allocations"();

-- As permissões serão expostas nos serviços da etapa seguinte.
INSERT INTO "RolePermission" ("id", "arenaId", "roleId", "permission")
SELECT gen_random_uuid(), r."arenaId", r."id", p.permission
FROM "Role" r CROSS JOIN (VALUES
    ('payables.read'), ('payables.create'), ('payables.update'),
    ('payables.cancel'), ('payables.pay'),
    ('expenses.categories.manage'), ('expenses.recurring.manage')
) AS p(permission)
WHERE r."kind" = 'OWNER'
ON CONFLICT ("arenaId", "roleId", "permission") DO NOTHING;

COMMIT;
