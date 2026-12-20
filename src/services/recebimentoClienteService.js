import { Prisma } from '@prisma/client';

import {
  parsePaymentPreview,
} from '../validators/pagamentoValidator.js';

import {
  moneyToCents,
  centsToMoney,
} from '../validators/caixaValidator.js';

import {
  withFinancialTransaction,
} from './financeiroAccessService.js';

import {
  requireOperationalSubscription,
} from './assinaturaService.js';

// Filtros de mensalidades e demais cobranças.

function categoryCondition(scope) {
  if (scope === 'MONTHLY') {
    return Prisma.sql`
      AND c."category" IN (
        'MEMBERSHIP',
        'TUITION'
      )
    `;
  }

  if (scope === 'NON_MONTHLY') {
    return Prisma.sql`
      AND c."category" NOT IN (
        'MEMBERSHIP',
        'TUITION'
      )
    `;
  }

  return Prisma.empty;
}

// Prévia da distribuição automática.

export async function previewClientPayment(
  db,
  actor,
  input
) {
  const data = parsePaymentPreview(input);

  return withFinancialTransaction(
    db,
    actor,
    ['payments.receive'],
    async tx => {

      await requireOperationalSubscription(
        tx,
        actor.arenaId
      );

      // Identifica o cliente na arena atual.
      // Clientes inativos também podem quitar dívidas.

      const client = await tx.client.findUnique({
        where: {
          arenaId_id: {
            arenaId: actor.arenaId,
            id: data.clientId,
          },
        },

        select: {
          id: true,
          name: true,
          active: true,
        },
      });

      if (!client) {
        throw new Error(
          'Cliente não encontrado'
        );
      }

      // Consulta somente cobranças abertas.
      // O saldo é calculado pelas alocações existentes.

      const charges = await tx.$queryRaw(
        Prisma.sql`
          SELECT
            c."id",
            c."description",
            c."competenceDate",
            c."dueDate",
            c."amount" -
              COALESCE(a.paid, 0)
              AS outstanding
          FROM "Charge" c

          LEFT JOIN LATERAL (
            SELECT
              SUM(pa."netAmount") AS paid
            FROM "PaymentAllocationBalance" pa
            WHERE
              pa."arenaId" = c."arenaId"
              AND pa."chargeId" = c."id"
          ) a ON true

          WHERE
            c."arenaId" =
              ${actor.arenaId}::uuid

            AND c."clientId" =
              ${client.id}::uuid

            AND c."status" = 'ACTIVE'

            AND c."amount" >
              COALESCE(a.paid, 0)

            ${categoryCondition(data.scope)}

          ORDER BY
            c."competenceDate" ASC,
            c."createdAt" ASC,
            c."id" ASC
        `
      );

      const requested = moneyToCents(
        data.amount
      );

      const available = charges.reduce(
        (sum, charge) =>
          sum +
          moneyToCents(
            charge.outstanding.toString()
          ),
        0n
      );

      if (requested > available) {
        throw new Error(
          'Valor excede saldo disponível'
        );
      }

      let remaining = requested;

      const allocations = [];

      const details = [];

      // Distribui da cobrança mais antiga
      // para a mais recente.

      for (const charge of charges) {
        if (remaining === 0n) {
          break;
        }

        const outstanding = moneyToCents(
          charge.outstanding.toString()
        );

        const allocated =
          remaining < outstanding
            ? remaining
            : outstanding;

        if (allocated === 0n) {
          continue;
        }

        allocations.push({
          chargeId: charge.id,

          amount: centsToMoney(allocated),
        });

        details.push({
          chargeId: charge.id,

          description: charge.description,

          competenceDate:
            charge.competenceDate,

          dueDate: charge.dueDate,

          outstandingBefore:
            centsToMoney(outstanding),

          allocated:
            centsToMoney(allocated),

          outstandingAfter:
            centsToMoney(
              outstanding - allocated
            ),
        });

        remaining -= allocated;
      }

      if (remaining !== 0n) {
        throw new Error(
          'Não foi possível distribuir o recebimento'
        );
      }

      return {
        client,

        scope: data.scope,

        amount:
          centsToMoney(requested),

        availableAmount:
          centsToMoney(available),

        remainingAmount:
          centsToMoney(
            available - requested
          ),

        allocations,

        details,
      };
    }
  );
}
