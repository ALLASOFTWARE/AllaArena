BEGIN;

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'PIX', 'DEBIT_CARD', 'CREDIT_CARD');

-- CreateEnum
CREATE TYPE "CashMovementType" AS ENUM ('RECEIPT', 'PAYMENT', 'SUPPLY', 'WITHDRAWAL', 'REFUND', 'REVERSAL_IN', 'REVERSAL_OUT');

-- CreateTable
CREATE TABLE "CashRegister" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CashRegister_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashSession" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "cashRegisterId" UUID NOT NULL,
    "operatorId" UUID NOT NULL,
    "openingAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "openingKey" VARCHAR(120) NOT NULL,
    "openingNote" TEXT,
    "openedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMPTZ(3),
    "closedById" UUID,
    "closingKey" VARCHAR(120),
    "closingNote" TEXT,

    CONSTRAINT "CashSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashMovement" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "type" "CashMovementType" NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "description" TEXT,
    "reason" TEXT,
    "operationKey" VARCHAR(120) NOT NULL,
    "originalMovementId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashClosingCount" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "expectedAmount" DECIMAL(18,2) NOT NULL,
    "countedAmount" DECIMAL(18,2) NOT NULL,
    "difference" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashClosingCount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CashRegister_arenaId_active_idx" ON "CashRegister"("arenaId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "CashRegister_arenaId_id_key" ON "CashRegister"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CashRegister_arenaId_name_key" ON "CashRegister"("arenaId", "name");

-- CreateIndex
CREATE INDEX "CashSession_arenaId_cashRegisterId_closedAt_idx" ON "CashSession"("arenaId", "cashRegisterId", "closedAt");

-- CreateIndex
CREATE INDEX "CashSession_arenaId_operatorId_closedAt_idx" ON "CashSession"("arenaId", "operatorId", "closedAt");

