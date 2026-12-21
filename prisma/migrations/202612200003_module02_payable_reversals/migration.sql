BEGIN;

-- Sem reescrever pagamentos já existentes. Caso exista uma correção avulsa
-- anterior vinculada a uma despesa, exigir conciliação antes da migração.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "PayablePayment" p
        JOIN "CashMovement" m ON m."arenaId" = p."arenaId"
          AND m."originalMovementId" = p."cashMovementId"
    ) THEN
        RAISE EXCEPTION 'Há correções avulsas de despesas que exigem conciliação prévia' USING ERRCODE = '23514';
    END IF;
END;
$$;

CREATE TABLE "PayablePaymentReversal" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "source" "PayablePaymentSource" NOT NULL,
    "sessionId" UUID,
    "cashMovementId" UUID,
    "movementType" "CashMovementType",
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "reason" VARCHAR(1000),
    "operationKey" VARCHAR(120) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayablePaymentReversal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PayableReversal_fields_check" CHECK (
        "amount" > 0 AND "amount" <> 'NaN'::numeric
        AND ("reason" IS NULL OR btrim("reason") <> '')
        AND "operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'
        AND (
            ("source" = 'EXTERNAL' AND "sessionId" IS NULL
              AND "cashMovementId" IS NULL AND "movementType" IS NULL)
            OR
            ("source" = 'CASH_SESSION' AND "sessionId" IS NOT NULL
              AND "cashMovementId" IS NOT NULL AND "movementType" IS NOT NULL
              AND "movementType" = 'REVERSAL_IN')
        )
    )
);

CREATE TABLE "PayablePaymentReversalAllocation" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "reversalId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "payableId" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayablePaymentReversalAllocation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PayableReversalAllocation_amount_check"
        CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric)
);

CREATE UNIQUE INDEX "PayableReversal_arena_id_key" ON "PayablePaymentReversal"("arenaId", "id");
CREATE UNIQUE INDEX "PayableReversal_payment_identity_key" ON "PayablePaymentReversal"("arenaId", "id", "paymentId");
CREATE UNIQUE INDEX "PayableReversal_operation_key" ON "PayablePaymentReversal"("arenaId", "operationKey");
CREATE UNIQUE INDEX "PayableReversal_cash_key" ON "PayablePaymentReversal"("arenaId", "cashMovementId");
CREATE UNIQUE INDEX "PayableReversal_cash_identity_key" ON "PayablePaymentReversal"("arenaId", "cashMovementId", "sessionId", "actorId", "method", "amount", "movementType");
CREATE INDEX "PayableReversal_payment_date_idx" ON "PayablePaymentReversal"("arenaId", "paymentId", "createdAt");
CREATE INDEX "PayableReversal_session_date_idx" ON "PayablePaymentReversal"("arenaId", "sessionId", "createdAt");
CREATE UNIQUE INDEX "PayableReversalAllocation_arena_id_key" ON "PayablePaymentReversalAllocation"("arenaId", "id");
CREATE UNIQUE INDEX "PayableReversalAllocation_payable_key" ON "PayablePaymentReversalAllocation"("arenaId", "reversalId", "payableId");
CREATE INDEX "PayableReversalAllocation_original_idx" ON "PayablePaymentReversalAllocation"("arenaId", "paymentId", "payableId");

