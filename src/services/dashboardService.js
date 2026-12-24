import { Prisma } from '@prisma/client';

import { loadFinancialActor } from './financeiroAccessService.js';
import { getChargeSummary } from './cobrancaService.js';
import { getPayableSummary } from './contaPagarService.js';
import { parseChargeDate } from '../validators/cobrancaValidator.js';
import { todayBrazil } from '../utils/mensalidade.js';

export class DashboardQueryError extends Error {}

const permissions = [
  'arena.read',
  'sales.read',
  'charges.read',
  'payments.read',
  'payables.read',
  'products.read',
  'associations.read',
  'cash.read',
  'cash.read.all',
  'clients.read',
];

const money = value =>
  value == null ? '0.00' : value.toFixed(2);

export function parseDashboardPeriod(input = {}, today = todayBrazil()) {
  try {
    if (Object.keys(input).some(key => !['from', 'to'].includes(key))) {
      throw new Error();
    }

    const current = today.toISOString().slice(0, 10);

    const from = parseChargeDate(
      input.from ?? current.slice(0, 7) + '-01'
    );

    const to = parseChargeDate(input.to ?? current);

    if (from > to || to - from > 365 * 86400000) {
      throw new Error();
    }

    return {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
    };
  } catch {
    throw new DashboardQueryError(
      'Informe um período válido de até 366 dias.'
    );
  }
}

