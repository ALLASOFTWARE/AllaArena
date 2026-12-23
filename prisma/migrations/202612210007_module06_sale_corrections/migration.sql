BEGIN;
CREATE TYPE "SalesCorrectionKind" AS ENUM ('REVERSE', 'REOPEN');
CREATE TABLE "SalesCorrection" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "orderId" UUID NOT NULL,
  "replacementOrderId" UUID,
  "actorId" UUID NOT NULL,
  "kind" "SalesCorrectionKind" NOT NULL,
  "reason" VARCHAR(500) NOT NULL CHECK (btrim("reason") <> ''),
  "refundedAmount" DECIMAL(18,2) NOT NULL CHECK ("refundedAmount" >= 0 AND "refundedAmount" <> 'NaN'::numeric),
  "operationKey" VARCHAR(120) NOT NULL CHECK ("operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'),
  "requestHash" VARCHAR(64) NOT NULL CHECK ("requestHash" ~ '^[0-9a-f]{64}$'),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesCorrection_order_fkey" FOREIGN KEY ("arenaId","orderId") REFERENCES "SalesOrder"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesCorrection_replacement_fkey" FOREIGN KEY ("arenaId","replacementOrderId") REFERENCES "SalesOrder"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesCorrection_actor_fkey" FOREIGN KEY ("arenaId","actorId") REFERENCES "User"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("arenaId","id"), UNIQUE ("arenaId","orderId"), UNIQUE ("arenaId","replacementOrderId"), UNIQUE ("arenaId","operationKey"),
  CHECK (("kind" = 'REOPEN') = ("replacementOrderId" IS NOT NULL)),
  CHECK ("orderId" IS DISTINCT FROM "replacementOrderId")
);
CREATE TRIGGER "SalesCorrection_lock" BEFORE INSERT ON "SalesCorrection" FOR EACH ROW EXECUTE FUNCTION "lock_stock_write"();
CREATE TRIGGER "SalesCorrection_immutable" BEFORE UPDATE OR DELETE ON "SalesCorrection" FOR EACH ROW EXECUTE FUNCTION "prevent_payment_history_change"();

ALTER TABLE "PaymentReversal" ADD COLUMN "saleCorrectionId" UUID;
ALTER TABLE "PaymentReversal" ADD CONSTRAINT "PaymentReversal_sale_correction_fkey" FOREIGN KEY ("arenaId","saleCorrectionId") REFERENCES "SalesCorrection"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "PaymentReversal_sale_correction_idx" ON "PaymentReversal" ("arenaId","saleCorrectionId");
ALTER TABLE "StockMovement" ADD COLUMN "saleCorrectionId" UUID;
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_sale_correction_fkey" FOREIGN KEY ("arenaId","saleCorrectionId") REFERENCES "SalesCorrection"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_correction_source_check" CHECK (("kind" = 'SALE_REVERSAL') = ("saleCorrectionId" IS NOT NULL));
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_quantity_check";
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_quantity_check" CHECK (
  "quantity" <> 0 AND "quantity" <> 'NaN'::numeric AND
  (("kind" IN ('INITIAL','ENTRY','SALE_REVERSAL') AND "quantity" > 0) OR ("kind" IN ('EXIT','SALE') AND "quantity" < 0) OR "kind" = 'ADJUSTMENT')
);
CREATE UNIQUE INDEX "StockMovement_correction_product_key" ON "StockMovement" ("arenaId","saleCorrectionId","productId") WHERE "saleCorrectionId" IS NOT NULL;

