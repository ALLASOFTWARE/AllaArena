export function validateDatabaseUrl(value, mode) {
  let url;
  try { url = new URL(value); } catch { throw new Error('DATABASE_URL inválida ou ausente'); }
  const expected = mode === 'test' ? '/alla_arena_test' : '/alla_arena';
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['localhost', '127.0.0.1'].includes(url.hostname) ||
      url.pathname !== expected || !url.username || !url.password ||
      url.search || url.hash || (url.port && (Number(url.port) < 1 || Number(url.port) > 65535))) {
    throw new Error('DATABASE_URL deve apontar ao banco local exclusivo do ambiente');
  }
  return value;
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  if (!['development', 'test'].includes(nodeEnv)) throw new Error('NODE_ENV não autorizado nesta fundação');
  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT inválida');
  let origin;
  try { origin = new URL(env.CORS_ORIGIN); } catch { throw new Error('CORS_ORIGIN inválida ou ausente'); }
  if (!['http:', 'https:'].includes(origin.protocol) || origin.origin !== env.CORS_ORIGIN || origin.username || origin.password)
    throw new Error('CORS_ORIGIN deve ser uma origem HTTP(S) exata');
  return { nodeEnv, port, corsOrigin: origin.origin, databaseUrl: validateDatabaseUrl(env.DATABASE_URL, nodeEnv) };
}
