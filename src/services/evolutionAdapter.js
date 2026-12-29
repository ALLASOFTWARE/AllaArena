import {
  allowedEvolutionUrl,
  normalizeWhatsAppPhone,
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

  return readJSON(response, signal);
}

async function readJSON(response, signal) {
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

// Transporte de modelos oficiais.
// A utilização real exige homologação do servidor.

function deliveryAllowed(env) {
  return (
    env.WHATSAPP_DELIVERY_ENABLED === 'true' &&
    env.EVOLUTION_DELIVERY_HOMOLOGATED === 'true'
  );
}

function deliveryCredentials(connection, env) {
  if (
    !deliveryAllowed(env) ||
    !connection?.active ||
    !connection.automationEnabled ||
    connection.status !== 'CONNECTED' ||
    connection.providerVersion !== SUPPORTED_VERSION ||
    connection.instanceName !==
      'alla-' + connection.arenaId.toLowerCase()
  ) {
    fail('DELIVERY_DISABLED');
  }

  const baseUrl = allowedEvolutionUrl(
    connection.baseUrl, env
  );

  const apiKey = decryptApiKey(
    connection.apiKeyCiphertext,
    env.WHATSAPP_ENCRYPTION_KEY,
    {
      arenaId: connection.arenaId.toLowerCase(),
      instanceName: connection.instanceName,
      baseUrl,
    }
  );

  return {
    baseUrl,
    apiKey,
    instance: encodeURIComponent(
      connection.instanceName
    ),
  };
}

function compatibleApprovedTemplate(remote, template) {
  const category = template.kind === 'BIRTHDAY'
    ? 'MARKETING'
    : 'UTILITY';

  if (
    remote?.status !== 'APPROVED' ||
    remote.category !== category ||
    remote.name !== template.providerName ||
    remote.language !== template.language ||
    (
      remote.parameter_format &&
      remote.parameter_format !== 'POSITIONAL'
    ) ||
    !Array.isArray(remote.components)
  ) {
    return false;
  }

  // Suporte inicial a modelos de corpo textual,
  // com rodapé fixo opcional.

  if (remote.components.some(component =>
    !['BODY', 'FOOTER'].includes(component.type)
  )) {
    return false;
  }

  const bodies = remote.components.filter(
    component => component.type === 'BODY'
  );

  if (
    bodies.length !== 1 ||
    typeof bodies[0].text !== 'string'
  ) {
    return false;
  }

  const body = bodies[0].text;

  const positions = new Set(
    [...body.matchAll(/\{\{(\d+)\}\}/g)]
      .map(match => Number(match[1]))
  );

  const remaining = body.replace(
    /\{\{\d+\}\}/g, ''
  );

  if (
    remaining.includes('{{') ||
    remaining.includes('}}') ||
    positions.size !== template.bodyParameters.length
  ) {
    return false;
  }

  if (remote.components.some(component =>
    component.type === 'FOOTER' &&
    (
      typeof component.text !== 'string' ||
      component.text.includes('{{') ||
      component.text.includes('}}')
    )
  )) {
    return false;
  }

  return template.bodyParameters.every(
    (_, index) => positions.has(index + 1)
  );
}

function failed(errorCode) {
  return { status: 'FAILED', errorCode };
}

function unknown(errorCode) {
  return { status: 'UNKNOWN', errorCode };
}

export function createEvolutionTransport({
  env = process.env,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!deliveryAllowed(env)) {
    throw new Error('Envio Evolution desabilitado');
  }

  if (
    env.NODE_ENV === 'test' &&
    fetchImpl === globalThis.fetch
  ) {
    throw new Error('Transporte real proibido em testes');
  }

  // A autorização de envio vale para apenas uma tentativa.

  let approval = null;

  return {
    async verifyTemplate(connection, template) {
      approval = null;

      try {
        const credentials = deliveryCredentials(
          connection, env
        );

        const state = await checkEvolutionConnection(
          connection, { env, fetchImpl }
        );

        if (
          state.status !== 'CONNECTED' ||
          state.providerVersion !== SUPPORTED_VERSION
        ) {
          return false;
        }

        const remote = await getJSON(
          fetchImpl,
          credentials.baseUrl +
            '/template/find/' +
            credentials.instance,
          credentials.apiKey,
          AbortSignal.timeout(5000)
        );

        if (!Array.isArray(remote)) return false;

        const matching = remote.filter(item =>
          item.name === template.providerName &&
          item.language === template.language
        );

        if (
          matching.length !== 1 ||
          !compatibleApprovedTemplate(
            matching[0], template
          )
        ) {
          return false;
        }

        approval = {
          arenaId: connection.arenaId,
          connectionId: connection.id,
          connectionVersion: connection.version,
          ciphertext: connection.apiKeyCiphertext,
          name: template.providerName,
          language: template.language,
          parameterCount: template.bodyParameters.length,
          expiresAt: Date.now() + 20000,
        };

        return true;

      } catch {
        throw new Error('TEMPLATE_VERIFICATION_FAILED');
      }
    },

    async sendTemplate(connection, payload) {
      const verified = approval;

      // Consome a aprovação antes de qualquer POST.
      approval = null;

      if (
        !verified ||
        verified.expiresAt <= Date.now() ||
        verified.arenaId !== connection.arenaId ||
        verified.connectionId !== connection.id ||
        verified.connectionVersion !== connection.version ||
        verified.ciphertext !== connection.apiKeyCiphertext ||
        verified.name !== payload?.name ||
        verified.language !== payload?.language ||
        !Array.isArray(payload?.parameters) ||
        verified.parameterCount !== payload.parameters.length
      ) {
        return failed('TEMPLATE_NOT_VERIFIED');
      }

      if (
        typeof payload.phone !== 'string' ||
        normalizeWhatsAppPhone(payload.phone) !==
          payload.phone ||
        !payload.parameters.every(value =>
          typeof value === 'string' &&
          value.length > 0 &&
          value.length <= 500
        )
      ) {
        return failed('INVALID_PAYLOAD');
      }

      let credentials;

      try {
        credentials = deliveryCredentials(
          connection, env
        );
      } catch {
        return failed('INVALID_CONFIGURATION');
      }

      const number = payload.phone.slice(1);

      const body = {
        number,
        name: payload.name,
        language: payload.language,

        components: payload.parameters.length
          ? [{
              type: 'body',
              parameters: payload.parameters.map(
                value => ({
                  type: 'text',
                  text: value,
                })
              ),
            }]
          : [],
      };

      const signal = AbortSignal.timeout(10000);

      try {
        const response = await fetchImpl(
          credentials.baseUrl +
            '/message/sendTemplate/' +
            credentials.instance,
          {
            method: 'POST',
            redirect: 'error',
            signal,

            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              apikey: credentials.apiKey,
            },

            body: JSON.stringify(body),
          }
        );

        if (!response.ok) {
          await response.body?.cancel().catch(() => {});

          // Após iniciar o POST, não presumimos
          // que uma resposta de erro exclui o envio.

          return unknown('PROVIDER_HTTP_ERROR');
        }

        const result = await readJSON(
          response, signal
        );

        const key = result?.key;

        // Contrato inicial conservador:
        // só registrar aceite com identidade compatível.

        if (
          key?.fromMe !== true ||
          key.remoteJid !== number + '@s.whatsapp.net' ||
          typeof key.id !== 'string' ||
          !/^wamid\.[!-~]{1,240}$/.test(key.id)
        ) {
          return unknown('INVALID_PROVIDER_RESPONSE');
        }

        return {
          status: 'ACCEPTED',
          providerMessageId: key.id,
        };

      } catch {
        return unknown(
          signal.aborted
            ? 'PROVIDER_TIMEOUT'
            : 'DELIVERY_RESULT_UNKNOWN'
        );
      }
    },
  };
}
