import { Prisma } from '@prisma/client';

import {
  loadFinancialActor,
} from './financeiroAccessService.js';

import {
  parseDashboardPeriod,
} from './dashboardService.js';

import {
  todayBrazil,
} from '../utils/mensalidade.js';

const permissions = [
  'clients.read',
  'associations.read',
  'lessons.read',
  'charges.read',
  'payments.read',
];

const money = value => value == null
  ? '0.00'
  : value.toFixed(2);

async function clientReport(tx, arenaId, bounds) {
  const [totals] = await tx.$queryRaw`
    SELECT
      COUNT(*)::int AS "totalCount",
      COUNT(*) FILTER (
        WHERE "active"
      )::int AS "activeCount",
      COUNT(*) FILTER (
        WHERE NOT "active"
      )::int AS "inactiveCount",
      COUNT(*) FILTER (
        WHERE "createdAt" >= ${bounds.start}
          AND "createdAt" < ${bounds.end}
      )::int AS "newCount"
    FROM "Client"
    WHERE "arenaId" = ${arenaId}::uuid
  `;

  const daily = await tx.$queryRaw`
    SELECT
      TO_CHAR(
        "createdAt" AT TIME ZONE 'America/Sao_Paulo',
        'YYYY-MM-DD'
      ) AS date,
      COUNT(*)::int AS count
    FROM "Client"
    WHERE "arenaId" = ${arenaId}::uuid
      AND "createdAt" >= ${bounds.start}
      AND "createdAt" < ${bounds.end}
    GROUP BY 1
    ORDER BY 1
  `;

  return { ...totals, daily };
}

function associationLinks(arenaId) {
  return Prisma.sql`
    SELECT
      m."clientId",
      m."startsOn" AS started,
      m."endsOn" AS ended,
      m."canceledBeforeStart" AS canceled,
      g.id AS "groupId",
      g.name AS "groupName",
      p.id AS "planId",
      p.name AS "planName"
    FROM "AssociationMember" m
    JOIN "AssociationGroup" g
      ON g."arenaId" = m."arenaId"
      AND g.id = m."groupId"
    JOIN "AssociationPlan" p
      ON p."arenaId" = m."arenaId"
      AND p.id = m."planId"
    WHERE m."arenaId" = ${arenaId}::uuid
  `;
}

function lessonLinks(arenaId) {
  return Prisma.sql`
    SELECT
      e."clientId",
      e."startDate" AS started,
      e."endDate" AS ended,
      (e.status = 'CANCELED') AS canceled,
      c.id AS "groupId",
      c.name AS "groupName",
      p.id AS "planId",
      p.name AS "planName"
    FROM "LessonEnrollment" e
    JOIN "LessonClass" c
      ON c."arenaId" = e."arenaId"
      AND c.id = e."lessonClassId"
    JOIN "LessonPlan" p
      ON p."arenaId" = e."arenaId"
      AND p.id = e."lessonPlanId"
    WHERE e."arenaId" = ${arenaId}::uuid
  `;
}

function currentLinks(source, today) {
  return Prisma.sql`
    SELECT *
    FROM (${source}) links
    WHERE NOT canceled
      AND started <= ${today}::date
      AND (ended IS NULL OR ended >= ${today}::date)
  `;
}

async function linkReport(tx, source, period, today) {
  const [totals] = await tx.$queryRaw`
    WITH links AS (${source})
    SELECT
      COUNT(*)::int AS "totalLinks",

      COUNT(*) FILTER (
        WHERE NOT canceled
          AND started <= ${today}::date
          AND (ended IS NULL OR ended >= ${today}::date)
      )::int AS "activeLinks",

      COUNT(DISTINCT "clientId") FILTER (
        WHERE NOT canceled
          AND started <= ${today}::date
          AND (ended IS NULL OR ended >= ${today}::date)
      )::int AS "activePeople",

      COUNT(*) FILTER (
        WHERE NOT canceled
          AND started > ${today}::date
      )::int AS "scheduledLinks",

      COUNT(*) FILTER (
        WHERE NOT canceled
          AND ended < ${today}::date
      )::int AS "endedLinks",

      COUNT(*) FILTER (
        WHERE canceled
      )::int AS "canceledLinks",

      COUNT(*) FILTER (
        WHERE NOT canceled
          AND started BETWEEN
            ${period.from}::date AND ${period.to}::date
          AND started <= ${today}::date
      )::int AS "startedInPeriod"

    FROM links
  `;

  const rows = await tx.$queryRaw`
    SELECT
      "groupId",
      "groupName",
      "planId",
      "planName",
      COUNT(*)::int AS "activeLinks",
      COUNT(DISTINCT "clientId")::int AS "activePeople"
    FROM (${currentLinks(source, today)}) links
    GROUP BY GROUPING SETS (
      ("groupId", "groupName"),
      ("planId", "planName")
    )
    ORDER BY "groupName", "planName"
  `;

  return {
    ...totals,
    byGroup: rows.filter(r => r.groupId).map(r => ({
      id: r.groupId,
      name: r.groupName,
      activeLinks: r.activeLinks,
      activePeople: r.activePeople,
    })),
    byPlan: rows.filter(r => r.planId).map(r => ({
      id: r.planId,
      name: r.planName,
      activeLinks: r.activeLinks,
      activePeople: r.activePeople,
    })),
  };
}

