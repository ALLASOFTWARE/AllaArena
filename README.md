# Alla Arena

Sistema de gestão de arenas esportivas. Módulos 00 e 01 concluídos no escopo técnico local; módulos comerciais em desenvolvimento progressivo. Leia `AGENTS.md`, `docs/spec.md`, `docs/plano-implementacao.md` e `docs/progresso.md`. A SPEC é a fonte de requisitos.

## Requisitos e instalação

Node.js 22.12 ou superior na linha 22, ou Node 24 LTS; npm compatível e PostgreSQL local. A sessão usou Node 22.22.1, npm 10.9.4 e cliente PostgreSQL 15.5. Não usar o banco nem as credenciais do Alla Gestão. No diretório do Alla Arena:

```sh
npm ci
npm ci --prefix frontend
npm run prisma:generate
cp .env.example .env
```

Edite `.env` localmente com uma senha própria e URL do banco `alla_arena`; mantenha-o fora do Git. Defina `CORS_ORIGIN` igual à origem do Vite. `frontend/.env.example` mostra como alterar a URL padrão da API, se necessário. A fundação só aceita PostgreSQL em `localhost` ou `127.0.0.1`, bancos exatos por ambiente e URLs sem parâmetros; não está preparada para produção.

## Preparação do PostgreSQL

Conforme validação informada pelos responsáveis, `alla_arena` e `alla_arena_test` e seus usuários independentes já foram configurados, com acessos cruzados negados. Os passos abaixo destinam-se somente a um **novo ambiente local** e não devem ser repetidos sobre os bancos existentes. Um administrador deve confirmar host e porta antes de começar. Por exemplo, se o cluster local usar autenticação administrativa pelo sistema:

```sh
sudo -u postgres psql -d postgres
```

No `psql`, primeiro verifique se os nomes já existem:

```sql
SELECT datname FROM pg_database WHERE datname IN ('alla_arena', 'alla_arena_test');
SELECT rolname FROM pg_roles WHERE rolname IN ('arena_dev', 'arena_test');
```

Se qualquer nome já existir, pare e confira propriedade, conteúdo e uso antes de decidir; não recrie, apague ou altere banco existente. Se todos forem novos, e somente no servidor local correto:

```sql
CREATE ROLE arena_dev LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE arena_test LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
\password arena_dev
\password arena_test
CREATE DATABASE alla_arena OWNER arena_dev;
CREATE DATABASE alla_arena_test OWNER arena_test;
REVOKE CONNECT ON DATABASE alla_arena FROM PUBLIC;
REVOKE CONNECT ON DATABASE alla_arena_test FROM PUBLIC;
GRANT CONNECT ON DATABASE alla_arena TO arena_dev;
GRANT CONNECT ON DATABASE alla_arena_test TO arena_test;
```

Defina senhas distintas quando solicitado, sem incluí-las em arquivos rastreados ou comandos no histórico. Essas regras limitam conexões aos dois bancos novos; permissões já concedidas pelo cluster a `PUBLIC` em outros bancos devem ser avaliadas pelo administrador. As três migrations do módulo 01 definem a estrutura de identidade, plataforma, pessoas e permissões.

## Executar e testar

```sh
npm run dev
```

Em outro terminal:

```sh
npm run dev --prefix frontend
```

Frontend: http://127.0.0.1:5173. API: http://127.0.0.1:3000/health; banco: http://127.0.0.1:3000/health/database. O frontend possui painéis independentes de operação da arena e administração da plataforma.

```sh
npm test
npm run prisma:validate
npm run build --prefix frontend
```

O teste real de banco não carrega `.env` automaticamente. Em um terminal Bash local, informe a URL do banco `alla_arena_test` no prompt oculto, com o usuário próprio de teste; não inclua a senha no histórico:

```sh
read -r -s -p 'URL local do banco de testes: ' DATABASE_URL; printf '\n'
export DATABASE_URL NODE_ENV=test CORS_ORIGIN=http://127.0.0.1:5173
npm run test:db
unset DATABASE_URL NODE_ENV CORS_ORIGIN
```

O teste falha se o banco estiver indisponível ou se o destino não for o banco local exato de testes. A proteção é uma barreira adicional, não substitui contas separadas e permissões no PostgreSQL. Nenhum reset ou migration é executado pelo teste.

## Módulo 01 — Multiempresa, autenticação e pessoas

A migration inicial `202612150001_module01` e a incremental `202612150002_auth_throttle` foram validadas no banco de testes conforme confirmação de Laura. A migration aditiva `202612150003_role_stock` foi validada e aplicada aos bancos locais de desenvolvimento e testes. As incrementais não modificam migrations anteriores. O login atual depende da tabela de contadores; sem a migration correspondente o login falha de forma fechada. Os comandos abaixo aplicam-se à conferência de um ambiente local isolado, após revisar seu histórico; não altere migrations já executadas.

Para validar **apenas no banco local de testes**, confira primeiro o destino e o histórico. No terminal Bash, informe a URL do usuário de teste em prompt oculto; não a envie no chat:

```sh
read -r -s -p 'URL local do banco de testes: ' DATABASE_URL; printf '\n'
export DATABASE_URL NODE_ENV=test CORS_ORIGIN=http://127.0.0.1:5173
PGDATABASE="$DATABASE_URL" psql -X -c 'SELECT current_database(), current_user, inet_server_addr(), inet_server_port();'
npx prisma migrate status
```

Confirme `alla_arena_test`, usuário `arena_test`, o servidor local correto e a migration inicial aplicada; pare se o histórico divergir. Em seguida:

```sh
npx prisma migrate deploy
npx prisma migrate status
npm run prisma:generate
npm run test:module01:db
npm run test:module01:http
npm run test:module01:concurrency
unset DATABASE_URL NODE_ENV CORS_ORIGIN
```

Os testes de banco e HTTP usam dados sintéticos e rollback. O teste de concorrência usa 11 conexões independentes e cria dois contadores sintéticos com prazo de expiração; a limpeza periódica da aplicação remove contadores expirados em lotes. A capacidade dessa limpeza sob carga ainda precisa ser avaliada. O script `npm run bootstrap:superadmin` exige terminal interativo e senha oculta, e recusa a criação quando já existe usuário de plataforma. A interação do script foi testada em PostgreSQL temporário com senha fictícia; o procedimento no ambiente dos responsáveis ainda depende de validação manual. Não execute o bootstrap sobre bancos com dados reais durante esta etapa.

O teste `npm run test:module01:browser` usa Chrome headless, cria fixtures persistentes e exige `ARENA_DISPOSABLE_TEST=1`, banco `alla_arena_test` em `127.0.0.1:55439` e frontend em `127.0.0.1:55441`; execute-o somente em um cluster temporário criado exclusivamente para ele, nunca no banco habitual. Ele inicia e encerra frontend, API e SMTP de captura locais. A recuperação usa SMTP local em `127.0.0.1:1025` quando a aplicação é executada normalmente; um capturador SMTP deve estar ativo para receber os e-mails de teste. O envio de recuperação é assíncrono e ainda não tem fila durável.
