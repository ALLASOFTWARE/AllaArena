# Alla Arena

Fundação técnica local do módulo 00; ainda não há funcionalidades comerciais. Leia `AGENTS.md`, `docs/spec.md`, `docs/plano-implementacao.md` e `docs/progresso.md`. A SPEC é a fonte de requisitos.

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

Defina senhas distintas quando solicitado, sem incluí-las em arquivos rastreados ou comandos no histórico. Essas regras limitam conexões aos dois bancos novos; permissões já concedidas pelo cluster a `PUBLIC` em outros bancos devem ser avaliadas pelo administrador. Não há tabelas comerciais nem migration nesta etapa.

## Executar e testar

```sh
npm run dev
```

Em outro terminal:

```sh
npm run dev --prefix frontend
```

Frontend: http://127.0.0.1:5173. API: http://127.0.0.1:3000/health; banco: http://127.0.0.1:3000/health/database. A página temporária permite consultar a API.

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
