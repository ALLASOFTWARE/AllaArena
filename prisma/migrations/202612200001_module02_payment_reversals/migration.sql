BEGIN;

-- Estorno é um registro compensatório, sem modificar o pagamento original.
CREATE TABLE "PaymentReversal" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "cashMovementId" UUID NOT NULL,
    "movementType" "CashMovementType" NOT NULL DEFAULT 'REVERSAL_OUT',
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "reason" VARCHAR(1000) NOT NULL,
    "operationKey" VARCHAR(120) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentReversal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PaymentReversal_amount_check" CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric),
    CONSTRAINT "PaymentReversal_type_check" CHECK ("movementType" = 'REVERSAL_OUT'),
    CONSTRAINT "PaymentReversal_reason_check" CHECK (btrim("reason") <> ''),
    CONSTRAINT "PaymentReversal_operation_key_check" CHECK ("operationKey" ~ '^[A-Za-z0-9_-]{8,120}$')
);

CREATE TABLE "PaymentReversalAllocation" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "reversalId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "chargeId" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentReversalAllocation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PaymentReversalAllocation_amount_check" CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric)
);

CREATE UNIQUE INDEX "PaymentReversal_arenaId_id_key" ON "PaymentReversal"("arenaId", "id");
CREATE UNIQUE INDEX "PaymentReversal_payment_identity_key" ON "PaymentReversal"("arenaId", "id", "paymentId");
CREATE UNIQUE INDEX "PaymentReversal_arenaId_operationKey_key" ON "PaymentReversal"("arenaId", "operationKey");
CREATE UNIQUE INDEX "PaymentReversal_cash_identity_key" ON "PaymentReversal"("arenaId", "cashMovementId", "sessionId", "actorId", "method", "amount", "movementType");
CREATE INDEX "PaymentReversal_payment_date_idx" ON "PaymentReversal"("arenaId", "paymentId", "createdAt");
CREATE INDEX "PaymentReversal_session_date_idx" ON "PaymentReversal"("arenaId", "sessionId", "createdAt");
CREATE UNIQUE INDEX "PaymentReversalAllocation_charge_key" ON "PaymentReversalAllocation"("arenaId", "reversalId", "chargeId");
CREATE INDEX "PaymentReversalAllocation_original_idx" ON "PaymentReversalAllocation"("arenaId", "paymentId", "chargeId");

ALTER TABLE "PaymentReversal" ADD CONSTRAINT "PaymentReversal_arena_fkey"
    FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentReversal" ADD CONSTRAINT "PaymentReversal_payment_fkey"
    FOREIGN KEY ("arenaId", "paymentId") REFERENCES "Payment"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentReversal" ADD CONSTRAINT "PaymentReversal_session_fkey"
    FOREIGN KEY ("arenaId", "sessionId") REFERENCES "CashSession"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentReversal" ADD CONSTRAINT "PaymentReversal_actor_fkey"
    FOREIGN KEY ("arenaId", "actorId") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentReversal" ADD CONSTRAINT "PaymentReversal_cash_fkey"
    FOREIGN KEY ("arenaId", "cashMovementId", "sessionId", "actorId", "method", "amount", "movementType")
    REFERENCES "CashMovement"("arenaId", "id", "sessionId", "actorId", "method", "amount", "type")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentReversalAllocation" ADD CONSTRAINT "PaymentReversalAllocation_reversal_fkey"
    FOREIGN KEY ("arenaId", "reversalId", "paymentId") REFERENCES "PaymentReversal"("arenaId", "id", "paymentId")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentReversalAllocation" ADD CONSTRAINT "PaymentReversalAllocation_original_fkey"
    FOREIGN KEY ("arenaId", "paymentId", "chargeId") REFERENCES "PaymentAllocation"("arenaId", "paymentId", "chargeId")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- Não introduz saldos negativos por reversões acumuladas.
-- A view centraliza o cálculo líquido; o histórico original continua intacto.
CREATE VIEW "PaymentAllocationBalance" AS
SELECT
    a."arenaId",
    a."id" AS "allocationId",
    a."paymentId",
    a."chargeId",
    a."amount" AS "originalAmount",
    COALESCE(r."amount", 0) AS "reversedAmount",
    a."amount" - COALESCE(r."amount", 0) AS "netAmount"
FROM "PaymentAllocation" a
LEFT JOIN (
    SELECT "arenaId", "paymentId", "chargeId", SUM("amount") AS "amount"
    FROM "PaymentReversalAllocation"
    GROUP BY "arenaId", "paymentId", "chargeId"
) r USING ("arenaId", "paymentId", "chargeId");

