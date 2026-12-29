import test from 'node:test';
import assert from 'node:assert/strict';

import {
  checkEvolutionConnection,
} from '../src/services/evolutionAdapter.js';

import {
  encryptApiKey,
} from '../src/utils/whatsappCrypto.js';

const arenaId = '10000000-0000-4000-8000-000000000001';
const instanceName = 'alla-' + arenaId;
const baseUrl = 'https://evolution.example.invalid';

const env = {
  NODE_ENV: 'test',
  EVOLUTION_ALLOWED_BASE_URLS: baseUrl,
  WHATSAPP_ENCRYPTION_KEY:
    Buffer.alloc(32, 7).toString('base64'),
};

const connection = {
  arenaId,
  instanceName,
  baseUrl,
  apiKeyCiphertext: encryptApiKey(
    'chave-sintetica',
    env.WHATSAPP_ENCRYPTION_KEY,
    { arenaId, instanceName, baseUrl }
  ),
};

function mockFetch({
  version = '2.4.0',
  integration = 'WHATSAPP-BUSINESS',
  name = instanceName,
  state = 'open',
  stateName = instanceName,
  authFailure = false,
} = {}) {
  const calls = [];

  const fetchImpl = async (url, options) => {
    calls.push({ url, options });

    if (url === baseUrl + '/') {
      assert.equal(options.headers.apikey, undefined);

      return Response.json({ version });
    }

    assert.equal(options.headers.apikey, 'chave-sintetica');
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, 'GET');

    if (authFailure) {
      return Response.json({}, { status: 401 });
    }

    if (url.includes('/fetchInstances?')) {
      return Response.json([{
        name,
        integration,
        token: 'segredo-que-nao-pode-retornar',
      }]);
    }

    return Response.json({
      instance: {
        instanceName: stateName,
        state,
      },
    });
  };

  return { fetchImpl, calls };
}

test('Evolution: confirma instância oficial e protege credenciais', async () => {
  const { fetchImpl, calls } = mockFetch();

  const result = await checkEvolutionConnection(
    connection, { env, fetchImpl }
  );

  assert.deepEqual(result, {
    status: 'CONNECTED',
    providerVersion: '2.4.0',
    reason: null,
  });

  assert.equal(calls.length, 3);

  assert.equal(
    calls[1].url,
    baseUrl + '/instance/fetchInstances?instanceName=' + instanceName
  );

  assert.equal(
    calls[2].url,
    baseUrl + '/instance/connectionState/' + instanceName
  );

  assert.doesNotMatch(JSON.stringify(result), /segredo|chave-sintetica/);
});

test('Evolution: recusa modalidade não oficial', async () => {
  const { fetchImpl, calls } = mockFetch({
    integration: 'WHATSAPP-BAILEYS',
  });

  const result = await checkEvolutionConnection(
    connection, { env, fetchImpl }
  );

  assert.equal(result.status, 'ERROR');
  assert.equal(result.reason, 'UNSUPPORTED_INTEGRATION');
  assert.equal(calls.length, 2);
});

test('Evolution: recusa versão não homologada no adaptador', async () => {
  const { fetchImpl, calls } = mockFetch({
    version: '2.2.3',
  });

  const result = await checkEvolutionConnection(
    connection, { env, fetchImpl }
  );

  assert.equal(result.reason, 'UNSUPPORTED_VERSION');
  assert.equal(calls.length, 1);
});

test('Evolution: não aceita instância de outra arena', async () => {
  const { fetchImpl } = mockFetch({
    name: 'outra-arena',
  });

  const result = await checkEvolutionConnection(
    connection, { env, fetchImpl }
  );

  assert.equal(result.reason, 'INVALID_INSTANCE');
});

test('Evolution: valida identidade na resposta de conexão', async () => {
  const { fetchImpl } = mockFetch({
    stateName: 'outra-arena',
  });

  const result = await checkEvolutionConnection(
    connection, { env, fetchImpl }
  );

  assert.equal(result.reason, 'INVALID_INSTANCE');
});

test('Evolution: identifica desconexão', async () => {
  const { fetchImpl } = mockFetch({ state: 'close' });

  const result = await checkEvolutionConnection(
    connection, { env, fetchImpl }
  );

  assert.equal(result.status, 'DISCONNECTED');
});

test('Evolution: trata falha de autenticação', async () => {
  const { fetchImpl } = mockFetch({ authFailure: true });

  const result = await checkEvolutionConnection(
    connection, { env, fetchImpl }
  );

  assert.equal(result.reason, 'AUTH_FAILED');
});

test('Evolution: servidor não autorizado não recebe credenciais', async () => {
  const { fetchImpl, calls } = mockFetch();

  const result = await checkEvolutionConnection(
    {
      ...connection,
      baseUrl: 'https://outro.example.invalid',
    },
    { env, fetchImpl }
  );

  assert.equal(result.reason, 'INVALID_CONFIGURATION');
  assert.equal(calls.length, 0);
});

test('Evolution: falha externa não revela informações sensíveis', async () => {
  const result = await checkEvolutionConnection(
    connection,
    {
      env,
      fetchImpl: async () => {
        throw new Error('erro com informação sigilosa');
      },
    }
  );

  assert.equal(result.reason, 'PROVIDER_UNAVAILABLE');
  assert.doesNotMatch(JSON.stringify(result), /sigilosa/);
});
