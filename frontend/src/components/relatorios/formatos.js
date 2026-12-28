const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

// Valores redondos do eixo: "R$ 1.500", "R$ 20 mil".
export function currencyTick(value) {
  const absolute = Math.abs(value);
  const text = absolute < 10000 ? absolute.toLocaleString('pt-BR') : compact.format(absolute);
  return `${value < 0 ? '-' : ''}R$ ${text}`;
}