function chargeBalances(arenaId) {
  return Prisma.sql`
    SELECT
      c.id,
      c."clientId",
      c.category,
      c."competenceDate",
      c."dueDate",
      c.amount,
      COALESCE(a.paid, 0) AS paid,
      GREATEST(
        c.amount - COALESCE(a.paid, 0), 0
      ) AS balance
    FROM "Charge" c
    LEFT JOIN LATERAL (
      SELECT SUM(pa."netAmount") AS paid
      FROM "PaymentAllocationBalance" pa
      WHERE pa."arenaId" = c."arenaId"
        AND pa."chargeId" = c.id
    ) a ON true
    WHERE c."arenaId" = ${arenaId}::uuid
      AND c.status = 'ACTIVE'
  `;
}

function balanceJSON(row) {
  return {
    outstandingAmount: money(row.outstandingAmount),
    overdueAmount: money(row.overdueAmount),
    openCount: row.openCount,
    overdueCount: row.overdueCount,
    overdueClients: row.overdueClients,
  };
}

async function debtReport(tx, arenaId, today, canReadClients) {
  const rows = await tx.$queryRaw`
    WITH balances AS (${chargeBalances(arenaId)})
    SELECT
      category,
      SUM(balance) AS "outstandingAmount",
      SUM(balance) FILTER (
        WHERE "dueDate" < ${today}::date
      ) AS "overdueAmount",
      COUNT(*) FILTER (
        WHERE balance > 0
      )::int AS "openCount",
      COUNT(*) FILTER (
        WHERE balance > 0
          AND "dueDate" < ${today}::date
      )::int AS "overdueCount",
      COUNT(DISTINCT "clientId") FILTER (
        WHERE balance > 0
          AND "dueDate" < ${today}::date
      )::int AS "overdueClients"
    FROM balances
    GROUP BY GROUPING SETS ((), (category))
    ORDER BY category NULLS FIRST
  `;

  const result = {
    ...balanceJSON(rows.find(r => r.category === null)),
    byCategory: rows.filter(r => r.category !== null)
      .map(r => ({
        category: r.category,
        ...balanceJSON(r),
      })),
  };

  if (canReadClients) {
    const ranking = await tx.$queryRaw`
      WITH balances AS (${chargeBalances(arenaId)})
      SELECT
        c.id AS "clientId",
        c.name,
        SUM(b.balance) AS "overdueAmount",
        COUNT(*)::int AS "overdueCount",
        MIN(b."dueDate")::text AS "oldestDueDate"
      FROM balances b
      JOIN "Client" c
        ON c."arenaId" = ${arenaId}::uuid
        AND c.id = b."clientId"
      WHERE b.balance > 0
        AND b."dueDate" < ${today}::date
      GROUP BY c.id, c.name
      ORDER BY SUM(b.balance) DESC, c.id
      LIMIT 100
    `;

    result.rankingLimit = 100;
    result.ranking = ranking.map(row => ({
      ...row,
      overdueAmount: money(row.overdueAmount),
    }));
  }

  return result;
}

async function monthlyReport(tx, arenaId, period, today) {
  const rows = await tx.$queryRaw`
    WITH balances AS (${chargeBalances(arenaId)})
    SELECT
      category,
      COUNT(*)::int AS "chargeCount",
      SUM(amount) AS "billedAmount",
      SUM(paid) AS "paidAmount",
      SUM(balance) AS "outstandingAmount",
      SUM(balance) FILTER (
        WHERE "dueDate" < ${today}::date
      ) AS "overdueAmount"
    FROM balances
    WHERE category IN ('MEMBERSHIP', 'TUITION')
      AND "competenceDate" BETWEEN
        ${period.from}::date AND ${period.to}::date
    GROUP BY GROUPING SETS ((), (category))
    ORDER BY category NULLS FIRST
  `;

  const serialize = row => ({
    chargeCount: row.chargeCount,
    billedAmount: money(row.billedAmount),
    paidAmount: money(row.paidAmount),
    outstandingAmount: money(row.outstandingAmount),
    overdueAmount: money(row.overdueAmount),
  });

  return {
    dateBasis: 'COMPETENCE_DATE',
    ...serialize(rows.find(r => r.category === null)),
    byCategory: rows.filter(r => r.category !== null)
      .map(r => ({
        category: r.category,
        ...serialize(r),
      })),
  };
}

