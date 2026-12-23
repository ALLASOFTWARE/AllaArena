BEGIN;
ALTER TABLE "SalesOrder" ADD COLUMN "openingClientId" UUID, ADD COLUMN "openingName" VARCHAR(200);
ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_opening_client_fkey"
  FOREIGN KEY ("arenaId","openingClientId") REFERENCES "Client"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalesOrder" ADD CONSTRAINT "SalesOrder_opening_name_check"
  CHECK (("openingName" IS NULL OR btrim("openingName") <> '') AND ("openingClientId" IS NULL OR "openingName" IS NOT NULL));
CREATE INDEX "SalesOrder_opening_client_idx" ON "SalesOrder" ("arenaId","openingClientId");

CREATE OR REPLACE FUNCTION "guard_sales_order"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD."status" <> 'OPEN' OR ROW(NEW."id",NEW."arenaId",NEW."number",NEW."kind",NEW."tableId",NEW."openingClientId",NEW."openingName",NEW."createdById",NEW."operationKey",NEW."requestHash",NEW."createdAt")
      IS DISTINCT FROM ROW(OLD."id",OLD."arenaId",OLD."number",OLD."kind",OLD."tableId",OLD."openingClientId",OLD."openingName",OLD."createdById",OLD."operationKey",OLD."requestHash",OLD."createdAt")
      OR NEW."version" <> OLD."version" + 1 THEN
      RAISE EXCEPTION 'Comanda encerrada ou versão/identidade inválida' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW."status" = 'OPEN' AND NEW."tableId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "DiningTable" WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."tableId" AND "active"
  ) THEN
    RAISE EXCEPTION 'Mesa indisponível' USING ERRCODE = '23514';
  END IF;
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
      OR replacement."openingClientId" IS DISTINCT FROM original."openingClientId"
      OR replacement."openingName" IS DISTINCT FROM original."openingName"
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
COMMIT;
