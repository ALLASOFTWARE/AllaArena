BEGIN;
ALTER TABLE "SalesOrder" ADD COLUMN "discountAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN "discountRate" DECIMAL(5,2), ADD COLUMN "discountReason" VARCHAR(500);
ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_discount_check" CHECK (
  "discountAmount" >= 0 AND "discountAmount" <> 'NaN'::numeric AND
  (("discountAmount" = 0 AND "discountRate" IS NULL AND "discountReason" IS NULL)
   OR ("discountAmount" > 0 AND "status" = 'CLOSED' AND "discountReason" IS NOT NULL AND btrim("discountReason") <> ''
       AND ("discountRate" IS NULL OR ("discountRate" > 0 AND "discountRate" <= 100
            AND round(("total"+"discountAmount")*"discountRate"/100,2)="discountAmount"))))
);

CREATE TABLE "SalesItemTransfer" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "sourceOrderId" UUID NOT NULL,
  "destinationOrderId" UUID NOT NULL,
  "sourceItemId" UUID NOT NULL,
  "destinationItemId" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "quantity" DECIMAL(18,3) NOT NULL CHECK ("quantity" > 0 AND "quantity" <> 'NaN'::numeric),
  "sourceQuantityBefore" DECIMAL(18,3) NOT NULL CHECK ("sourceQuantityBefore" >= "quantity" AND "sourceQuantityBefore" <> 'NaN'::numeric),
  "sourceAmountBefore" DECIMAL(18,2) NOT NULL CHECK ("sourceAmountBefore" >= 0 AND "sourceAmountBefore" <> 'NaN'::numeric),
  "sourceAmountAfter" DECIMAL(18,2) NOT NULL CHECK ("sourceAmountAfter" >= 0 AND "sourceAmountAfter" <> 'NaN'::numeric),
  "destinationAmount" DECIMAL(18,2) NOT NULL CHECK ("destinationAmount" >= 0 AND "destinationAmount" <> 'NaN'::numeric),
  "operationKey" VARCHAR(120) NOT NULL CHECK ("operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'),
  "requestHash" VARCHAR(64) NOT NULL CHECK ("requestHash" ~ '^[0-9a-f]{64}$'),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesItemTransfer_source_order_fkey" FOREIGN KEY ("arenaId","sourceOrderId") REFERENCES "SalesOrder"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesItemTransfer_dest_order_fkey" FOREIGN KEY ("arenaId","destinationOrderId") REFERENCES "SalesOrder"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesItemTransfer_source_item_fkey" FOREIGN KEY ("arenaId","sourceItemId") REFERENCES "SalesOrderItem"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesItemTransfer_dest_item_fkey" FOREIGN KEY ("arenaId","destinationItemId") REFERENCES "SalesOrderItem"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesItemTransfer_actor_fkey" FOREIGN KEY ("arenaId","actorId") REFERENCES "User"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("arenaId","id"), UNIQUE ("arenaId","operationKey"), UNIQUE ("arenaId","destinationItemId"),
  CHECK ("sourceOrderId" <> "destinationOrderId" AND "sourceItemId" <> "destinationItemId")
);
CREATE INDEX "SalesItemTransfer_arenaId_sourceOrderId_createdAt_idx" ON "SalesItemTransfer" ("arenaId","sourceOrderId","createdAt");
CREATE INDEX "SalesItemTransfer_dest_order_date_idx" ON "SalesItemTransfer" ("arenaId","destinationOrderId","createdAt");
CREATE TRIGGER "SalesItemTransfer_00_lock" BEFORE INSERT ON "SalesItemTransfer" FOR EACH ROW EXECUTE FUNCTION "lock_stock_write"();
CREATE FUNCTION "guard_sale_transfer"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a "SalesOrderItem"%ROWTYPE; b "SalesOrderItem"%ROWTYPE;
BEGIN
  IF (SELECT count(*) FROM "SalesOrder" WHERE "arenaId"=NEW."arenaId" AND "id" IN (NEW."sourceOrderId",NEW."destinationOrderId") AND "status"='OPEN') <> 2
  THEN RAISE EXCEPTION 'Transferência exige duas comandas abertas' USING ERRCODE='23514'; END IF;
  SELECT * INTO a FROM "SalesOrderItem" WHERE "arenaId"=NEW."arenaId" AND "id"=NEW."sourceItemId";
  SELECT * INTO b FROM "SalesOrderItem" WHERE "arenaId"=NEW."arenaId" AND "id"=NEW."destinationItemId";
  IF a."id" IS NULL OR b."id" IS NULL
    OR a."orderId"<>NEW."sourceOrderId" OR b."orderId"<>NEW."destinationOrderId"
    OR ROW(a."productId",a."productName",a."unit",a."unitPrice") IS DISTINCT FROM ROW(b."productId",b."productName",b."unit",b."unitPrice")
    OR NOT b."active" OR b."quantity"<>NEW."quantity" OR b."amount"<>NEW."destinationAmount"
    OR NEW."sourceAmountBefore"<>round(a."unitPrice"*NEW."sourceQuantityBefore",2)
    OR NEW."sourceAmountAfter"<>round(a."unitPrice"*(NEW."sourceQuantityBefore"-NEW."quantity"),2)
    OR (NEW."quantity"=NEW."sourceQuantityBefore" AND (a."active" OR a."quantity"<>NEW."sourceQuantityBefore" OR a."amount"<>NEW."sourceAmountBefore"))
    OR (NEW."quantity"<NEW."sourceQuantityBefore" AND (NOT a."active" OR a."quantity"<>NEW."sourceQuantityBefore"-NEW."quantity" OR a."amount"<>NEW."sourceAmountAfter"))
  THEN RAISE EXCEPTION 'Dados da transferência incompatíveis' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER "SalesItemTransfer_01_guard" BEFORE INSERT ON "SalesItemTransfer" FOR EACH ROW EXECUTE FUNCTION "guard_sale_transfer"();
CREATE TRIGGER "SalesItemTransfer_immutable" BEFORE UPDATE OR DELETE ON "SalesItemTransfer" FOR EACH ROW EXECUTE FUNCTION "prevent_payment_history_change"();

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
  IF item_total <> current_order."total" + current_order."discountAmount" THEN RAISE EXCEPTION 'Total de itens incompatível' USING ERRCODE = '23514'; END IF;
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
  IF portion_total <> current_order."total" THEN RAISE EXCEPTION 'Rateio incompleto' USING ERRCODE = '23514'; END IF;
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

CREATE OR REPLACE FUNCTION "verify_sale_correction"() RETURNS trigger LANGUAGE plpgsql AS $$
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
      OR replacement."total"<>original."total"+original."discountAmount" OR replacement."discountAmount"<>0 OR (replacement."tableId" IS NOT NULL AND replacement."tableId" IS DISTINCT FROM original."tableId")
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
INSERT INTO "RolePermission" ("id","arenaId","roleId","permission")
SELECT gen_random_uuid(),r."arenaId",r."id",p.permission FROM "Role" r CROSS JOIN (VALUES ('sales.discount'),('sales.transfer')) AS p(permission)
WHERE r."kind"='OWNER' ON CONFLICT ("arenaId","roleId","permission") DO NOTHING;
COMMIT;
