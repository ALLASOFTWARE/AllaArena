BEGIN;

CREATE TABLE "Court" (
  "id" UUID PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "modalities" TEXT[] NOT NULL,
  "hourlyRate" DECIMAL(18,2) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "Court_arenaId_fkey"
    FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,

  CONSTRAINT "Court_arenaId_id_key"
    UNIQUE ("arenaId", "id"),

  CONSTRAINT "Court_arenaId_name_key"
    UNIQUE ("arenaId", "name"),

  CONSTRAINT "Court_name_check"
    CHECK (btrim("name") <> ''),

  CONSTRAINT "Court_modalities_check"
    CHECK (
      cardinality("modalities") BETWEEN 1 AND 10
      AND array_position("modalities", NULL::text) IS NULL
    ),

  CONSTRAINT "Court_hourlyRate_check"
    CHECK (
      "hourlyRate" >= 0
      AND "hourlyRate" <> 'NaN'::numeric
    )
);

CREATE UNIQUE INDEX "Court_name_ci_key"
ON "Court" ("arenaId", lower(btrim("name")));

CREATE INDEX "Court_arenaId_active_idx"
ON "Court" ("arenaId", "active");

ALTER TABLE "AssociationGroup"
ADD COLUMN "courtId" UUID;

ALTER TABLE "AssociationGroup"
ADD CONSTRAINT "AssociationGroup_arenaId_courtId_fkey"
FOREIGN KEY ("arenaId", "courtId")
REFERENCES "Court" ("arenaId", "id")
ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "RolePermission" (
  "id",
  "arenaId",
  "roleId",
  "permission"
)
SELECT
  gen_random_uuid(),
  r."arenaId",
  r."id",
  p.permission
FROM "Role" r
CROSS JOIN (
  VALUES
    ('courts.read'),
    ('courts.manage')
) AS p(permission)
WHERE r."kind" = 'OWNER'
ON CONFLICT ("arenaId", "roleId", "permission")
DO NOTHING;

COMMIT;