ALTER TABLE "PayablePaymentReversal" ADD CONSTRAINT "PayableReversal_arena_fkey"
    FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayablePaymentReversal" ADD CONSTRAINT "PayableReversal_payment_fkey"
    FOREIGN KEY ("arenaId", "paymentId") REFERENCES "PayablePayment"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayablePaymentReversal" ADD CONSTRAINT "PayableReversal_actor_fkey"
    FOREIGN KEY ("arenaId", "actorId") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayablePaymentReversal" ADD CONSTRAINT "PayableReversal_session_fkey"
    FOREIGN KEY ("arenaId", "sessionId") REFERENCES "CashSession"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayablePaymentReversal" ADD CONSTRAINT "PayableReversal_cash_fkey"
    FOREIGN KEY ("arenaId", "cashMovementId", "sessionId", "actorId", "method", "amount", "movementType")
    REFERENCES "CashMovement"("arenaId", "id", "sessionId", "actorId", "method", "amount", "type")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayablePaymentReversalAllocation" ADD CONSTRAINT "PayableReversalAllocation_reversal_fkey"
    FOREIGN KEY ("arenaId", "reversalId", "paymentId")
    REFERENCES "PayablePaymentReversal"("arenaId", "id", "paymentId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayablePaymentReversalAllocation" ADD CONSTRAINT "PayableReversalAllocation_original_fkey"
    FOREIGN KEY ("arenaId", "paymentId", "payableId")
    REFERENCES "PayablePaymentAllocation"("arenaId", "paymentId", "payableId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Fonte única do valor pago líquido por alocação. Mantém o bruto disponível.
CREATE VIEW "PayablePaymentAllocationBalance" AS
SELECT a."arenaId", a."id" AS "allocationId", a."paymentId", a."payableId",
       a."amount" AS "originalAmount", COALESCE(r."amount", 0) AS "reversedAmount",
       a."amount" - COALESCE(r."amount", 0) AS "netAmount"
FROM "PayablePaymentAllocation" a
LEFT JOIN (
    SELECT "arenaId", "paymentId", "payableId", SUM("amount") AS "amount"
    FROM "PayablePaymentReversalAllocation"
    GROUP BY "arenaId", "paymentId", "payableId"
) r USING ("arenaId", "paymentId", "payableId");

-- Reaproveita o mesmo bloqueio financeiro e a política de histórico append-only.
CREATE TRIGGER "PayableReversal_00_lock" BEFORE INSERT ON "PayablePaymentReversal"
FOR EACH ROW EXECUTE FUNCTION "lock_payable_write"();
CREATE TRIGGER "PayableReversalAllocation_00_lock" BEFORE INSERT ON "PayablePaymentReversalAllocation"
FOR EACH ROW EXECUTE FUNCTION "lock_payable_write"();
CREATE TRIGGER "PayableReversal_immutable" BEFORE UPDATE OR DELETE ON "PayablePaymentReversal"
FOR EACH ROW EXECUTE FUNCTION "deny_payable_history_change"();
CREATE TRIGGER "PayableReversalAllocation_immutable" BEFORE UPDATE OR DELETE ON "PayablePaymentReversalAllocation"
FOR EACH ROW EXECUTE FUNCTION "deny_payable_history_change"();

-- O estorno não pode mudar a origem/modalidade. Se for pelo caixa, usa o
-- caixa atual do ator, nunca uma sessão já fechada, com referência original.
CREATE FUNCTION "validate_payable_reversal_context"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    original "PayablePayment"%ROWTYPE;
    movement "CashMovement"%ROWTYPE;
    session_operator uuid;
    session_closed timestamptz;
BEGIN
    SELECT * INTO original FROM "PayablePayment"
        WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."paymentId";
    IF NOT FOUND OR original."source" IS DISTINCT FROM NEW."source"
        OR original."method" IS DISTINCT FROM NEW."method"
        OR NEW."createdAt" < original."createdAt" THEN
        RAISE EXCEPTION 'Estorno de despesa incompatível com o pagamento original' USING ERRCODE = '23514';
    END IF;

    IF NEW."source" = 'EXTERNAL' THEN RETURN NEW; END IF;

    SELECT s."operatorId", s."closedAt" INTO session_operator, session_closed
    FROM "CashSession" s WHERE s."arenaId" = NEW."arenaId" AND s."id" = NEW."sessionId"
    FOR NO KEY UPDATE;
    IF NOT FOUND OR session_operator IS DISTINCT FROM NEW."actorId" OR session_closed IS NOT NULL THEN
        RAISE EXCEPTION 'Estorno de despesa exige caixa aberto do operador' USING ERRCODE = '23514';
    END IF;

    SELECT * INTO movement FROM "CashMovement"
        WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."cashMovementId";
    IF NOT FOUND OR movement."originalMovementId" IS DISTINCT FROM original."cashMovementId"
        OR movement."reason" IS DISTINCT FROM COALESCE(NEW."reason", 'Estorno de pagamento de despesa')
        OR movement."createdAt" IS DISTINCT FROM NEW."createdAt" THEN
        RAISE EXCEPTION 'Movimento incompatível com estorno de despesa' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "PayableReversal_validate_context" BEFORE INSERT ON "PayablePaymentReversal"
FOR EACH ROW EXECUTE FUNCTION "validate_payable_reversal_context"();

-- O total do cabeçalho e sua distribuição são validados ao commit. A FK
-- composta já garante que cada destino pertence ao pagamento original.
CREATE FUNCTION "check_payable_reversal_allocations"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    reversal_id uuid;
    original_id uuid;
    original_amount numeric;
    reversal_amount numeric;
    allocated_amount numeric;
    total_reversed numeric;
BEGIN
    IF TG_TABLE_NAME = 'PayablePaymentReversal' THEN
        reversal_id := NEW."id";
    ELSE
        reversal_id := NEW."reversalId";
    END IF;
    SELECT "amount", "paymentId" INTO reversal_amount, original_id FROM "PayablePaymentReversal"
        WHERE "arenaId" = NEW."arenaId" AND "id" = reversal_id;
    SELECT "amount" INTO original_amount FROM "PayablePayment"
        WHERE "arenaId" = NEW."arenaId" AND "id" = original_id FOR NO KEY UPDATE;
    SELECT COALESCE(SUM("amount"), 0) INTO allocated_amount FROM "PayablePaymentReversalAllocation"
        WHERE "arenaId" = NEW."arenaId" AND "reversalId" = reversal_id;
    IF reversal_amount IS NULL OR reversal_amount <> allocated_amount THEN
        RAISE EXCEPTION 'Total alocado deve corresponder ao estorno de despesa' USING ERRCODE = '23514';
    END IF;
    SELECT COALESCE(SUM("amount"), 0) INTO total_reversed FROM "PayablePaymentReversal"
        WHERE "arenaId" = NEW."arenaId" AND "paymentId" = original_id;
    IF original_amount IS NULL OR total_reversed > original_amount OR EXISTS (
        SELECT 1 FROM "PayablePaymentAllocationBalance"
        WHERE "arenaId" = NEW."arenaId" AND "paymentId" = original_id AND "netAmount" < 0
    ) THEN
        RAISE EXCEPTION 'Estorno de despesa excede pagamento ou alocação original' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "PayableReversal_total_check" AFTER INSERT ON "PayablePaymentReversal"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_payable_reversal_allocations"();
CREATE CONSTRAINT TRIGGER "PayableReversalAllocation_total_check" AFTER INSERT ON "PayablePaymentReversalAllocation"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_payable_reversal_allocations"();

-- O pagamento original é preservado; pagamentos posteriores agora podem
-- recompor a obrigação após o estorno, sem ultrapassar o saldo líquido.
CREATE OR REPLACE FUNCTION "check_payable_payment_allocations"()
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
        SELECT COALESCE(SUM("netAmount"),0) INTO total_paid FROM "PayablePaymentAllocationBalance"
            WHERE "arenaId" = NEW."arenaId" AND "payableId" = NEW."payableId";
        IF payable_amount IS NULL OR payable_status <> 'ACTIVE' OR total_paid > payable_amount OR total_paid < 0 THEN
            RAISE EXCEPTION 'Pagamento de despesa excede saldo ou conta está cancelada' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- Estende o trigger já existente, sem modificar os demais movimentos.
CREATE OR REPLACE FUNCTION "guard_linked_payable_cash_movement"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM "PayablePayment" WHERE "arenaId" = OLD."arenaId" AND "cashMovementId" = OLD."id")
       OR EXISTS (SELECT 1 FROM "PayablePaymentReversal" WHERE "arenaId" = OLD."arenaId" AND "cashMovementId" = OLD."id") THEN
        RAISE EXCEPTION 'Movimento vinculado a pagamento ou estorno de despesa é imutável' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

-- Uma correção de movimento PAYMENT vinculado a despesa deve ter estorno
-- correspondente, inclusive se o vínculo original for criado no mesmo commit.
-- Serializa também correções diretas de movimentos de saída PAYMENT,
-- sem alterar o comportamento de correções de recebimentos.
CREATE FUNCTION "lock_payable_cash_correction"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "CashMovement"
        WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."originalMovementId"
          AND "type" = 'PAYMENT'
    ) THEN
        IF current_setting('transaction_isolation') <> 'read committed' THEN
            RAISE EXCEPTION 'Correção de pagamento exige transação ReadCommitted' USING ERRCODE = '23514';
        END IF;
        PERFORM 1 FROM "Arena" WHERE "id" = NEW."arenaId" FOR NO KEY UPDATE;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "CashMovement_00_payable_correction_lock" BEFORE INSERT OR UPDATE ON "CashMovement"