-- CreateIndex
CREATE INDEX "CashSession_arenaId_openedAt_idx" ON "CashSession"("arenaId", "openedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CashSession_arenaId_id_key" ON "CashSession"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CashSession_arenaId_openingKey_key" ON "CashSession"("arenaId", "openingKey");

-- CreateIndex
CREATE UNIQUE INDEX "CashSession_arenaId_closingKey_key" ON "CashSession"("arenaId", "closingKey");

-- CreateIndex
CREATE INDEX "CashMovement_arenaId_sessionId_createdAt_idx" ON "CashMovement"("arenaId", "sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "CashMovement_arenaId_originalMovementId_idx" ON "CashMovement"("arenaId", "originalMovementId");

-- CreateIndex
CREATE UNIQUE INDEX "CashMovement_arenaId_id_key" ON "CashMovement"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CashMovement_arenaId_operationKey_key" ON "CashMovement"("arenaId", "operationKey");

-- CreateIndex
CREATE UNIQUE INDEX "CashClosingCount_arenaId_sessionId_method_key" ON "CashClosingCount"("arenaId", "sessionId", "method");

-- AddForeignKey
ALTER TABLE "CashRegister" ADD CONSTRAINT "CashRegister_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_arenaId_cashRegisterId_fkey" FOREIGN KEY ("arenaId", "cashRegisterId") REFERENCES "CashRegister"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_arenaId_operatorId_fkey" FOREIGN KEY ("arenaId", "operatorId") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashSession" ADD CONSTRAINT "CashSession_arenaId_closedById_fkey" FOREIGN KEY ("arenaId", "closedById") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_arenaId_sessionId_fkey" FOREIGN KEY ("arenaId", "sessionId") REFERENCES "CashSession"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_arenaId_actorId_fkey" FOREIGN KEY ("arenaId", "actorId") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_arenaId_originalMovementId_fkey" FOREIGN KEY ("arenaId", "originalMovementId") REFERENCES "CashMovement"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashClosingCount" ADD CONSTRAINT "CashClosingCount_arenaId_sessionId_fkey" FOREIGN KEY ("arenaId", "sessionId") REFERENCES "CashSession"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ==================================================
-- RESTRIÇÕES DE INTEGRIDADE — MÓDULO 02
-- ==================================================

-- Identificação obrigatória do caixa.

ALTER TABLE "CashRegister"
ADD CONSTRAINT "CashRegister_name_check"
CHECK (btrim("name") <> '');


-- Somente uma sessão aberta por caixa.

CREATE UNIQUE INDEX "CashSession_one_open_per_register"
ON "CashSession" ("arenaId", "cashRegisterId")
WHERE "closedAt" IS NULL;


-- Somente uma sessão aberta por operador na arena.

CREATE UNIQUE INDEX "CashSession_one_open_per_operator"
ON "CashSession" ("arenaId", "operatorId")
WHERE "closedAt" IS NULL;


-- Saldo inicial válido.

ALTER TABLE "CashSession"
ADD CONSTRAINT "CashSession_opening_amount_check"
CHECK (
  "openingAmount" >= 0
  AND "openingAmount" <> 'NaN'::numeric
);


-- Chave de abertura obrigatória.

ALTER TABLE "CashSession"
ADD CONSTRAINT "CashSession_opening_key_check"
CHECK (btrim("openingKey") <> '');


-- Consistência entre abertura e fechamento.

ALTER TABLE "CashSession"
ADD CONSTRAINT "CashSession_closing_check"
CHECK (
  (
    "closedAt" IS NULL
    AND "closedById" IS NULL
    AND "closingKey" IS NULL
    AND "closingNote" IS NULL
  )
  OR
  (
    "closedAt" IS NOT NULL
    AND "closedById" IS NOT NULL
    AND "closingKey" IS NOT NULL
    AND btrim("closingKey") <> ''
    AND "closedAt" >= "openedAt"
  )
);


-- Movimentações devem ter valor positivo.

ALTER TABLE "CashMovement"
ADD CONSTRAINT "CashMovement_amount_check"
CHECK (
  "amount" > 0
  AND "amount" <> 'NaN'::numeric
);


-- Identificação da operação obrigatória.

ALTER TABLE "CashMovement"
ADD CONSTRAINT "CashMovement_operation_key_check"
CHECK (btrim("operationKey") <> '');


-- Sangria e suprimento são movimentações em dinheiro
-- e exigem justificativa.

ALTER TABLE "CashMovement"
ADD CONSTRAINT "CashMovement_cash_operations_check"
CHECK (
  "type" NOT IN ('SUPPLY', 'WITHDRAWAL')
  OR (
    "method" = 'CASH'
    AND NULLIF(btrim("reason"), '') IS NOT NULL
  )
);


-- Estornos e devoluções precisam referenciar
-- uma movimentação original.

ALTER TABLE "CashMovement"
ADD CONSTRAINT "CashMovement_reversal_check"
CHECK (
  (
    "type" IN ('REFUND', 'REVERSAL_IN', 'REVERSAL_OUT')
    AND "originalMovementId" IS NOT NULL
    AND "originalMovementId" <> "id"
    AND NULLIF(btrim("reason"), '') IS NOT NULL
  )
  OR
  (
    "type" NOT IN ('REFUND', 'REVERSAL_IN', 'REVERSAL_OUT')
    AND "originalMovementId" IS NULL
  )
);


-- A diferença de fechamento deve corresponder
-- exatamente aos valores registrados.

ALTER TABLE "CashClosingCount"
ADD CONSTRAINT "CashClosingCount_difference_check"
CHECK (
  "expectedAmount" <> 'NaN'::numeric
  AND "countedAmount" <> 'NaN'::numeric
  AND "difference" <> 'NaN'::numeric
  AND "difference" = "countedAmount" - "expectedAmount"
);


-- Dinheiro físico não pode ser contado negativamente.

ALTER TABLE "CashClosingCount"
ADD CONSTRAINT "CashClosingCount_cash_amount_check"
CHECK (
  "method" <> 'CASH'
  OR (
    "expectedAmount" >= 0
    AND "countedAmount" >= 0
  )
);

-- Permissões iniciais de caixa somente para proprietários.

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
FROM "Role" r
CROSS JOIN (
    VALUES
    ('cash.read'),
    ('cash.read.all'),
    ('cash.manage'),
    ('cash.open'),
    ('cash.close'),
    ('cash.close.other'),
    ('cash.supply'),
    ('cash.withdraw')
) AS p(permission)
WHERE r."kind" = 'OWNER'
ON CONFLICT ("arenaId", "roleId", "permission")
DO NOTHING;

COMMIT;