-- Todos os registros permanecem append-only.
CREATE TRIGGER "PaymentReversal_immutable_history"
BEFORE UPDATE OR DELETE ON "PaymentReversal"
FOR EACH ROW EXECUTE FUNCTION "prevent_payment_history_change"();

CREATE TRIGGER "PaymentReversalAllocation_immutable_history"
BEFORE UPDATE OR DELETE ON "PaymentReversalAllocation"
FOR EACH ROW EXECUTE FUNCTION "prevent_payment_history_change"();

-- O movimento vinculado ao estorno não pode ser alterado ou excluído.
CREATE TRIGGER "CashMovement_reversal_immutable_history"
BEFORE UPDATE OR DELETE ON "CashMovement"
FOR EACH ROW WHEN (OLD."type" = 'REVERSAL_OUT')
EXECUTE FUNCTION "prevent_payment_history_change"();

-- Serializa os estornos com as operações financeiras e os fechamentos
-- que já bloqueiam a linha da arena. Exige uma leitura atual após o lock.
CREATE FUNCTION "lock_payment_reversal_write"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('transaction_isolation') <> 'read committed' THEN
        RAISE EXCEPTION 'Estorno exige transação ReadCommitted' USING ERRCODE = '23514';
    END IF;

    PERFORM 1 FROM "Arena"
    WHERE "id" = NEW."arenaId"
    FOR NO KEY UPDATE;

    RETURN NEW;
END;
$$;

CREATE TRIGGER "PaymentReversal_lock"
BEFORE INSERT ON "PaymentReversal"
FOR EACH ROW EXECUTE FUNCTION "lock_payment_reversal_write"();

CREATE TRIGGER "PaymentReversalAllocation_lock"
BEFORE INSERT ON "PaymentReversalAllocation"
FOR EACH ROW EXECUTE FUNCTION "lock_payment_reversal_write"();

-- Confere a identidade do pagamento original e o caixa de destino.
-- O serviço deve ter registrado o movimento dentro da mesma transação.
CREATE FUNCTION "validate_payment_reversal_context"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    source_movement uuid;
    source_method "PaymentMethod";
    movement_original uuid;
    movement_reason text;
    session_operator uuid;
    session_closed timestamptz;
    physical_balance numeric;
BEGIN
    SELECT p."cashMovementId", p."method"
      INTO source_movement, source_method
      FROM "Payment" p
      WHERE p."arenaId" = NEW."arenaId" AND p."id" = NEW."paymentId";

    SELECT m."originalMovementId", m."reason"
      INTO movement_original, movement_reason
      FROM "CashMovement" m
      WHERE m."arenaId" = NEW."arenaId" AND m."id" = NEW."cashMovementId";

    IF source_movement IS NULL
       OR movement_original IS DISTINCT FROM source_movement
       OR source_method IS DISTINCT FROM NEW."method"
       OR movement_reason IS DISTINCT FROM NEW."reason" THEN
        RAISE EXCEPTION 'Estorno incompatível com o pagamento original' USING ERRCODE = '23514';
    END IF;

    SELECT s."operatorId", s."closedAt"
      INTO session_operator, session_closed
      FROM "CashSession" s
      WHERE s."arenaId" = NEW."arenaId" AND s."id" = NEW."sessionId"
      FOR NO KEY UPDATE;

    IF session_operator IS DISTINCT FROM NEW."actorId" OR session_closed IS NOT NULL THEN
        RAISE EXCEPTION 'Estorno exige caixa aberto do operador' USING ERRCODE = '23514';
    END IF;

    -- Dinheiro físico não pode ficar negativo, nem inviabilizar o fechamento.
    -- O movimento de estorno já está presente nesta transação.
    IF NEW."method" = 'CASH' THEN
        SELECT s."openingAmount" + COALESCE((
            SELECT SUM(CASE
                WHEN m."type" IN ('RECEIPT', 'SUPPLY', 'REVERSAL_IN') THEN m."amount"
                ELSE -m."amount" END)
            FROM "CashMovement" m
            WHERE m."arenaId" = NEW."arenaId" AND m."sessionId" = NEW."sessionId"
              AND m."method" = 'CASH'
        ), 0)
        INTO physical_balance
        FROM "CashSession" s
        WHERE s."arenaId" = NEW."arenaId" AND s."id" = NEW."sessionId";

        IF physical_balance IS NULL OR physical_balance < 0 THEN
            RAISE EXCEPTION 'Saldo em dinheiro insuficiente para estorno' USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- Ordenação alfabética dos triggers BEFORE: lock antes de validar contexto.
CREATE TRIGGER "PaymentReversal_validate_context"
BEFORE INSERT ON "PaymentReversal"
FOR EACH ROW EXECUTE FUNCTION "validate_payment_reversal_context"();

