import { createHash } from 'node:crypto';

const LIMIT = 10;
const keyFor = (kind, value) => createHash('sha256').update(`${kind}\0${value}`).digest('hex');

// Remove apenas contadores já vencidos, em lotes limitados, ignorando linhas bloqueadas.
export async function cleanupExpiredAuthThrottles(db) {
  return db.$executeRaw`
    DELETE FROM "AuthThrottle" WHERE "key" IN (
      SELECT "key" FROM "AuthThrottle" WHERE "expiresAt" <= CURRENT_TIMESTAMP
      ORDER BY "expiresAt" LIMIT 500 FOR UPDATE SKIP LOCKED
    )`;
}

// Um UPSERT atômico por chave serializa solicitações concorrentes entre instâncias.
export async function consumeLoginAttempt(db, { ip, slug, email }) {
  const keys = [keyFor('ip', ip), keyFor('identity', `${slug.trim().toLowerCase()}\0${email.trim().toLowerCase()}`)].sort();
  return db.$transaction(async tx => {
    let allowed = true;
    for (const key of keys) {
      const rows = await tx.$queryRaw`
        INSERT INTO "AuthThrottle" ("key", "count", "expiresAt")
        VALUES (${key}, 1, CURRENT_TIMESTAMP + INTERVAL '15 minutes')
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE WHEN "AuthThrottle"."expiresAt" <= CURRENT_TIMESTAMP THEN 1 ELSE LEAST("AuthThrottle"."count" + 1, 11) END,
          "expiresAt" = CASE WHEN "AuthThrottle"."expiresAt" <= CURRENT_TIMESTAMP THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes' ELSE "AuthThrottle"."expiresAt" END
        RETURNING "count"`;
      if (rows[0].count > LIMIT) allowed = false;
    }
    return allowed;
  });
}
