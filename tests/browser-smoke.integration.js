import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadConfig } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { createArena } from '../src/services/plataformaArenaService.js';
import { createLocalResetMailer } from '../src/services/mailService.js';
import { tokenHash } from '../src/utils/security.js';
import { createPlan } from '../src/services/planoService.js';
import { assignSubscription, changeSubscriptionStatus, replaceSubscription } from '../src/services/assinaturaService.js';
import { createUser } from '../src/services/usuarioService.js';
import { updateUserAccess } from '../src/services/userAccessService.js';
import { createClient } from '../src/services/clienteService.js';
import { requestUserPasswordReset, consumeUserPasswordReset } from '../src/services/passwordService.js';

// Este teste cria fixtures permanentes e só pode usar um cluster descartável dedicado.
if (process.env.ARENA_DISPOSABLE_TEST !== '1') throw new Error('Exige cluster descartável explícito');
const config = loadConfig({ ...process.env, NODE_ENV: 'test' });
if (new URL(config.databaseUrl).port !== '55439' || config.corsOrigin !== 'http://127.0.0.1:55441') throw new Error('Destino de teste inesperado');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
const profile = await mkdtemp(path.join(tmpdir(), 'arena-chrome-'));
let api, vite, browser, smtp, socket;
let mail = '';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(fn, description, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { try { const value = await fn(); if (value) return value; } catch {} await pause(100); }
  throw new Error(`Tempo esgotado: ${description}`);
}
try {
  const bootstrapResult = execFileSync('python3', ['tests/bootstrap-cli.integration.py'], { encoding: 'utf8', env: process.env });
  assert.match(bootstrapResult, /Bootstrap interativo/);
  const admin = await db.platformUser.findUniqueOrThrow({ where: { email: 'admin@example.invalid' } });
  const arena = await createArena(db, admin.id, { name: 'Arena sintética', slug: 'arena-sintetica', ownerName: 'Proprietário', ownerEmail: 'dono@example.invalid', ownerPassword: 'senha sintética longa' });
  const owner = { arenaId: arena.arena.id, userId: arena.owner.id };
  await assert.rejects(createClient(db, { arenaId: arena.arena.id, userId: randomUUID() }, { name: 'Auditoria deve falhar' }));
  assert.equal(await db.client.count({ where: { arenaId: arena.arena.id, name: 'Auditoria deve falhar' } }), 0);
  const plan = await createPlan(db, admin.id, { name: 'Plano inicial', amount: '10.00', userLimit: 2, courtLimit: 1, trialDays: 0, toleranceDays: 0 });
  await assignSubscription(db, admin.id, arena.arena.id, { versionId: plan.versions[0].id, status: 'ACTIVE' });
  const waiter = await db.role.findUnique({ where: { arenaId_kind: { arenaId: arena.arena.id, kind: 'WAITER' } } });
  const independent = Array.from({ length: 2 }, () => new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) }));
  let workerId;
  try {
    const creation = await Promise.allSettled(independent.map((connection, index) => createUser(connection, owner, { name: 'Teste', email: `concorrente${index}@example.invalid`, password: 'senha sintética longa', roleId: waiter.id })));
    assert.equal(creation.filter(item => item.status === 'fulfilled').length, 1);
    workerId = creation.find(item => item.status === 'fulfilled').value.id;
    assert.equal(creation.filter(item => item.status === 'rejected' && /Limite de usuários/.test(item.reason.message)).length, 1);
    const cpfRace = await Promise.allSettled(independent.map(connection => createClient(connection, owner, { name: 'CPF sintético', cpf: '52998224725' })));
    assert.equal(cpfRace.filter(item => item.status === 'fulfilled').length, 1);
    assert.equal(cpfRace.filter(item => item.status === 'rejected' && item.reason.code === 'P2002').length, 1);
    let concurrentResetToken;
    await requestUserPasswordReset(db, { slug: 'arena-sintetica', email: 'dono@example.invalid' }, async ({ token }) => { concurrentResetToken = token; });
    const resets = await Promise.all(independent.map(connection => consumeUserPasswordReset(connection, concurrentResetToken, 'senha sintética longa')));
    assert.equal(resets.filter(Boolean).length, 1);
    assert.equal(resets.filter(value => !value).length, 1);
    const secondArena = await createArena(db, admin.id, { name: 'Segunda arena', slug: 'segunda-arena', ownerName: 'Primeiro', ownerEmail: 'primeiro@example.invalid', ownerPassword: 'senha sintética longa' });
    const subscription = await assignSubscription(db, admin.id, secondArena.arena.id, { versionId: plan.versions[0].id, status: 'ACTIVE' });
    assert.equal((await changeSubscriptionStatus(db, admin.id, secondArena.arena.id, subscription.id, 'SUSPENDED')).status, 'SUSPENDED');
    const replaced = await replaceSubscription(db, admin.id, secondArena.arena.id, subscription.id, { versionId: plan.versions[0].id, status: 'ACTIVE' });
    assert.equal(replaced.status, 'ACTIVE');
    assert.ok((await db.subscription.findUnique({ where: { id: subscription.id } })).endedAt);
    const ownerRole = await db.role.findUnique({ where: { arenaId_kind: { arenaId: secondArena.arena.id, kind: 'OWNER' } } });
    const first = { arenaId: secondArena.arena.id, userId: secondArena.owner.id };
    const second = await createUser(db, first, { name: 'Segundo', email: 'segundo@example.invalid', password: 'senha sintética longa', roleId: ownerRole.id });
    const ownerRace = await Promise.allSettled([
      updateUserAccess(independent[0], first, second.id, { active: false }),
      updateUserAccess(independent[1], { arenaId: secondArena.arena.id, userId: second.id }, first.userId, { active: false }),
    ]);
    assert.equal(ownerRace.filter(item => item.status === 'fulfilled').length, 1);
    assert.equal(await db.user.count({ where: { arenaId: secondArena.arena.id, active: true, role: { kind: 'OWNER' } } }), 1);
  } finally { await Promise.all(independent.map(connection => connection.$disconnect())); }
  smtp = createServer(connection => {
    connection.setEncoding('utf8'); connection.write('220 localhost teste\r\n');
    let buffer = '', dataMode = false;
    connection.on('data', chunk => {
      buffer += chunk;
      for (;;) {
        const end = buffer.indexOf('\r\n'); if (end < 0) break;
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (dataMode) { if (line === '.') { dataMode = false; connection.write('250 recebido\r\n'); } else mail += `${line}\n`; continue; }
        if (/^EHLO/i.test(line)) connection.write('250-localhost\r\n250 8BITMIME\r\n');
        else if (/^DATA/i.test(line)) { dataMode = true; connection.write('354 envie dados\r\n'); }
        else if (/^QUIT/i.test(line)) connection.end('221 encerrado\r\n');
        else connection.write('250 ok\r\n');
      }
    });
  });
  smtp.listen(55443, '127.0.0.1'); await once(smtp, 'listening');
  api = createApp({ config, database: db, deliverReset: createLocalResetMailer({ origin: config.corsOrigin, port: 55443 }) }).listen(55440, '127.0.0.1');
  await once(api, 'listening');
  vite = spawn('node_modules/.bin/vite', ['--host', '127.0.0.1', '--port', '55441', '--strictPort'], { cwd: 'frontend', env: { ...process.env, VITE_API_URL: 'http://127.0.0.1:55440' }, stdio: 'ignore' });
  await waitFor(async () => (await fetch('http://127.0.0.1:55441')).ok, 'servidor frontend');
  browser = spawn('/usr/bin/google-chrome', ['--headless', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  const debugPort = await waitFor(async () => Number((await readFile(portFile, 'utf8')).split('\n')[0]), 'Chrome');
  const page = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?http://127.0.0.1:55441`, { method: 'PUT' })).json();
  socket = new WebSocket(page.webSocketDebuggerUrl); await once(socket, 'open');
  let id = 0; const pending = new Map();
  socket.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.id && pending.has(data.id)) { const p = pending.get(data.id); pending.delete(data.id); data.error ? p.reject(new Error(data.error.message)) : p.resolve(data.result); } });
  function call(method, params = {}) { const key = ++id; return new Promise((resolve, reject) => { pending.set(key, { resolve, reject }); socket.send(JSON.stringify({ id: key, method, params })); }); }
  async function evaluate(expression) { const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('Falha no navegador'); return r.result.value; }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 375,
    height: 812,
    deviceScaleFactor: 1,
    mobile: true,
  });

  const setInput = `(el,v)=>{
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,'value'
    ).set.call(el,v);
    el.dispatchEvent(new Event('input',{bubbles:true}));
  }`;

  const setSelect = `(el,v)=>{
    Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,'value'
    ).set.call(el,v);
    el.dispatchEvent(new Event('change',{bubbles:true}));
  }`;

  async function screen(route, text) {
    await waitFor(() => evaluate(
      `location.pathname === ${JSON.stringify(route)} &&
       document.body.innerText.includes(${JSON.stringify(text)})`
    ), `tela ${route}: ${text}`);
  }

  async function openMenu() {
    await waitFor(
      () => evaluate(
        'Boolean(document.querySelector(".mobile-menu-button"))'
      ),
      'botão do menu móvel'
    );

    await evaluate(
      'document.querySelector(".mobile-menu-button").click()'
    );

    await waitFor(
      () => evaluate(
        'Boolean(document.querySelector(".sidebar-open"))'
      ),
      'menu móvel aberto'
    );
  }

  async function menu(label, route, text) {
    await openMenu();

    await evaluate(`
      Array.from(
        document.querySelectorAll(".sidebar-navigation button")
      ).find(
        b => b.getAttribute("aria-label") === ${JSON.stringify(label)}
      ).click()
    `);

    await screen(route, text);
  }

  async function submitForm(heading) {
    const form = `Array.from(document.forms).find(
      f => f.querySelector("h2")?.textContent === ${JSON.stringify(heading)}
    )`;

    await waitFor(
      () => evaluate(
        `Boolean((${form})?.querySelector(
          'button[type="submit"]:not(:disabled)'
        ))`
      ),
      `formulário ${heading} disponível`
    );

    await evaluate(`(${form}).requestSubmit()`);
  }

  // LOGIN OPERACIONAL

  await screen('/login', 'Entrar na minha arena');

  await evaluate(`(()=>{
    const set = ${setInput};
    const i = document.querySelector('form').querySelectorAll('input');

    set(i[0], 'arena-sintetica');
    set(i[1], 'dono@example.invalid');
    set(i[2], 'senha sintética longa');
  })()`);

  await evaluate("document.querySelector('form').requestSubmit()");

  await screen('/dashboard', 'Olá, Proprietário');

  // PERSISTÊNCIA DA SESSÃO

  await call('Page.navigate', {
    url: 'http://127.0.0.1:55441/dashboard?recarga=1'
  });

  await waitFor(() => evaluate(`
    location.pathname === "/dashboard" &&
    location.search === "?recarga=1" &&
    document.body.innerText.includes("Olá, Proprietário")
  `), 'sessão após recarga');

  // CLIENTES

  await menu('Clientes', '/clientes', 'Cadastrar cliente');

  await screen('/clientes', 'CPF sintético');

  // AUDITORIA

  await menu('Auditoria', '/auditoria', 'Auditoria');

  await waitFor(() => evaluate(`
    Array.from(
      document.querySelectorAll(".dashboard-content li")
    ).some(li =>
      li.innerText.includes("Entrada") &&
      li.innerText.includes("Proprietário")
    )
  `), 'registros de auditoria da arena');

  // PERFIS E PERMISSÕES

  await menu(
    'Perfis e permissões',
    '/permissoes',
    'Permissões do perfil'
  );

  await waitFor(() => evaluate(`
    Array.from(
      document.querySelectorAll('select option')
    ).some(o => o.value === ${JSON.stringify(waiter.id)})
  `), 'perfis da arena');

  await evaluate(`(()=>{
    const set = ${setSelect};

    const f = Array.from(document.forms).find(
      x => x.querySelector('h2')?.textContent === 'Permissões do perfil'
    );

    set(f.querySelector('select'), ${JSON.stringify(waiter.id)});
  })()`);

  await waitFor(() => evaluate(`
    Boolean(
      Array.from(document.forms).find(
        f => f.querySelector("h2")?.textContent === "Permissões do perfil"
      )?.querySelector("input[type=checkbox]")
    )
  `), 'permissões do perfil selecionado');

  const wasChecked = await evaluate(`
    Array.from(document.forms).find(
      f => f.querySelector("h2")?.textContent === "Permissões do perfil"
    ).querySelector("input[type=checkbox]").checked
  `);

  await evaluate(`
    Array.from(document.forms).find(
      f => f.querySelector("h2")?.textContent === "Permissões do perfil"
    ).querySelector("input[type=checkbox]").click()
  `);

  await submitForm('Permissões do perfil');

  await screen('/permissoes', 'Perfil atualizado.');

  assert.equal(Boolean(await db.rolePermission.findFirst({
    where: {
      arenaId: owner.arenaId,
      roleId: waiter.id,
      permission: 'arena.read'
    }
  })), !wasChecked);

  // PERMISSÃO INDIVIDUAL

  await evaluate(`(()=>{
    const set = ${setSelect};

    const f = Array.from(document.forms).find(
      x => x.querySelector('h2')?.textContent === 'Permissão individual'
    );

    const s = f.querySelectorAll('select');

    set(s[0], ${JSON.stringify(workerId)});
    set(s[1], 'clients.read');
    set(s[2], 'false');
  })()`);

  await submitForm('Permissão individual');

  await screen('/permissoes', 'Permissão atualizada.');

  assert.equal(
    (await db.userPermission.findFirstOrThrow({
      where: {
        arenaId: owner.arenaId,
        userId: workerId,
        permission: 'clients.read'
      }
    })).allowed,
    false
  );

  // RESPONSIVIDADE

  assert.equal(
    await evaluate(
      'document.documentElement.scrollWidth <= innerWidth'
    ),
    true,
    'Interface não deve ultrapassar a largura do telefone'
  );

  // CADASTRO DE CLIENTE

  await menu('Clientes', '/clientes', 'Cadastrar cliente');

  await evaluate(`(()=>{
    const set = ${setInput};

    const f = Array.from(document.forms).find(
      x => x.querySelector('h2')?.textContent === 'Cadastrar cliente'
    );

    set(
      f.querySelector('input[name="name"]'),
      'Cliente sintético'
    );
  })()`);

  await submitForm('Cadastrar cliente');

  await screen('/clientes', 'Cliente salvo.');

  assert.ok(await db.client.findFirst({
    where: {
      arenaId: owner.arenaId,
      name: 'Cliente sintético'
    }
  }));

  // LOGOUT

  await openMenu();

  await evaluate('document.querySelector(".sidebar-logout").click()');

  await screen('/login', 'Entrar na minha arena');

  // RECUPERAÇÃO DE SENHA

  await evaluate(`(()=>{
    const set = ${setInput};
    const i = document.querySelector('form').querySelectorAll('input');

    set(i[0], 'arena-sintetica');
    set(i[1], 'dono@example.invalid');
  })()`);

  await evaluate(`
    Array.from(document.querySelectorAll('button')).find(
      b => b.textContent.trim() === 'Esqueci minha senha'
    ).click()
  `);

  const link = await waitFor(() => {
    const decoded = mail
      .replace(/=\r?\n/g, '')
      .replace(
        /=([0-9a-f]{2})/gi,
        (_match, hex) => String.fromCharCode(parseInt(hex, 16))
      );

    return decoded.match(
      /http:\/\/127\.0\.0\.1:55441\/redefinir-senha#[A-Za-z0-9_-]+(?=\s)/
    )?.[0];
  }, 'link completo de recuperação no SMTP local');

  const savedReset = await db.userPasswordReset.findFirst({
    where: { usedAt: null }
  });

  assert.equal(
    tokenHash(link.split('#')[1]),
    savedReset.tokenHash
  );

  await call('Page.navigate', { url: link });

  await screen('/redefinir-senha', 'Redefinir senha');

  await evaluate(`(()=>{
    const set = ${setInput};

    set(
      document.querySelector('form input'),
      'nova senha sintética'
    );
  })()`);

  await evaluate("document.querySelector('form').requestSubmit()");

  await screen('/redefinir-senha', 'Senha redefinida');

  // LOGIN DA PLATAFORMA

  await call('Page.navigate', {
    url: 'http://127.0.0.1:55441/login'
  });

  await screen('/login', 'Entrar na minha arena');

  await evaluate(`
    Array.from(document.querySelectorAll('button')).find(
      b => b.textContent.trim() === 'Acesso da plataforma'
    ).click()
  `);

  await screen('/plataforma/login', 'Entrar na plataforma');

  await evaluate(`(()=>{
    const set = ${setInput};

    const f = Array.from(document.forms).find(
      x => x.querySelector('h2')?.textContent === 'Entrar na plataforma'
    );

    const i = f.querySelectorAll('input');

    set(i[0], 'admin@example.invalid');
    set(i[1], 'senha sintética longa');
  })()`);

  await submitForm('Entrar na plataforma');

  await screen('/plataforma/dashboard', 'Olá, Teste');

  // PERSISTÊNCIA DA SESSÃO DA PLATAFORMA

  await call('Page.navigate', {
    url: 'http://127.0.0.1:55441/plataforma/dashboard?recarga=1'
  });

  await waitFor(() => evaluate(`
    location.pathname === "/plataforma/dashboard" &&
    location.search === "?recarga=1" &&
    document.body.innerText.includes("Olá, Teste")
  `), 'sessão da plataforma após recarga');

  // AUDITORIA DA PLATAFORMA

  await menu(
    'Auditoria',
    '/plataforma/auditoria',
    'Auditoria da plataforma'
  );

  await waitFor(() => evaluate(`
    Array.from(
      document.querySelectorAll(".dashboard-content li")
    ).some(li =>
      li.innerText.includes("Entrada") &&
      li.innerText.includes("Usuário da plataforma")
    )
  `), 'registros da plataforma');

  // CADASTRO DE PLANO

  await menu('Planos', '/plataforma/planos', 'Cadastrar plano');

  await evaluate(`(()=>{
    const set = ${setInput};

    const f = Array.from(document.forms).find(
      x => x.querySelector('h2')?.textContent === 'Cadastrar plano'
    );

    const i = f.querySelectorAll('input');

    set(i[0], 'Plano sintético');
    set(i[1], '10.00');
    set(i[2], '2');
    set(i[3], '1');
  })()`);

  await submitForm('Cadastrar plano');

  await screen(
    '/plataforma/planos',
    'Plano cadastrado com sucesso.'
  );

  assert.ok(await db.saasPlan.findFirst({
    where: { name: 'Plano sintético' }
  }));

  console.log('Concorrência: limite de usuários, CPF, redefinição de senha e último proprietário aprovados.');
  console.log(bootstrapResult.trim());
  console.log('Navegador: tela móvel, login, recarga, perfil, permissão, cliente, logout, SMTP local, redefinição e plano aprovados.');
} finally {
  socket?.close();
  browser?.kill('SIGTERM');
  vite?.kill('SIGTERM');
  if (api) await new Promise(resolve => api.close(resolve));
  if (smtp) await new Promise(resolve => smtp.close(resolve));
  await db.$disconnect();
}