async function monthlyReceipts(tx, arenaId, bounds) {
  const rows = await tx.$queryRaw`
    WITH events AS (
      SELECT
        c.category,
        a.amount AS received,
        0::numeric AS reversed
      FROM "PaymentAllocation" a
      JOIN "Payment" p
        ON p."arenaId" = a."arenaId"
        AND p.id = a."paymentId"
      JOIN "Charge" c
        ON c."arenaId" = a."arenaId"
        AND c.id = a."chargeId"
      WHERE a."arenaId" = ${arenaId}::uuid
        AND c.category IN ('MEMBERSHIP', 'TUITION')
        AND p."createdAt" >= ${bounds.start}
        AND p."createdAt" < ${bounds.end}

      UNION ALL

      SELECT
        c.category,
        0::numeric AS received,
        a.amount AS reversed
      FROM "PaymentReversalAllocation" a
      JOIN "PaymentReversal" r
        ON r."arenaId" = a."arenaId"
        AND r.id = a."reversalId"
        AND r."paymentId" = a."paymentId"
      JOIN "Charge" c
        ON c."arenaId" = a."arenaId"
        AND c.id = a."chargeId"
      WHERE a."arenaId" = ${arenaId}::uuid
        AND c.category IN ('MEMBERSHIP', 'TUITION')
        AND r."createdAt" >= ${bounds.start}
        AND r."createdAt" < ${bounds.end}
    )
    SELECT
      category,
      SUM(received) AS "grossAmount",
      SUM(reversed) AS "reversedAmount",
      SUM(received - reversed) AS "netAmount"
    FROM events
    GROUP BY GROUPING SETS ((), (category))
    ORDER BY category NULLS FIRST
  `;

  const serialize = row => ({
    grossAmount: money(row.grossAmount),
    reversedAmount: money(row.reversedAmount),
    netAmount: money(row.netAmount),
  });

  return {
    dateBasis: 'MOVEMENT_DATE',
    ...serialize(rows.find(r => r.category === null)),
    byCategory: rows.filter(r => r.category !== null)
      .map(r => ({
        category: r.category,
        ...serialize(r),
      })),
  };
}

export async function getPeopleReport(db, actor, input = {}) {
  const current = todayBrazil();
  const period = parseDashboardPeriod(input, current);
  const today = current.toISOString().slice(0, 10);

  return db.$transaction(async tx => {
    const context = await loadFinancialActor(
      tx, actor, permissions
    );

    if (!['OWNER', 'ADMIN', 'FINANCE'].includes(
      context.user.role.kind
    )) {
      throw new Error('Acesso negado');
    }

    const can = permission =>
      context.permissions.includes(permission);

    const arenaId = actor.arenaId;

    const [bounds] = await tx.$queryRaw`
      SELECT
        (${period.from}::date::timestamp
          AT TIME ZONE 'America/Sao_Paulo') AS start,
        ((${period.to}::date + 1)::timestamp
          AT TIME ZONE 'America/Sao_Paulo') AS end
    `;

    const result = {
      period,
      timezone: 'America/Sao_Paulo',
      asOf: today,
    };

    if (can('clients.read')) {
      result.clients = await clientReport(
        tx, arenaId, bounds
      );
    }

    if (can('associations.read')) {
      result.associations = await linkReport(
        tx, associationLinks(arenaId), period, today
      );
    }

    if (can('lessons.read')) {
      result.lessons = await linkReport(
        tx, lessonLinks(arenaId), period, today
      );
    }

    if (can('associations.read') && can('lessons.read')) {
      const [combined] = await tx.$queryRaw`
        SELECT COUNT(*)::int AS "activePeople"
        FROM (
          SELECT "clientId"
          FROM (${currentLinks(
            associationLinks(arenaId), today
          )}) associations

          UNION

          SELECT "clientId"
          FROM (${currentLinks(
            lessonLinks(arenaId), today
          )}) lessons
        ) people
      `;

      result.combined = combined;
    }

    if (can('charges.read')) {
      result.debts = await debtReport(
        tx, arenaId, today, can('clients.read')
      );

      result.monthlyCharges = await monthlyReport(
        tx, arenaId, period, today
      );
    }

    if (can('payments.read')) {
      result.monthlyReceipts = await monthlyReceipts(
        tx, arenaId, bounds
      );
    }

    return result;
  }, {
    isolationLevel: 'RepeatableRead',
    timeout: 20000,
  });
}