-- Apenas uma correção de venda fechada autoriza o cancelamento das suas cobranças.
DROP TRIGGER "Charge_sale_immutable" ON "Charge";
CREATE FUNCTION "guard_sale_charge_correction"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Histórico da venda imutável' USING ERRCODE = '23514';
  END IF;
  IF OLD."status" <> 'ACTIVE' OR NEW."status" <> 'CANCELED' OR NEW."version" <> OLD."version" + 1
    OR (to_jsonb(NEW) - ARRAY['status','version','canceledAt','canceledById','cancelReason','cancelKey','updatedAt'])
       IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status','version','canceledAt','canceledById','cancelReason','cancelKey','updatedAt'])
    OR NOT EXISTS (
      SELECT 1 FROM "SalesOrderShare" s JOIN "SalesCorrection" x ON x."arenaId"=s."arenaId" AND x."orderId"=s."orderId"
      WHERE s."arenaId"=OLD."arenaId" AND s."originId"=OLD."originId" AND x."actorId"=NEW."canceledById" AND x."reason"=NEW."cancelReason"
    ) OR EXISTS (
      SELECT 1 FROM "PaymentAllocationBalance" b WHERE b."arenaId"=OLD."arenaId" AND b."chargeId"=OLD."id" AND b."netAmount"<>0
    ) THEN
    RAISE EXCEPTION 'Cancelamento de cobrança de venda exige correção integral' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER "Charge_sale_immutable" BEFORE UPDATE OR DELETE ON "Charge"
FOR EACH ROW WHEN (OLD."originKind" = 'SALE') EXECUTE FUNCTION "guard_sale_charge_correction"();

-- Mantém a proteção anterior para cobranças comuns; a exceção só vale
-- para o cancelamento de venda reconciliado pelo guard acima.
CREATE OR REPLACE FUNCTION "protect_paid_charge"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."originKind" = 'SALE' AND OLD."status" = 'ACTIVE' AND NEW."status" = 'CANCELED'
     AND NEW."amount" = OLD."amount" AND EXISTS (
       SELECT 1 FROM "SalesOrderShare" s JOIN "SalesCorrection" x ON x."arenaId"=s."arenaId" AND x."orderId"=s."orderId"
       WHERE s."arenaId"=OLD."arenaId" AND s."originId"=OLD."originId"
     ) AND NOT EXISTS (
       SELECT 1 FROM "PaymentAllocationBalance" b WHERE b."arenaId"=OLD."arenaId" AND b."chargeId"=OLD."id" AND b."netAmount"<>0
     ) THEN RETURN NEW; END IF;
  IF (NEW."status"='CANCELED' OR NEW."amount"<>OLD."amount") AND EXISTS (
    SELECT 1 FROM "PaymentAllocation" WHERE "arenaId"=OLD."arenaId" AND "chargeId"=OLD."id"
  ) THEN RAISE EXCEPTION 'Cobrança com recebimentos exige compensação financeira' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION "guard_sale_receipt_reversal"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original_sale UUID; corrected_sale UUID;
BEGIN
  SELECT "saleOrderId" INTO original_sale FROM "Payment" WHERE "arenaId"=NEW."arenaId" AND "id"=NEW."paymentId";
  IF NEW."saleCorrectionId" IS NOT NULL THEN
    SELECT "orderId" INTO corrected_sale FROM "SalesCorrection" WHERE "arenaId"=NEW."arenaId" AND "id"=NEW."saleCorrectionId" AND "actorId"=NEW."actorId";
    IF corrected_sale IS NULL OR (original_sale IS NOT NULL AND original_sale<>corrected_sale) THEN
      RAISE EXCEPTION 'Estorno fora da correção de venda' USING ERRCODE = '23514';
    END IF;
  ELSIF original_sale IS NOT NULL THEN
    RAISE EXCEPTION 'Estorno de venda exige fluxo da comanda' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END; $$;
-- Mesmo em pagamentos mistos, a correção só pode estornar alocações da venda.
CREATE FUNCTION "guard_correction_allocation"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE correction UUID;
BEGIN
  SELECT "saleCorrectionId" INTO correction FROM "PaymentReversal" WHERE "arenaId"=NEW."arenaId" AND "id"=NEW."reversalId";
  IF correction IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "SalesCorrection" x JOIN "SalesOrderShare" s ON s."arenaId"=x."arenaId" AND s."orderId"=x."orderId"
    JOIN "Charge" c ON c."arenaId"=s."arenaId" AND c."originId"=s."originId"
    WHERE x."arenaId"=NEW."arenaId" AND x."id"=correction AND c."id"=NEW."chargeId"
  ) THEN RAISE EXCEPTION 'Alocação fora da correção de venda' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER "PaymentReversalAllocation_sale_correction" BEFORE INSERT ON "PaymentReversalAllocation" FOR EACH ROW EXECUTE FUNCTION "guard_correction_allocation"();

