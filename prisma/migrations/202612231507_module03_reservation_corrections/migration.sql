BEGIN;

ALTER TABLE "SalesCorrection"
  ADD COLUMN "rentalRefundedAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN "rentalReversalId" UUID;

ALTER TABLE "SalesCorrection"
  ADD CONSTRAINT "SalesCorrection_arenaId_rentalReversalId_fkey"
  FOREIGN KEY ("arenaId","rentalReversalId")
  REFERENCES "PaymentReversal"("arenaId","id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "SalesCorrection_arenaId_rentalReversalId_key"
  ON "SalesCorrection"("arenaId","rentalReversalId");

ALTER TABLE "SalesCorrection"
  ADD CONSTRAINT "SalesCorrection_rental_refund_check"
  CHECK (
    "rentalRefundedAmount" >= 0
    AND "rentalRefundedAmount" <> 'NaN'::numeric
    AND (("rentalRefundedAmount" > 0) = ("rentalReversalId" IS NOT NULL))
  );

CREATE FUNCTION "guard_sale_rental_correction"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  original_order "SalesOrder"%ROWTYPE;
BEGIN
  SELECT * INTO original_order FROM "SalesOrder"
  WHERE "arenaId" = NEW."arenaId"
    AND "id" = NEW."orderId";

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Comanda original não encontrada';
  END IF;

  IF NEW."kind" = 'REOPEN' AND NOT EXISTS (
    SELECT 1 FROM "SalesOrder" s
    WHERE s."arenaId" = NEW."arenaId"
      AND s."id" = NEW."replacementOrderId"
      AND s."reservationId" IS NOT DISTINCT FROM original_order."reservationId"
  ) THEN
    RAISE EXCEPTION 'Reabertura deve preservar a reserva';
  END IF;

  IF NEW."rentalReversalId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "PaymentReversal" r
    JOIN "PaymentReversalAllocation" a
      ON a."arenaId" = r."arenaId"
      AND a."reversalId" = r."id"
    WHERE r."arenaId" = NEW."arenaId"
      AND r."id" = NEW."rentalReversalId"
      AND r."paymentId" = original_order."rentalPaymentId"
      AND r."actorId" = NEW."actorId"
      AND r."saleCorrectionId" IS NULL
      AND r."amount" = NEW."rentalRefundedAmount"
      AND a."chargeId" = original_order."rentalChargeId"
      AND a."amount" = NEW."rentalRefundedAmount"
  ) THEN
    RAISE EXCEPTION 'Estorno do aluguel incompatível';
  END IF;

  IF original_order."rentalPaymentId" IS NOT NULL AND EXISTS (
    SELECT 1 FROM "PaymentAllocationBalance" b
    WHERE b."arenaId" = NEW."arenaId"
      AND b."paymentId" = original_order."rentalPaymentId"
      AND b."netAmount" <> 0
  ) THEN
    RAISE EXCEPTION 'Pagamento do aluguel ainda não estornado';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "SalesCorrection_rental_guard"
BEFORE INSERT ON "SalesCorrection"
FOR EACH ROW
EXECUTE FUNCTION "guard_sale_rental_correction"();

COMMIT;
