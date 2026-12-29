import {
  allowedEvolutionUrl,
} from '../validators/whatsappValidator.js';

import {
  decryptApiKey,
} from '../utils/whatsappCrypto.js';

const SUPPORTED_VERSION = '2.4.0';
const MAX_RESPONSE_BYTES = 512 * 1024;

class ProviderError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function fail(code) {
  throw new ProviderError(code);
}

async function getJSON(fetchImpl, url, apiKey, signal) {
  const response = await fetchImpl(url, {
    method: 'GET',
    redirect: 'error',
    signal,
    headers: {
      Accept: 'application/json',
      ...(apiKey ? { apikey: apiKey } : {}),
    },
  });

  if (!response.ok) {
    await response.body?.cancel().catch(() => {});

    fail(
      [401, 403].includes(response.status)
        ? 'AUTH_FAILED'
        : response.status === 404
          ? 'INSTANCE_NOT_FOUND'
          : 'PROVIDER_UNAVAILABLE'
    );
  }

  if (!response.body) {
    fail('INVALID_RESPONSE');
  }

  const reader = response.body.getReader();

  const chunks = [];
  let size = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      signal.throwIfAborted();

      size += value.byteLength;

      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        fail('INVALID_RESPONSE');
      }

      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  try {
    return JSON.parse(
      Buffer.concat(chunks).toString('utf8')
    );
  } catch {
    fail('INVALID_RESPONSE');
  }
}

export async function checkEvolutionConnection(
  connection,
  {
    env = process.env,
    fetchImpl = globalThis.fetch,
  } = {}
) {
  let providerVersion = null;

  const result = (status, reason = null) => ({
    status,
    providerVersion,
    reason,
  });

  if (
    !connection?.baseUrl ||
    !connection?.apiKeyCiphertext
  ) {
    return result('NOT_CONFIGURED', 'MISSING_CONFIGURATION');
  }

  let baseUrl;
  let apiKey;

  try {
    baseUrl = allowedEvolutionUrl(
      connection.baseUrl, env
    );

    const expectedName =
      'alla-' + connection.arenaId.toLowerCase();

    if (connection.instanceName !== expectedName) {
      fail('INVALID_INSTANCE');
    }

    apiKey = decryptApiKey(
      connection.apiKeyCiphertext,
      env.WHATSAPP_ENCRYPTION_KEY,
      {
        arenaId: connection.arenaId.toLowerCase(),
        instanceName: connection.instanceName,
        baseUrl,
      }
    );
  } catch {
    return result('ERROR', 'INVALID_CONFIGURATION');
  }

  const signal = AbortSignal.timeout(10000);

  try {
    const server = await getJSON(
      fetchImpl,
      baseUrl + '/',
      null,
      signal
    );

    if (
      typeof server?.version !== 'string' ||
      !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(server.version)
    ) {
      fail('INVALID_RESPONSE');
    }

    providerVersion = server.version;

    if (providerVersion !== SUPPORTED_VERSION) {
      fail('UNSUPPORTED_VERSION');
    }

    const instance = encodeURIComponent(
      connection.instanceName
    );

    const instances = await getJSON(
      fetchImpl,
      baseUrl +
        '/instance/fetchInstances?instanceName=' + instance,
      apiKey,
      signal
    );

    if (
      !Array.isArray(instances) ||
      instances.length !== 1 ||
      instances[0]?.name !== connection.instanceName
    ) {
      fail('INVALID_INSTANCE');
    }

    // A SPEC exige integração oficial.
    // Não aceitar conexão por Baileys como alternativa.

    if (instances[0].integration !== 'WHATSAPP-BUSINESS') {
      fail('UNSUPPORTED_INTEGRATION');
    }

    const state = await getJSON(
      fetchImpl,
      baseUrl + '/instance/connectionState/' + instance,
      apiKey,
      signal
    );

    if (
      state?.instance?.instanceName !==
      connection.instanceName
    ) {
      fail('INVALID_INSTANCE');
    }

    switch (state.instance.state) {
      case 'open':
        return result('CONNECTED');

      case 'connecting':
        return result('CONNECTING');

      case 'close':
        return result('DISCONNECTED');

      case 'refused':
        return result('ERROR', 'CONNECTION_REFUSED');

      default:
        fail('INVALID_RESPONSE');
    }
  } catch (error) {
    return result(
      'ERROR',
      error instanceof ProviderError
        ? error.code
        : signal.aborted
          ? 'TIMEOUT'
          : 'PROVIDER_UNAVAILABLE'
    );
  }
}
