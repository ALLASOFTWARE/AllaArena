BEGIN;

ALTER TABLE "ChargeOrigin"
ADD COLUMN "reservationId" UUID,
ADD COLUMN "reservationBillingHash" VARCHAR(64);

ALTER TABLE "ChargeOrigin"
ADD CONSTRAINT "ChargeOrigin_arenaId_reservationId_fkey"
FOREIGN KEY ("arenaId", "reservationId")
REFERENCES "CourtReservation" ("arenaId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ChargeOrigin"
ADD CONSTRAINT "ChargeOrigin_arenaId_reservationId_key"
UNIQUE ("arenaId", "reservationId");

ALTER TABLE "ChargeOrigin"
ADD CONSTRAINT "ChargeOrigin_reservation_check"
CHECK (
  (
    "kind" = 'RESERVATION'
    AND "reservationId" IS NOT NULL
    AND "createdById" IS NOT NULL
    AND "reservationBillingHash" IS NOT NULL
    AND "reservationBillingHash" ~ '^[a-f0-9]{64}$'
  )
  OR (
    "kind" <> 'RESERVATION'
    AND "reservationId" IS NULL
    AND "reservationBillingHash" IS NULL
  )
);

ALTER TABLE "Charge"
ADD CONSTRAINT "Charge_reservation_check"
CHECK (
  "originKind" <> 'RESERVATION'
  OR (
    "category" = 'COURT_RENTAL'
    AND "clientId" IS NOT NULL
    AND "installment" = 1
  )
);

CREATE UNIQUE INDEX "Charge_one_per_reservation_origin"
ON "Charge" ("arenaId", "originId")
WHERE "originKind" = 'RESERVATION';

DROP TRIGGER "Charge_protect_received_amount" ON "Charge";

CREATE TRIGGER "Charge_protect_received_amount"
BEFORE UPDATE OF "status", "amount" ON "Charge"
FOR EACH ROW
WHEN (OLD."originKind" <> 'RESERVATION')
EXECUTE FUNCTION "protect_paid_charge"();

CREATE FUNCTION "guard_reservation_charge"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Cobrança de reserva não pode ser excluída'
      USING ERRCODE = '23514';
  END IF;

  IF OLD."status" <> 'ACTIVE'
     OR NEW."status" <> 'CANCELED'
     OR NEW."amount" <> OLD."amount"
     OR NEW."version" <> OLD."version" + 1
     OR ROW(
       NEW."id", NEW."arenaId", NEW."originId",
       NEW."originKind", NEW."clientId", NEW."category",
       NEW."description", NEW."competenceDate", NEW."dueDate",
       NEW."debtorKey", NEW."installment", NEW."createdAt"
     ) IS DISTINCT FROM ROW(
       OLD."id", OLD."arenaId", OLD."originId",
       OLD."originKind", OLD."clientId", OLD."category",
       OLD."description", OLD."competenceDate", OLD."dueDate",
       OLD."debtorKey", OLD."installment", OLD."createdAt"
     )
     OR EXISTS (
       SELECT 1 FROM "PaymentAllocationBalance" b
       WHERE b."arenaId" = OLD."arenaId"
         AND b."chargeId" = OLD."id"
         AND b."netAmount" <> 0
     )
     OR NOT EXISTS (
       SELECT 1 FROM "ChargeOrigin" o
       JOIN "CourtReservation" r
         ON r."arenaId" = o."arenaId"
        AND r."id" = o."reservationId"
       WHERE o."arenaId" = OLD."arenaId"
         AND o."id" = OLD."originId"
         AND r."canceledAt" IS NOT NULL
     )
  THEN
    RAISE EXCEPTION 'Cobrança de reserva exige cancelamento conciliado'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "Charge_reservation_guard"
BEFORE UPDATE OR DELETE ON "Charge"
FOR EACH ROW WHEN (OLD."originKind" = 'RESERVATION')
EXECUTE FUNCTION "guard_reservation_charge"();

CREATE FUNCTION "verify_reservation_billing"()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE origin_id UUID;
BEGIN
  IF TG_TABLE_NAME = 'ChargeOrigin' THEN
    IF NEW."kind" <> 'RESERVATION' THEN RETURN NEW; END IF;
    origin_id := NEW."id";

  ELSIF TG_TABLE_NAME = 'Charge' THEN
    IF NEW."originKind" <> 'RESERVATION' THEN RETURN NEW; END IF;
    origin_id := NEW."originId";

  ELSE
    SELECT o."id" INTO origin_id
    FROM "ChargeOrigin" o
    WHERE o."arenaId" = NEW."arenaId"
      AND o."reservationId" = NEW."id";

    IF origin_id IS NULL THEN RETURN NEW; END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM "ChargeOrigin" o
    JOIN "CourtReservation" r
      ON r."arenaId" = o."arenaId"
     AND r."id" = o."reservationId"
    JOIN "Charge" c
      ON c."arenaId" = o."arenaId"
     AND c."originId" = o."id"
    WHERE o."arenaId" = NEW."arenaId"
      AND o."id" = origin_id
      AND c."clientId" = r."clientId"
      AND c."amount" = r."amount"
      AND c."competenceDate" = r."date"
      AND c."dueDate" = r."date"
      AND (
        (r."canceledAt" IS NULL AND c."status" = 'ACTIVE')
        OR
        (r."canceledAt" IS NOT NULL AND c."status" = 'CANCELED')
      )
  ) THEN
    RAISE EXCEPTION 'Cobrança incompatível com a reserva'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "ChargeOrigin_reservation_consistency"
AFTER INSERT ON "ChargeOrigin"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "verify_reservation_billing"();

CREATE CONSTRAINT TRIGGER "Charge_reservation_consistency"
AFTER INSERT OR UPDATE ON "Charge"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "verify_reservation_billing"();

CREATE CONSTRAINT TRIGGER "CourtReservation_billing_consistency"
AFTER UPDATE ON "CourtReservation"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "verify_reservation_billing"();

CREATE TRIGGER "ChargeOrigin_reservation_immutable"
BEFORE UPDATE OR DELETE ON "ChargeOrigin"
FOR EACH ROW WHEN (OLD."kind" = 'RESERVATION')
EXECUTE FUNCTION "prevent_payment_history_change"();

COMMIT;
