// Quantidades são milésimos inteiros (Decimal(18,3)), sem arredondamento binário.
export function stockQuantity(value, { allowZero = true } = {}) {
  if (typeof value !== 'string') throw new Error('Informe uma quantidade válida.');
  const normalized = value.trim().replace(',', '.');
  if (!/^\d{1,15}(\.\d{1,3})?$/.test(normalized)) throw new Error('Informe até três casas decimais, sem separador de milhar.');
  const milli = stockMilli(normalized);
  if (!allowZero && milli === 0n) throw new Error('A quantidade deve ser positiva.');
  return stockDecimal(milli);
}

export function stockMilli(value) {
  const normalized = String(value);
  if (!/^-?\d+(\.\d{1,3})?$/.test(normalized)) throw new Error('Quantidade inválida.');
  const [whole, fraction = ''] = normalized.replace(/^-/, '').split('.');
  const milli = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
  return normalized.startsWith('-') ? -milli : milli;
}

export function stockDecimal(milli) {
  const absolute = milli < 0n ? -milli : milli;
  return (milli < 0n ? '-' : '') + String(absolute / 1000n) + '.' + String(absolute % 1000n).padStart(3, '0');
}

export function formatQuantity(value) {
  try {
    const milli = stockMilli(value);
    const abs = milli < 0n ? -milli : milli;
    const fraction = String(abs % 1000n).padStart(3, '0').replace(/0+$/, '');
    return (milli < 0n ? '-' : '') + (abs / 1000n).toLocaleString('pt-BR') + (fraction ? ',' + fraction : '');
  } catch {
    return '—';
  }
}

export function movementPreview(balance, kind, input, allowNegativeStock = true) {
  const current = stockMilli(balance);
  const value = stockMilli(stockQuantity(input, { allowZero: kind === 'ADJUSTMENT' }));
  let delta;
  if (kind === 'ENTRY') delta = value;
  else if (kind === 'EXIT') delta = -value;
  else if (kind === 'ADJUSTMENT') delta = value - current;
  else throw new Error('Movimentação inválida.');
  const next = current + delta;
  const max = 999999999999999999n;
  if (next > max || next < -max || delta > max || delta < -max) throw new Error('Limite de estoque excedido.');
  return {
    delta: stockDecimal(delta),
    next: stockDecimal(next),
    negative: next < 0n,
    unchanged: delta === 0n,
    blocked: !allowNegativeStock && delta < 0n && next < 0n,
  };
}

// Preço digitado em reais, convertido para centavos sem Number.
export function stockPrice(value) {
  if (typeof value !== 'string') throw new Error('Informe um preço válido.');
  const normalized = value.trim().replace(',', '.');
  if (!/^\d{1,16}(\.\d{1,2})?$/.test(normalized)) throw new Error('Informe um preço com até duas casas decimais.');
  const [whole, fraction = ''] = normalized.split('.');
  return String(BigInt(whole)) + '.' + fraction.padEnd(2, '0');
}
