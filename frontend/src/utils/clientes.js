import { moneyToDecimal } from './financeiro.js';

const digitsOf = value => String(value ?? '').replace(/\D/g, '');

export function formatPhone(value) {
  const digits = digitsOf(value);
  if (/^\d{11}$/.test(digits)) return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  if (/^\d{10}$/.test(digits)) return digits.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  return value ? String(value) : '';
}

export function formatCpf(value) {
  const digits = digitsOf(value);
  return digits.length === 11
    ? digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
    : value ? String(value) : '';
}

// Telefone e CPF são guardados só com números; a busca aceita a pontuação.
export function clientSearchTerm(value) {
  const term = value.trim();
  return /\d/.test(term) && /^[\d\s().+/-]+$/.test(term) ? digitsOf(term) : term;
}

export function clientToForm(client) {
  return {
    name: client?.name ?? '',
    phone: formatPhone(client?.phone),
    cpf: formatCpf(client?.cpf),
    birthDate: client?.birthDate?.slice(0, 10) ?? '',
    notes: client?.notes ?? '',
    creditLimit: client?.creditLimit == null ? '' : String(client.creditLimit).replace('.', ','),
  };
}

// Aponta o campo com problema antes do envio. O servidor continua validando tudo.
export function clientFormData(form) {
  const errors = {};
  const phone = digitsOf(form.phone);
  const cpf = digitsOf(form.cpf);
  let creditLimit = '';

  if (!form.name.trim()) errors.name = 'Informe o nome.';
  if (form.phone.trim() && (phone.length < 10 || phone.length > 15)) errors.phone = 'Informe o telefone com DDD.';
  if (form.cpf.trim() && cpf.length !== 11) errors.cpf = 'O CPF tem 11 números.';
  if (form.creditLimit.trim()) {
    try { creditLimit = moneyToDecimal(form.creditLimit); }
    catch { errors.creditLimit = 'Informe um valor como 50,00.'; }
  }

  return { errors, data: { ...form, name: form.name.trim(), creditLimit } };
}
