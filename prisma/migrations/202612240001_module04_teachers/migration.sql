BEGIN;

CREATE TABLE "Teacher" (
  "id" UUID NOT NULL PRIMARY KEY,
  "arenaId" UUID NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "phone" VARCHAR(15),
  "note" VARCHAR(500),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "Teacher_name_check"
    CHECK (btrim("name") <> ''),

  CONSTRAINT "Teacher_phone_check"
    CHECK ("phone" IS NULL OR "phone" ~ '^[0-9]{10,15}$'),

  CONSTRAINT "Teacher_version_check"
    CHECK ("version" >= 1),

  CONSTRAINT "Teacher_arenaId_fkey"
    FOREIGN KEY ("arenaId")
    REFERENCES "Arena"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Teacher_arenaId_id_key"
  ON "Teacher"("arenaId", "id");

CREATE INDEX "Teacher_arenaId_active_name_idx"
  ON "Teacher"("arenaId", "active", "name");

INSERT INTO "RolePermission"
  ("id", "arenaId", "roleId", "permission")
SELECT gen_random_uuid(), r."arenaId", r."id", p.permission
FROM "Role" r
CROSS JOIN (
  VALUES ('lessons.read'), ('lessons.manage')
) AS p(permission)
WHERE r."kind" = 'OWNER'
ON CONFLICT ("arenaId", "roleId", "permission") DO NOTHING;

COMMIT;
