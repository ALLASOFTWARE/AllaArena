import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';

export const randomToken = () => randomBytes(32).toString('base64url');
export const tokenHash = token => createHash('sha256').update(token).digest('hex');
export function tokenMatches(token, digest) {
  if (typeof token !== 'string' || typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) return false;
  const left = Buffer.from(tokenHash(token), 'hex');
  const right = Buffer.from(digest, 'hex');
  return timingSafeEqual(left, right);
}
export function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 1024) throw new Error('Senha deve ter entre 12 e 1024 caracteres');
  return argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
}
export async function verifyPassword(hash, password) {
  if (typeof hash !== 'string' || typeof password !== 'string' || password.length > 1024) return false;
  try { return await argon2.verify(hash, password); } catch { return false; }
}
