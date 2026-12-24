import {
  effectivePermissions,
} from '../utils/permissions.js';

import {
  parsePage,
  paginationOptions,
  paginatedResult,
} from '../utils/pagination.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

import {
  CASH_PAYMENT_METHODS,
  parseCashId,
  parseCashRegisterCreate,
  parseCashRegisterUpdate,
  parseCashSessionOpen,
  parseCashManualMovement,
  parseCashSessionClose,
  moneyToCents,
  centsToMoney,
} from '../validators/caixaValidator.js';

// Seleção dos campos retornados nas consultas

const cashRegisterSelect = {
  id: true,
  name: true,
  active: true,
  createdAt: true,
  updatedAt: true,
};

const cashSessionSelect = {
  id: true,
  cashRegisterId: true,
  operatorId: true,
  openingAmount: true,
  openingNote: true,
  openedAt: true,
  closedAt: true,
  closedById: true,
  closingNote: true,

  cashRegister: {
    select: {
      id: true,
      name: true,
    },
  },

  operator: {
    select: {
      id: true,
      name: true,
    },
  },

  closedBy: {
    select: {
      id: true,
      name: true,
    },
  },
};

// Contexto e permissões

async function loadCashActor(
  db,
  actor,
  requiredPermissions
) {
  if (!actor?.arenaId || !actor?.userId) {
    throw new Error('Acesso negado');
  }

  const arena = await db.arena.findUnique({
    where: {
      id: actor.arenaId,
    },
    select: {
      active: true,
    },
  });

  const user = await db.user.findUnique({
    where: {
      arenaId_id: {
        arenaId: actor.arenaId,
        id: actor.userId,
      },
    },

    include: {
      role: {
        include: {
          permissions: true,
        },
      },
      permissions: true,
    },
  });

  if (!arena?.active || !user?.active) {
    throw new Error('Acesso negado');
  }

  const permissions = effectivePermissions(user);

  const allowed = requiredPermissions.some(
    permission => permissions.includes(permission)
  );

  if (!allowed) {
    throw new Error('Acesso negado');
  }

  return {
    user,
    permissions,
  };
}

// Transações financeiras protegidas contra concorrência

async function withCashTransaction(
  db,
  actor,
  requiredPermissions,
  callback
) {
  return db.$transaction(async tx => {
    await tx.$queryRaw`
      SELECT id
      FROM "Arena"
      WHERE id = ${actor.arenaId}::uuid
      FOR UPDATE
    `;

    const context = await loadCashActor(
      tx,
      actor,
      requiredPermissions
    );

    return callback(tx, context);
  });
}

// Auditoria

async function auditCash(
  tx,
  actor,
  action,
  entity,
  entityId,
  reason = null
) {
  await tx.auditEvent.create({
    data: {
      arenaId: actor.arenaId,
      userId: actor.userId,
      action,
      entity,
      entityId,
      reason,
    },
  });
}

// Validação da paginação

function validatePagination(page) {
  const parsed = parsePage(page);

  if (parsed === null) {
    throw new Error('Consulta inválida');
  }

  return parsed;
}

// Cadastro de caixa

export async function createCashRegister(
  db,
  actor,
  input
) {
  const data = parseCashRegisterCreate(input);

  return withCashTransaction(
    db,
    actor,
    ['cash.manage'],
    async tx => {
      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      const existing = await tx.cashRegister.findFirst({
        where: {
          arenaId: actor.arenaId,
          name: data.name,
        },
      });

      if (existing) {
        throw new Error('Nome de caixa já cadastrado');
      }

      const register = await tx.cashRegister.create({
        data: {
          arenaId: actor.arenaId,
          name: data.name,
        },
        select: cashRegisterSelect,
      });

      await auditCash(
        tx,
        actor,
        'CREATE',
        'CashRegister',
        register.id
      );

      return register;
    }
  );
}

// Atualização e inativação de caixa

