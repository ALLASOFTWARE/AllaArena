BEGIN;

ALTER TABLE "Arena" ADD COLUMN "allowNegativeStock" BOOLEAN NOT NULL DEFAULT true;
CREATE TYPE "StockMovementKind" AS ENUM ('INITIAL', 'ENTRY', 'EXIT', 'ADJUSTMENT');

CREATE TABLE "ProductCategory" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL CHECK (btrim("name") <> ''),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "ProductCategory_arenaId_fkey" FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProductCategory_arenaId_id_key" ON "ProductCategory" ("arenaId", "id");
CREATE UNIQUE INDEX "ProductCategory_arenaId_name_key" ON "ProductCategory" ("arenaId", "name");
CREATE UNIQUE INDEX "ProductCategory_name_ci_key" ON "ProductCategory" ("arenaId", lower(btrim("name")));
CREATE INDEX "ProductCategory_arenaId_active_idx" ON "ProductCategory" ("arenaId", "active");

CREATE TABLE "Product" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "categoryId" UUID NOT NULL,
  "createdById" UUID NOT NULL,
  "name" VARCHAR(150) NOT NULL CHECK (btrim("name") <> ''),
  "description" VARCHAR(500),
  "unit" VARCHAR(20) NOT NULL CHECK (btrim("unit") <> ''),
  "salePrice" DECIMAL(18,2) NOT NULL CHECK ("salePrice" >= 0 AND "salePrice" <> 'NaN'::numeric),
  "minimumStock" DECIMAL(18,3) NOT NULL DEFAULT 0 CHECK ("minimumStock" >= 0 AND "minimumStock" <> 'NaN'::numeric),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "operationKey" VARCHAR(120) NOT NULL CHECK ("operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'),
  "requestHash" VARCHAR(64) NOT NULL CHECK ("requestHash" ~ '^[0-9a-f]{64}$'),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Product_arenaId_fkey" FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Product_category_fkey" FOREIGN KEY ("arenaId", "categoryId")
    REFERENCES "ProductCategory"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Product_creator_fkey" FOREIGN KEY ("arenaId", "createdById")
    REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Product_arenaId_id_key" ON "Product" ("arenaId", "id");
CREATE UNIQUE INDEX "Product_arenaId_operationKey_key" ON "Product" ("arenaId", "operationKey");
CREATE INDEX "Product_arenaId_active_name_idx" ON "Product" ("arenaId", "active", "name");
CREATE INDEX "Product_arenaId_categoryId_idx" ON "Product" ("arenaId", "categoryId");

CREATE TABLE "StockMovement" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "kind" "StockMovementKind" NOT NULL,
  "quantity" DECIMAL(18,3) NOT NULL,
  "reason" VARCHAR(500),
  "operationKey" VARCHAR(120) NOT NULL CHECK ("operationKey" ~ '^[A-Za-z0-9_-]{8,120}$'),
  "requestHash" VARCHAR(64) NOT NULL CHECK ("requestHash" ~ '^[0-9a-f]{64}$'),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockMovement_quantity_check" CHECK (
    "quantity" <> 0 AND "quantity" <> 'NaN'::numeric AND
    (("kind" IN ('INITIAL', 'ENTRY') AND "quantity" > 0)
      OR ("kind" = 'EXIT' AND "quantity" < 0)
      OR "kind" = 'ADJUSTMENT')
  ),
  CONSTRAINT "StockMovement_product_fkey" FOREIGN KEY ("arenaId", "productId")
    REFERENCES "Product"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StockMovement_actor_fkey" FOREIGN KEY ("arenaId", "actorId")
    REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StockMovement_arenaId_id_key" ON "StockMovement" ("arenaId", "id");
CREATE UNIQUE INDEX "StockMovement_arenaId_operationKey_key" ON "StockMovement" ("arenaId", "operationKey");
CREATE INDEX "StockMovement_arenaId_productId_createdAt_idx" ON "StockMovement" ("arenaId", "productId", "createdAt");
CREATE UNIQUE INDEX "StockMovement_initial_key" ON "StockMovement" ("arenaId", "productId") WHERE "kind" = 'INITIAL';

