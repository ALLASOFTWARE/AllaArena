BEGIN;

CREATE TYPE "SalesOrderKind" AS ENUM ('TAB', 'DIRECT');
CREATE TYPE "SalesOrderStatus" AS ENUM ('OPEN', 'CLOSED', 'CANCELED');

CREATE TABLE "DiningTable" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "name" VARCHAR(80) NOT NULL CHECK (btrim("name") <> ''),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  UNIQUE ("arenaId", "id"),
  UNIQUE ("arenaId", "name")
);
CREATE UNIQUE INDEX "DiningTable_name_ci_key" ON "DiningTable" ("arenaId", lower(btrim("name")));

CREATE TABLE "SalesOrder" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "number" INTEGER NOT NULL CHECK ("number" > 0),
  "kind" "SalesOrderKind" NOT NULL,
  "status" "SalesOrderStatus" NOT NULL DEFAULT 'OPEN',
  "tableId" UUID,
  "name" VARCHAR(120) NOT NULL CHECK (btrim("name") <> ''),
  "note" VARCHAR(500),
  "createdById" UUID NOT NULL,
  "endedById" UUID,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  "total" DECIMAL(18,2) NOT NULL DEFAULT 0 CHECK ("total" >= 0 AND "total" <> 'NaN'::numeric),
  "operationKey" VARCHAR(120) NOT NULL CHECK ("operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'),
  "requestHash" VARCHAR(64) NOT NULL CHECK ("requestHash" ~ '^[0-9a-f]{64}$'),
  "finishKey" VARCHAR(120) CHECK ("finishKey" ~ '^[A-Za-z0-9_-]{8,120}$'),
  "finishHash" VARCHAR(64) CHECK ("finishHash" ~ '^[0-9a-f]{64}$'),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "endedAt" TIMESTAMPTZ(3),
  CONSTRAINT "SalesOrder_table_fkey" FOREIGN KEY ("arenaId","tableId") REFERENCES "DiningTable"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesOrder_creator_fkey" FOREIGN KEY ("arenaId","createdById") REFERENCES "User"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesOrder_closer_fkey" FOREIGN KEY ("arenaId","endedById") REFERENCES "User"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("arenaId","id"),
  UNIQUE ("arenaId","number"),
  UNIQUE ("arenaId","operationKey"),
  UNIQUE ("arenaId","finishKey"),
  CHECK ("kind" <> 'DIRECT' OR "tableId" IS NULL),
  CHECK (
    ("status" = 'OPEN' AND "endedAt" IS NULL AND "endedById" IS NULL AND "finishKey" IS NULL AND "finishHash" IS NULL)
    OR ("status" <> 'OPEN' AND "endedAt" IS NOT NULL AND "endedAt" >= "createdAt" AND "endedById" IS NOT NULL AND "finishKey" IS NOT NULL AND "finishHash" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "SalesOrder_open_table_key" ON "SalesOrder" ("arenaId","tableId") WHERE "status" = 'OPEN' AND "tableId" IS NOT NULL;
CREATE INDEX "SalesOrder_arenaId_status_createdAt_idx" ON "SalesOrder" ("arenaId","status","createdAt");

CREATE TABLE "SalesOrderItem" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "orderId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "productName" VARCHAR(150) NOT NULL CHECK (btrim("productName") <> ''),
  "unit" VARCHAR(20) NOT NULL CHECK (btrim("unit") <> ''),
  "unitPrice" DECIMAL(18,2) NOT NULL CHECK ("unitPrice" >= 0 AND "unitPrice" <> 'NaN'::numeric),
  "quantity" DECIMAL(18,3) NOT NULL CHECK ("quantity" > 0 AND "quantity" <> 'NaN'::numeric),
  "amount" DECIMAL(18,2) NOT NULL CHECK ("amount" >= 0 AND "amount" <> 'NaN'::numeric AND "amount" = round("unitPrice" * "quantity", 2)),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "operationKey" VARCHAR(120) NOT NULL CHECK ("operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'),
  "requestHash" VARCHAR(64) NOT NULL CHECK ("requestHash" ~ '^[0-9a-f]{64}$'),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesOrderItem_order_fkey" FOREIGN KEY ("arenaId","orderId") REFERENCES "SalesOrder"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesOrderItem_product_fkey" FOREIGN KEY ("arenaId","productId") REFERENCES "Product"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("arenaId","id"),
  UNIQUE ("arenaId","operationKey")
);
CREATE INDEX "SalesOrderItem_arenaId_orderId_active_idx" ON "SalesOrderItem" ("arenaId","orderId","active");

CREATE TABLE "SalesOrderShare" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "orderId" UUID NOT NULL,
  "originId" UUID NOT NULL,
  "clientId" UUID,
  "name" VARCHAR(200) NOT NULL CHECK (btrim("name") <> ''),
  "amount" DECIMAL(18,2) NOT NULL CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric),
  "paidAtClose" DECIMAL(18,2) NOT NULL CHECK ("paidAtClose" >= 0 AND "paidAtClose" <= "amount" AND "paidAtClose" <> 'NaN'::numeric),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesOrderShare_order_fkey" FOREIGN KEY ("arenaId","orderId") REFERENCES "SalesOrder"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesOrderShare_origin_fkey" FOREIGN KEY ("arenaId","originId") REFERENCES "ChargeOrigin"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SalesOrderShare_client_fkey" FOREIGN KEY ("arenaId","clientId") REFERENCES "Client"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  UNIQUE ("arenaId","id"),
  UNIQUE ("arenaId","originId"),
  CHECK ("clientId" IS NOT NULL OR "amount" = "paidAtClose")
);
CREATE UNIQUE INDEX "SalesOrderShare_one_client_key" ON "SalesOrderShare" ("arenaId","orderId","clientId") WHERE "clientId" IS NOT NULL;
CREATE INDEX "SalesOrderShare_arenaId_orderId_idx" ON "SalesOrderShare" ("arenaId","orderId");

ALTER TABLE "StockMovement" ADD COLUMN "saleOrderId" UUID;
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_sale_order_fkey" FOREIGN KEY ("arenaId","saleOrderId") REFERENCES "SalesOrder"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_quantity_check";
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_quantity_check" CHECK (
  "quantity" <> 0 AND "quantity" <> 'NaN'::numeric AND
  (("kind" IN ('INITIAL','ENTRY') AND "quantity" > 0) OR ("kind" IN ('EXIT','SALE') AND "quantity" < 0) OR "kind" = 'ADJUSTMENT')
);
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_sale_source_check" CHECK (("kind" = 'SALE') = ("saleOrderId" IS NOT NULL));
CREATE UNIQUE INDEX "StockMovement_sale_product_key" ON "StockMovement" ("arenaId","saleOrderId","productId") WHERE "saleOrderId" IS NOT NULL;
ALTER TABLE "Payment" ADD COLUMN "saleOrderId" UUID;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_sale_order_fkey" FOREIGN KEY ("arenaId","saleOrderId") REFERENCES "SalesOrder"("arenaId","id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Payment_sale_order_idx" ON "Payment" ("arenaId","saleOrderId");