export async function updateCashRegister(
  db,
  actor,
  registerId,
  input
) {
  const id = parseCashId(registerId);

  const data = parseCashRegisterUpdate(input);

  return withCashTransaction(
    db,
    actor,
    ['cash.manage'],
    async tx => {
      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      const register = await tx.cashRegister.findUnique({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id,
          },
        },
      });

      if (!register) {
        throw new Error('Caixa não encontrado');
      }

      if (data.name !== undefined) {
        const duplicate = await tx.cashRegister.findFirst({
          where: {
            arenaId: actor.arenaId,
            name: data.name,
            id: {
              not: id,
            },
          },
        });

        if (duplicate) {
          throw new Error('Nome de caixa já cadastrado');
        }
      }

      if (data.active === false) {
        const openSession = await tx.cashSession.findFirst({
          where: {
            arenaId: actor.arenaId,
            cashRegisterId: id,
            closedAt: null,
          },
        });

        if (openSession) {
          throw new Error(
            'Não é possível inativar um caixa aberto'
          );
        }
      }

      const updated = await tx.cashRegister.update({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id,
          },
        },
        data,
        select: cashRegisterSelect,
      });

      await auditCash(
        tx,
        actor,
        'UPDATE',
        'CashRegister',
        id
      );

      return updated;
    }
  );
}

// Listagem de caixas cadastrados

export async function listCashRegisters(
  db,
  actor,
  {
    page = 1,
    search = '',
  } = {}
) {
  page = validatePagination(page);

  if (
    typeof search !== 'string' ||
    search.length > 120
  ) {
    throw new Error('Consulta inválida');
  }

  const { permissions } = await loadCashActor(
    db,
    actor,
    ['cash.read', 'cash.read.all']
  );

  const canReadAll = permissions.includes(
    'cash.read.all'
  );

  const term = search.trim();

  const registers = await db.cashRegister.findMany({
    where: {
      arenaId: actor.arenaId,

      ...(term
        ? {
            name: {
              contains: term,
              mode: 'insensitive',
            },
          }
        : {}),
    },

    ...paginationOptions(page),

    orderBy: [
      { name: 'asc' },
      { id: 'asc' },
    ],

    select: {
      ...cashRegisterSelect,

      sessions: {
        where: {
          closedAt: null,
        },

        take: 1,

        select: {
          id: true,
          operatorId: true,
          openedAt: true,
        },
      },
    },
  });

  const result = registers.map(register => {
    const { sessions, ...fields } = register;

    const session = sessions[0] ?? null;

    const canSeeSession =
      session &&
      (
        canReadAll ||
        session.operatorId === actor.userId
      );

    return {
      ...fields,

      occupied: Boolean(session),

      openSession: canSeeSession
        ? session
        : null,
    };
  });

  return paginatedResult(
    result,
    page,
    'registers'
  );
}

// Abertura de caixa

export async function openCashSession(
  db,
  actor,
  input
) {
  const data = parseCashSessionOpen(input);

  return withCashTransaction(
    db,
    actor,
    ['cash.open'],
    async tx => {
      const previous = await tx.cashSession.findFirst({
        where: {
          arenaId: actor.arenaId,
          openingKey: data.openingKey,
        },

        select: {
          ...cashSessionSelect,
          openingKey: true,
        },
      });

      // Impede duplicação por reenvio da requisição

      if (previous) {
        const sameOperation =
          previous.operatorId === actor.userId &&
          previous.cashRegisterId ===
            data.cashRegisterId.toLowerCase() &&
          moneyToCents(
            previous.openingAmount.toString()
          ) === moneyToCents(data.openingAmount) &&
          previous.openingNote ===
            (data.openingNote ?? null);

        if (!sameOperation) {
          throw new Error(
            'Chave de operação já utilizada'
          );
        }

        const { openingKey, ...session } = previous;

        return session;
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      const register = await tx.cashRegister.findUnique({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id: data.cashRegisterId,
          },
        },
      });

      if (!register || !register.active) {
        throw new Error(
          'Caixa indisponível para abertura'
        );
      }

      const occupied = await tx.cashSession.findFirst({
        where: {
          arenaId: actor.arenaId,
          cashRegisterId: register.id,
          closedAt: null,
        },
      });

      if (occupied) {
        throw new Error('Este caixa já está aberto');
      }

      const operatorSession = await tx.cashSession.findFirst({
        where: {
          arenaId: actor.arenaId,
          operatorId: actor.userId,
          closedAt: null,
        },
      });

      if (operatorSession) {
        throw new Error(
          'O usuário já possui um caixa aberto'
        );
      }

      const session = await tx.cashSession.create({
        data: {
          arenaId: actor.arenaId,
          cashRegisterId: register.id,
          operatorId: actor.userId,
          openingAmount: data.openingAmount,
          openingNote: data.openingNote ?? null,
          openingKey: data.openingKey,
        },

        select: cashSessionSelect,
      });

      await auditCash(
        tx,
        actor,
        'CASH_OPEN',
        'CashSession',
        session.id
      );

      return session;
    }
  );
}