export async function getDashboard(db, actor, input = {}) {
  const today = todayBrazil();
  const period = parseDashboardPeriod(input, today);

  return db.$transaction(async tx => {
    const context = await loadFinancialActor(tx, actor, permissions);
    const can = permission => context.permissions.includes(permission);
    const arenaId = actor.arenaId;

    const result = { period };

    // Limites do período no fuso brasileiro.
    // A data final é inclusiva.

    const [bounds] = await tx.$queryRaw`
      SELECT
        (${period.from}::date::timestamp
          AT TIME ZONE 'America/Sao_Paulo') AS "start",

        ((${period.to}::date + 1)::timestamp
          AT TIME ZONE 'America/Sao_Paulo') AS "end"
    `;

    const dates = {
      gte: bounds.start,
      lt: bounds.end,
    };

    // Vendas concluídas e não estornadas.

    if (can('sales.read')) {
      const sales = await tx.salesOrder.aggregate({
        where: {
          arenaId,
          status: 'CLOSED',
          correction: { is: null },
          endedAt: dates,
        },
        _count: { _all: true },
        _sum: { total: true },
      });

      result.sales = {
        totalAmount: money(sales._sum.total),
        closedCount: sales._count._all,
        openCount: await tx.salesOrder.count({
          where: { arenaId, status: 'OPEN' },
        }),
      };
    }

    // Entradas efetivas menos estornos registrados no período.

    if (can('payments.read')) {
      const [row] = await tx.$queryRaw`
        SELECT

          COALESCE((
            SELECT SUM(p."amount")
            FROM "Payment" p
            WHERE p."arenaId" = ${arenaId}::uuid
              AND p."createdAt" >= ${bounds.start}
              AND p."createdAt" < ${bounds.end}
          ), 0) AS received,

          COALESCE((
            SELECT SUM(r."amount")
            FROM "PaymentReversal" r
            WHERE r."arenaId" = ${arenaId}::uuid
              AND r."createdAt" >= ${bounds.start}
              AND r."createdAt" < ${bounds.end}
          ), 0) AS reversed
      `;

      result.receipts = {
        grossAmount: money(row.received),
        reversedAmount: money(row.reversed),
        netAmount: money(row.received.minus(row.reversed)),
      };
    }

    // Saídas efetivas, inclusive pagamentos externos.

    if (can('payables.read')) {
      const [row] = await tx.$queryRaw`
        SELECT

          COALESCE((
            SELECT SUM(p."amount")
            FROM "PayablePayment" p
            WHERE p."arenaId" = ${arenaId}::uuid
              AND p."paidAt" >= ${bounds.start}
              AND p."paidAt" < ${bounds.end}
          ), 0) AS paid,

          COALESCE((
            SELECT SUM(r."amount")
            FROM "PayablePaymentReversal" r
            WHERE r."arenaId" = ${arenaId}::uuid
              AND r."createdAt" >= ${bounds.start}
              AND r."createdAt" < ${bounds.end}
          ), 0) AS reversed
      `;

      result.expenses = {
        grossAmount: money(row.paid),
        reversedAmount: money(row.reversed),
        netAmount: money(row.paid.minus(row.reversed)),
      };

      const summary = await getPayableSummary(tx, actor);

      result.payables = {
        outstandingAmount: summary.totalOutstandingAmount,
        overdueAmount: summary.overdueOutstandingAmount,
        openCount: summary.openCount,
        overdueCount: summary.overdueCount,
      };
    }

    // A diferença não é lucro e não representa saldo físico de caixa.

    if (result.receipts && result.expenses) {
      result.financialResult = new Prisma.Decimal(
        result.receipts.netAmount
      ).minus(result.expenses.netAmount).toFixed(2);
    }

    // Valores em aberto na data atual, independentemente da competência.

    if (can('charges.read')) {
      const summary = await getChargeSummary(tx, actor);

      result.receivables = {
        outstandingAmount: summary.outstandingAmount,
        overdueAmount: summary.overdueAmount,
        openCount: summary.openCount,
        overdueCount: summary.overdueCount,
      };

      const memberships = await getChargeSummary(tx, actor, {
        category: 'MEMBERSHIP',
      });

      result.membershipCharges = {
        outstandingAmount: memberships.outstandingAmount,
        overdueAmount: memberships.overdueAmount,
        overdueCount: memberships.overdueCount,
      };

      const tuition = await getChargeSummary(tx, actor, {
        category: 'TUITION',
      });

      result.tuitionCharges = {
        outstandingAmount: tuition.outstandingAmount,
        overdueAmount: tuition.overdueAmount,
        overdueCount: tuition.overdueCount,
      };

      // Mesmo critério utilizado pelo controle de limite de fiado.

      const [fiado] = await tx.$queryRaw`
        SELECT COALESCE(
          SUM(GREATEST(c."amount" - COALESCE(a.paid, 0), 0)),
          0
        ) AS balance
        FROM "Charge" c

        LEFT JOIN LATERAL (
          SELECT SUM(pa."netAmount") AS paid
          FROM "PaymentAllocationBalance" pa
          WHERE pa."arenaId" = c."arenaId"
            AND pa."chargeId" = c."id"
        ) a ON true

        WHERE c."arenaId" = ${arenaId}::uuid
          AND c."clientId" IS NOT NULL
          AND c."status" = 'ACTIVE'
          AND c."category" NOT IN ('MEMBERSHIP', 'TUITION')
      `;

      result.credit = {
        outstandingAmount: money(fiado.balance),
      };
    }

    // Vínculos atualmente vigentes.

    if (can('associations.read')) {
      result.associations = {
        activeMembers: await tx.associationMember.count({
          where: {
            arenaId,
            canceledBeforeStart: false,
            startsOn: { lte: today },
            OR: [
              { endsOn: null },
              { endsOn: { gte: today } },
            ],
          },
        }),

        activeGroups: await tx.associationGroup.count({
          where: { arenaId, active: true },
        }),
      };
    }

    if (can('clients.read')) {
      result.clients = {
        activeCount: await tx.client.count({
          where: { arenaId, active: true },
        }),
      };
    }

    // Mantém o mesmo isolamento de caixa por funcionário.

    if (can('cash.read') || can('cash.read.all')) {
      const all = can('cash.read.all');

      result.cash = {
        scope: all ? 'ALL' : 'OWN',

        openCount: await tx.cashSession.count({
          where: {
            arenaId,
            closedAt: null,
            ...(!all ? { operatorId: actor.userId } : {}),
          },
        }),
      };
    }

    // Estoque real derivado das movimentações, não de estimativas.

    if (can('products.read')) {
      const rows = await tx.$queryRaw`
        WITH balances AS (
          SELECT
            p."id",
            p."name",
            p."unit",
            p."minimumStock",
            COALESCE(SUM(m."quantity"), 0) AS balance

          FROM "Product" p

          LEFT JOIN "StockMovement" m
            ON m."arenaId" = p."arenaId"
            AND m."productId" = p."id"

          WHERE p."arenaId" = ${arenaId}::uuid
            AND p."active" = true

          GROUP BY
            p."id", p."name", p."unit", p."minimumStock"
        )

        SELECT *, COUNT(*) OVER()::int AS "totalCount"
        FROM balances
        WHERE balance <= "minimumStock"
        ORDER BY balance ASC, name ASC, id ASC
        LIMIT 6
      `;

      result.stock = {
        lowCount: rows[0]?.totalCount ?? 0,

        alerts: rows.map(row => ({
          id: row.id,
          name: row.name,
          unit: row.unit,
          quantity: row.balance.toFixed(3),
          minimum: row.minimumStock.toFixed(3),
        })),
      };
    }

    return result;

  }, {
    isolationLevel: 'RepeatableRead',
    timeout: 20000,
  });
}
