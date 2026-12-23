-- PostgreSQL exige commit dos novos valores antes de usá-los em constraints.
BEGIN;
ALTER TYPE "ChargeOriginKind" ADD VALUE 'SALE';
ALTER TYPE "StockMovementKind" ADD VALUE 'SALE';
COMMIT;