// Listagem de sessões de caixa

export async function listCashSessions(
  db,
  actor,
  {
    page = 1,
    status = 'ALL',
    cashRegisterId,
  } = {}
) {
  page = validatePagination(page);

  if (!['ALL', 'OPEN', 'CLOSED'].includes(status)) {
    throw new Error('Consulta inválida');
  }

  const registerId =
    cashRegisterId === undefined
      ? undefined
      : parseCashId(cashRegisterId);

  const { permissions } = await loadCashActor(
    db,
    actor,
    ['cash.read', 'cash.read.all']
  );

  const canReadAll = permissions.includes(
    'cash.read.all'
  );

  const sessions = await db.cashSession.findMany({
    where: {
      arenaId: actor.arenaId,

      ...(!canReadAll
        ? {
            operatorId: actor.userId,
          }
        : {}),

      ...(registerId
        ? {
            cashRegisterId: registerId,
          }
        : {}),

      ...(status === 'OPEN'
        ? {
            closedAt: null,
          }
        : {}),

      ...(status === 'CLOSED'
        ? {
            closedAt: {
              not: null,
            },
          }
        : {}),
    },

    ...paginationOptions(page),

    orderBy: [
      { openedAt: 'desc' },
      { id: 'desc' },
    ],

    select: cashSessionSelect,
  });

  return paginatedResult(
    sessions,
    page,
    'sessions'
  );
}

// Consulta individual de sessão

export async function getCashSession(
  db,
  actor,
  sessionId
) {
  const id = parseCashId(sessionId);

  const { permissions } = await loadCashActor(
    db,
    actor,
    ['cash.read', 'cash.read.all']
  );

  const canReadAll = permissions.includes(
    'cash.read.all'
  );

  const session = await db.cashSession.findFirst({
    where: {
      id,
      arenaId: actor.arenaId,

      ...(!canReadAll
        ? {
            operatorId: actor.userId,
          }
        : {}),
    },

    select: cashSessionSelect,
  });

  if (!session) {
    throw new Error(
      'Sessão de caixa não encontrada'
    );
  }

  return session;
}

// Tipos de movimentação financeira

const CASH_IN_TYPES = new Set([
  'RECEIPT',
  'SUPPLY',
  'REVERSAL_IN',
]);

const CASH_OUT_TYPES = new Set([
  'PAYMENT',
  'WITHDRAWAL',
  'REFUND',
  'REVERSAL_OUT',
]);

const cashMovementSelect = {
  id: true,
  sessionId: true,
  actorId: true,
  type: true,
  method: true,
  amount: true,
  description: true,
  reason: true,
  originalMovementId: true,
  createdAt: true,

  actor: {
    select: {
      id: true,
      name: true,
    },
  },
};

// Conversão de somatórios Decimal em centavos.
// Somatórios podem ultrapassar o limite de um lançamento.

function decimalTotalToCents(value) {
  if (value === null || value === undefined) {
    return 0n;
  }

  return BigInt(
    value.toFixed(2).replace('.', '')
  );
}

// Formatação de somatórios sem ponto flutuante

function formatTotalCents(value) {
  const negative = value < 0n;

  const absolute = negative ? -value : value;

  const integer = absolute / 100n;

  const decimal = String(
    absolute % 100n
  ).padStart(2, '0');

  return `${negative ? '-' : ''}${integer}.${decimal}`;
}

// Cálculo interno dos saldos