ALTER TABLE "ChargeOrigin" ADD CONSTRAINT "ChargeOrigin_sale_actor_check" CHECK ("kind" <> 'SALE' OR "createdById" IS NOT NULL);
ALTER TABLE "Charge" ADD CONSTRAINT "Charge_sale_category_check" CHECK ("originKind" <> 'SALE' OR ("category" = 'CONSUMPTION' AND "installment" = 1));
CREATE UNIQUE INDEX "Charge_one_per_sale_origin" ON "Charge" ("arenaId","originId") WHERE "originKind" = 'SALE';

-- Vincula todas as escritas ao mesmo lock por arena do financeiro e estoque.
CREATE TRIGGER "DiningTable_lock" BEFORE INSERT OR UPDATE ON "DiningTable" FOR EACH ROW EXECUTE FUNCTION "lock_stock_write"();
CREATE TRIGGER "SalesOrder_00_lock" BEFORE INSERT OR UPDATE ON "SalesOrder" FOR EACH ROW EXECUTE FUNCTION "lock_stock_write"();
CREATE TRIGGER "SalesOrderItem_00_lock" BEFORE INSERT OR UPDATE ON "SalesOrderItem" FOR EACH ROW EXECUTE FUNCTION "lock_stock_write"();
CREATE TRIGGER "SalesOrderShare_00_lock" BEFORE INSERT ON "SalesOrderShare" FOR EACH ROW EXECUTE FUNCTION "lock_stock_write"();

