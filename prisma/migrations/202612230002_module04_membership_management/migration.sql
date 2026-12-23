BEGIN;

ALTER TABLE "AssociationMember"
ADD COLUMN "canceledBeforeStart" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "AssociationMember"
ADD CONSTRAINT "AssociationMember_early_cancel_check"
CHECK (
    NOT "canceledBeforeStart"
    OR "endsOn" IS NULL
);

DROP INDEX "AssociationMember_arenaId_groupId_clientId_startsOn_key";

CREATE UNIQUE INDEX "AssociationMember_active_start_key"
ON "AssociationMember" (
    "arenaId",
    "groupId",
    "clientId",
    "startsOn"
)
WHERE NOT "canceledBeforeStart";

CREATE FUNCTION protect_member_early_cancel()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD."canceledBeforeStart" AND NOT NEW."canceledBeforeStart" THEN
        RAISE EXCEPTION 'Adesão cancelada não pode ser reativada';
    END IF;

    IF NEW."canceledBeforeStart" AND NOT OLD."canceledBeforeStart" THEN
        IF EXISTS (
            SELECT 1
            FROM "ChargeOrigin"
            WHERE "arenaId" = NEW."arenaId"
              AND "membershipId" = NEW."id"
        ) THEN
            RAISE EXCEPTION 'Vínculo possui histórico de cobranças';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AssociationMember_protect_early_cancel"
BEFORE UPDATE OF "canceledBeforeStart" ON "AssociationMember"
FOR EACH ROW
EXECUTE FUNCTION protect_member_early_cancel();

CREATE FUNCTION protect_membership_origin_early_cancel()
RETURNS TRIGGER AS $$
DECLARE
    canceled BOOLEAN;
BEGIN
    IF NEW."kind" = 'MEMBERSHIP' THEN
        SELECT "canceledBeforeStart" INTO canceled
        FROM "AssociationMember"
        WHERE "arenaId" = NEW."arenaId"
          AND "id" = NEW."membershipId"
        FOR SHARE;

        IF canceled IS TRUE THEN
            RAISE EXCEPTION 'Adesão cancelada não pode gerar mensalidade';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ChargeOrigin_protect_early_cancel"
BEFORE INSERT ON "ChargeOrigin"
FOR EACH ROW
EXECUTE FUNCTION protect_membership_origin_early_cancel();

COMMIT;
