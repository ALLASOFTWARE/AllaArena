import { Prisma } from '@prisma/client';

import { loadFinancialActor } from './financeiroAccessService.js';
import { parseDashboardPeriod } from './dashboardService.js';

const roles = ['OWNER', 'ADMIN', 'FINANCE'];

const money = value => value?.toFixed(2) ?? '0.00';
const quantity = value => value?.toFixed(3) ?? '0.000';

function orderSummary(row) {
  return {
    closedCount: row?.closedCount ?? 0,
    grossAmount: money(row?.grossAmount),
    discountAmount: money(row?.discountAmount),
    netAmount: money(row?.netAmount),
    averageTicket: money(row?.averageTicket),
  };
}

function itemSummary(row) {
  return {
    orderCount: row?.orderCount ?? 0,
    grossAmount: money(row?.grossAmount),
    allocatedDiscountAmount: money(row?.discountAmount),
    attributedNetAmount: money(row?.netAmount),
  };
}

// Vendas encerradas no período e ainda válidas.
// Correções integrais excluem a venda original.

function validOrders(arenaId, bounds) {
  return Prisma.sql`
    WITH valid_orders AS (
      SELECT
        o."id",
        o."arenaId",
        o."kind"::text AS kind,
        o."total",
        o."discountAmount",
        (
          o."endedAt" AT TIME ZONE 'America/Sao_Paulo'
        )::date::text AS day

      FROM "SalesOrder" o

      WHERE o."arenaId" = ${arenaId}::uuid
        AND o."status" = 'CLOSED'
        AND o."endedAt" >= ${bounds.start}
        AND o."endedAt" < ${bounds.end}

        AND NOT EXISTS (
          SELECT 1
          FROM "SalesCorrection" c
          WHERE c."arenaId" = o."arenaId"
            AND c."orderId" = o."id"
        )
    )
  `;
}

async function getOrderTotals(tx, orders) {
  return tx.$queryRaw(Prisma.sql`
    ${orders}

    SELECT
      CASE
        WHEN GROUPING(kind) = 0 THEN 'KIND'
        WHEN GROUPING(day) = 0 THEN 'DAY'
        ELSE 'TOTAL'
      END AS scope,

      kind,
      day,

      COUNT(*)::int AS "closedCount",

      COALESCE(
        SUM("total" + "discountAmount"), 0
      ) AS "grossAmount",

      COALESCE(
        SUM("discountAmount"), 0
      ) AS "discountAmount",

      COALESCE(SUM("total"), 0) AS "netAmount",

      ROUND(
        COALESCE(AVG("total"), 0), 2
      ) AS "averageTicket"

    FROM valid_orders

    GROUP BY GROUPING SETS (
      (),
      (kind),
      (day)
    )

    ORDER BY scope, day, kind
  `);
}

// Rateio proporcional em centavos.
// Primeiro distribui a parte inteira.
// Depois atribui os centavos restantes aos maiores resíduos,
// usando o ID do item como desempate determinístico.

async function getItemTotals(tx, orders) {
  return tx.$queryRaw(Prisma.sql`
    ${orders},

    lines AS (
      SELECT
        o."id" AS "orderId",
        i."id" AS "itemId",
        i."itemKind"::text AS kind,
        i."productId"::text AS "productId",
        COALESCE(p."name", i."productName") AS name,
        i."unit",
        i."dayUseDate"::text AS "usageDate",
        i."quantity",
        i."amount" AS gross,

        i."amount" * 100 AS "itemCents",

        o."discountAmount" * 100 AS "discountCents",

        (
          o."total" + o."discountAmount"
        ) * 100 AS "grossCents"

      FROM valid_orders o

      JOIN "SalesOrderItem" i
        ON i."arenaId" = o."arenaId"
        AND i."orderId" = o."id"
        AND i."active" = true

      LEFT JOIN "Product" p
        ON p."arenaId" = i."arenaId"
        AND p."id" = i."productId"
    ),

    base AS (
      SELECT
        *,

        CASE
          WHEN "grossCents" > 0
          THEN DIV(
            "discountCents" * "itemCents",
            "grossCents"
          )
          ELSE 0::numeric
        END AS "baseDiscount",

        CASE
          WHEN "grossCents" > 0
          THEN MOD(
            "discountCents" * "itemCents",
            "grossCents"
          )
          ELSE 0::numeric
        END AS remainder

      FROM lines
    ),

    ranked AS (
      SELECT
        *,

        "discountCents" - SUM("baseDiscount") OVER (
          PARTITION BY "orderId"
        ) AS remaining,

        ROW_NUMBER() OVER (
          PARTITION BY "orderId"
          ORDER BY remainder DESC, "itemId" ASC
        ) AS ranking

      FROM base
    ),

    allocated AS (
      SELECT
        *,

        (
          "baseDiscount" +
          CASE WHEN ranking <= remaining
            THEN 1
            ELSE 0
          END
        ) / 100 AS discount

      FROM ranked
    )

    SELECT
      CASE
        WHEN GROUPING("productId") = 0
          THEN 'PRODUCT'

        WHEN GROUPING("usageDate") = 0
          THEN 'USAGE_DAY'

        ELSE 'TYPE'
      END AS scope,

      kind,
      "productId",
      name,
      "unit",
      "usageDate",

      COUNT(DISTINCT "orderId")::int AS "orderCount",

      COALESCE(SUM("quantity"), 0) AS quantity,

      COALESCE(SUM(gross), 0) AS "grossAmount",

      COALESCE(SUM(discount), 0) AS "discountAmount",

      COALESCE(
        SUM(gross - discount), 0
      ) AS "netAmount"

    FROM allocated

    GROUP BY GROUPING SETS (
      (kind),
      (kind, "productId", name, "unit"),
      (kind, "usageDate")
    )

    HAVING (
      GROUPING("productId") = 1
      AND GROUPING("usageDate") = 1
    )
    OR (
      kind = 'PRODUCT'
      AND GROUPING("productId") = 0
    )
    OR (
      kind = 'DAY_USE'
      AND GROUPING("usageDate") = 0
    )

    ORDER BY
      scope,
      quantity DESC,
      "grossAmount" DESC,
      name,
      "productId",
      "unit",
      "usageDate"
  `);
}

