-- Contadores efêmeros compartilhados; não altera dados nem migrations anteriores.
CREATE TABLE "AuthThrottle" (
  "key" VARCHAR(64) NOT NULL,
  "count" INTEGER NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "AuthThrottle_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "AuthThrottle_count_check" CHECK ("count" > 0)
);
CREATE INDEX "AuthThrottle_expiresAt_idx" ON "AuthThrottle" ("expiresAt");
