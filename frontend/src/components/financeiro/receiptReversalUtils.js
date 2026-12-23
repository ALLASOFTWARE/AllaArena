// Valores monetários sempre em centavos inteiros.
export function receiptCents(value) {
  const normalized = String(value ?? '').trim().replace(',', '.');
  if (!/^\d{1,16}(\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Informe um valor monetário válido.');
  }
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

export function receiptDecimal(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}

export function allocationLabel(item, charges = []) {
  return item.charge?.description || charges.find(c => c.id === item.chargeId)?.description || 'Cobrança vinculada';
}

// Combina dados atualizados do pagamento com metadados da lista.
// Em uma ficha, nunca amplia as alocações para outros clientes.
export function mergeReceipt(row, fresh, scoped = false) {
  const metadata = new Map((row.allocations || []).map(a => [a.chargeId, a]));
  const allocations = (fresh.allocations || [])
    .filter(a => !scoped || metadata.has(a.chargeId))
    .map(a => ({ ...metadata.get(a.chargeId), ...a }));
  const allowed = new Set(allocations.map(a => a.chargeId));
  const reversals = (fresh.reversals || []).map(reversal => {
    const items = (reversal.allocations || []).filter(a => allowed.has(a.chargeId));
    const total = items.reduce((sum, a) => sum + receiptCents(a.amount), 0n);
    return { ...reversal, allocations: items, amount: receiptDecimal(total) };
  }).filter(r => receiptCents(r.amount) > 0n);

  if (!scoped) return { ...row, ...fresh, allocations, reversals };
  const total = allocations.reduce((sum, a) => sum + receiptCents(a.amount), 0n);
  const reversed = allocations.reduce((sum, a) => sum + receiptCents(a.reversedAmount ?? '0'), 0n);
  return {
    ...row,
    saleOrderId: fresh.saleOrderId ?? row.saleOrderId ?? null,
    amount: receiptDecimal(total),
    reversedAmount: receiptDecimal(reversed),
    netAmount: receiptDecimal(total - reversed),
    reversalStatus: reversed === 0n ? 'NONE' : total === reversed ? 'FULL' : 'PARTIAL',
    allocations,
    reversals,
    tenderedAmount: null,
    changeAmount: null,
    note: null,
  };
}

export function reversalAllocations(items, mode, amounts) {
  const allocations = [];
  for (const item of items) {
    const maximum = receiptCents(item.netAmount);
    const value = mode === 'full' ? maximum : receiptCents(amounts[item.chargeId] || '0');
    if (value > maximum) throw new Error('O valor excede o saldo disponível para estorno.');
    if (value > 0n) allocations.push({ chargeId: item.chargeId, amount: receiptDecimal(value) });
  }
  if (!allocations.length) throw new Error('Informe um valor a estornar.');
  return allocations;
}

export function reversalPendingKey(user) {
  return `alla-reversal-pending:${user.arena.id}:${user.id}`;
}

export function readPendingReversal(user) {
  if (!user?.arena?.id || !user?.id) return null;
  try {
    const pending = JSON.parse(sessionStorage.getItem(reversalPendingKey(user)) || 'null');
    return pending?.paymentId && pending?.data?.operationKey ? pending : null;
  } catch { return null; }
}
