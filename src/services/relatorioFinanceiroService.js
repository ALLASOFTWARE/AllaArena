import { loadFinancialActor } from './financeiroAccessService.js';
import { parseDashboardPeriod } from './dashboardService.js';
import { getChargeSummary } from './cobrancaService.js';
import { getPayableSummary } from './contaPagarService.js';
import { todayBrazil } from '../utils/mensalidade.js';

const roles = ['OWNER', 'ADMIN', 'FINANCE'];

const permissions = [
  'sales.read',
  'payments.read',
  'payables.read',
  'charges.read',
];

// Operações monetárias exatas em centavos.
function cents(value) {
  const text = typeof value === 'string'
    ? value
    : value.toFixed(2);

  if (!/^-?\d+\.\d{2}$/.test(text)) {
    throw new Error('Valor monetário inválido');
  }

  return BigInt(text.replace('.', ''));
}

function money(value) {
  const negative = value < 0n;
  const absolute = negative ? -value : value;

  return `${negative ? '-' : ''}${absolute / 100n}.${String(
    absolute % 100n
  ).padStart(2, '0')}`;
}

const zero = () => ({
  grossAmount: '0.00',
  reversedAmount: '0.00',
  netAmount: '0.00',
});

function groupEvents(rows, fields = []) {
  const groups = new Map();

  for (const row of rows) {
    const dimensions = Object.fromEntries(
      fields.map(field => [field, row[field]])
    );

    const key = JSON.stringify(dimensions);

    if (!groups.has(key)) {
      groups.set(key, {
        dimensions,
        gross: 0n,
        reversed: 0n,
      });
    }

    const group = groups.get(key);

    group.gross += cents(row.gross);
    group.reversed += cents(row.reversed);
  }

  return [...groups.values()].map(group => ({
    ...group.dimensions,
    grossAmount: money(group.gross),
    reversedAmount: money(group.reversed),
    netAmount: money(group.gross - group.reversed),
  }));
}

function totals(rows) {
  return groupEvents(rows)[0] ?? zero();
}

// Recebimentos pela data real do pagamento.
// Estornos pela data em que ocorreram.
// As alocações identificam a origem sem duplicar o pagamento.

async function receiptEvents(tx, arenaId, bounds) {
  return tx.$queryRaw`
    WITH events AS (
      SELECT
        (p."createdAt" AT TIME ZONE 'America/Sao_Paulo')::date::text AS day,
        p."method"::text AS method,
        c."originKind"::text AS origin,
        c."category"::text AS category,
        a."amount" AS gross,
        0::numeric AS reversed

      FROM "Payment" p

      JOIN "PaymentAllocation" a
        ON a."arenaId" = p."arenaId"
        AND a."paymentId" = p."id"

      JOIN "Charge" c
        ON c."arenaId" = a."arenaId"
        AND c."id" = a."chargeId"

      WHERE p."arenaId" = ${arenaId}::uuid
        AND p."createdAt" >= ${bounds.start}
        AND p."createdAt" < ${bounds.end}

      UNION ALL

      SELECT
        (r."createdAt" AT TIME ZONE 'America/Sao_Paulo')::date::text,
        r."method"::text,
        c."originKind"::text,
        c."category"::text,
        0::numeric,
        a."amount"

      FROM "PaymentReversal" r

      JOIN "PaymentReversalAllocation" a
        ON a."arenaId" = r."arenaId"
        AND a."reversalId" = r."id"
        AND a."paymentId" = r."paymentId"

      JOIN "Charge" c
        ON c."arenaId" = a."arenaId"
        AND c."id" = a."chargeId"

      WHERE r."arenaId" = ${arenaId}::uuid
        AND r."createdAt" >= ${bounds.start}
        AND r."createdAt" < ${bounds.end}
    )

    SELECT day, method, origin, category,
      SUM(gross) AS gross,
      SUM(reversed) AS reversed

    FROM events

    GROUP BY day, method, origin, category
    ORDER BY day, method, origin, category
  `;
}