CREATE FUNCTION "guard_sales_order"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD."status" <> 'OPEN' OR ROW(NEW."id",NEW."arenaId",NEW."number",NEW."kind",NEW."tableId",NEW."createdById",NEW."operationKey",NEW."requestHash",NEW."createdAt")
      IS DISTINCT FROM ROW(OLD."id",OLD."arenaId",OLD."number",OLD."kind",OLD."tableId",OLD."createdById",OLD."operationKey",OLD."requestHash",OLD."createdAt")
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
CREATE TRIGGER "SalesOrder_01_guard" BEFORE INSERT OR UPDATE ON "SalesOrder" FOR EACH ROW EXECUTE FUNCTION "guard_sales_order"();

-- Fecha a possibilidade de editar itens, preços, rateios ou saídas de uma comanda já encerrada.
CREATE FUNCTION "guard_sale_child"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target UUID;
BEGIN
  IF TG_TABLE_NAME IN ('Payment','StockMovement') THEN target := NEW."saleOrderId";
  ELSE target := NEW."orderId"; END IF;
  IF target IS NULL THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM "SalesOrder" WHERE "arenaId" = NEW."arenaId" AND "id" = target AND "status" = 'OPEN') THEN
    RAISE EXCEPTION 'Comanda não está aberta' USING ERRCODE = '23514';
  END IF;
  IF TG_TABLE_NAME = 'SalesOrderItem' AND TG_OP = 'UPDATE' THEN
    IF ROW(NEW."arenaId",NEW."id",NEW."orderId",NEW."productId",NEW."productName",NEW."unit",NEW."unitPrice",NEW."operationKey",NEW."requestHash",NEW."createdAt")
      IS DISTINCT FROM ROW(OLD."arenaId",OLD."id",OLD."orderId",OLD."productId",OLD."productName",OLD."unit",OLD."unitPrice",OLD."operationKey",OLD."requestHash",OLD."createdAt")
      OR NOT OLD."active" THEN
      RAISE EXCEPTION 'Histórico de item imutável' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER "SalesOrderItem_01_guard" BEFORE INSERT OR UPDATE ON "SalesOrderItem" FOR EACH ROW EXECUTE FUNCTION "guard_sale_child"();
CREATE TRIGGER "SalesOrderShare_01_guard" BEFORE INSERT ON "SalesOrderShare" FOR EACH ROW EXECUTE FUNCTION "guard_sale_child"();
CREATE TRIGGER "StockMovement_02_sale_guard" BEFORE INSERT ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION "guard_sale_child"();
CREATE TRIGGER "Payment_sale_guard" BEFORE INSERT ON "Payment" FOR EACH ROW EXECUTE FUNCTION "guard_sale_child"();
CREATE TRIGGER "SalesOrder_no_delete" BEFORE DELETE ON "SalesOrder" FOR EACH ROW EXECUTE FUNCTION "deny_stock_history_change"();
CREATE TRIGGER "SalesOrderItem_no_delete" BEFORE DELETE ON "SalesOrderItem" FOR EACH ROW EXECUTE FUNCTION "deny_stock_history_change"();
CREATE TRIGGER "SalesOrderShare_immutable" BEFORE UPDATE OR DELETE ON "SalesOrderShare" FOR EACH ROW EXECUTE FUNCTION "deny_stock_history_change"();
CREATE TRIGGER "DiningTable_no_delete" BEFORE DELETE ON "DiningTable" FOR EACH ROW EXECUTE FUNCTION "deny_stock_history_change"();

CREATE FUNCTION "guard_dining_table"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT NEW."active" AND EXISTS (SELECT 1 FROM "SalesOrder" WHERE "arenaId" = NEW."arenaId" AND "tableId" = NEW."id" AND "status" = 'OPEN') THEN
    RAISE EXCEPTION 'Mesa possui comanda aberta' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER "DiningTable_01_guard" BEFORE UPDATE ON "DiningTable" FOR EACH ROW EXECUTE FUNCTION "guard_dining_table"();