async function calculateCashBalances(
  tx,
  arenaId,
  session
) {
  const balances = new Map(
    CASH_PAYMENT_METHODS.map(method => [
      method,
      {
        method,
        openingAmount: 0n,
        inflows: 0n,
        outflows: 0n,
        expectedAmount: 0n,
      },
    ])
  );

  // O fundo de abertura pertence exclusivamente ao dinheiro.

  balances.get('CASH').openingAmount =
    decimalTotalToCents(
      session.openingAmount
    );

  const movements = await tx.cashMovement.groupBy({
    by: ['method', 'type'],

    where: {
      arenaId,
      sessionId: session.id,
    },

    _sum: {
      amount: true,
    },
  });

  for (const movement of movements) {
    const balance = balances.get(
      movement.method
    );

    if (!balance) {
      throw new Error(
        'Forma de pagamento inválida'
      );
    }

    const amount = decimalTotalToCents(
      movement._sum.amount
    );

    if (CASH_IN_TYPES.has(movement.type)) {
      balance.inflows += amount;
    } else if (
      CASH_OUT_TYPES.has(movement.type)
    ) {
      balance.outflows += amount;
    } else {
      throw new Error(
        'Tipo de movimentação inválido'
      );
    }
  }

  for (const balance of balances.values()) {
    balance.expectedAmount =
      balance.openingAmount +
      balance.inflows -
      balance.outflows;
  }

  return balances;
}

// Formatação dos saldos para resposta da API

function serializeCashBalances(balances) {
  return Array.from(
    balances.values()
  ).map(balance => ({
    method: balance.method,

    openingAmount: formatTotalCents(
      balance.openingAmount
    ),

    inflows: formatTotalCents(
      balance.inflows
    ),

    outflows: formatTotalCents(
      balance.outflows
    ),

    expectedAmount: formatTotalCents(
      balance.expectedAmount
    ),
  }));
}

// Consulta do resumo financeiro de uma sessão

export async function getCashSummary(
  db,
  actor,
  sessionId
) {
  const id = parseCashId(sessionId);

  return withCashTransaction(
    db,
    actor,
    ['cash.read', 'cash.read.all'],
    async (tx, { permissions }) => {
      const canReadAll = permissions.includes(
        'cash.read.all'
      );

      const session = await tx.cashSession.findFirst({
        where: {
          id,

          arenaId: actor.arenaId,

          ...(!canReadAll
            ? {
                operatorId: actor.userId,
              }
            : {}),
        },

        select: cashSessionSelect,
      });

      if (!session) {
        throw new Error(
          'Sessão de caixa não encontrada'
        );
      }

      const balances = await calculateCashBalances(
        tx,
        actor.arenaId,
        session
      );

      return {
        session,
        balances: serializeCashBalances(
          balances
        ),
      };
    }
  );
}

// Suprimento e sangria

export async function createCashManualMovement(
  db,
  actor,
  sessionId,
  input
) {
  const id = parseCashId(
    sessionId
  ).toLowerCase();

  const data = parseCashManualMovement(
    input
  );

  const permission =
    data.type === 'SUPPLY'
      ? 'cash.supply'
      : 'cash.withdraw';

  return withCashTransaction(
    db,
    actor,
    [permission],
    async tx => {
      // Idempotência: impede movimentação duplicada.

      const previous = await tx.cashMovement.findUnique({
        where: {
          arenaId_operationKey: {
            arenaId: actor.arenaId,
            operationKey: data.operationKey,
          },
        },

        select: cashMovementSelect,
      });

      if (previous) {
        const sameOperation =
          previous.sessionId === id &&
          previous.actorId === actor.userId &&
          previous.type === data.type &&
          previous.method === 'CASH' &&
          previous.description ===
            (data.description ?? null) &&
          previous.reason === data.reason &&
          moneyToCents(
            previous.amount.toString()
          ) === moneyToCents(data.amount);

        if (!sameOperation) {
          throw new Error(
            'Chave de operação já utilizada'
          );
        }

        return previous;
      }

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      const session = await tx.cashSession.findUnique({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id,
          },
        },
      });

      if (
        !session ||
        session.operatorId !== actor.userId
      ) {
        throw new Error(
          'Sessão de caixa não encontrada'
        );
      }

      if (session.closedAt) {
        throw new Error(
          'Este caixa já está fechado'
        );
      }

      const balances = await calculateCashBalances(
        tx,
        actor.arenaId,
        session
      );

      const currentBalance =
        balances.get('CASH').expectedAmount;

      const amount = moneyToCents(
        data.amount
      );

      const nextBalance =
        data.type === 'SUPPLY'
          ? currentBalance + amount
          : currentBalance - amount;

      // A sangria não pode superar o dinheiro disponível.

      if (
        data.type === 'WITHDRAWAL' &&
        nextBalance < 0n
      ) {
        throw new Error(
          'Saldo em dinheiro insuficiente'
        );
      }

      // Garante que o saldo permaneça representável
      // no campo monetário do banco.

      centsToMoney(nextBalance);

      const movement = await tx.cashMovement.create({
        data: {
          arenaId: actor.arenaId,
          sessionId: session.id,
          actorId: actor.userId,

          type: data.type,
          method: 'CASH',

          amount: data.amount,

          description: data.description ?? null,
          reason: data.reason,

          operationKey: data.operationKey,
        },

        select: cashMovementSelect,
      });

      await auditCash(
        tx,
        actor,

        data.type === 'SUPPLY'
          ? 'CASH_SUPPLY'
          : 'CASH_WITHDRAWAL',

        'CashMovement',

        movement.id,

        data.reason
      );

      return movement;
    }
  );
}