// Consumo individual baseado no rateio real da venda.
// Pagador e consumidor não são necessariamente a mesma pessoa.

async function getConsumption(tx, orders) {
  const rows = await tx.$queryRaw(Prisma.sql`
    ${orders}

    SELECT
      s."clientId"::text AS "clientId",
      c."name" AS name,

      COUNT(*)::int AS "shareCount",

      COUNT(DISTINCT s."orderId")::int AS "orderCount",

      COALESCE(SUM(s."amount"), 0) AS "netAmount"

    FROM valid_orders o

    JOIN "SalesOrderShare" s
      ON s."arenaId" = o."arenaId"
      AND s."orderId" = o."id"

    LEFT JOIN "Client" c
      ON c."arenaId" = s."arenaId"
      AND c."id" = s."clientId"

    GROUP BY s."clientId", c."name"

    ORDER BY "netAmount" DESC, s."clientId"
  `);

  const identified = rows.filter(row => row.clientId);

  const anonymous = rows.find(row => !row.clientId);

  return {
    identifiedClientCount: identified.length,
    limit: 100,
    truncated: identified.length > 100,

    clients: identified.slice(0, 100).map(row => ({
      clientId: row.clientId,
      name: row.name,
      shareCount: row.shareCount,
      orderCount: row.orderCount,
      netAmount: money(row.netAmount),
    })),

    anonymous: {
      shareCount: anonymous?.shareCount ?? 0,
      orderCount: anonymous?.orderCount ?? 0,
      netAmount: money(anonymous?.netAmount),
    },
  };
}

export async function getSalesReport(db, actor, input = {}) {
  const period = parseDashboardPeriod(input);

  return db.$transaction(async tx => {
    const context = await loadFinancialActor(
      tx,
      actor,
      ['sales.read']
    );

    if (!roles.includes(context.user.role.kind)) {
      throw new Error('Acesso negado');
    }

    const [bounds] = await tx.$queryRaw`
      SELECT
        (${period.from}::date::timestamp
          AT TIME ZONE 'America/Sao_Paulo') AS "start",

        ((${period.to}::date + 1)::timestamp
          AT TIME ZONE 'America/Sao_Paulo') AS "end"
    `;

    const orders = validOrders(actor.arenaId, bounds);

    const orderRows = await getOrderTotals(tx, orders);

    const itemRows = await getItemTotals(tx, orders);

    const total = orderRows.find(row => row.scope === 'TOTAL');

    const productTotal = itemRows.find(row =>
      row.scope === 'TYPE' &&
      row.kind === 'PRODUCT'
    );

    const dayUseTotal = itemRows.find(row =>
      row.scope === 'TYPE' &&
      row.kind === 'DAY_USE'
    );

    const products = itemRows.filter(row =>
      row.scope === 'PRODUCT'
    );

    const usageDays = itemRows.filter(row =>
      row.scope === 'USAGE_DAY'
    ).sort((a, b) =>
      a.usageDate.localeCompare(b.usageDate)
    );

    const report = {
      period,
      timezone: 'America/Sao_Paulo',

      dateBasis: 'ORDER_CLOSED_AT',

      discountAllocation:
        'PROPORTIONAL_LARGEST_REMAINDER',

      sales: {
        ...orderSummary(total),

        byKind: orderRows.filter(row =>
          row.scope === 'KIND'
        ).map(row => ({
          kind: row.kind,
          ...orderSummary(row),
        })),

        byDay: orderRows.filter(row =>
          row.scope === 'DAY'
        ).map(row => ({
          day: row.day,
          ...orderSummary(row),
        })),
      },

      products: {
        ...itemSummary(productTotal),

        totalProductGroups: products.length,
        limit: 100,
        truncated: products.length > 100,

        items: products.slice(0, 100).map(row => ({
          productId: row.productId,
          name: row.name,
          unit: row.unit,
          quantity: quantity(row.quantity),
          ...itemSummary(row),
        })),
      },

      dayUse: {
        ...itemSummary(dayUseTotal),

        participants:
          dayUseTotal?.quantity.toFixed(0) ?? '0',

        byUsageDate: usageDays.map(row => ({
          date: row.usageDate,
          participants: row.quantity.toFixed(0),
          ...itemSummary(row),
        })),
      },
    };

    // Exige permissão adicional para identificar os clientes.

    if (context.permissions.includes('clients.read')) {
      report.consumption = await getConsumption(tx, orders);
    }

    return report;

  }, {
    isolationLevel: 'RepeatableRead',
    timeout: 30000,
  });
}
