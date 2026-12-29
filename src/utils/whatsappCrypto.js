import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from 'node:crypto';

export function encryptionKey(value) {
  if (typeof value !== 'string') {
    throw new Error('Criptografia do WhatsApp não configurada');
  }

  const key = Buffer.from(value, 'base64');

  if (
    key.length !== 32 ||
    key.toString('base64') !== value
  ) {
    throw new Error('Chave de criptografia inválida');
  }

  return key;
}

function associatedData(binding) {
  return Buffer.from(JSON.stringify([
    binding.arenaId,
    binding.instanceName,
    binding.baseUrl,
  ]), 'utf8');
}

export function encryptApiKey(value, secret, binding) {
  const key = encryptionKey(secret);
  const iv = randomBytes(12);

  const cipher = createCipheriv('aes-256-gcm', key, iv);

  cipher.setAAD(associatedData(binding));

  const ciphertext = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
  ]);

  return [
    'v1',
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    ciphertext.toString('base64url'),
  ].join('.');
}

export function decryptApiKey(value, secret, binding) {
  try {
    const key = encryptionKey(secret);

    const [version, ivText, tagText, data, ...extra] =
      value.split('.');

    if (version !== 'v1' || extra.length || !data) {
      throw new Error();
    }

    const iv = Buffer.from(ivText, 'base64url');
    const tag = Buffer.from(tagText, 'base64url');

    if (iv.length !== 12 || tag.length !== 16) {
      throw new Error();
    }

    const decipher = createDecipheriv(
      'aes-256-gcm', key, iv
    );

    decipher.setAAD(associatedData(binding));
    decipher.setAuthTag(tag);

    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');

  } catch {
    throw new Error(
      'Não foi possível acessar a credencial do WhatsApp'
    );
  }
}