// Despesas pagas, inclusive pagamentos externos.
// Não utiliza a data de cadastro da conta como data de pagamento.

async function expenseEvents(tx, arenaId, bounds) {
  return tx.$queryRaw`
    WITH events AS (
      SELECT
        (p."paidAt" AT TIME ZONE 'America/Sao_Paulo')::date::text AS day,
        p."method"::text AS method,
        p."source"::text AS source,
        ec."id"::text AS "categoryId",
        ec."name" AS category,
        a."amount" AS gross,
        0::numeric AS reversed

      FROM "PayablePayment" p

      JOIN "PayablePaymentAllocation" a
        ON a."arenaId" = p."arenaId"
        AND a."paymentId" = p."id"

      JOIN "Payable" b
        ON b."arenaId" = a."arenaId"
        AND b."id" = a."payableId"

      JOIN "ExpenseCategory" ec
        ON ec."arenaId" = b."arenaId"
        AND ec."id" = b."categoryId"

      WHERE p."arenaId" = ${arenaId}::uuid
        AND p."paidAt" >= ${bounds.start}
        AND p."paidAt" < ${bounds.end}

      UNION ALL

      SELECT
        (r."createdAt" AT TIME ZONE 'America/Sao_Paulo')::date::text,
        r."method"::text,
        r."source"::text,
        ec."id"::text,
        ec."name",
        0::numeric,
        a."amount"

      FROM "PayablePaymentReversal" r

      JOIN "PayablePaymentReversalAllocation" a
        ON a."arenaId" = r."arenaId"
        AND a."reversalId" = r."id"
        AND a."paymentId" = r."paymentId"

      JOIN "Payable" b
        ON b."arenaId" = a."arenaId"
        AND b."id" = a."payableId"

      JOIN "ExpenseCategory" ec
        ON ec."arenaId" = b."arenaId"
        AND ec."id" = b."categoryId"

      WHERE r."arenaId" = ${arenaId}::uuid
        AND r."createdAt" >= ${bounds.start}
        AND r."createdAt" < ${bounds.end}
    )

    SELECT day, method, source, "categoryId", category,
      SUM(gross) AS gross,
      SUM(reversed) AS reversed

    FROM events

    GROUP BY day, method, source, "categoryId", category
    ORDER BY day, method, source, "categoryId"
  `;
}

async function receivablesByCategory(tx, arenaId, today) {
  const rows = await tx.$queryRaw`
    WITH balances AS (
      SELECT
        c."category"::text AS category,
        c."dueDate",
        GREATEST(
          c."amount" - COALESCE(a.paid, 0),
          0
        ) AS outstanding

      FROM "Charge" c

      LEFT JOIN LATERAL (
        SELECT SUM(p."netAmount") AS paid
        FROM "PaymentAllocationBalance" p
        WHERE p."arenaId" = c."arenaId"
          AND p."chargeId" = c."id"
      ) a ON true

      WHERE c."arenaId" = ${arenaId}::uuid
        AND c."status" = 'ACTIVE'
    )

    SELECT
      category,
      SUM(outstanding) AS outstanding,
      COALESCE(
        SUM(outstanding) FILTER (
          WHERE "dueDate" < ${today}::date
        ), 0
      ) AS overdue,
      COUNT(*) FILTER (
        WHERE outstanding > 0
      )::int AS "openCount",
      COUNT(*) FILTER (
        WHERE outstanding > 0
          AND "dueDate" < ${today}::date
      )::int AS "overdueCount"

    FROM balances
    GROUP BY category
    ORDER BY category
  `;

  return rows.map(row => ({
    category: row.category,
    outstandingAmount: row.outstanding.toFixed(2),
    overdueAmount: row.overdue.toFixed(2),
    openCount: row.openCount,
    overdueCount: row.overdueCount,
  }));
}

