BEGIN;

DROP INDEX "AssociationMember_open_group_client_key";

CREATE UNIQUE INDEX "AssociationMember_open_group_client_key"
ON "AssociationMember" (
    "arenaId",
    "groupId",
    "clientId"
)
WHERE "endsOn" IS NULL
  AND NOT "canceledBeforeStart";

COMMIT;