-- Preserva todos os invariantes financeiros do fechamento; somente o status compensado pode mudar.
CREATE OR REPLACE FUNCTION "verify_sale_order"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target UUID;
  sid UUID;
  current_order "SalesOrder"%ROWTYPE;
  item_total NUMERIC;
  portion_total NUMERIC;
BEGIN
  IF TG_TABLE_NAME = 'SalesOrder' THEN target := NEW."id";
  ELSIF TG_TABLE_NAME IN ('StockMovement','Payment') THEN target := NEW."saleOrderId";
  ELSE target := NEW."orderId"; END IF;
  IF target IS NULL THEN RETURN NEW; END IF;
  sid := NEW."arenaId";
  SELECT * INTO current_order FROM "SalesOrder" WHERE "arenaId" = sid AND "id" = target;
  SELECT COALESCE(SUM("amount"),0) INTO item_total FROM "SalesOrderItem" WHERE "arenaId" = sid AND "orderId" = target AND "active";
  IF item_total <> current_order."total" THEN RAISE EXCEPTION 'Total de itens incompatível' USING ERRCODE = '23514'; END IF;
  IF current_order."status" <> 'CLOSED' THEN
    IF EXISTS (SELECT 1 FROM "SalesOrderShare" WHERE "arenaId" = sid AND "orderId" = target)
      OR EXISTS (SELECT 1 FROM "StockMovement" WHERE "arenaId" = sid AND "saleOrderId" = target)
      OR EXISTS (SELECT 1 FROM "Payment" WHERE "arenaId" = sid AND "saleOrderId" = target) THEN
      RAISE EXCEPTION 'Comanda não fechada não pode ter efeitos financeiros ou de estoque' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "SalesOrderItem" WHERE "arenaId" = sid AND "orderId" = target AND "active") THEN
    RAISE EXCEPTION 'Comanda fechada sem itens' USING ERRCODE = '23514';
  END IF;
  SELECT COALESCE(SUM("amount"),0) INTO portion_total FROM "SalesOrderShare" WHERE "arenaId" = sid AND "orderId" = target;
  IF portion_total <> item_total THEN RAISE EXCEPTION 'Rateio incompleto' USING ERRCODE = '23514'; END IF;
  IF EXISTS (
    WITH i AS (
      SELECT "productId", SUM("quantity") AS qty FROM "SalesOrderItem"
      WHERE "arenaId" = sid AND "orderId" = target AND "active" GROUP BY "productId"
    ), m AS (
      SELECT "productId", -SUM("quantity") AS qty FROM "StockMovement" WHERE "arenaId" = sid AND "saleOrderId" = target GROUP BY "productId"
    )
    SELECT 1 FROM i FULL JOIN m USING ("productId") WHERE i.qty IS DISTINCT FROM m.qty
  ) THEN RAISE EXCEPTION 'Baixa de estoque incompatível' USING ERRCODE = '23514'; END IF;
  IF EXISTS (
    SELECT 1 FROM "SalesOrderShare" s
    LEFT JOIN "ChargeOrigin" o ON o."arenaId" = s."arenaId" AND o."id" = s."originId"
    LEFT JOIN "Charge" c ON c."arenaId" = s."arenaId" AND c."originId" = s."originId"
    WHERE s."arenaId" = sid AND s."orderId" = target AND (
      o."kind" IS DISTINCT FROM 'SALE'::"ChargeOriginKind" OR c."id" IS NULL OR c."clientId" IS DISTINCT FROM s."clientId"
      OR c."amount" IS DISTINCT FROM s."amount" OR (c."status" <> 'ACTIVE' AND NOT EXISTS (SELECT 1 FROM "SalesCorrection" x WHERE x."arenaId"=sid AND x."orderId"=target))
      OR s."paidAtClose" <> COALESCE((SELECT SUM(a."amount") FROM "PaymentAllocation" a JOIN "Payment" p
        ON p."arenaId" = a."arenaId" AND p."id" = a."paymentId"
        WHERE a."arenaId" = sid AND a."chargeId" = c."id" AND p."saleOrderId" = target),0)
    )
  ) THEN RAISE EXCEPTION 'Rateio financeiro incompatível' USING ERRCODE = '23514'; END IF;
  IF EXISTS (
    SELECT 1 FROM "Payment" p LEFT JOIN "PaymentAllocation" a ON a."arenaId" = p."arenaId" AND a."paymentId" = p."id"
      LEFT JOIN "Charge" c ON c."arenaId" = a."arenaId" AND c."id" = a."chargeId"
      LEFT JOIN "SalesOrderShare" s ON s."arenaId" = c."arenaId" AND s."originId" = c."originId"
    WHERE p."arenaId" = sid AND p."saleOrderId" = target AND (s."orderId" IS DISTINCT FROM target OR p."payerClientId" IS DISTINCT FROM s."clientId" OR p."actorId" IS DISTINCT FROM current_order."endedById")
  ) THEN RAISE EXCEPTION 'Pagamento não corresponde à venda' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END; $$;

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

    IF charge_status <> 'ACTIVE' AND NOT (allocated_amount=0 AND EXISTS (
        SELECT 1 FROM "Charge" c JOIN "SalesOrderShare" s ON s."arenaId"=c."arenaId" AND s."originId"=c."originId"
        JOIN "SalesCorrection" x ON x."arenaId"=s."arenaId" AND x."orderId"=s."orderId"
        WHERE c."arenaId"=NEW."arenaId" AND c."id"=NEW."chargeId"
    )) THEN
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


