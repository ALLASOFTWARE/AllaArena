import { moneyToCents, centsToMoney } from '../validators/caixaValidator.js';

// O valor original da alocação é imutável. O valor líquido desconta
// somente as alocações de estorno que referenciam esta mesma alocação.
export function allocationBalance(allocation) {
  const original = moneyToCents(allocation.amount.toString());
  const reversed = allocation.reversals.reduce(
    (sum, item) => sum + moneyToCents(item.amount.toString()),
    0n
  );
  if (reversed < 0n || reversed > original) {
    throw new Error('Saldo de recebimento inconsistente');
  }
  return { original, reversed, net: original - reversed };
}

export function sumNetAllocations(allocations) {
  return allocations.reduce((sum, item) => sum + allocationBalance(item).net, 0n);
}

export function serializeAllocationBalance(allocation) {
  const { original, reversed, net } = allocationBalance(allocation);
  const { reversals, ...fields } = allocation;
  return {
    ...fields,
    amount: centsToMoney(original),
    reversedAmount: centsToMoney(reversed),
    netAmount: centsToMoney(net),
  };
}

export function paymentBalanceFields(allocations) {
  const balance = allocations.reduce((sum, item) => {
    const value = allocationBalance(item);
    return {
      original: sum.original + value.original,
      reversed: sum.reversed + value.reversed,
      net: sum.net + value.net,
    };
  }, { original: 0n, reversed: 0n, net: 0n });
  return {
    reversedAmount: centsToMoney(balance.reversed),
    netAmount: centsToMoney(balance.net),
    reversalStatus: balance.reversed === 0n
      ? 'NONE'
      : balance.net === 0n ? 'FULL' : 'PARTIAL',
  };
}