function dailySeries(period, receipts, expenses) {
  const received = new Map(
    (receipts?.byDay ?? []).map(row => [row.day, row.netAmount])
  );

  const paid = new Map(
    (expenses?.byDay ?? []).map(row => [row.day, row.netAmount])
  );

  const rows = [];

  const end = new Date(`${period.to}T00:00:00Z`);

  for (
    let date = new Date(`${period.from}T00:00:00Z`);
    date <= end;
    date.setUTCDate(date.getUTCDate() + 1)
  ) {
    const day = date.toISOString().slice(0, 10);
    const row = { day };

    if (receipts) {
      row.receivedNet = received.get(day) ?? '0.00';
    }

    if (expenses) {
      row.expensesNet = paid.get(day) ?? '0.00';
    }

    if (receipts && expenses) {
      row.financialResult = money(
        cents(row.receivedNet) - cents(row.expensesNet)
      );
    }

    rows.push(row);
  }

  return rows;
}

export async function getFinancialReport(db, actor, input = {}) {
  const today = todayBrazil().toISOString().slice(0, 10);
  const period = parseDashboardPeriod(input);

  return db.$transaction(async tx => {
    const context = await loadFinancialActor(tx, actor, permissions);

    if (!roles.includes(context.user.role.kind)) {
      throw new Error('Acesso negado');
    }

    const can = permission =>
      context.permissions.includes(permission);

    const arenaId = actor.arenaId;

    const [bounds] = await tx.$queryRaw`
      SELECT
        (${period.from}::date::timestamp
          AT TIME ZONE 'America/Sao_Paulo') AS "start",

        ((${period.to}::date + 1)::timestamp
          AT TIME ZONE 'America/Sao_Paulo') AS "end"
    `;

    const report = {
      period,
      timezone: 'America/Sao_Paulo',
      asOf: today,
    };

    if (can('sales.read')) {
      const sales = await tx.salesOrder.aggregate({
        where: {
          arenaId,
          status: 'CLOSED',
          correction: { is: null },
          endedAt: {
            gte: bounds.start,
            lt: bounds.end,
          },
        },
        _count: { _all: true },
        _sum: { total: true },
      });

      report.sales = {
        totalAmount: sales._sum.total?.toFixed(2) ?? '0.00',
        closedCount: sales._count._all,
      };
    }

    if (can('payments.read')) {
      const rows = await receiptEvents(tx, arenaId, bounds);

      report.receipts = {
        ...totals(rows),
        byMethod: groupEvents(rows, ['method']),
        byCategory: groupEvents(rows, ['category']),
        byOrigin: groupEvents(rows, ['origin', 'category']),
        byDay: groupEvents(rows, ['day']),
      };
    }

    if (can('payables.read')) {
      const rows = await expenseEvents(tx, arenaId, bounds);

      report.expenses = {
        ...totals(rows),
        byMethod: groupEvents(rows, ['method']),
        bySource: groupEvents(rows, ['source']),
        byCategory: groupEvents(rows, ['categoryId', 'category']),
        byDay: groupEvents(rows, ['day']),
      };

      const summary = await getPayableSummary(tx, actor);

      report.payables = {
        outstandingAmount: summary.totalOutstandingAmount,
        overdueAmount: summary.overdueOutstandingAmount,
        openCount: summary.openCount,
        overdueCount: summary.overdueCount,
      };
    }

    if (can('charges.read')) {
      const summary = await getChargeSummary(tx, actor);

      report.receivables = {
        outstandingAmount: summary.outstandingAmount,
        overdueAmount: summary.overdueAmount,
        openCount: summary.openCount,
        overdueCount: summary.overdueCount,
        monthlyOutstandingAmount: summary.monthlyOutstandingAmount,
        nonMonthlyOutstandingAmount: summary.nonMonthlyOutstandingAmount,
        byCategory: await receivablesByCategory(tx, arenaId, today),
      };
    }

    if (report.receipts && report.expenses) {
      report.financialResult = money(
        cents(report.receipts.netAmount) -
        cents(report.expenses.netAmount)
      );
    }

    if (report.receipts || report.expenses) {
      report.daily = dailySeries(
        period,
        report.receipts,
        report.expenses
      );
    }

    return report;
  }, {
    isolationLevel: 'RepeatableRead',
    timeout: 30000,
  });
}
