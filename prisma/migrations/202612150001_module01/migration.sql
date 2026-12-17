-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIAL', 'ACTIVE', 'OVERDUE', 'SUSPENDED', 'CANCELED');

-- CreateEnum
CREATE TYPE "RoleKind" AS ENUM ('OWNER', 'ADMIN', 'FINANCE', 'ATTENDANT', 'WAITER');

-- CreateTable
CREATE TABLE "Arena" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Arena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformUser" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Role" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "kind" "RoleKind" NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "permission" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserPermission" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "permission" TEXT NOT NULL,
    "allowed" BOOLEAN NOT NULL,

    CONSTRAINT "UserPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSession" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "csrfHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSession" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "csrfHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserPasswordReset" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "usedAt" TIMESTAMPTZ(3),

    CONSTRAINT "UserPasswordReset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformPasswordReset" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "usedAt" TIMESTAMPTZ(3),

    CONSTRAINT "PlatformPasswordReset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaasPlan" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "SaasPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaasPlanVersion" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "trialDays" INTEGER NOT NULL,
    "toleranceDays" INTEGER NOT NULL,
    "userLimit" INTEGER NOT NULL,
    "courtLimit" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaasPlanVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "versionId" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "dueDate" DATE,
    "endedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Client" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "cpf" TEXT,
    "phone" TEXT,
    "birthDate" DATE,
    "notes" TEXT,
    "creditLimit" DECIMAL(18,2),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" UUID NOT NULL,
    "arenaId" UUID,
    "userId" UUID,
    "platformUserId" UUID,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Arena_slug_key" ON "Arena"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformUser_email_key" ON "PlatformUser"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Role_arenaId_id_key" ON "Role"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Role_arenaId_kind_key" ON "Role"("arenaId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "RolePermission_arenaId_roleId_permission_key" ON "RolePermission"("arenaId", "roleId", "permission");

-- CreateIndex
CREATE UNIQUE INDEX "User_arenaId_id_key" ON "User"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "User_arenaId_email_key" ON "User"("arenaId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "UserPermission_arenaId_userId_permission_key" ON "UserPermission"("arenaId", "userId", "permission");

-- CreateIndex
CREATE UNIQUE INDEX "UserSession_tokenHash_key" ON "UserSession"("tokenHash");

-- CreateIndex
CREATE INDEX "UserSession_arenaId_userId_idx" ON "UserSession"("arenaId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSession_tokenHash_key" ON "PlatformSession"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "UserPasswordReset_tokenHash_key" ON "UserPasswordReset"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformPasswordReset_tokenHash_key" ON "PlatformPasswordReset"("tokenHash");

-- CreateIndex
CREATE INDEX "Subscription_arenaId_startsAt_idx" ON "Subscription"("arenaId", "startsAt");

-- CreateIndex
CREATE INDEX "Client_arenaId_phone_idx" ON "Client"("arenaId", "phone");

-- CreateIndex
CREATE INDEX "Client_arenaId_name_idx" ON "Client"("arenaId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Client_arenaId_id_key" ON "Client"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Client_arenaId_cpf_key" ON "Client"("arenaId", "cpf");

-- CreateIndex
CREATE INDEX "AuditEvent_arenaId_createdAt_idx" ON "AuditEvent"("arenaId", "createdAt");

-- AddForeignKey
ALTER TABLE "Role" ADD CONSTRAINT "Role_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_arenaId_roleId_fkey" FOREIGN KEY ("arenaId", "roleId") REFERENCES "Role"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_arenaId_roleId_fkey" FOREIGN KEY ("arenaId", "roleId") REFERENCES "Role"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPermission" ADD CONSTRAINT "UserPermission_arenaId_userId_fkey" FOREIGN KEY ("arenaId", "userId") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSession" ADD CONSTRAINT "UserSession_arenaId_userId_fkey" FOREIGN KEY ("arenaId", "userId") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformSession" ADD CONSTRAINT "PlatformSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "PlatformUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPasswordReset" ADD CONSTRAINT "UserPasswordReset_arenaId_userId_fkey" FOREIGN KEY ("arenaId", "userId") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformPasswordReset" ADD CONSTRAINT "PlatformPasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "PlatformUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaasPlanVersion" ADD CONSTRAINT "SaasPlanVersion_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SaasPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "SaasPlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_arenaId_userId_fkey" FOREIGN KEY ("arenaId", "userId") REFERENCES "User"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_platformUserId_fkey" FOREIGN KEY ("platformUserId") REFERENCES "PlatformUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Integridade adicional não expressa no schema Prisma.
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_one_actor_check"
  CHECK (("userId" IS NOT NULL AND "arenaId" IS NOT NULL AND "platformUserId" IS NULL)
      OR ("userId" IS NULL AND "platformUserId" IS NOT NULL));
ALTER TABLE "Client" ADD CONSTRAINT "Client_creditLimit_check"
  CHECK ("creditLimit" IS NULL OR "creditLimit" >= 0);
ALTER TABLE "Client" ADD CONSTRAINT "Client_cpf_format_check"
  CHECK ("cpf" IS NULL OR "cpf" ~ '^[0-9]{11}$');
ALTER TABLE "SaasPlanVersion" ADD CONSTRAINT "SaasPlanVersion_values_check"
  CHECK ("amount" >= 0 AND "trialDays" >= 0 AND "toleranceDays" >= 0 AND "userLimit" > 0 AND "courtLimit" >= 0);
CREATE UNIQUE INDEX "Subscription_one_current_per_arena" ON "Subscription" ("arenaId") WHERE "endedAt" IS NULL;
