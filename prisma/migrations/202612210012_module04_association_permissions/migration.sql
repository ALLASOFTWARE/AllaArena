BEGIN;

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
    ('associations.read'),
    ('associations.manage')
) AS p(permission)
WHERE r."kind" = 'OWNER'
ON CONFLICT (
  "arenaId",
  "roleId",
  "permission"
)
DO NOTHING;

COMMIT;
