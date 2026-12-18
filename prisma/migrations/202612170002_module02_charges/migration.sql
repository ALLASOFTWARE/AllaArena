BEGIN;

-- CreateEnum
CREATE TYPE "ChargeOriginKind" AS ENUM ('MANUAL');

-- CreateEnum
CREATE TYPE "ChargeCategory" AS ENUM ('CONSUMPTION', 'MEMBERSHIP', 'TUITION', 'COURT_RENTAL', 'DAY_USE', 'OTHER');

-- CreateEnum
CREATE TYPE "ChargeStatus" AS ENUM ('ACTIVE', 'CANCELED');

-- CreateTable
CREATE TABLE "ChargeOrigin" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "kind" "ChargeOriginKind" NOT NULL,
    "operationKey" VARCHAR(120) NOT NULL,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChargeOrigin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Charge" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "originId" UUID NOT NULL,
    "originKind" "ChargeOriginKind" NOT NULL,
    "clientId" UUID,
    "debtorKey" VARCHAR(36) NOT NULL,
    "installment" INTEGER NOT NULL DEFAULT 1,
    "category" "ChargeCategory" NOT NULL,
    "description" VARCHAR(300) NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "competenceDate" DATE NOT NULL,
    "dueDate" DATE,
    "status" "ChargeStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "canceledAt" TIMESTAMPTZ(3),
    "canceledById" UUID,
    "cancelReason" TEXT,
    "cancelKey" VARCHAR(120),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Charge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChargeOrigin_arenaId_kind_createdAt_idx" ON "ChargeOrigin"("arenaId", "kind", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChargeOrigin_arenaId_id_key" ON "ChargeOrigin"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ChargeOrigin_arenaId_id_kind_key" ON "ChargeOrigin"("arenaId", "id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "ChargeOrigin_arenaId_operationKey_key" ON "ChargeOrigin"("arenaId", "operationKey");

-- CreateIndex
CREATE INDEX "Charge_arenaId_clientId_status_idx" ON "Charge"("arenaId", "clientId", "status");

-- CreateIndex
CREATE INDEX "Charge_arenaId_status_dueDate_idx" ON "Charge"("arenaId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "Charge_arenaId_category_competenceDate_idx" ON "Charge"("arenaId", "category", "competenceDate");

-- CreateIndex
CREATE INDEX "Charge_arenaId_createdAt_idx" ON "Charge"("arenaId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Charge_arenaId_id_key" ON "Charge"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Charge_arenaId_originId_installment_debtorKey_key" ON "Charge"("arenaId", "originId", "installment", "debtorKey");

-- CreateIndex
CREATE UNIQUE INDEX "Charge_arenaId_cancelKey_key" ON "Charge"("arenaId", "cancelKey");

-- AddForeignKey
ALTER TABLE "ChargeOrigin" ADD CONSTRAINT "ChargeOrigin_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChargeOrigin" ADD CONSTRAINT "ChargeOrigin_arenaId_createdById_fkey" FOREIGN KEY ("arenaId", "createdById") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_arenaId_originId_originKind_fkey" FOREIGN KEY ("arenaId", "originId", "originKind") REFERENCES "ChargeOrigin"("arenaId", "id", "kind") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_arenaId_clientId_fkey" FOREIGN KEY ("arenaId", "clientId") REFERENCES "Client"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_arenaId_canceledById_fkey" FOREIGN KEY ("arenaId", "canceledById") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================
-- INTEGRIDADE FINANCEIRA DAS COBRANÇAS
-- ============================================================

-- Origem com chave de operação válida.

ALTER TABLE "ChargeOrigin"
ADD CONSTRAINT "ChargeOrigin_operationKey_check"
CHECK (
  "operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'
);

-- Cobranças manuais exigem um usuário responsável.

ALTER TABLE "ChargeOrigin"
ADD CONSTRAINT "ChargeOrigin_manual_actor_check"
CHECK (
  "kind" <> 'MANUAL'
  OR "createdById" IS NOT NULL
);

-- Toda cobrança deve possuir valor positivo e finito.

ALTER TABLE "Charge"
ADD CONSTRAINT "Charge_amount_check"
CHECK (
  "amount" > 0
  AND "amount" <> 'NaN'::numeric
);

-- Descrição obrigatória.

ALTER TABLE "Charge"
ADD CONSTRAINT "Charge_description_check"
CHECK (
  length(btrim("description")) > 0
);

-- Controle de parcelas e versões.

ALTER TABLE "Charge"
ADD CONSTRAINT "Charge_installment_check"
CHECK ("installment" >= 1);

ALTER TABLE "Charge"
ADD CONSTRAINT "Charge_version_check"
CHECK ("version" >= 1);

-- A chave do devedor deve corresponder ao cliente real.
-- ANONYMOUS fica reservado aos fluxos futuros autorizados.

ALTER TABLE "Charge"
ADD CONSTRAINT "Charge_debtorKey_check"
CHECK (
  "debtorKey" = COALESCE(
    "clientId"::text,
    'ANONYMOUS'
  )
);

-- Cobranças manuais devem ser identificadas e avulsas.

ALTER TABLE "Charge"
ADD CONSTRAINT "Charge_manual_origin_check"
CHECK (
  "originKind" <> 'MANUAL'
  OR (
    "clientId" IS NOT NULL
    AND "category" = 'OTHER'
    AND "installment" = 1
  )
);

-- Uma origem manual não pode gerar duas cobranças.

CREATE UNIQUE INDEX "Charge_one_per_manual_origin"
ON "Charge" ("arenaId", "originId")
WHERE "originKind" = 'MANUAL';

-- Consistência do histórico de cancelamento.

ALTER TABLE "Charge"
ADD CONSTRAINT "Charge_cancellation_check"
CHECK (
  (
    "status" = 'ACTIVE'
    AND "canceledAt" IS NULL
    AND "canceledById" IS NULL
    AND "cancelReason" IS NULL
    AND "cancelKey" IS NULL
  )
  OR
  (
    "status" = 'CANCELED'
    AND "canceledAt" IS NOT NULL
    AND "canceledAt" >= "createdAt"
    AND "canceledById" IS NOT NULL
    AND "cancelReason" IS NOT NULL
    AND length(btrim("cancelReason")) > 0
    AND "cancelKey" IS NOT NULL
    AND "cancelKey" ~ '^[A-Za-z0-9_-]{8,120}$'
  )
);

-- ============================================================
-- PERMISSÕES DOS PROPRIETÁRIOS EXISTENTES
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
    ('charges.read'),
    ('charges.create'),
    ('charges.cancel')
) AS p(permission)
WHERE r."kind" = 'OWNER'
ON CONFLICT (
  "arenaId",
  "roleId",
  "permission"
)
DO NOTHING;

COMMIT;
