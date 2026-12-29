import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createEvolutionTransport,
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
  WHATSAPP_DELIVERY_ENABLED: 'true',
  EVOLUTION_DELIVERY_HOMOLOGATED: 'true',
};

const connection = {
  id: '10000000-0000-4000-8000-000000000002',
  arenaId,
  instanceName,
  baseUrl,
  active: true,
  automationEnabled: true,
  version: 1,
  status: 'CONNECTED',
  providerVersion: '2.4.0',

  apiKeyCiphertext: encryptApiKey(
    'chave-sintetica',
    env.WHATSAPP_ENCRYPTION_KEY,
    { arenaId, instanceName, baseUrl }
  ),
};

const template = {
  kind: 'MONTHLY_DUE',
  providerName: 'mensalidade',
  language: 'pt_BR',
  bodyParameters: ['CLIENT_NAME', 'AMOUNT_DUE'],
};

const remote = {
  name: 'mensalidade',
  language: 'pt_BR',
  status: 'APPROVED',
  category: 'UTILITY',
  components: [{
    type: 'BODY',
    text: 'Olá {{1}}, valor pendente: {{2}}.',
  }],
};

const payload = {
  phone: '+5583999991234',
  name: 'mensalidade',
  language: 'pt_BR',
  parameters: ['Cliente Teste', 'R$ 60,00'],
};

function fixture({
  models = [remote],
  response,
} = {}) {
  const calls = [];

  const transport = createEvolutionTransport({
    env,

    fetchImpl: async (url, options) => {
      calls.push({ url, options });

      if (url === baseUrl + '/') {
        assert.equal(options.headers.apikey, undefined);

        return Response.json({
          version: '2.4.0',
        });
      }

      if (url.includes('/instance/fetchInstances?')) {
        return Response.json([{
          name: instanceName,
          integration: 'WHATSAPP-BUSINESS',
        }]);
      }

      if (url.includes('/instance/connectionState/')) {
        return Response.json({
          instance: {
            instanceName,
            state: 'open',
          },
        });
      }

      if (url.includes('/template/find/')) {
        return Response.json(models);
      }

      if (url.includes('/message/sendTemplate/')) {
        if (response instanceof Error) throw response;

        return response ?? Response.json({
          key: {
            id: 'wamid.synthetic123',
            fromMe: true,
            remoteJid: '5583999991234@s.whatsapp.net',
          },
        }, { status: 201 });
      }

      throw new Error('Rota inesperada');
    },
  });

  return {
    transport,
    calls,
    posts: () => calls.filter(
      call => call.options.method === 'POST'
    ),
  };
}

test('Evolution: envio desabilitado por padrão', () => {
  assert.throws(() =>
    createEvolutionTransport({
      env: {},
    }),
    /desabilitado/
  );
});

test('Evolution: testes não podem utilizar rede real', () => {
  assert.throws(() =>
    createEvolutionTransport({ env }),
    /proibido em testes/
  );
});

test('Evolution: verifica aprovação e envia modelo oficial', async () => {
  const { transport, posts } = fixture();

  assert.equal(
    await transport.verifyTemplate(connection, template),
    true
  );

  assert.deepEqual(
    await transport.sendTemplate(connection, payload),
    {
      status: 'ACCEPTED',
      providerMessageId: 'wamid.synthetic123',
    }
  );

  assert.equal(posts().length, 1);

  const sent = posts()[0];

  assert.equal(
    sent.options.headers.apikey,
    'chave-sintetica'
  );

  assert.equal(sent.options.redirect, 'error');

  assert.deepEqual(
    JSON.parse(sent.options.body),
    {
      number: '5583999991234',
      name: 'mensalidade',
      language: 'pt_BR',
      components: [{
        type: 'body',
        parameters: [
          { type: 'text', text: 'Cliente Teste' },
          { type: 'text', text: 'R$ 60,00' },
        ],
      }],
    }
  );

  // Uma aprovação não autoriza outro POST.

  assert.equal(
    (await transport.sendTemplate(
      connection, payload
    )).status,
    'FAILED'
  );

  assert.equal(posts().length, 1);
});

test('Evolution: rejeita modelo pendente', async () => {
  const { transport, posts } = fixture({
    models: [{
      ...remote,
      status: 'PENDING',
    }],
  });

  assert.equal(
    await transport.verifyTemplate(connection, template),
    false
  );

  assert.equal(
    (await transport.sendTemplate(
      connection, payload
    )).status,
    'FAILED'
  );

  assert.equal(posts().length, 0);
});

test('Evolution: rejeita quantidade de parâmetros divergente', async () => {
  const { transport } = fixture({
    models: [{
      ...remote,
      components: [{
        type: 'BODY',
        text: 'Olá {{1}}',
      }],
    }],
  });

  assert.equal(
    await transport.verifyTemplate(connection, template),
    false
  );
});

test('Evolution: timeout não é falha definitiva', async () => {
  const { transport, posts } = fixture({
    response: new Error('Timeout sintético'),
  });

  await transport.verifyTemplate(connection, template);

  assert.equal(
    (await transport.sendTemplate(
      connection, payload
    )).status,
    'UNKNOWN'
  );

  assert.equal(posts().length, 1);
});

test('Evolution: erro HTTP após POST é resultado desconhecido', async () => {
  const { transport } = fixture({
    response: Response.json({}, { status: 500 }),
  });

  await transport.verifyTemplate(connection, template);

  assert.equal(
    (await transport.sendTemplate(
      connection, payload
    )).status,
    'UNKNOWN'
  );
});

test('Evolution: resposta sem identidade válida não é aceite', async () => {
  const { transport } = fixture({
    response: Response.json({
      status: 'success',
    }),
  });

  await transport.verifyTemplate(connection, template);

  assert.equal(
    (await transport.sendTemplate(
      connection, payload
    )).status,
    'UNKNOWN'
  );
});