-- Igualdade entre valor estornado e alocações, com teto por pagamento e cobrança.
CREATE FUNCTION "check_payment_reversal_allocation_total"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    reversal_id uuid;
    reversal_amount numeric;
    allocated_amount numeric;
    original_amount numeric;
    original_payment_id uuid;
    total_reversed numeric;
BEGIN
    IF TG_TABLE_NAME = 'PaymentReversal' THEN
        reversal_id := NEW."id";
    ELSE
        reversal_id := NEW."reversalId";
    END IF;

    SELECT r."amount", r."paymentId"
      INTO reversal_amount, original_payment_id
      FROM "PaymentReversal" r
      WHERE r."arenaId" = NEW."arenaId" AND r."id" = reversal_id;

    SELECT p."amount" INTO original_amount
      FROM "Payment" p
      WHERE p."arenaId" = NEW."arenaId" AND p."id" = original_payment_id
      FOR NO KEY UPDATE;

    SELECT COALESCE(SUM(a."amount"), 0) INTO allocated_amount
      FROM "PaymentReversalAllocation" a
      WHERE a."arenaId" = NEW."arenaId" AND a."reversalId" = reversal_id;

    IF reversal_amount IS NULL OR allocated_amount <> reversal_amount THEN
        RAISE EXCEPTION 'Total alocado deve corresponder ao estorno' USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM(r."amount"), 0) INTO total_reversed
      FROM "PaymentReversal" r
      WHERE r."arenaId" = NEW."arenaId" AND r."paymentId" = original_payment_id;

    IF original_amount IS NULL OR total_reversed > original_amount OR EXISTS (
        SELECT 1 FROM "PaymentAllocationBalance" b
        WHERE b."arenaId" = NEW."arenaId" AND b."paymentId" = original_payment_id
          AND b."netAmount" < 0
    ) THEN
        RAISE EXCEPTION 'Estorno excede o valor disponível do pagamento ou da alocação'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "PaymentReversal_total_check"
AFTER INSERT ON "PaymentReversal"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION "check_payment_reversal_allocation_total"();

CREATE CONSTRAINT TRIGGER "PaymentReversalAllocation_total_check"
AFTER INSERT ON "PaymentReversalAllocation"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION "check_payment_reversal_allocation_total"();

-- Uma saída de estorno vinculada a recebimento precisa do registro compensatório.
CREATE FUNCTION "check_cash_payment_reversal"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "Payment" p
        WHERE p."arenaId" = NEW."arenaId" AND p."cashMovementId" = NEW."originalMovementId"
    ) AND NOT EXISTS (
        SELECT 1 FROM "PaymentReversal" r
        WHERE r."arenaId" = NEW."arenaId" AND r."cashMovementId" = NEW."id"
    ) THEN
        RAISE EXCEPTION 'Estorno de recebimento sem registro correspondente' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "CashMovement_payment_reversal_check"
AFTER INSERT ON "CashMovement"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (NEW."type" = 'REVERSAL_OUT')
EXECUTE FUNCTION "check_cash_payment_reversal"();

-- O teto de recebimento passa a considerar o valor líquido de estornos.
-- O trigger original permanece instalado; nenhuma migration antiga é editada.
CREATE OR REPLACE FUNCTION "check_charge_allocation_balance"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    charge_amount numeric;
    charge_status "ChargeStatus";
    allocated_amount numeric;
BEGIN
    SELECT "amount", "status" INTO charge_amount, charge_status
    FROM "Charge"
    WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."chargeId"
    FOR NO KEY UPDATE;

    SELECT COALESCE(SUM("netAmount"), 0) INTO allocated_amount
    FROM "PaymentAllocationBalance"
    WHERE "arenaId" = NEW."arenaId" AND "chargeId" = NEW."chargeId";

    IF charge_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'Não é permitido receber cobrança cancelada' USING ERRCODE = '23514';
    END IF;

    IF allocated_amount > charge_amount THEN
        RAISE EXCEPTION 'O valor recebido ultrapassa o valor da cobrança' USING ERRCODE = '23514';
    END IF;

    IF allocated_amount < 0 THEN
        RAISE EXCEPTION 'O valor líquido recebido não pode ser negativo' USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

-- Não habilita endpoint nesta etapa. A permissão será utilizada na etapa do serviço.
INSERT INTO "RolePermission" ("id", "arenaId", "roleId", "permission")
SELECT gen_random_uuid(), r."arenaId", r."id", 'payments.reverse'
FROM "Role" r
WHERE r."kind" = 'OWNER'
ON CONFLICT ("arenaId", "roleId", "permission") DO NOTHING;

COMMIT;