-- Mesma raiz de bloqueio do financeiro, inclusive para futuras vendas.
CREATE FUNCTION "lock_stock_write"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'Estoque exige transação ReadCommitted' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW."id", NEW."arenaId") IS DISTINCT FROM ROW(OLD."id", OLD."arenaId") THEN
      RAISE EXCEPTION 'Identidade imutável' USING ERRCODE = '23514';
    END IF;
  END IF;
  PERFORM 1 FROM "Arena" WHERE "id" = NEW."arenaId" FOR NO KEY UPDATE;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "ProductCategory_lock" BEFORE INSERT OR UPDATE ON "ProductCategory"
  FOR EACH ROW EXECUTE FUNCTION "lock_stock_write"();
CREATE TRIGGER "Product_00_lock" BEFORE INSERT OR UPDATE ON "Product"
  FOR EACH ROW EXECUTE FUNCTION "lock_stock_write"();

CREATE FUNCTION "guard_product_update"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW."createdById", NEW."operationKey", NEW."requestHash", NEW."createdAt")
    IS DISTINCT FROM ROW(OLD."createdById", OLD."operationKey", OLD."requestHash", OLD."createdAt") THEN
    RAISE EXCEPTION 'Origem do produto imutável' USING ERRCODE = '23514';
  END IF;
  IF NEW."unit" <> OLD."unit" AND EXISTS (
    SELECT 1 FROM "StockMovement" WHERE "arenaId" = OLD."arenaId" AND "productId" = OLD."id"
  ) THEN
    RAISE EXCEPTION 'Unidade não pode ser alterada após movimentações' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "Product_01_guard" BEFORE UPDATE ON "Product"
  FOR EACH ROW EXECUTE FUNCTION "guard_product_update"();
CREATE TRIGGER "StockMovement_00_lock" BEFORE INSERT ON "StockMovement"
  FOR EACH ROW EXECUTE FUNCTION "lock_stock_write"();

CREATE FUNCTION "guard_stock_movement"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  balance NUMERIC;
  allow_negative BOOLEAN;
BEGIN
  IF NEW."kind" = 'INITIAL' AND EXISTS (
    SELECT 1 FROM "StockMovement" WHERE "arenaId" = NEW."arenaId" AND "productId" = NEW."productId"
  ) THEN
    RAISE EXCEPTION 'Estoque inicial já possui histórico' USING ERRCODE = '23514';
  END IF;

  SELECT COALESCE(SUM("quantity"), 0) INTO balance FROM "StockMovement"
    WHERE "arenaId" = NEW."arenaId" AND "productId" = NEW."productId";
  SELECT "allowNegativeStock" INTO allow_negative FROM "Arena" WHERE "id" = NEW."arenaId";

  IF abs(balance + NEW."quantity") > 999999999999999.999 THEN
    RAISE EXCEPTION 'Limite de estoque excedido' USING ERRCODE = '23514';
  END IF;
  -- Bloqueio opcional impede novas saídas com saldo insuficiente.
  -- Entradas continuam possíveis para regularizar saldos antigos.
  IF NOT allow_negative AND NEW."quantity" < 0 AND balance + NEW."quantity" < 0 THEN
    RAISE EXCEPTION 'Estoque insuficiente' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "StockMovement_01_guard" BEFORE INSERT ON "StockMovement"
  FOR EACH ROW EXECUTE FUNCTION "guard_stock_movement"();

CREATE FUNCTION "deny_stock_history_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Histórico de estoque imutável' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER "StockMovement_immutable" BEFORE UPDATE OR DELETE ON "StockMovement"
  FOR EACH ROW EXECUTE FUNCTION "deny_stock_history_change"();
CREATE TRIGGER "Product_no_delete" BEFORE DELETE ON "Product"
  FOR EACH ROW EXECUTE FUNCTION "deny_stock_history_change"();
CREATE TRIGGER "ProductCategory_no_delete" BEFORE DELETE ON "ProductCategory"
  FOR EACH ROW EXECUTE FUNCTION "deny_stock_history_change"();

-- Somente OWNER recebe novas permissões automaticamente; delegação segue as regras existentes.
INSERT INTO "RolePermission" ("id", "arenaId", "roleId", "permission")
SELECT gen_random_uuid(), r."arenaId", r."id", p.permission
FROM "Role" r CROSS JOIN (VALUES
  ('products.read'), ('products.create'), ('products.update'),
  ('products.categories.manage'), ('stock.read'), ('stock.adjust'), ('stock.policy.manage')
) AS p(permission)
WHERE r."kind" = 'OWNER'
ON CONFLICT ("arenaId", "roleId", "permission") DO NOTHING;

COMMIT;
