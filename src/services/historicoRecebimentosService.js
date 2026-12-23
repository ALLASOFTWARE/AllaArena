import { serializeAllocationBalance, paymentBalanceFields } from './paymentBalanceService.js';
import {
  parsePaymentQuery,
} from '../validators/pagamentoValidator.js';

import {
  moneyToCents,
  centsToMoney,
} from '../validators/caixaValidator.js';

import {
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

import {
  loadFinancialActor,
} from './financeiroAccessService.js';

// Formatação monetária

function formatMoney(value) {
  return centsToMoney(
    moneyToCents(value.toString())
  );
}

// Consulta do histórico de recebimentos

export async function listPayments(
  db,
  actor,
  input = {}
) {
  const query = parsePaymentQuery(input);

  await loadFinancialActor(
    db,
    actor,
    ['payments.read']
  );

  // Valida o cliente dentro da arena.

  if (query.clientId) {
    const client = await db.client.findUnique({
      where: {
        arenaId_id: {
          arenaId: actor.arenaId,
          id: query.clientId,
        },
      },

      select: {
        id: true,
      },
    });

    if (!client) {
      throw new Error(
        'Cliente não encontrado'
      );
    }
  }

  // Valida a cobrança, quando informada.

  if (query.chargeId) {
    const charge = await db.charge.findUnique({
      where: {
        arenaId_id: {
          arenaId: actor.arenaId,
          id: query.chargeId,
        },
      },

      select: {
        id: true,
        clientId: true,
      },
    });

    if (
      !charge ||
      (
        query.clientId &&
        charge.clientId !== query.clientId
      )
    ) {
      throw new Error(
        'Cobrança não encontrada'
      );
    }
  }

  const where = {
    arenaId: actor.arenaId,
  };

  // Filtro das alocações relacionadas
  // ao cliente ou à cobrança.

  const allocationFilter = {};

  if (query.clientId) {
    allocationFilter.charge = {
      is: {
        clientId: query.clientId,
      },
    };
  }

  if (query.chargeId) {
    allocationFilter.chargeId =
      query.chargeId;
  }

  const scoped = Boolean(
    query.clientId || query.chargeId
  );

  if (scoped) {
    where.allocations = {
      some: allocationFilter,
    };
  }

  // Filtro pela modalidade de pagamento.

  if (query.method) {
    where.method = query.method;
  }

  // Período considerando as datas civis brasileiras.

  if (query.from || query.to) {
    const from = query.from
      ? query.from.toISOString().slice(0, 10)
      : null;

    const to = query.to
      ? query.to.toISOString().slice(0, 10)
      : null;

    const [period] = await db.$queryRaw`
      SELECT
        (
          CAST(${from} AS date)::timestamp
          AT TIME ZONE 'America/Sao_Paulo'
        ) AS "from",

        (
          (CAST(${to} AS date) + 1)::timestamp
          AT TIME ZONE 'America/Sao_Paulo'
        ) AS "to"
    `;

    where.createdAt = {};

    if (period.from) {
      where.createdAt.gte = period.from;
    }

    if (period.to) {
      where.createdAt.lt = period.to;
    }
  }

  // Busca por cliente, descrição ou pagador histórico.

  if (query.search) {
    const contains = {
      contains: query.search,

      mode: 'insensitive',
    };

    const chargeSearch = {
      OR: [
        {
          description: contains,
        },

        {
          client: {
            is: {
              name: contains,
            },
          },
        },
      ],
    };

    if (query.clientId) {
      chargeSearch.clientId =
        query.clientId;
    }

    where.OR = [
      {
        allocations: {
          some: {
            ...(query.chargeId
              ? {
                  chargeId: query.chargeId,
                }
              : {}),

            charge: {
              is: chargeSearch,
            },
          },
        },
      },
    ];

    // Na consulta geral, também permite buscar pelos
    // dados de pagadores registrados anteriormente.

    if (!scoped) {
      where.OR.push(
        {
          payerName: contains,
        },

        {
          payer: {
            is: {
              name: contains,
            },
          },
        }
      );
    }
  }

  const payments = await db.payment.findMany({
    where,

    ...paginationOptions(query.page),

    orderBy: [
      {
        createdAt: 'desc',
      },

      {
        id: 'desc',
      },
    ],

    select: {
      id: true,

      sessionId: true,
      saleOrderId: true,

      method: true,

      amount: true,

      createdAt: true,

      actor: {
        select: {
          id: true,
          name: true,
        },
      },

      ...(!scoped
        ? {
            payerName: true,

            note: true,

            tenderedAmount: true,

            changeAmount: true,

            payer: {
              select: {
                id: true,
                name: true,
              },
            },
          }
        : {}),

      allocations: {
        ...(scoped
          ? {
              where: allocationFilter,
            }
          : {}),

        orderBy: {
          chargeId: 'asc',
        },

        select: {
          id: true,

          chargeId: true,

          amount: true,

          reversals: { select: { amount: true } },

          charge: {
            select: {
              id: true,

              description: true,

              category: true,

              client: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const records = payments.map(payment => {
    const allocations = payment.allocations.map(serializeAllocationBalance);

    // Em uma consulta individual, apresenta apenas
    // o valor destinado às cobranças selecionadas.

    const allocatedTotal =
      allocations.reduce(
        (sum, allocation) =>
          sum +
          moneyToCents(allocation.amount),
        0n
      );

    const clients = new Map();

    for (const allocation of allocations) {
      const client =
        allocation.charge.client;

      if (client) {
        clients.set(client.id, client);
      }
    }

    const result = {
      id: payment.id,

      sessionId: payment.sessionId,
      ...(payment.saleOrderId ? { saleOrderId: payment.saleOrderId } : {}),

      method: payment.method,

      createdAt: payment.createdAt,

      actor: payment.actor,

      clients: Array.from(clients.values()),

      amount: scoped
        ? centsToMoney(allocatedTotal)
        : formatMoney(payment.amount),

      ...paymentBalanceFields(payment.allocations),

      allocations,
    };

    if (!scoped) {
      result.payer = payment.payer;

      result.payerName = payment.payerName;

      result.note = payment.note;

      result.tenderedAmount =
        formatMoney(payment.tenderedAmount);

      result.changeAmount =
        formatMoney(payment.changeAmount);
    }

    return result;
  });

  return paginatedResult(
    records,
    query.page,
    'payments'
  );
}
