BEGIN;

-- AlterTable
ALTER TABLE "ChargeOrigin" ADD COLUMN     "membershipCompetenceDate" DATE,
ADD COLUMN     "membershipId" UUID;

-- CreateTable
CREATE TABLE "AssociationPlan" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "amount" DECIMAL(18,2) NOT NULL,
    "dueDay" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AssociationPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssociationGroup" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AssociationGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssociationSchedule" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "weekDay" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,

    CONSTRAINT "AssociationSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssociationMember" (
    "id" UUID NOT NULL,
    "arenaId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "monthlyAmount" DECIMAL(18,2) NOT NULL,
    "firstMonthAmount" DECIMAL(18,2),
    "dueDay" INTEGER NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AssociationMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssociationPlan_arenaId_active_idx" ON "AssociationPlan"("arenaId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "AssociationPlan_arenaId_id_key" ON "AssociationPlan"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AssociationPlan_arenaId_name_key" ON "AssociationPlan"("arenaId", "name");

-- CreateIndex
CREATE INDEX "AssociationGroup_arenaId_active_idx" ON "AssociationGroup"("arenaId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "AssociationGroup_arenaId_id_key" ON "AssociationGroup"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AssociationGroup_arenaId_name_key" ON "AssociationGroup"("arenaId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "AssociationSchedule_arenaId_id_key" ON "AssociationSchedule"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AssociationSchedule_arenaId_groupId_weekDay_startMinute_end_key" ON "AssociationSchedule"("arenaId", "groupId", "weekDay", "startMinute", "endMinute");

-- CreateIndex
CREATE INDEX "AssociationMember_arenaId_clientId_idx" ON "AssociationMember"("arenaId", "clientId");

-- CreateIndex
CREATE INDEX "AssociationMember_arenaId_groupId_endsOn_idx" ON "AssociationMember"("arenaId", "groupId", "endsOn");

-- CreateIndex
CREATE UNIQUE INDEX "AssociationMember_arenaId_id_key" ON "AssociationMember"("arenaId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AssociationMember_arenaId_groupId_clientId_startsOn_key" ON "AssociationMember"("arenaId", "groupId", "clientId", "startsOn");

-- CreateIndex
CREATE UNIQUE INDEX "ChargeOrigin_membership_month_key" ON "ChargeOrigin"("arenaId", "membershipId", "membershipCompetenceDate");

-- AddForeignKey
ALTER TABLE "ChargeOrigin" ADD CONSTRAINT "ChargeOrigin_arenaId_membershipId_fkey" FOREIGN KEY ("arenaId", "membershipId") REFERENCES "AssociationMember"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssociationPlan" ADD CONSTRAINT "AssociationPlan_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssociationGroup" ADD CONSTRAINT "AssociationGroup_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssociationGroup" ADD CONSTRAINT "AssociationGroup_arenaId_planId_fkey" FOREIGN KEY ("arenaId", "planId") REFERENCES "AssociationPlan"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssociationSchedule" ADD CONSTRAINT "AssociationSchedule_arenaId_groupId_fkey" FOREIGN KEY ("arenaId", "groupId") REFERENCES "AssociationGroup"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssociationMember" ADD CONSTRAINT "AssociationMember_arenaId_fkey" FOREIGN KEY ("arenaId") REFERENCES "Arena"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssociationMember" ADD CONSTRAINT "AssociationMember_arenaId_groupId_fkey" FOREIGN KEY ("arenaId", "groupId") REFERENCES "AssociationGroup"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssociationMember" ADD CONSTRAINT "AssociationMember_arenaId_planId_fkey" FOREIGN KEY ("arenaId", "planId") REFERENCES "AssociationPlan"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssociationMember" ADD CONSTRAINT "AssociationMember_arenaId_clientId_fkey" FOREIGN KEY ("arenaId", "clientId") REFERENCES "Client"("arenaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;



ALTER TABLE "AssociationPlan"
ADD CONSTRAINT "AssociationPlan_data_check"
CHECK (
  length(btrim("name")) > 0
  AND "amount" > 0
  AND "amount" <> 'NaN'::numeric
  AND "dueDay" BETWEEN 1 AND 31
);

ALTER TABLE "AssociationGroup"
ADD CONSTRAINT "AssociationGroup_name_check"
CHECK (length(btrim("name")) > 0);

ALTER TABLE "AssociationSchedule"
ADD CONSTRAINT "AssociationSchedule_time_check"
CHECK (
  "weekDay" BETWEEN 0 AND 6
  AND "startMinute" >= 0
  AND "endMinute" <= 1440
  AND "startMinute" < "endMinute"
);

ALTER TABLE "AssociationMember"
ADD CONSTRAINT "AssociationMember_data_check"
CHECK (
  "monthlyAmount" > 0
  AND "monthlyAmount" <> 'NaN'::numeric
  AND (
    "firstMonthAmount" IS NULL
    OR (
      "firstMonthAmount" > 0
      AND "firstMonthAmount" <> 'NaN'::numeric
    )
  )
  AND "dueDay" BETWEEN 1 AND 31
  AND ("endsOn" IS NULL OR "endsOn" >= "startsOn")
);

CREATE UNIQUE INDEX "AssociationMember_open_group_client_key"
ON "AssociationMember" ("arenaId", "groupId", "clientId")
WHERE "endsOn" IS NULL;

ALTER TABLE "ChargeOrigin"
ADD CONSTRAINT "ChargeOrigin_membership_check"
CHECK (
  (
    "kind" = 'MEMBERSHIP'
    AND "membershipId" IS NOT NULL
    AND "membershipCompetenceDate" IS NOT NULL
    AND "membershipCompetenceDate" =
      date_trunc('month', "membershipCompetenceDate"::timestamp)::date
  )
  OR (
    "kind" <> 'MEMBERSHIP'
    AND "membershipId" IS NULL
    AND "membershipCompetenceDate" IS NULL
  )
);

ALTER TABLE "Charge"
ADD CONSTRAINT "Charge_membership_category_check"
CHECK (
  (
    "originKind" = 'MEMBERSHIP'
    AND "category" = 'MEMBERSHIP'
    AND "clientId" IS NOT NULL
    AND "dueDate" IS NOT NULL
    AND "installment" = 1
  )
  OR (
    "originKind" <> 'MEMBERSHIP'
    AND "category" <> 'MEMBERSHIP'
  )
);

CREATE UNIQUE INDEX "Charge_one_per_membership_origin"
ON "Charge" ("arenaId", "originId")
WHERE "originKind" = 'MEMBERSHIP';

CREATE FUNCTION "verify_membership_origin"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "Charge" c
    JOIN "AssociationMember" m
      ON m."arenaId" = NEW."arenaId"
      AND m."id" = NEW."membershipId"
    WHERE c."arenaId" = NEW."arenaId"
      AND c."originId" = NEW."id"
      AND c."clientId" = m."clientId"
      AND c."competenceDate" = NEW."membershipCompetenceDate"
  ) THEN
    RAISE EXCEPTION 'Mensalidade sem cobrança correspondente'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "ChargeOrigin_membership_consistency"
AFTER INSERT ON "ChargeOrigin"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
WHEN (NEW."kind" = 'MEMBERSHIP')
EXECUTE FUNCTION "verify_membership_origin"();

CREATE TRIGGER "ChargeOrigin_membership_immutable"
BEFORE UPDATE OR DELETE ON "ChargeOrigin"
FOR EACH ROW
WHEN (OLD."kind" = 'MEMBERSHIP')
EXECUTE FUNCTION "prevent_payment_history_change"();

CREATE FUNCTION "guard_membership_charge"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Histórico de mensalidade não pode ser excluído'
      USING ERRCODE = '23514';
  END IF;

  IF OLD."status" <> 'ACTIVE'
    OR NEW."status" <> 'CANCELED'
    OR NEW."version" <> OLD."version" + 1
    OR (
      to_jsonb(NEW) - ARRAY[
        'status', 'version', 'canceledAt', 'canceledById',
        'cancelReason', 'cancelKey', 'updatedAt'
      ]
    ) IS DISTINCT FROM (
      to_jsonb(OLD) - ARRAY[
        'status', 'version', 'canceledAt', 'canceledById',
        'cancelReason', 'cancelKey', 'updatedAt'
      ]
    )
  THEN
    RAISE EXCEPTION 'Histórico de mensalidade imutável'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "Charge_membership_immutable"
BEFORE UPDATE OR DELETE ON "Charge"
FOR EACH ROW
WHEN (OLD."originKind" = 'MEMBERSHIP')
EXECUTE FUNCTION "guard_membership_charge"();

COMMIT;
