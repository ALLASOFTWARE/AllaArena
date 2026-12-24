BEGIN;

ALTER TABLE "SalesOrder"
  ADD COLUMN "rentalBalanceAtClose" DECIMAL(18,2),
  ADD COLUMN "rentalPaidAtClose" DECIMAL(18,2),
  ADD COLUMN "rentalChargeId" UUID,
  ADD COLUMN "rentalPaymentId" UUID;

ALTER TABLE "SalesOrder"
  ADD CONSTRAINT "SalesOrder_arenaId_rentalChargeId_fkey"
  FOREIGN KEY ("arenaId","rentalChargeId")
  REFERENCES "Charge"("arenaId","id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SalesOrder"
  ADD CONSTRAINT "SalesOrder_arenaId_rentalPaymentId_fkey"
  FOREIGN KEY ("arenaId","rentalPaymentId")
  REFERENCES "Payment"("arenaId","id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "SalesOrder_arenaId_rentalPaymentId_key"
  ON "SalesOrder" ("arenaId","rentalPaymentId");

CREATE INDEX "SalesOrder_arenaId_rentalChargeId_idx"
  ON "SalesOrder" ("arenaId","rentalChargeId");

ALTER TABLE "SalesOrder"
  ADD CONSTRAINT "SalesOrder_rental_checkout_check"
  CHECK (
    (
      ("reservationId" IS NULL OR "status" <> 'CLOSED')
      AND "rentalBalanceAtClose" IS NULL
      AND "rentalPaidAtClose" IS NULL
      AND "rentalChargeId" IS NULL
      AND "rentalPaymentId" IS NULL
    )
    OR (
      "reservationId" IS NOT NULL
      AND "status" = 'CLOSED'
      AND "rentalBalanceAtClose" IS NOT NULL
      AND "rentalPaidAtClose" IS NOT NULL
      AND "rentalBalanceAtClose" <> 'NaN'::numeric
      AND "rentalPaidAtClose" <> 'NaN'::numeric
      AND "rentalBalanceAtClose" >= 0
      AND "rentalPaidAtClose" >= 0
      AND "rentalPaidAtClose" <= "rentalBalanceAtClose"
      AND ("rentalBalanceAtClose" = 0 OR "rentalChargeId" IS NOT NULL)
      AND (("rentalPaymentId" IS NOT NULL) = ("rentalPaidAtClose" > 0))
    )
  );

CREATE FUNCTION "guard_sale_rental_checkout"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  r "CourtReservation"%ROWTYPE;
  c "Charge"%ROWTYPE;
  previous_paid NUMERIC;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."reservationId" IS DISTINCT FROM OLD."reservationId" THEN
      RAISE EXCEPTION 'Vínculo da reserva imutável';
    END IF;
  END IF;

  IF NEW."reservationId" IS NULL OR NEW."status" <> 'CLOSED' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO r FROM "CourtReservation"
  WHERE "arenaId" = NEW."arenaId"
    AND "id" = NEW."reservationId";

  IF NOT FOUND OR r."canceledAt" IS NOT NULL THEN
    RAISE EXCEPTION 'Reserva indisponível';
  END IF;

  IF NEW."rentalChargeId" IS NULL THEN
    IF r."amount" <> 0 OR NEW."rentalBalanceAtClose" <> 0 THEN
      RAISE EXCEPTION 'Cobrança do aluguel ausente';
    END IF;
    RETURN NEW;
  END IF;

  SELECT ch.* INTO c
  FROM "Charge" ch
  JOIN "ChargeOrigin" o
    ON o."arenaId" = ch."arenaId"
    AND o."id" = ch."originId"
  WHERE ch."arenaId" = NEW."arenaId"
    AND ch."id" = NEW."rentalChargeId"
    AND o."reservationId" = r."id"
    AND o."kind" = 'RESERVATION';

  IF NOT FOUND OR c."status" <> 'ACTIVE'
    OR c."amount" <> r."amount"
    OR c."clientId" IS DISTINCT FROM r."clientId" THEN
    RAISE EXCEPTION 'Cobrança da reserva incompatível';
  END IF;

  SELECT COALESCE(SUM("netAmount"),0)
  INTO previous_paid
  FROM "PaymentAllocationBalance"
  WHERE "arenaId" = NEW."arenaId"
    AND "chargeId" = c."id"
    AND "paymentId" IS DISTINCT FROM NEW."rentalPaymentId";

  IF c."amount" - previous_paid <> NEW."rentalBalanceAtClose" THEN
    RAISE EXCEPTION 'Saldo do aluguel incompatível';
  END IF;

  IF NEW."rentalPaymentId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "Payment" p
    JOIN "PaymentAllocationBalance" b
      ON b."arenaId" = p."arenaId"
      AND b."paymentId" = p."id"
    WHERE p."arenaId" = NEW."arenaId"
      AND p."id" = NEW."rentalPaymentId"
      AND p."saleOrderId" IS NULL
      AND p."actorId" = NEW."endedById"
      AND p."payerClientId" = r."clientId"
      AND p."amount" = NEW."rentalPaidAtClose"
      AND b."chargeId" = c."id"
      AND b."netAmount" = NEW."rentalPaidAtClose"
  ) THEN
    RAISE EXCEPTION 'Pagamento do aluguel incompatível';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "SalesOrder_rental_checkout_guard"
BEFORE INSERT OR UPDATE ON "SalesOrder"
FOR EACH ROW
EXECUTE FUNCTION "guard_sale_rental_checkout"();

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
  IF current_order."reservationId" IS NULL AND NOT EXISTS (SELECT 1 FROM "SalesOrderItem" WHERE "arenaId" = sid AND "orderId" = target AND "active") THEN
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

COMMIT;