// Histórico de movimentações

// Identifica a origem sem modificar o histórico financeiro.
function receiptSource(payment, allocations) {
  const descriptions = [...new Set(
    (allocations ?? []).map(a => a.charge?.description?.trim())
      .filter(Boolean)
  )];

  const summary = descriptions.slice(0, 3).join('; ');
  const extra = descriptions.length > 3
    ? ' +' + (descriptions.length - 3)
    : '';

  const payer = payment?.payer?.name || payment?.payerName;

  return [summary + extra, payer].filter(Boolean).join(' · ');
}

export function describeCashMovement(row) {
  const { payment, paymentReversal, ...movement } = row;

  if (movement.type === 'RECEIPT' && payment &&
      !movement.description?.trim()) {
    movement.description =
      receiptSource(payment, payment.allocations) ||
      'Recebimento';
  }

  if (paymentReversal) {
    const source = receiptSource(
      paymentReversal.payment,
      paymentReversal.allocations.map(a => a.originalAllocation)
    );

    if (source) {
      movement.description = 'Estorno de ' + source;
    }
  }

  return movement;
}

export async function listCashMovements(
  db,
  actor,
  sessionId,
  {
    page = 1,
    method,
    type,
  } = {}
) {
  const id = parseCashId(sessionId);

  page = validatePagination(page);

  if (
    method !== undefined &&
    !CASH_PAYMENT_METHODS.includes(method)
  ) {
    throw new Error(
      'Forma de pagamento inválida'
    );
  }

  if (
    type !== undefined &&
    !CASH_IN_TYPES.has(type) &&
    !CASH_OUT_TYPES.has(type)
  ) {
    throw new Error(
      'Tipo de movimentação inválido'
    );
  }

  const session = await getCashSession(
    db,
    actor,
    id
  );

  const movements = await db.cashMovement.findMany({
    where: {
      arenaId: actor.arenaId,
      sessionId: session.id,

      ...(method !== undefined
        ? { method }
        : {}),

      ...(type !== undefined
        ? { type }
        : {}),
    },

    ...paginationOptions(page),

    orderBy: [
      { createdAt: 'desc' },
      { id: 'desc' },
    ],

    select: {
      ...cashMovementSelect,
      payment: {
        select: {
          payerName: true,
          payer: { select: { name: true } },
          allocations: {
            orderBy: { chargeId: 'asc' },
            select: {
              charge: {
                select: { description: true },
              },
            },
          },
        },
      },
      paymentReversal: {
        select: {
          payment: {
            select: {
              payerName: true,
              payer: { select: { name: true } },
            },
          },
          allocations: {
            orderBy: { chargeId: 'asc' },
            select: {
              originalAllocation: {
                select: {
                  charge: {
                    select: { description: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  return paginatedResult(
    movements.map(describeCashMovement),
    page,
    'movements'
  );
}

// Campos da conferência de fechamento

const cashClosingCountSelect = {
  id: true,
  method: true,
  expectedAmount: true,
  countedAmount: true,
  difference: true,
  createdAt: true,
};

// Verificação da autorização de fechamento

function ensureCanCloseCash(
  session,
  actor,
  permissions
) {
  const ownSession =
    session.operatorId === actor.userId;

  if (
    !ownSession &&
    !permissions.includes('cash.close.other')
  ) {
    throw new Error('Acesso negado');
  }
}

// Fechamento de caixa

export async function closeCashSession(
  db,
  actor,
  sessionId,
  input
) {
  const id = parseCashId(
    sessionId
  ).toLowerCase();

  const data = parseCashSessionClose(input);

  return withCashTransaction(
    db,
    actor,
    ['cash.close'],
    async (tx, { permissions }) => {
      // Verifica se esta operação já foi realizada.

      const previous = await tx.cashSession.findUnique({
        where: {
          arenaId_closingKey: {
            arenaId: actor.arenaId,
            closingKey: data.closingKey,
          },
        },

        select: {
          ...cashSessionSelect,

          closingCounts: {
            select: cashClosingCountSelect,
          },
        },
      });

      if (previous) {
        const sameCounts =
          previous.closingCounts.length ===
            data.counts.length &&

          data.counts.every(count => {
            const saved =
              previous.closingCounts.find(
                item => item.method === count.method
              );

            return (
              saved &&
              moneyToCents(
                saved.countedAmount.toString()
              ) === moneyToCents(
                count.countedAmount
              )
            );
          });

        const sameOperation =
          previous.id === id &&
          previous.closedById === actor.userId &&
          previous.closingNote ===
            (data.closingNote ?? null) &&
          sameCounts;

        if (!sameOperation) {
          throw new Error(
            'Chave de operação já utilizada'
          );
        }

        ensureCanCloseCash(
          previous,
          actor,
          permissions
        );

        const {
          closingCounts,
          ...session
        } = previous;

        return {
          session,
          counts: closingCounts,
        };
      }

      // Localiza a sessão exclusivamente na arena atual.

      const session = await tx.cashSession.findUnique({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id,
          },
        },
      });

      if (!session) {
        throw new Error(
          'Sessão de caixa não encontrada'
        );
      }

      ensureCanCloseCash(
        session,
        actor,
        permissions
      );

      if (session.closedAt) {
        throw new Error(
          'Este caixa já está fechado'
        );
      }

      // A apuração ocorre dentro da mesma transação.
      // Nenhuma movimentação pode concorrer com o fechamento
      // quando utiliza o mesmo bloqueio da arena.

      const balances = await calculateCashBalances(
        tx,
        actor.arenaId,
        session
      );

      const counts = data.counts.map(count => {
        const balance = balances.get(
          count.method
        );

        if (!balance) {
          throw new Error(
            'Forma de pagamento inválida'
          );
        }

        const countedAmount = moneyToCents(
          count.countedAmount
        );

        const expectedAmount =
          balance.expectedAmount;

        const difference =
          countedAmount - expectedAmount;

        return {
          arenaId: actor.arenaId,

          sessionId: session.id,

          method: count.method,

          expectedAmount: centsToMoney(
            expectedAmount
          ),

          countedAmount: centsToMoney(
            countedAmount
          ),

          difference: centsToMoney(
            difference
          ),
        };
      });

      // Divergências ficam registradas na conferência, mesmo sem observação.
      const hasDifference = counts.some(count => moneyToCents(count.difference) !== 0n);

      // Registra a conferência de todas as formas de pagamento.

      await tx.cashClosingCount.createMany({
        data: counts,
      });

      // Encerra a sessão.

      const closed = await tx.cashSession.update({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id,
          },
        },

        data: {
          closedAt: new Date(),

          closedById: actor.userId,

          closingKey: data.closingKey,

          closingNote: data.closingNote ?? null,
        },

        select: cashSessionSelect,
      });

      await auditCash(
        tx,
        actor,
        'CASH_CLOSE',
        'CashSession',
        session.id,
        data.closingNote ?? (hasDifference ? 'Fechamento com divergência — motivo não informado (automático)' : null)
      );

      const savedCounts =
        await tx.cashClosingCount.findMany({
          where: {
            arenaId: actor.arenaId,
            sessionId: session.id,
          },

          select: cashClosingCountSelect,

          orderBy: {
            method: 'asc',
          },
        });

      return {
        session: closed,
        counts: savedCounts,
      };
    }
  );
}

// Consulta da conferência de um caixa fechado

export async function getCashClosing(
  db,
  actor,
  sessionId
) {
  const session = await getCashSession(
    db,
    actor,
    sessionId
  );

  if (!session.closedAt) {
    throw new Error(
      'Este caixa ainda está aberto'
    );
  }

  const counts =
    await db.cashClosingCount.findMany({
      where: {
        arenaId: actor.arenaId,
        sessionId: session.id,
      },

      select: cashClosingCountSelect,

      orderBy: {
        method: 'asc',
      },
    });

  return {
    session,
    counts,
  };
}