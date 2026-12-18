BEGIN;

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "cashMovementId" UUID NOT NULL,
    "movementType" "CashMovementType" NOT NULL DEFAULT 'RECEIPT',
    "payerClientId" UUID,
    "payerName" VARCHAR(200),
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "tenderedAmount" DECIMAL(18,2) NOT NULL,
    "changeAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "note" TEXT,
    "operationKey" VARCHAR(120) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAllocation" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "chargeId" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Payment_arenaId_payerClientId_createdAt_idx" ON "Payment"("arenaId", "payerClientId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_arenaId_sessionId_createdAt_idx" ON "Payment"("arenaId", "sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_arenaId_method_createdAt_idx" ON "Payment"("arenaId", "method", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_arenaId_createdAt_idx" ON "Payment"("arenaId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_arenaId_id_key" ON "Payment"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_arenaId_operationKey_key" ON "Payment"("arenaId", "operationKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_cash_movement_identity_key" ON "Payment"("arenaId", "cashMovementId", "sessionId", "actorId", "method", "amount", "movementType");

-- CreateIndex
CREATE INDEX "PaymentAllocation_arenaId_chargeId_createdAt_idx" ON "PaymentAllocation"("arenaId", "chargeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAllocation_arenaId_id_key" ON "PaymentAllocation"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAllocation_arenaId_paymentId_chargeId_key" ON "PaymentAllocation"("arenaId", "paymentId", "chargeId");

-- CreateIndex
CREATE UNIQUE INDEX "CashMovement_payment_identity_key" ON "CashMovement"("arenaId", "id", "sessionId", "actorId", "method", "amount", "type");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_arenaId_sessionId_fkey" FOREIGN KEY ("arenaId", "sessionId") REFERENCES "CashSession"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_arenaId_actorId_fkey" FOREIGN KEY ("arenaId", "actorId") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_arenaId_payerClientId_fkey" FOREIGN KEY ("arenaId", "payerClientId") REFERENCES "Client"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_arenaId_cashMovementId_sessionId_actorId_method_am_fkey" FOREIGN KEY ("arenaId", "cashMovementId", "sessionId", "actorId", "method", "amount", "movementType") REFERENCES "CashMovement"("arenaId", "id", "sessionId", "actorId", "method", "amount", "type") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_arenaId_paymentId_fkey" FOREIGN KEY ("arenaId", "paymentId") REFERENCES "Payment"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_arenaId_chargeId_fkey" FOREIGN KEY ("arenaId", "chargeId") REFERENCES "Charge"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================
-- INTEGRIDADE DOS PAGAMENTOS
-- ============================================================

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_amount_check"
CHECK (
  "amount" > 0
  AND "amount" <> 'NaN'::numeric
);

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_tendered_amount_check"
CHECK (
  "tenderedAmount" >= "amount"
  AND "tenderedAmount" <> 'NaN'::numeric
);

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_change_amount_check"
CHECK (
  "changeAmount" >= 0
  AND "changeAmount" <> 'NaN'::numeric
  AND "tenderedAmount" - "changeAmount" = "amount"
);

-- Troco somente em dinheiro.

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_change_method_check"
CHECK (
  "method" = 'CASH'
  OR "changeAmount" = 0
);

-- Pagamento recebido exige movimento de entrada.

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_movement_type_check"
CHECK (
  "movementType" = 'RECEIPT'
);

-- Identificação do pagador.

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_payer_check"
CHECK (
  (
    "payerClientId" IS NOT NULL
    OR "payerName" IS NOT NULL
  )
  AND (
    "payerName" IS NULL
    OR length(btrim("payerName")) > 0
  )
);

-- Idempotência.

ALTER TABLE "Payment"
ADD CONSTRAINT "Payment_operation_key_check"
CHECK (
  "operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'
);

-- Cada alocação deve representar valor positivo.

ALTER TABLE "PaymentAllocation"
ADD CONSTRAINT "PaymentAllocation_amount_check"
CHECK (
  "amount" > 0
  AND "amount" <> 'NaN'::numeric
);

-- ============================================================
-- CONFERÊNCIA DO TOTAL ALOCADO
-- ============================================================

CREATE FUNCTION "check_payment_allocation_total"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  payment_id uuid;
  arena_id uuid;
  payment_amount numeric;
  allocated_amount numeric;
BEGIN
  arena_id := NEW."arenaId";

  IF TG_TABLE_NAME = 'Payment' THEN
    payment_id := NEW."id";
  ELSE
    payment_id := NEW."paymentId";
  END IF;

  SELECT "amount"
  INTO payment_amount
  FROM "Payment"
  WHERE "arenaId" = arena_id
    AND "id" = payment_id
  FOR NO KEY UPDATE;

  SELECT COALESCE(SUM("amount"), 0)
  INTO allocated_amount
  FROM "PaymentAllocation"
  WHERE "arenaId" = arena_id
    AND "paymentId" = payment_id;

  IF allocated_amount <> payment_amount THEN
    RAISE EXCEPTION
      'O total alocado deve corresponder ao pagamento'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "Payment_allocation_total_check"
AFTER INSERT ON "Payment"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "check_payment_allocation_total"();

CREATE CONSTRAINT TRIGGER "PaymentAllocation_total_check"
AFTER INSERT ON "PaymentAllocation"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "check_payment_allocation_total"();

-- ============================================================
-- PROTEÇÃO CONTRA RECEBIMENTO ACIMA DA COBRANÇA
-- ============================================================

CREATE FUNCTION "check_charge_allocation_balance"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  charge_amount numeric;
  charge_status "ChargeStatus";
  allocated_amount numeric;
BEGIN
  SELECT "amount", "status"
  INTO charge_amount, charge_status
  FROM "Charge"
  WHERE "arenaId" = NEW."arenaId"
    AND "id" = NEW."chargeId"
  FOR NO KEY UPDATE;

  SELECT COALESCE(SUM("amount"), 0)
  INTO allocated_amount
  FROM "PaymentAllocation"
  WHERE "arenaId" = NEW."arenaId"
    AND "chargeId" = NEW."chargeId";

  IF charge_status <> 'ACTIVE' THEN
    RAISE EXCEPTION
      'Não é permitido receber cobrança cancelada'
      USING ERRCODE = '23514';
  END IF;

  IF allocated_amount > charge_amount THEN
    RAISE EXCEPTION
      'O valor recebido ultrapassa o valor da cobrança'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "PaymentAllocation_balance_check"
AFTER INSERT ON "PaymentAllocation"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "check_charge_allocation_balance"();

-- ============================================================
-- PROTEÇÃO DO HISTÓRICO FINANCEIRO
-- ============================================================

CREATE FUNCTION "prevent_payment_history_change"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION
    'O histórico de pagamentos não pode ser alterado ou excluído'
    USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER "Payment_immutable_history"
BEFORE UPDATE OR DELETE ON "Payment"
FOR EACH ROW
EXECUTE FUNCTION "prevent_payment_history_change"();

CREATE TRIGGER "PaymentAllocation_immutable_history"
BEFORE UPDATE OR DELETE ON "PaymentAllocation"
FOR EACH ROW
EXECUTE FUNCTION "prevent_payment_history_change"();

-- Impede cancelamento ou alteração do valor
-- de uma cobrança que já possui recebimentos.

CREATE FUNCTION "protect_paid_charge"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF (
    NEW."status" = 'CANCELED'
    OR NEW."amount" <> OLD."amount"
  )
  AND EXISTS (
    SELECT 1
    FROM "PaymentAllocation"
    WHERE "arenaId" = OLD."arenaId"
      AND "chargeId" = OLD."id"
  ) THEN
    RAISE EXCEPTION
      'Cobrança com recebimentos exige compensação financeira'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "Charge_protect_received_amount"
BEFORE UPDATE OF "status", "amount" ON "Charge"
FOR EACH ROW
EXECUTE FUNCTION "protect_paid_charge"();

-- Todo movimento de recebimento deve possuir pagamento.

CREATE FUNCTION "check_cash_receipt_payment"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "Payment"
    WHERE "arenaId" = NEW."arenaId"
      AND "cashMovementId" = NEW."id"
  ) THEN
    RAISE EXCEPTION
      'Recebimento sem pagamento correspondente'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "CashMovement_receipt_payment_check"
AFTER INSERT ON "CashMovement"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
WHEN (NEW."type" = 'RECEIPT')
EXECUTE FUNCTION "check_cash_receipt_payment"();

-- ============================================================
-- PERMISSÕES FINANCEIRAS
-- ============================================================

INSERT INTO "RolePermission" (
  "id",
  "arenaId",
  "roleId",
  "permission"
)
SELECT
  gen_random_uuid(),
  r."arenaId",
  r."id",
  p.permission
FROM "Role" AS r
CROSS JOIN (
  VALUES
    ('payments.read'),
    ('payments.receive')
) AS p(permission)
WHERE r."kind" = 'OWNER'
ON CONFLICT (
  "arenaId",
  "roleId",
  "permission"
)
DO NOTHING;

COMMIT;
