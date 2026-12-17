import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadConfig } from '../src/config/env.js';
import { bootstrapPlatformUser } from '../src/services/plataformaBootstrapService.js';

if (!stdin.isTTY || !stdout.isTTY) {
  console.error('O bootstrap exige um terminal interativo.');
  process.exit(1);
}
const rl = createInterface({ input: stdin, output: stdout });
let db;
try {
  const config = loadConfig();
  const name = await rl.question('Nome: ');
  const email = await rl.question('E-mail: ');
  rl.close();
  function secret(prompt) {
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    return new Promise((resolve, reject) => {
      let result = '';
      function finish(error) {
        stdin.off('data', onData);
        stdin.off('end', onEnd);
        stdin.setRawMode(false);
        stdin.pause();
        stdout.write('\n');
        if (error) reject(error); else resolve(result);
      }
      function onEnd() { finish(new Error('Entrada encerrada')); }
      function onData(chunk) {
        for (const char of chunk) {
          if (char === '\u0003') return finish(new Error('Operação cancelada'));
          if (char === '\r' || char === '\n') return finish();
          if (char === '\u007f' || char === '\b') result = result.slice(0, -1);
          else if (char >= ' ' && result.length < 1024) result += char;
        }
      }
      stdin.on('data', onData);
      stdin.once('end', onEnd);
    });
  }
  const password = await secret('Senha (mínimo de 12 caracteres): ');
  const confirmation = await secret('Confirme a senha: ');
  if (password !== confirmation) throw new Error('Senhas não coincidem');
  db = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
  await bootstrapPlatformUser(db, { name, email, password });
  console.log('Primeiro superadmin criado.');
} catch (error) {
  console.error(error.message.startsWith('Bootstrap indisponível') || error.message.startsWith('Senha') || error.message === 'Operação cancelada' || error.message === 'Nome ou e-mail inválido' ? error.message : 'Não foi possível concluir o bootstrap.');
  process.exitCode = 1;
} finally {
  rl.close();
  if (db) await db.$disconnect();
}
