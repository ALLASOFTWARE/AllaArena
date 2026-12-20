// Valida a capacidade de fiado dentro da mesma transação que
// registrará a obrigação. O chamador deve bloquear a arena
// antes de chamar esta função e manter a transação aberta até
// a criação da cobrança.

export async function requireFiadoCapacity(tx, { arenaId, clientId, amount }) {
  // A leitura bloqueante também sincroniza alterações do limite do cliente.
  const [client] = await tx.$queryRaw`
    SELECT "id", "active", "creditLimit"
    FROM "Client"
    WHERE "arenaId" = ${arenaId}::uuid
      AND "id" = ${clientId}::uuid
    FOR UPDATE
  `;

  if (!client) throw new Error('Cliente não encontrado');
  if (!client.active) throw new Error('Cliente inativo');

  // NULL significa que o proprietário não definiu limite.
  // Zero, por outro lado, impede qualquer novo fiado.
  if (client.creditLimit === null) return client;

  // Todos os valores são NUMERIC no PostgreSQL. A comparação acontece
  // no banco, sem arredondamento de ponto flutuante e sem paginação.
  // Só obrigações ativas de fiado contam; mensalidades ficam de fora.
  const [balance] = await tx.$queryRaw`
    SELECT (
      COALESCE(
        SUM(GREATEST(c."amount" - COALESCE(a.paid, 0), 0)),
        0
      ) + ${amount}::numeric
      > ${client.creditLimit.toString()}::numeric
    ) AS "exceeded"
    FROM "Charge" c
    LEFT JOIN LATERAL (
      SELECT SUM(pa."netAmount") AS paid
      FROM "PaymentAllocationBalance" pa
      WHERE pa."arenaId" = c."arenaId"
        AND pa."chargeId" = c."id"
    ) a ON true
    WHERE c."arenaId" = ${arenaId}::uuid
      AND c."clientId" = ${clientId}::uuid
      AND c."status" = 'ACTIVE'
      AND c."category" NOT IN ('MEMBERSHIP', 'TUITION')
  `;

  if (balance?.exceeded !== true && balance?.exceeded !== false) {
    throw new Error('Não foi possível validar o limite de fiado');
  }

  if (balance.exceeded) throw new Error('Limite de fiado excedido');

  return client;
}