-- Impede inserir recebimentos novos em cobranças canceladas, inclusive se a constraint for diferida.
CREATE FUNCTION "guard_canceled_charge_allocation"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Charge" WHERE "arenaId"=NEW."arenaId" AND "id"=NEW."chargeId" AND "status"='CANCELED' AND "originKind"='SALE') THEN
    RAISE EXCEPTION 'Não é permitido receber cobrança cancelada' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER "PaymentAllocation_canceled_guard" BEFORE INSERT ON "PaymentAllocation" FOR EACH ROW EXECUTE FUNCTION "guard_canceled_charge_allocation"();

-- Verificação no commit: devolução integral, nenhuma dívida/recebimento líquido, e nova comanda íntegra.
CREATE FUNCTION "verify_sale_correction"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE x "SalesCorrection"%ROWTYPE; original "SalesOrder"%ROWTYPE; replacement "SalesOrder"%ROWTYPE; target UUID;
BEGIN
  IF TG_TABLE_NAME='SalesCorrection' THEN target:=NEW."id"; ELSE target:=NEW."saleCorrectionId"; END IF;
  IF target IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO x FROM "SalesCorrection" WHERE "arenaId"=NEW."arenaId" AND "id"=target;
  SELECT * INTO original FROM "SalesOrder" WHERE "arenaId"=x."arenaId" AND "id"=x."orderId";
  IF original."status" IS DISTINCT FROM 'CLOSED'::"SalesOrderStatus" OR x."createdAt"<original."endedAt" THEN
    RAISE EXCEPTION 'Correção exige venda fechada' USING ERRCODE='23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "SalesOrderShare" s LEFT JOIN "Charge" c ON c."arenaId"=s."arenaId" AND c."originId"=s."originId"
    WHERE s."arenaId"=x."arenaId" AND s."orderId"=x."orderId" AND (
      c."status" IS DISTINCT FROM 'CANCELED'::"ChargeStatus" OR c."canceledById" IS DISTINCT FROM x."actorId"
      OR EXISTS (SELECT 1 FROM "PaymentAllocationBalance" b WHERE b."arenaId"=c."arenaId" AND b."chargeId"=c."id" AND b."netAmount"<>0)
    )
  ) THEN RAISE EXCEPTION 'Correção não liquidou todas as cobranças' USING ERRCODE='23514'; END IF;
  IF EXISTS (
    WITH a AS (SELECT "productId",-SUM("quantity") AS qty FROM "StockMovement" WHERE "arenaId"=x."arenaId" AND "saleOrderId"=x."orderId" GROUP BY "productId"),
    b AS (SELECT "productId",SUM("quantity") AS qty FROM "StockMovement" WHERE "arenaId"=x."arenaId" AND "saleCorrectionId"=x."id" GROUP BY "productId")
    SELECT 1 FROM a FULL JOIN b USING ("productId") WHERE a.qty IS DISTINCT FROM b.qty
  ) OR EXISTS (SELECT 1 FROM "StockMovement" WHERE "arenaId"=x."arenaId" AND "saleCorrectionId"=x."id" AND "actorId"<>x."actorId")
  THEN RAISE EXCEPTION 'Devolução de estoque incompatível' USING ERRCODE='23514'; END IF;
  IF x."refundedAmount" <> (SELECT COALESCE(SUM("amount"),0) FROM "PaymentReversal" WHERE "arenaId"=x."arenaId" AND "saleCorrectionId"=x."id")
  THEN RAISE EXCEPTION 'Total de devoluções incompatível' USING ERRCODE='23514'; END IF;
  IF TG_TABLE_NAME='SalesCorrection' AND x."kind"='REOPEN' THEN
    SELECT * INTO replacement FROM "SalesOrder" WHERE "arenaId"=x."arenaId" AND "id"=x."replacementOrderId";
    IF replacement."status" IS DISTINCT FROM 'OPEN'::"SalesOrderStatus" OR replacement."kind"<>original."kind"
      OR replacement."number"<=original."number" OR replacement."createdById"<>x."actorId"
      OR replacement."total"<>original."total" OR (replacement."tableId" IS NOT NULL AND replacement."tableId" IS DISTINCT FROM original."tableId")
      OR EXISTS (
        (SELECT "productId","productName","unit","quantity","unitPrice","amount" FROM "SalesOrderItem" WHERE "arenaId"=x."arenaId" AND "orderId"=x."orderId" AND "active"
         EXCEPT ALL SELECT "productId","productName","unit","quantity","unitPrice","amount" FROM "SalesOrderItem" WHERE "arenaId"=x."arenaId" AND "orderId"=x."replacementOrderId" AND "active")
        UNION ALL
        (SELECT "productId","productName","unit","quantity","unitPrice","amount" FROM "SalesOrderItem" WHERE "arenaId"=x."arenaId" AND "orderId"=x."replacementOrderId" AND "active"
         EXCEPT ALL SELECT "productId","productName","unit","quantity","unitPrice","amount" FROM "SalesOrderItem" WHERE "arenaId"=x."arenaId" AND "orderId"=x."orderId" AND "active")
      )
    THEN RAISE EXCEPTION 'Comanda reaberta deve preservar os itens' USING ERRCODE='23514'; END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER "SalesCorrection_consistency" AFTER INSERT ON "SalesCorrection" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_sale_correction"();
CREATE CONSTRAINT TRIGGER "StockMovement_correction_consistency" AFTER INSERT ON "StockMovement" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW."saleCorrectionId" IS NOT NULL) EXECUTE FUNCTION "verify_sale_correction"();
CREATE CONSTRAINT TRIGGER "PaymentReversal_correction_consistency" AFTER INSERT ON "PaymentReversal" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW."saleCorrectionId" IS NOT NULL) EXECUTE FUNCTION "verify_sale_correction"();

INSERT INTO "RolePermission" ("id","arenaId","roleId","permission")
SELECT gen_random_uuid(),r."arenaId",r."id",p.permission FROM "Role" r CROSS JOIN (VALUES ('sales.reverse'),('sales.reopen')) AS p(permission)
WHERE r."kind"='OWNER' ON CONFLICT ("arenaId","roleId","permission") DO NOTHING;
COMMIT;
