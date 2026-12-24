import test from 'node:test';
import assert from 'node:assert/strict';
import { rentalCheckoutData } from '../frontend/src/utils/comandas.js';

const clientId = '11111111-1111-4111-8111-111111111111';

const snapshot = {
  clientId,
  amount: '60.00',
  paidAmount: '20.00',
  outstandingAmount: '40.00',
  billed: true,
  fingerprint: 'a'.repeat(64),
};

const permissions = {
  canFiado: true,
  canReceive: true,
};

const draft = {
  clientId,
  mode: 'full',
  method: 'PIX',
  amount: '40.00',
  tenderedAmount: '',
};

test('aluguel: não cobra novamente o sinal recebido', () => {
  const result = rentalCheckoutData(
    snapshot, draft, permissions
  );

  assert.equal(result.paid, '40.00');
  assert.equal(result.debt, '0.00');
  assert.equal(result.input.payment.amount, '40.00');
  assert.equal(result.input.fingerprint, snapshot.fingerprint);
});

test('aluguel: pagamento parcial preserva os centavos', () => {
  const result = rentalCheckoutData(snapshot, {
    ...draft,
    mode: 'partial',
    amount: '12,34',
  }, permissions);

  assert.equal(result.paid, '12.34');
  assert.equal(result.debt, '27.66');
  assert.equal(result.input.fiado, true);
});

test('aluguel: reserva quitada não gera novo pagamento', () => {
  const result = rentalCheckoutData({
    ...snapshot,
    paidAmount: '60.00',
    outstandingAmount: '0.00',
  }, draft, permissions);

  assert.equal(result.paid, '0.00');
  assert.equal(result.debt, '0.00');
  assert.equal(result.input.payment, undefined);
});

test('aluguel: respeita a autorização de recebimento', () => {
  assert.throws(() => rentalCheckoutData(
    snapshot,
    draft,
    { ...permissions, canReceive: false }
  ));
});

test('aluguel: comanda comum não gera cobrança de reserva', () => {
  const result = rentalCheckoutData(
    null, draft, permissions
  );

  assert.equal(result.input, null);
  assert.equal(result.paid, '0.00');
  assert.equal(result.debt, '0.00');
});