-- No commit, os valores e quantidades devem reconciliar integralmente.
CREATE FUNCTION "verify_sale_order"() RETURNS trigger LANGUAGE plpgsql AS $$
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
      OR c."amount" IS DISTINCT FROM s."amount" OR c."status" <> 'ACTIVE'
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
CREATE CONSTRAINT TRIGGER "SalesOrder_consistency" AFTER INSERT OR UPDATE ON "SalesOrder" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_sale_order"();
CREATE CONSTRAINT TRIGGER "SalesOrderItem_consistency" AFTER INSERT OR UPDATE ON "SalesOrderItem" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_sale_order"();
CREATE CONSTRAINT TRIGGER "SalesOrderShare_consistency" AFTER INSERT ON "SalesOrderShare" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_sale_order"();
CREATE CONSTRAINT TRIGGER "StockMovement_sale_consistency" AFTER INSERT ON "StockMovement" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_sale_order"();
CREATE CONSTRAINT TRIGGER "Payment_sale_consistency" AFTER INSERT ON "Payment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_sale_order"();

CREATE FUNCTION "verify_sale_origin"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."kind" = 'SALE' AND NOT EXISTS (
    SELECT 1 FROM "SalesOrderShare" WHERE "arenaId" = NEW."arenaId" AND "originId" = NEW."id"
  ) THEN RAISE EXCEPTION 'Origem de venda sem rateio' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER "ChargeOrigin_sale_consistency" AFTER INSERT ON "ChargeOrigin" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "verify_sale_origin"();

-- A cobrança da venda permanece vinculada à origem; recebimentos posteriores usam as alocações.
CREATE TRIGGER "Charge_sale_immutable" BEFORE UPDATE OR DELETE ON "Charge"
FOR EACH ROW WHEN (OLD."originKind" = 'SALE') EXECUTE FUNCTION "prevent_payment_history_change"();
CREATE TRIGGER "ChargeOrigin_sale_immutable" BEFORE UPDATE OR DELETE ON "ChargeOrigin"
FOR EACH ROW WHEN (OLD."kind" = 'SALE') EXECUTE FUNCTION "prevent_payment_history_change"();

CREATE FUNCTION "guard_sale_allocation"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE source_order UUID; charge_order UUID; client UUID;
BEGIN
  SELECT "saleOrderId" INTO source_order FROM "Payment" WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."paymentId";
  SELECT s."orderId", c."clientId" INTO charge_order, client FROM "Charge" c
    LEFT JOIN "SalesOrderShare" s ON s."arenaId" = c."arenaId" AND s."originId" = c."originId"
    WHERE c."arenaId" = NEW."arenaId" AND c."id" = NEW."chargeId";
  IF source_order IS NOT NULL AND source_order IS DISTINCT FROM charge_order THEN
    RAISE EXCEPTION 'Alocação fora da venda' USING ERRCODE = '23514';
  END IF;
  IF charge_order IS NOT NULL AND client IS NULL AND source_order IS DISTINCT FROM charge_order THEN
    RAISE EXCEPTION 'Consumo anônimo só pode ser recebido no fechamento' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER "PaymentAllocation_sale_guard" BEFORE INSERT ON "PaymentAllocation"
FOR EACH ROW EXECUTE FUNCTION "guard_sale_allocation"();

-- A primeira versão não admite estornar o pagamento do fechamento isoladamente.
-- Recebimentos posteriores do saldo fiado continuam no módulo financeiro.
CREATE FUNCTION "guard_sale_receipt_reversal"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Payment" WHERE "arenaId" = NEW."arenaId" AND "id" = NEW."paymentId" AND "saleOrderId" IS NOT NULL) THEN
    RAISE EXCEPTION 'Estorno de venda exige fluxo da comanda' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER "PaymentReversal_sale_guard" BEFORE INSERT ON "PaymentReversal" FOR EACH ROW EXECUTE FUNCTION "guard_sale_receipt_reversal"();

INSERT INTO "RolePermission" ("id","arenaId","roleId","permission")
SELECT gen_random_uuid(),r."arenaId",r."id",p.permission FROM "Role" r CROSS JOIN (VALUES
 ('sales.read'),('sales.open'),('sales.edit'),('sales.close'),('sales.fiado'),('sales.cancel'),('tables.manage')
) AS p(permission) WHERE r."kind" = 'OWNER'
ON CONFLICT ("arenaId","roleId","permission") DO NOTHING;
COMMIT;
