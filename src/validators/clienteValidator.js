export function normalizeCpf(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^[\d.\-/\s]+$/.test(value)) throw new Error('CPF inválido');
  const cpf = value.replace(/\D/g, '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) throw new Error('CPF inválido');
  for (let end = 9; end <= 10; end++) {
    let sum = 0;
    for (let i = 0; i < end; i++) sum += Number(cpf[i]) * (end + 1 - i);
    const digit = (sum * 10 % 11) % 10;
    if (digit !== Number(cpf[end])) throw new Error('CPF inválido');
  }
  return cpf;
}

export function normalizePhone(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^[\d+()\-\s]+$/.test(value)) throw new Error('Telefone inválido');
  const digits = value.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) throw new Error('Telefone inválido');
  return digits;
}


export function isClientId(id) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export function parseClientQuery(query) {
  const page =
    query.page === undefined
      ? 1
      : Number(query.page);

  const search =
    query.search === undefined
      ? ''
      : query.search;

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 10000 ||
    typeof search !== 'string' ||
    search.length > 100
  ) {
    return null;
  }

  return {
    page,
    search,
  };
}
