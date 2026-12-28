import { stockMilli, stockQuantity } from './estoque.js';
import { saleCents, saleDecimal, saleQuantityInput } from './comandas.js';
import { todayCivil } from './financeiro.js';

export function wholePeople(quantity) {
  if (stockMilli(quantity) % 1000n !== 0n) throw new Error('Informe um número inteiro de pessoas.');
  return quantity;
}

export function unitLabel(unit, quantity) {
  return unit === 'pessoa' && stockMilli(quantity) > 1000n ? 'pessoas' : unit;
}

export function minuteOf(time) {
  if (!time) return null;
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

const clock = minute => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

export function dayUseDetails(item, today = todayCivil()) {
  const date = String(item.dayUseDate).slice(0, 10);
  const label = date === today ? 'Hoje' : date.split('-').reverse().join('/');
  return item.dayUseStartMinute == null ? label
    : `${label}, ${clock(item.dayUseStartMinute)} às ${clock(item.dayUseEndMinute)}`;
}

// Monta o lançamento. Preço igual ao padrão não vira alteração de preço,
// que o backend só aceita de quem tem permissão de desconto.
export function dayUseInput({ quantity, date, start = '', end = '', price = '' }, settings) {
  const people = wholePeople(stockQuantity(saleQuantityInput(quantity), { allowZero: false }));
  if (!date) throw new Error('Informe a data.');
  const startMinute = minuteOf(start);
  const endMinute = minuteOf(end);
  if ((startMinute === null) !== (endMinute === null)) throw new Error('Informe o início e o fim, ou deixe os dois em branco.');
  if (startMinute !== null && endMinute <= startMinute) throw new Error('O fim precisa ser depois do início.');
  const custom = price.trim() ? saleDecimal(saleCents(price, false)) : null;
  const unitPriceOverride = custom !== null && saleCents(custom) !== saleCents(settings.price) ? custom : null;
  return {
    quantity: people, date, startMinute, endMinute, unitPriceOverride,
    unitPrice: unitPriceOverride ?? settings.price, expectedSettingsVersion: settings.version,
  };
}

export function dayUseLine(items, data) {
  return items?.find(item => item.itemKind === 'DAY_USE'
    && String(item.dayUseDate).slice(0, 10) === data.date
    && (item.dayUseStartMinute ?? null) === data.startMinute
    && (item.dayUseEndMinute ?? null) === data.endMinute
    && saleCents(item.unitPrice) === saleCents(data.unitPrice));
}