FOR EACH ROW WHEN (NEW."originalMovementId" IS NOT NULL)
EXECUTE FUNCTION "lock_payable_cash_correction"();

CREATE FUNCTION "check_linked_payable_cash_reversals"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    source_movement_id uuid;
BEGIN
    IF TG_TABLE_NAME = 'PayablePayment' THEN
        source_movement_id := NEW."cashMovementId";
    ELSE
        -- Lê a versão atual: o evento pode ser de INSERT seguido por UPDATE.
        SELECT "originalMovementId" INTO source_movement_id FROM "CashMovement"
            WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."id";
    END IF;
    IF source_movement_id IS NULL THEN RETURN NEW; END IF;

    IF EXISTS (
        SELECT 1 FROM "PayablePayment" p
        JOIN "CashMovement" m ON m."arenaId" = p."arenaId" AND m."originalMovementId" = p."cashMovementId"
        WHERE p."arenaId" = NEW."arenaId" AND p."cashMovementId" = source_movement_id
        AND NOT EXISTS (
            SELECT 1 FROM "PayablePaymentReversal" r
            WHERE r."arenaId" = m."arenaId" AND r."cashMovementId" = m."id"
            AND r."paymentId" = p."id" AND m."type" = 'REVERSAL_IN'
        )
    ) THEN
        RAISE EXCEPTION 'Correção de caixa de despesa sem estorno correspondente' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "CashMovement_payable_reversal_check" AFTER INSERT OR UPDATE ON "CashMovement"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (NEW."originalMovementId" IS NOT NULL)
EXECUTE FUNCTION "check_linked_payable_cash_reversals"();
CREATE CONSTRAINT TRIGGER "PayablePayment_cash_reversal_check" AFTER INSERT ON "PayablePayment"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (NEW."cashMovementId" IS NOT NULL)
EXECUTE FUNCTION "check_linked_payable_cash_reversals"();

-- A permissão somente será utilizada quando o serviço estiver pronto.
INSERT INTO "RolePermission" ("id", "arenaId", "roleId", "permission")
SELECT gen_random_uuid(), r."arenaId", r."id", 'payables.reverse'
FROM "Role" r WHERE r."kind" = 'OWNER'
ON CONFLICT ("arenaId", "roleId", "permission") DO NOTHING;

COMMIT;
