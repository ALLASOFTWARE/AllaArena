BEGIN;

ALTER TABLE "SalesOrder"
  ADD COLUMN "reservationId" UUID;

ALTER TABLE "SalesOrder"
  ADD CONSTRAINT "SalesOrder_reservation_fkey"
  FOREIGN KEY ("arenaId", "reservationId")
  REFERENCES "CourtReservation" ("arenaId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SalesOrder"
  ADD CONSTRAINT "SalesOrder_reservation_kind_check"
  CHECK ("reservationId" IS NULL OR "kind" = 'TAB');

CREATE INDEX "SalesOrder_reservation_idx"
  ON "SalesOrder" ("arenaId", "reservationId");

CREATE UNIQUE INDEX "SalesOrder_open_reservation_key"
  ON "SalesOrder" ("arenaId", "reservationId")
  WHERE "reservationId" IS NOT NULL AND "status" = 'OPEN';

COMMIT;
