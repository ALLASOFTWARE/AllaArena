# Progresso — Alla Arena v0.3

## 1. Estado atual

Módulo atual: 01 — Multiempresa, autenticação e pessoas.

Estado: CONCLUÍDO E HOMOLOGADO TECNICAMENTE NO AMBIENTE LOCAL. Módulo 00 concluído e homologado tecnicamente conforme sessão 008.

Fase atual: encerramento técnico do módulo 01. Auditoria estática concluída no escopo documentado; arquitetura e núcleo aprovados, com modelagem progressiva.

A autorização de reaproveitamento comercial foi confirmada em 15/12/2026.

Fundação técnica implementada; os responsáveis confirmaram bancos independentes, integração real e validação da interface. O módulo 01 possui modelos físicos e três migrations aplicadas; os módulos comerciais ainda não foram iniciados. A implementação e migrations não destrutivas do módulo 01 foram autorizadas por Laura.

## 2. Progresso dos módulos

- Módulo 00 — Preparação e auditoria: CONCLUÍDO e homologado tecnicamente.
- Módulo 01 — Multiempresa, autenticação e pessoas: CONCLUÍDO.
- Módulo 02 — Núcleo financeiro e caixas: NÃO INICIADO.
- Módulo 03 — Quadras, preços e agenda: NÃO INICIADO.
- Módulo 04 — Associações, alunos e professores: EM DESENVOLVIMENTO.
- Módulo 05 — Produtos, estoque e mesas: NÃO INICIADO.
- Módulo 06 — Comandas, rateio, fichas e Day Use: NÃO INICIADO.
- Módulo 07 — Dashboard e relatórios: BACKEND VALIDADO — INTERFACE EM HOMOLOGAÇÃO
- Módulo 08 — Evolution API e automações: NÃO INICIADO.
- Módulo 09 — PWA, homologação e publicação: NÃO INICIADO.

## 3. Checklist do módulo 00

- [x] Levantamento dos requisitos.
- [x] Definição das principais regras de negócio.
- [x] Consolidação dos três materiais.
- [x] Documentação oficial v0.3.
- [x] Organização das referências históricas.
- [x] Autorização de reaproveitamento comercial.
- [x] Inicialização do Git independente.
- [x] Configuração do .gitignore.
- [x] Clonagem da base de referência do Alla Gestão.
- [x] Verificação preliminar de arquivos sensíveis por nome.
- [X] Primeiro commit da documentação.
- [X] Criação do repositório privado no GitHub.
- [X] Configuração do workspace no VS Code.
- [x] Auditoria estática dos arquivos rastreados do código existente (escopo e limitações na sessão 005).
- [x] Verificação estática de possíveis credenciais na referência, limitada conforme auditoria; não garante ausência de segredos.
- [x] Análise dos componentes candidatos ao reaproveitamento.
- [x] Arquitetura e modelo central revisados e aprovados.
- [x] Diagramas e dicionário lógico do núcleo documentados; detalhamento físico progressivo antes de cada domínio.
- [x] Documentação dos fluxos operacionais e estratégia de integridade financeira.
- [x] Arquitetura proposta de integração com a Evolution API e estratégia de testes documentadas; detalhes por domínio permanecem para revisão.
- [x] Ambiguidades registradas e separadas por etapa em `decisoes-tecnicas.md`; decisões futuras não estão automaticamente aprovadas.
- [x] Aprovação da arquitetura, núcleo de dados e modelagem progressiva por Laura e Alan; detalhamento por domínio será aprovado antes do respectivo módulo.
- [ ] Autorização explícita para iniciar a implementação.

## 4. Base técnica de referência

- Projeto: Alla Gestão.
- Repositório: ALLASOFTWARE/AllaSoftware.
- Branch: main.
- Commit: a4864ae.
- Diretório local: ../AllaGestaoReferencia.
- Estado: cópia limpa do GitHub.

A base original deverá permanecer intacta.

A existência da cópia de referência não autoriza automaticamente alterações, execução do sistema ou reaproveitamento indiscriminado de código.

## 5. Histórico de sessões

### Sessão 001 — 15/12/2026

Módulo: 00.

Estado: EM ANDAMENTO.

Responsáveis: Laura Gonçalves e Alan.

Atividades realizadas:

- Consolidação da documentação v0.3.
- Organização dos documentos históricos.
- Inicialização do repositório Git local do Alla Arena.
- Configuração do .gitignore.
- Confirmação da autorização de reaproveitamento comercial.
- Clonagem da versão atualizada do Alla Gestão.
- Verificação do commit de referência.
- Verificação preliminar de arquivos sensíveis.
- Simulação dos arquivos a serem incluídos no Git.
- Primeiro commit da documentação: 917cb37.
- Criação e vinculação do repositório ALLASOFTWARE/AllaArena.
- Sincronização da branch main com o GitHub.
- Configuração do workspace com AllaArena e AllaGestaoReferencia.
- Definição dos limites de atuação da IA no AGENTS.md.

Testes:

Nenhum teste da aplicação executado. Foram realizadas somente verificações de preparação do ambiente.

Bloqueios:

Nenhum bloqueio identificado para continuar o planejamento.

A implementação permanece condicionada à aprovação da arquitetura e da modelagem.

## 6. Próxima sessão

Implementar o módulo 01 e registrar testes, limitações e homologação antes de avançar.

## 7. Registro obrigatório por sessão

Ao final de cada sessão, a IA deverá registrar:

- Data.
- Módulo.
- Estado.
- Objetivo da sessão.
- Atividades realizadas.
- Requisitos atendidos.
- Arquivos analisados.
- Arquivos criados ou alterados.
- Testes executados, comandos, resultados e evidências.
- Pendências e bloqueios.
- Decisões aprovadas.
- Próxima atividade.

Não apagar registros anteriores.

Não marcar atividades como concluídas sem evidências.

Não avançar para o módulo seguinte sem atender aos critérios de conclusão e obter as aprovações exigidas.

## 8. Restrição vigente

O núcleo, a fundação e a implementação do módulo 01 foram aprovados; módulos posteriores dependem de autorização específica. A modelagem de cada domínio será detalhada e aprovada antes da respectiva implementação.
## 9. Sessão 002 — 15/12/2026

Módulo 00 — EM ANDAMENTO. Objetivo: auditoria estática e propostas de arquitetura, dados, fluxos e testes; sem implementação.

Atividades: leitura de AGENTS.md, README.md, SPEC, plano, progresso, arquitetura, modelo, permissões, casos de uso e decisões. Inspeção seletiva da referência conforme inventário em `analise-base-existente.md`: manifests, schema por trechos/modelos, rotas e trechos de controllers, autenticação/permissões, WhatsApp/job, frontend API, Dockerfile, nomes de migrations e testes. Consultas Git identificaram HEAD da referência `a4864ae52a676278650adaf6362f1e60655435bc` e estado limpo no início; AllaArena inicialmente limpo no HEAD `3358af196d147cfb7cc4b7babb7476036da47eb4`. Autorização de reaproveitamento previamente registrada permanece válida; propostas desta sessão não foram aprovadas.

Arquivos criados: `docs/analise-base-existente.md`, `docs/estrategia-testes.md`, `docs/fluxos-operacionais.md`. Atualizados: `docs/arquitetura.md`, `docs/modelo-dados.md`, `docs/decisoes-tecnicas.md`, `docs/progresso.md`. SPEC e plano preservados. Foi identificado conflito potencial entre SPEC §7 e RF25 quanto à oficialidade do canal Evolution; não se alterou a SPEC. Foram propostas arquitetura modular, entidades, diagrama, dicionário preliminar, invariantes, exemplos financeiros e cenários de teste. Recomendações e regras pendentes estão identificadas como tais.

Verificações: comandos de leitura `cat`, `sed`, `rg`, `git status --short`, `git rev-parse HEAD`; busca de nomes de testes e de possíveis literais sensíveis sem reproduzir valores. Uma listagem `rg --files` produziu saída mas o processo de sandbox retornou erro ao remover alvo sintético `.aws`; listagem posterior e Git da referência funcionaram. Busca de segredos é limitada e não comprova ausência. Inventário de migrations não é revisão integral; auditoria de todos os controllers, telas, dependências, schema detalhado, ameaças e modelo físico permanece pendente. Não foram executados testes unitários, integração, regressão, scripts da aplicação, servidores, migrations ou conexões externas, por restrição da etapa; nenhuma aprovação de teste é alegada.

Pendências: completar revisão detalhada da referência, migrations e credenciais sem expor valores; revisar cobertura integral de SPEC, consistência, dicionário físico/constraints e fluxos de exceção; definir decisões em `decisoes-tecnicas.md`, revisar arquitetura e modelo com Laura e Alan; criar ambiente independente e baseline somente quando autorizado; cumprir banco novo e testes do módulo 00. As propostas produzidas são preliminares, não modelagem definitiva nem evidência suficiente para marcar itens de auditoria completos. Próximo passo: revisão técnica das pendências e decisão dos responsáveis; nenhuma implementação ou avanço ao módulo 01 sem aprovação explícita.

## 10. Sessão 003 — 15/12/2026: revisão 00.2

Módulo 00 — EM ANDAMENTO. Arquitetura e modelagem não aprovadas. Objetivo: aprofundar auditoria e rastreabilidade sem implementação. Consultados AGENTS.md, SPEC, plano e documentos técnicos anteriores; referência no commit `a4864ae52a676278650adaf6362f1e60655435bc`, Git limpo no início. Foram consultados schema integral, migrations em conjunto e por padrões, manifests/metadados de locks, rotas/middlewares, componentes frontend e pesquisas em todos os controllers e serviços; o inventário e o nível de inspeção estão em `analise-base-existente.md`. A primeira saída das migrations foi truncada; em seguida as 28 migrations SQL foram lidas em três lotes. Revisão integral de cada controller, serviço, lock e página continua pendente. Identificada possível divergência entre `schema.prisma` e migration de pagamento de conta a pagar, sujeita à verificação isolada; leituras de saldos anteriores a transações demandam testes de concorrência.

Criado `docs/rastreabilidade-requisitos.md`. Complementados `docs/arquitetura.md`, `docs/modelo-dados.md`, `docs/analise-base-existente.md`, `docs/fluxos-operacionais.md`, `docs/estrategia-testes.md`, `docs/decisoes-tecnicas.md` e este progresso. Mapeados RF01–26, RNF01–10, RN01–24 e UC01–15; cobertura documental parcial, sem alegação de implementação. Adicionadas alternativas de SaaS, remuneração, Day Use e associação individual condicionada à SPEC; Evolution permanece escolhida, modo pendente. Dicionário físico, diagramas e auditoria completa permanecem incompletos e exigem revisão adicional. Decisões D01–D20 aguardam aprovação quando aplicável.

Comandos de leitura e verificação: `cat`, `rg`, `wc -l`, `git status --short --untracked-files=all`, `git rev-parse HEAD`, leitura JSON via `python3`; geração da matriz documental por script temporário; verificações finais `git diff --check` e estados Git. Nenhum teste da aplicação executado, nenhum banco, servidor, instalação, migration, script de aplicação ou conexão externa realizado. Plano futuro para baseline isolada está em arquitetura; autorização para preparação e aprovação de arquitetura/modelo ainda pendentes. Próximo passo: completar auditoria estática e dicionário/diagramas, revisar rastreabilidade e decisões com Laura e Alan; só depois, com autorização apropriada, preparar ambiente independente e suíte baseline, cumprindo critérios do módulo 00 antes de iniciar 01.

## 11. Sessão 004 — 15/12/2026: auditoria 00.3

Módulo 00 — EM ANDAMENTO. Objetivo: avançar auditoria estática exclusivamente; implementação não autorizada. Lidos AGENTS.md, SPEC, plano, progresso e análise anterior; referência em `a4864ae52a676278650adaf6362f1e60655435bc`, limpa no início. `git ls-files` inventariou 160 arquivos rastreados: 146 relevantes, 14 não aplicáveis justificados; 87 relevantes com leitura integral, 29 parciais e 30 não analisados, total de 59 pendentes. Inventário individual e critérios estão em `analise-base-existente.md`; os estados não inferem teste ou segurança.

Aprofundados, entre outros, autenticação, recuperação, rotas, permissões, cliente, produto, venda, contas, agendamento, plataforma, serviços de auditoria/email e comunicação frontend. Identificados logs de tokens na tela de login, recuperação sem controle de uso único no fluxo lido, login administrativo sem ator individual, corrida potencial nos saldos e conclusão de agendamento, além de lacuna potencial no total pago da ficha em vendas integrais. Foram registrados evidências, riscos, módulos, recomendações e testes planejados. Nenhum valor de credencial foi reproduzido.

Alterados exclusivamente `docs/analise-base-existente.md` e `docs/progresso.md`; outros documentos já estavam modificados antes da sessão e foram preservados. Comandos de inspeção: `cat`, `rg`, `git ls-files`, `git status --short --untracked-files=all`, `git rev-parse HEAD`, `wc`; Python para inventariar e registrar contagens sem alterar a referência. Nenhum teste da aplicação, script de aplicação, banco, migration, instalação, servidor ou conexão externa executado. `git diff --check` e Git de ambos os projetos devem ser consultados na verificação final. Não houve validação funcional, CVE ou verificação exaustiva de segredos/histórico.

Pendências reais: 59 arquivos relevantes listados individualmente como parciais ou não analisados, incluindo controllers/serviços restantes, páginas e componentes, configurações e locks; matriz por função incompleta para estes itens. Próximo lote: ler integralmente cada item pendente, atualizar estados/contagens e completar matriz; depois revisar evidências e estado Git. Não declarar auditoria ou módulo 00 concluídos e não iniciar implementação.

## 12. Sessão 005 — 15/12/2026: continuação e encerramento estático 00.3

Módulo 00 — EM ANDAMENTO. Objetivo: concluir a inspeção estática da referência sem implementação. Partiu-se de 87 arquivos integrais, 29 parciais e 30 não analisados, de 146 relevantes. Leitura em 17 lotes de até 12 arquivos: 59 pendentes foram analisados integralmente ou, para os dois locks, por análise estruturada de todas as entradas. Inventário final: 160 rastreados, 146 relevantes analisados, zero parciais, zero não analisados e 14 não aplicáveis justificados. Arquivos, funções, evidências, classificação, riscos e testes planejados estão nos lotes de `analise-base-existente.md`; preservado histórico anterior.

Achados adicionais: autorização de alerta agrega dados de domínios além da permissão isolada; resposta de inativação de usuário com histórico retorna objeto com hash; PATCH de reativação ignora limite; funcionário com `usuarios.editar` pode alterar o próprio papel para admin no fluxo lido; estoque zero numérico pode ser enviado como null ao editar produto. São achados de análise estática, sujeitos a teste em ambiente isolado antes de reutilização. Cadastro e login também têm risco de logs sensíveis documentado. A busca heurística local em arquivos textuais rastreados não identifica todos os segredos e não comprova sua ausência.

Alterados nesta sessão somente `docs/analise-base-existente.md` e `docs/progresso.md`; demais alterações de documentos já existiam. Operações: `cat`, `sed`, `rg`, `wc`, leitura estruturada JSON e busca heurística Python, `git ls-files`, `git status --short --untracked-files=all`, `git rev-parse HEAD`, `git diff --check`. Nenhum teste da aplicação foi executado; não foram executados scripts da aplicação, instalações, servidores, migrations, banco ou conexões. O inventário e a matriz encerram apenas a auditoria estática dos arquivos rastreados, não o histórico Git, arquivos ignorados, dependências externas ou validação funcional. A referência foi verificada limpa no commit `a4864ae52a676278650adaf6362f1e60655435bc`; `git diff --check` sem erro.

Pendências: testar achados e isolamento em ambiente independente quando autorizado; completar revisão e aprovação de arquitetura/modelagem por Laura e Alan; preparar banco novo e suíte baseline em sessão futura autorizada. Não iniciar implementação nem avançar de módulo. Reaproveitamento comercial previamente autorizado não equivale a aprovação técnica.

## 13. Sessão 006 — 15/12/2026: transição de estratégia

Módulo 00 — EM ANDAMENTO. Objetivo: consolidar proposta de arquitetura/modelo central e planejar modelagem progressiva, sem implementar. Consultados `AGENTS.md`, `docs/spec.md`, `docs/plano-implementacao.md`, `docs/progresso.md`, `docs/arquitetura.md`, `docs/modelo-dados.md` e `docs/decisoes-tecnicas.md`; mantida a auditoria estática concluída no escopo da sessão anterior. Não foi repetida auditoria geral da referência.

Arquivos atualizados: `docs/arquitetura.md`, `docs/modelo-dados.md`, `docs/decisoes-tecnicas.md` e `docs/progresso.md`. Proposta: produto independente, referência consultada seletivamente, núcleo multiempresa e financeiro revisado antes de implementar e detalhamento de cada domínio antes de seu módulo. Separadas decisões indispensáveis agora das decisões por módulo; plano de preparação independente documentado. A interpretação de que a modelagem progressiva cabe nos documentos vigentes aguarda confirmação; SPEC e plano não foram alterados. Reaproveitamento comercial já autorizado, mas arquitetura, modelo e implementação permanecem sem aprovação explícita de Laura e Alan.

Verificações de leitura: `cat`, `rg`, `git status --short --untracked-files=all` e `git rev-parse HEAD`; revisão de dependências e critérios do plano. Nenhum teste da aplicação, instalação, banco, migration, servidor, script de aplicação ou conexão externa executado nesta sessão. Testes unitários, integração e regressão permanecem obrigatórios conforme plano; não foram declarados aprovados. A preparação e qualquer execução dependem de autorização específica compatível com as restrições vigentes.

Pendências: revisão e aprovação do núcleo e abordagem pelos dois responsáveis; autorização para preparação; ambiente e banco novos independentes; baseline executável e testes aplicáveis documentados; atender critérios do módulo 00 antes de iniciar 01. Próximo passo: receber revisão de Laura e Alan sobre as perguntas registradas em `decisoes-tecnicas.md`, mantendo o módulo 00 em andamento.

### Sessão 007 — 15/12/2026: fundação técnica

Módulo 00 permanece EM ANDAMENTO; módulo 01 não iniciado. Laura e Alan aprovaram a arquitetura, stack, modelo central, modelagem progressiva e reaproveitamento seletivo e autorizaram preparação local. `AGENTS.md` atualizado pontualmente. Preservados SPEC, plano e histórico.

Criados `.env.example`, `package.json`/lock, `prisma.config.js`, `prisma/schema.prisma`, `src/config/env.js`, `src/http/app.js`, `src/server.js`, testes em `tests/`, e frontend React/Vite com manifesto/lock, exemplo de ambiente e página temporária. Atualizados `README.md`, `AGENTS.md`, `docs/arquitetura.md`, `docs/decisoes-tecnicas.md`, `docs/estrategia-testes.md` e este progresso. `.gitignore` mantém as regras anteriores. Dependências locais instaladas; nenhuma migration, tabela comercial ou código da referência copiado.

Executados: `node --version` (22.22.1), `npm --version` (10.9.4), `psql --version` (cliente 15.5), `pg_lsclusters` (cluster 15 main aparece parado no ambiente inspecionado), `pg_isready` sem resposta no socket padrão. Depois, já com acesso ao loopback externo ao sandbox, o teste com credenciais fictícias recebeu erro de autenticação PostgreSQL em TCP; servidor e versão não foram identificados nem os bancos inventariados. Não foram criados bancos nem credenciais. README fornece consulta e procedimento para Laura, condicionado a conferir previamente os nomes e o servidor local.

`npm test`: 8 testes aprovados; HTTP usa banco simulado, não demonstra conectividade real. `npm run test:db`: falhou por autenticação ao tentar o banco local de testes com credenciais fictícias, portanto integração não aprovada. `npm run prisma:generate` e `npm run prisma:validate` passaram; `npm run build --prefix frontend` passou. Servidores locais iniciados temporariamente: frontend respondeu HTTP 200; `/health` HTTP 200 com CORS configurado; `/health/database` HTTP 503 sem detalhes devido à conexão indisponível; processos interrompidos. Não houve teste de navegador da interação completa. `git check-ignore .env frontend/.env` confirmou exclusão dos ambientes reais.

Instalação inicial do Prisma 6 trouxe 4 avisos altos; Prisma 7 com correção transitiva `effect` 3.22.6 reportou zero vulnerabilidades na instalação. Frontend reportou zero na instalação. Auditoria npm é pontual e não atesta segurança. `npm test` exigiu acesso loopback fora do sandbox; execução dentro do sandbox falhou por restrição de socket, repetição autorizada passou. Testes do banco, privilégio mínimo real, isolamento efetivo, comunicação no navegador e demais critérios de ambiente novo ainda devem ser comprovados. Próximo passo: Laura prepara/verifica bancos e usuários conforme README; configurar ambientes localmente, testar conexão, isolamento e interface, então solicitar homologação. Não iniciar módulo 01.

Verificação final: `npm audit --omit=dev` no backend retornou zero avisos; `git diff --check` passou. `git status --short --untracked-files=all` mostra os arquivos da fundação e alterações documentais, incluindo alterações pré-existentes em `docs/modelo-dados.md`, `docs/analise-base-existente.md`, `docs/fluxos-operacionais.md` e `docs/rastreabilidade-requisitos.md`, preservadas nesta sessão. A referência permaneceu limpa no commit `a4864ae52a676278650adaf6362f1e60655435bc`. Sem commit, push ou deploy.

### Sessão 008 — 15/12/2026: encerramento técnico do módulo 00

**Resultado:** CONCLUÍDO e homologado tecnicamente no escopo do módulo 00, com base nas validações informadas pelos responsáveis e nas verificações desta sessão. Este registro não autoriza o módulo 01 nem equivale a aprovação de deploy. Aguardar aprovação do relatório e autorização específica para qualquer próximo módulo.

Confronto com o plano: auditoria/inventário, autorização comercial, arquitetura e modelo central revisados estão documentados nas sessões 005–007 e nos respectivos documentos; a referência permaneceu limpa no commit `a4864ae52a676278650adaf6362f1e60655435bc` nesta sessão. Os responsáveis informaram bancos novos `alla_arena` e `alla_arena_test`, usuários independentes e acesso cruzado negado em ambos os sentidos; informaram também execução da API e da interface no navegador, HTTP 200 em `/health` e `/health/database`, `npm run prisma:generate`, `npm run prisma:validate`, `npm test` com 8 aprovações, `npm run test:db` com 1 aprovação e build do frontend. O primeiro teste de integração falhou por ausência de `CORS_ORIGIN` e passou após configuração completa, segundo os responsáveis. Estes resultados externos foram registrados como informados, não repetidos ou inspecionados diretamente nesta sessão.

Verificações desta sessão: `npm test` repetido com 8 aprovações; `npm run build --prefix frontend` concluído; `git check-ignore -v` confirmou regras para ambientes, credenciais com nomes/extensões previstos, `node_modules`, `dist`, cobertura e logs, inclusive sob frontend; exemplos `.env.example` permanecem incluíveis. A busca heurística por padrões selecionados de chaves em arquivos rastreados e não rastreados não retornou correspondências; isso não comprova ausência de segredos. `git status`, `git diff --stat` e `git diff --check` foram inspecionados; `.env` real e diretórios gerados não estão incluídos no estado Git. O comando de integração com entrada oculta e `CORS_ORIGIN`, execução dos servidores e instruções de novo ambiente constam do `README.md`, sem credenciais reais.

Alterados nesta sessão: `docs/progresso.md` e `docs/estrategia-testes.md`. Os demais arquivos modificados e não rastreados já integravam o trabalho anterior ou foram fornecidos pelos responsáveis e foram preservados. Nenhum acesso a banco, migration, atualização de dependência, commit, push ou deploy nesta sessão. Pendências futuras: detalhar e aprovar cada domínio progressivamente; decisões em `decisoes-tecnicas.md`; restauração de backup antes da publicação, critério do módulo 09. Sem outras pendências identificadas nos critérios do módulo 00.

### Sessão 009 — 15/12/2026: versionamento do módulo 00

Laura aprovou o relatório de encerramento e autorizou o commit `feat: concluir fundação técnica do módulo 00` e o push para `origin/main`. Confirmados repositório AllaArena e branch `main`; referência limpa no commit `a4864ae`. Revisados o estado Git, os exemplos de ambiente, as regras de exclusão e os arquivos candidatos; busca heurística por padrões selecionados de credenciais não encontrou correspondências, sem garantir ausência de todos os segredos. Nenhum teste de aplicação foi repetido nesta sessão; os resultados anteriores permanecem na sessão 008. Alterado apenas este registro de progresso para documentar o versionamento. Módulo 01 continua não iniciado; nenhuma alteração na referência nem deploy. Próximo passo: aguardar autorização dos responsáveis.

### Sessão 010 — 15/12/2026: planejamento do módulo 01

Módulo 01 em planejamento. Laura autorizou iniciar o planejamento, com proibição explícita de código, migrations, commit, push e deploy até nova autorização. Consultados AGENTS, SPEC, plano, arquitetura, modelo, permissões, casos de uso, decisões, progresso, auditoria já concluída e fundação versionada; verificados pontualmente nomes dos candidatos na referência, sem repetir auditoria nem alterar a referência.

Criado `docs/plano-modulo-01.md` com escopo RF01/RF02/RF18, proposta de modelos, contratos, interfaces, segurança, ordem e critérios; atualizados `docs/decisoes-tecnicas.md` e este progresso. Decisões D10, D17, D18 e política de identidade/permissões dependem dos responsáveis para os fluxos afetados; D14 antes de dados reais/publicação. Requisitos financeiros e vínculos de ensino dependem de módulos posteriores e não foram declarados implementados.

Comandos de leitura e verificação: `cat`, `sed`, `rg`, `git status`, `git rev-parse` e consulta a recomendações OWASP. Nenhum teste executado nesta sessão, pois houve somente documentação; validações anteriores permanecem registradas. Nenhuma instalação, conexão de banco, migration, aplicação, commit ou deploy. Próximo passo: revisar o plano e obter decisões e autorização para implementação; não iniciar código antecipadamente.

### Sessão 011 — 15/12/2026: implementação inicial do módulo 01

Laura aprovou o plano, as decisões de clientes, SaaS, autenticação e permissões e autorizou a implementação. Registradas na SPEC §18 e em `decisoes-tecnicas.md`, com histórico preservado. Estado do módulo 01: EM DESENVOLVIMENTO; não está pronto para homologação.

Implementados schema Prisma inicial e migration `202612150001_module01` gerada de uma baseline vazia e revisada estaticamente: cria tabelas, enums, índices, FKs compostas e checks, sem `DROP`, `TRUNCATE`, exclusão ou migração de dados. `prisma validate` e `prisma generate` passaram. A migration não foi executada pelo agente; sua aplicação no banco exclusivo de testes e verificação foram solicitadas a Laura, sem compartilhamento de senha. Não executar em outros bancos sem conferir o destino e a baseline.

Adicionadas dependências novas `argon2` e `nodemailer`; verificação do lock comparado ao HEAD detectou zero alterações de versão em dependências preexistentes. Criados validadores de CPF/telefone, avaliação de permissões, funções internas de sessão e redefinição, serviço inicial de cliente, criação transacional de arena e função inicial de alteração de acesso. Estes componentes ainda não estão integrados a rotas e não constituem funcionalidades prontas; são necessárias revisão de segurança e verificação em PostgreSQL. Testes de banco `test:module01:db` foram preparados com proteção do destino e rollback de dados sintéticos, mas não foram executados nesta sessão.

Comandos e resultados: `npm run prisma:validate` e `npm run prisma:generate` passaram; `npm test` passou com 17 testes (8 baseline e 9 novos, com serviços simulados); `npm run build --prefix frontend` passou, ainda para a interface anterior do módulo 00; `git diff --check` passou. Estes testes não comprovam integração real, isolamento, migração, concorrência ou interface do módulo 01. Nenhum banco de desenvolvimento foi usado em testes; nenhum commit, push ou deploy.

Pendências: executar e verificar a migration e os testes reais somente em `alla_arena_test`; completar e testar API com autenticação por cookies, CSRF e rate limiting, recuperação por e-mail local, bootstrap de superadmin, gestão SaaS completa, usuários/overrides, clientes e auditoria, interfaces responsivas, cenários de segurança, isolamento e regressão. Nenhuma tela nova do módulo 01 foi concluída; nenhum componente interno deve ser tratado como API pronta. Continuar após retorno dos comandos locais de banco, sem iniciar módulos posteriores.

### Sessão 012 — 15/12/2026: conferência da fundação existente

Confrontada a solicitação de fundação com o histórico: módulo 00 já foi concluído e versionado, e há alterações posteriores não concluídas do módulo 01. Preservado o trabalho existente; nenhum código ou banco foi alterado nesta sessão. Alterado somente este registro.

Executados `npm test` (17 testes aprovados, incluindo testes de serviços simulados), `npm run build --prefix frontend` (aprovado), `npm run prisma:validate` (aprovado), `git diff --check` (sem erros), `git check-ignore .env frontend/.env` (ambos ignorados), versões de Node, npm e cliente PostgreSQL e consulta ao estado Git dos dois repositórios. Referência limpa no commit `a4864ae52a676278650adaf6362f1e60655435bc`. Os testes de integração com PostgreSQL e a comunicação no navegador não foram repetidos; os resultados informados anteriormente permanecem atribuídos aos responsáveis na sessão 008. Nenhum servidor, migration, instalação, commit, push ou deploy executado nesta sessão.

Pendências: permanecem as da sessão 011 para o módulo 01; suas alterações não comprometidas não constituem funcionalidade homologada. Próximo passo: aguardar orientação dos responsáveis, preservando as restrições aplicáveis.

### Sessão 013 — 15/12/2026: retomada do módulo 01

Confirmados o diretório AllaArena, remoto `ALLASOFTWARE/AllaArena` e HEAD `106d371`; alterações preexistentes preservadas. Consultados AGENTS, SPEC, plano geral, plano do módulo 01, decisões, progresso, schema, migration, testes e serviços existentes. Confirmados `prisma/migrations/202612150001_module01/migration.sql` e `npm run test:module01:db`. A aplicação da migration e os testes PostgreSQL do módulo 01 continuam sem comprovação nesta sessão; não inferir o estado atual do banco a partir do arquivo.

Alterado somente este registro. Comandos de inspeção: `pwd`, `git remote -v`, `git status`, `git log`, `git diff --stat`, `git diff --check`, `cat` e `rg`. Nenhum teste, acesso ao banco, migration, instalação, commit, push ou deploy nesta sessão. Próximo passo: conferir manualmente destino e baseline de `alla_arena_test`, aplicar a migration revisada somente se cabível, executar os testes reais e retomar integração de autenticação, autorização e demais fluxos do módulo 01.

### Sessão 014 — 15/12/2026: validação informada e continuidade do módulo 01

Laura confirmou manualmente: repositório `ALLASOFTWARE/AllaArena`; servidor de testes `127.0.0.1:5432`, banco `alla_arena_test`, usuário `arena_test` e baseline inicialmente vazia. Informou `prisma:validate` e `prisma:generate` aprovados; migration `202612150001_module01` aplicada exclusivamente no banco de testes e `prisma migrate status` atualizado; `npm run test:db` com 1 aprovação e `npm run test:module01:db` com 2 aprovações, exercitando unicidade de CPF por arena e bloqueio de vínculo de perfil entre arenas. Variáveis e credenciais temporárias foram removidas após os testes. Essas evidências foram fornecidas por Laura; não foram observadas diretamente pelo agente nesta sessão.

Implementação parcial: adicionados `src/http/auth.js` e `tests/auth-http.test.js`; alterados `src/http/app.js` e `src/modules/identity/sessions.js`. Incluídos login de arena, consulta da sessão e logout com cookie HttpOnly/SameSite, origem restrita, CSRF no logout, limitação local de tentativas e resposta sanitizada. A verificação de senha fictícia reduz a diferença de tempo para arena ou usuário inexistente. A migration aplicada não foi modificada. Nenhum outro serviço foi integrado a rotas nesta sessão.

Executados `npm test` (19 aprovações, com banco simulado nos testes HTTP), `npm run build --prefix frontend` (aprovado), `npm run prisma:validate` (aprovado) e `git diff --check` (sem erro). Nenhum acesso a banco, migration, instalação, commit, push ou deploy. A limitação de tentativas é local ao processo e perde estado ao reiniciar; não é adequada para múltiplas instâncias. O token CSRF é entregue no login e ainda não há fluxo para recuperá-lo após recarregar a página. A configuração atual é local e não constitui configuração de produção. Login HTTP, concorrência e segurança ainda precisam de testes com PostgreSQL isolado e navegador.

Módulo 01 permanece EM DESENVOLVIMENTO, sem homologação. Pendentes integração de recuperação e sessões de plataforma, bootstrap de superadmin, APIs de plataforma/assinaturas, usuários, perfis, clientes e auditoria, interface responsiva e testes de integração, concorrência, isolamento e regressão completos. Próximo passo: completar os fluxos e validar a integração exclusivamente em `alla_arena_test`, sem solicitar credenciais no chat.

### Sessão 015 — 15/12/2026: continuidade de autenticação e integração

Laura autorizou a continuidade do módulo 01. Implementados: recuperação de CSRF após recarga para sessões de arena e plataforma; sessões HTTP separadas de plataforma; endpoints iniciais de login/logout, listagem/criação de arenas e consulta/criação de clientes com contexto empresarial, permissão e CSRF; solicitação e consumo de recuperação de senha de arena, com adaptador SMTP restrito a `127.0.0.1:1025`; script interativo de bootstrap do primeiro superadmin com trava transacional e auditoria; interface inicial de login, recuperação, logout e verificação da API. Recursos ainda não constituem módulo concluído. A senha e os tokens não são incluídos intencionalmente em logs ou respostas indevidas.

Preparada a migration incremental `202612150002_auth_throttle`, sem modificar a migration inicial aplicada, para compartilhar contadores de tentativas no PostgreSQL usando UPSERTs atômicos. O login passa a depender da nova tabela e falha se a migration estiver ausente. A migration não foi aplicada nesta sessão; validação manual solicitada a Laura no banco exclusivo de testes, com instruções no README. O novo teste de integração verifica limite e rollback em uma transação, mas não comprova concorrência entre instâncias. Contadores expirados ainda não são removidos: risco de crescimento que precisa ser tratado antes de uso operacional. Hashes de identificadores são pseudônimos, não anonimização.

Arquivos desta etapa: `README.md`, `package.json`, `prisma/schema.prisma`, migration incremental, `src/http/{app,auth,clients,platform}.js`, `src/server.js`, `src/modules/identity/{sessions,password-reset,local-mail,throttle}.js`, `src/modules/platform/{bootstrap,sessions}.js`, `scripts/bootstrap-superadmin.js`, `frontend/src/{main.jsx,style.css}`, testes HTTP/serviços/bootstrap/integração e este registro. Alterações anteriores preservadas. Executados `npm test` (25 aprovações, bancos e correio simulados nos novos testes), `npm run prisma:validate`, `npm run prisma:generate`, `npm run build --prefix frontend` e `git diff --check`, todos com sucesso. Não foram executados testes reais de banco, SMTP ou navegador nesta sessão; sem acesso a banco, migration aplicada, commit, push ou deploy.

Pendentes: confirmar aplicação e teste reais da migration incremental; testar concorrência com múltiplas conexões, bootstrap em PostgreSQL isolado, entrega SMTP local e navegador; implementar gestão de planos e assinaturas, edição de arenas, usuários/perfis/permissões, edição e situação de clientes, consulta de auditoria e interfaces correspondentes; completar recuperação de plataforma, tratamento do ciclo de vida de tentativas e proteção contra enumeração por tempo, auditoria e demais cenários da SPEC. Não considerar o módulo pronto para homologação.

Complemento da sessão: adicionados `src/modules/platform/plans.js`, `tests/platform-plans.test.js` e rotas de listagem/criação de plano com primeira versão e auditoria transacional. O valor é validado como string decimal. A gestão de versões e assinaturas continua pendente. Reexecutado `npm test` com 27 aprovações e `git diff --check` sem erros; não houve teste em banco real. Aguarda-se a validação manual da migration incremental e do teste real antes de considerar comprovado o limitador compartilhado.

### Sessão 016 — 15/12/2026: validação informada e continuidade

Laura confirmou que a migration incremental `202612150002_auth_throttle` e os testes de integração foram validados com sucesso no banco exclusivo `alla_arena_test`. Esta é uma confirmação informada, não uma execução observada pelo agente; não foram fornecidos quantitativos ou resultados adicionais. As duas migrations aplicadas devem permanecer intactas.

Laura decidiu que o limite de usuários do SaaS conta somente usuários ativos, incluindo o proprietário inicial; cadastro de outros usuários e reativação exigem assinatura vigente e respeitam o limite. Decisões registradas na SPEC e em `decisoes-tecnicas.md`. Cadastro e reativação foram implementados sob trava transacional da arena; os testes atuais usam simulação e não comprovam concorrência PostgreSQL.

Implementação nesta sessão: edição/situação de clientes com escopo da arena, trava e auditoria; listagem de usuários, perfis e auditoria, cadastro de usuário, alteração de acesso e overrides individuais; listagem/criação de assinaturas, mudança de estado e substituição histórica; criação de versão de plano e edição de arena; telas iniciais responsivas de plataforma, clientes, usuários, permissões e auditoria; alteração de senha com revogação de sessões; recuperação de senha com resposta anterior à consulta e ao envio; limpeza periódica em lotes de contadores expirados. Criado teste de integração de concorrência com 11 clientes PostgreSQL independentes: ele deixa dois contadores sintéticos temporários sujeitos à limpeza após expirarem. Não foi executado pelo agente por ausência de URL de teste no ambiente; solicitada execução local sem compartilhamento de credenciais. A ausência de espera pela entrega SMTP reduz o canal de tempo, mas não comprova ausência de enumeração; envio assíncrono sem fila durável pode perder pedidos durante encerramento.

Arquivos alterados incluem SPEC, decisões, README e este progresso; `package.json`, `src/http/{auth,clients,platform,arena-admin}.js`, `src/http/app.js`, `src/server.js`, serviços de identidade, clientes e plataforma, `frontend/src/{main,ArenaPanel,PlatformPanel}.jsx`, `frontend/src/style.css` e testes em `tests/`. Nenhuma migration foi modificada. Executados `npm test` (35 aprovações com simulações), `npm run build --prefix frontend` e `npm run prisma:validate` com sucesso; verificações reais de PostgreSQL, SMTP e navegador não foram realizadas pelo agente. A execução de `git diff --check` identificou finais de linha adicionados em `docs/spec.md`, ajustados posteriormente e sujeitos a nova verificação. Nenhum commit, push, deploy ou alteração na referência.

Pendências: resultados reais dos novos testes de integração e concorrência; revisão de segurança/concorrência de todos os serviços e validação multiempresa no PostgreSQL; finalizar recuperação de plataforma, gestão completa de perfis/permissões, telas e testes de interface; testar bootstrap e SMTP local; avaliar capacidade de limpeza e durabilidade da entrega de recuperação. O módulo continua EM DESENVOLVIMENTO e não está pronto para homologação.

Complemento: PostgreSQL 15 temporário criado em diretório isolado `/tmp`, com dados e credenciais fictícios, escutando somente em `127.0.0.1:55439`; as duas migrations foram aplicadas nesse ambiente novo. `npm run test:db` passou com 1 teste, `npm run test:module01:db` passou com 5 testes, incluindo cenário integrado de duas arenas, e `npm run test:module01:concurrency` passou com 1 teste em 11 conexões independentes. O servidor temporário foi encerrado; o banco de testes habitual de Laura não foi acessado pelo agente. Houve aviso de depreciação de consultas simultâneas na mesma transação, posteriormente ajustado para consultas sequenciais; o teste real deverá ser repetido após essa alteração. A primeira tentativa de iniciar o PostgreSQL dentro do sandbox foi bloqueada pela criação de socket; repetição com autorização de execução externa passou.

Também adicionadas recuperação de plataforma e edição de permissões de perfil, além de interfaces iniciais de plataforma, perfis e contas. Após essas mudanças, `npm test` passou com 37 testes simulados; build anterior passou, e novas alterações de interface exigem repetição. Atestar apenas os cenários executados, não o módulo completo.

### Continuação — 16/12/2026

Incluídos edição de usuários, busca/paginação de clientes, usuários, arenas, planos e auditoria; consulta da arena; auditoria de plataforma separada; nova versão e inativação de plano; alteração de senha da plataforma; exibição e edição de permissões e perfil; formulários para dados completos de cliente. Preparada `202612150003_role_stock`, aditiva e sem alterar as duas migrations aplicadas, para perfil de estoque previsto na SPEC. A terceira migration foi aplicada e testada somente em clusters temporários do agente; sua aplicação no banco de testes habitual dos responsáveis ainda depende de execução local com destino confirmado.

Validação real em PostgreSQL 15 temporário e exclusivo, dados sintéticos e processos encerrados: as três migrations passaram; `npm run test:db` passou com 1 teste, `npm run test:module01:db` com 5, `npm run test:module01:http` com 1 e `npm run test:module01:concurrency` com 1. Foram exercitados CPF e FKs empresariais, limpeza e limite de tentativas, serviços integrados, sessão, auditoria, recusa HTTP de acesso cruzado e recusa de acesso administrativo do garçom. Um teste próprio com dois clientes PostgreSQL independentes verificou que criação concorrente respeita o limite, CPF repetido gera uma única criação, token de recuperação é consumido uma única vez e permanece um proprietário ativo; falha de auditoria reverteu criação de cliente. O teste com 11 conexões confirmou dez tentativas aceitas e a décima primeira negada.

`npm run test:module01:browser` passou em cluster temporário dedicado, Chrome headless e SMTP de captura local: bootstrap interativo criou o primeiro superadmin com senha sintética oculta e recusou repetição; em largura móvel foram exercitados login, recarga/CSRF, edição de perfil, permissão individual, cadastro de cliente, logout, e-mail local, redefinição de senha e cadastro de plano. O primeiro teste real encontrou falha na desserialização de `pg_advisory_xact_lock` no bootstrap, corrigida trocando a consulta para execução sem desserialização; testes posteriores passaram. As primeiras tentativas do teste de recuperação também identificaram uma corrida no próprio teste e a necessidade de decodificar a mensagem SMTP capturada; ajustadas e repetidas com sucesso. Não foram usados dados ou credenciais reais.

Persistiu aviso de depreciação `pg` nas suítes que compartilham uma transação; rastreamento aponta para `@prisma/adapter-pg`. As suítes passaram, mas a compatibilidade com uma futura versão principal do driver precisa de revisão. O teste de navegador não cobre todos os formulários, dispositivos ou acessibilidade; entrega assíncrona de recuperação não é durável e limpeza de contadores não foi avaliada sob carga. Estas limitações não são homologação de produção.


### Continuação — 16 e 17/12/2026: reorganização estrutural

Laura optou por continuar a implementação manualmente,
com orientação pelo ChatGPT e execução local no VS Code.

Foi adotada a organização em camadas do Alla Gestão,
preservando a independência do Alla Arena e as regras
de negócio anteriormente aprovadas.

#### Frontend

- Separação das páginas operacionais e de plataforma.
- Layouts compartilhados e sidebar responsiva.
- Navegação por React Router.
- Proteção de rotas por autenticação e permissões.
- Componentes reutilizáveis para formulários e paginação.
- Separação dos serviços de comunicação com a API.
- Identidade visual própria do Alla Arena.

#### Backend

- Separação em controllers, middlewares, routes,
  services, utils e validators.
- Centralização da composição HTTP em src/app.js.
- Reorganização dos serviços de identidade, clientes,
  usuários, permissões, auditoria e plataforma SaaS.
- Remoção dos arquivos temporários de compatibilidade.
- Atualização dos imports dos testes.
- Autorização explícita por rota administrativa.

#### Banco de dados

Laura informou a aplicação das três migrations
nos bancos independentes de desenvolvimento e testes:

- 202612150001_module01
- 202612150002_auth_throttle
- 202612150003_role_stock

Nenhuma migration adicional foi necessária durante
a reorganização estrutural.

#### Validações executadas localmente

- npm test: 43 testes aprovados, zero falhas.
- Teste administrativo: 2 testes aprovados.
- Teste de regressão de variações de URL: aprovado.
- npm run prisma:validate: aprovado.
- npm run prisma:generate: aprovado, versão 7.10.1.
- Build do frontend: aprovado.
- git diff --check: sem erros.

Resultados informados por Laura mediante saídas
dos comandos executados no ambiente local.

#### Pendências

- Reexecutar testes reais de integração PostgreSQL.
- Reexecutar testes HTTP e de concorrência.
- Reexecutar teste automatizado de navegador.
- Concluir validação funcional dos dois painéis.
- Conferir aplicação das regras da SPEC.
- Revisar arquivos candidatos ao versionamento.
- Obter aprovação para homologação, commit e push.

Módulo 01 permanece em validação final.

Nenhum commit, push ou deploy realizado nesta etapa.


### Continuação — 17/12/2026: validação final do módulo 01

O projeto atualizado foi revisado a partir de um ZIP enviado
por Laura.

Atividades realizadas:

- Atualização do teste de navegador para as novas rotas.
- Validação do menu móvel e persistência das sessões.
- Centralização da política de vigência de assinaturas.
- Reforço da hierarquia de permissões.
- Adição de cenários de regressão das políticas aprovadas.

Resultados confirmados por Laura:

- Suíte unitária e HTTP anterior aos ajustes finais:
  43 testes aprovados.
- Integração PostgreSQL, HTTP e concorrência anteriores:
  8 testes aprovados.
- Teste de navegador em cluster descartável: aprovado.
- Bootstrap interativo e recuperação por SMTP local: aprovados.
- Regressão após os ajustes finais: 14 testes aprovados.
- Dois novos testes das políticas de assinatura e hierarquia:
  aprovados, incluindo integração real com PostgreSQL.
- Validação de sintaxe dos serviços: aprovada.
- git diff --check: aprovado.

Os 14 testes de regressão incluem cenários da suíte anterior.
Os resultados não devem ser somados como testes distintos.

Limitações:

- Aviso de depreciação do driver pg permanece registrado.
- SMTP local e configuração de ambiente ainda não constituem
  infraestrutura de produção.
- O bloqueio de operações comerciais deverá ser integrado
  aos módulos seguintes.
- Nenhuma migration adicional, alteração na referência ou
  deploy foi realizada.

Estado: validado tecnicamente no escopo local, aguardando
aprovação final e versionamento.

Próximo módulo: 02 — Núcleo financeiro e caixas.
A implementação do módulo 02 ainda não foi iniciada.


### Encerramento do módulo 01 — 17/12/2026

Módulo concluído e homologado no escopo técnico local.

Regressão final: 43 testes aprovados, nenhuma falha.

Testes de integração PostgreSQL, isolamento entre arenas,
concorrência, autenticação, permissões, navegação móvel,
recuperação de senha e políticas de assinatura aprovados
nas sessões registradas.

Nenhuma migration adicional foi necessária.

Credenciais locais ignoradas pelo Git.
Referência do Alla Gestão preservada.

Próxima etapa: planejamento do módulo 02.
Nenhum deploy autorizado.

### Módulo 02.1 — Controle de caixas

Estado: implementado e validado funcionalmente.

- Cadastro e gestão de caixas.
- Abertura por funcionário.
- Suprimento e sangria.
- Apuração por forma de pagamento.
- Fechamento com conferência e justificativa.
- Auditoria, isolamento e idempotência.
- Migration aplicada nos bancos de desenvolvimento e testes.
- Teste integrado HTTP/PostgreSQL aprovado.
- Fluxo de abertura, movimentações e fechamento validado no navegador.

Pendências para homologação:
- Concorrência entre conexões independentes.
- Regressão final do módulo financeiro.
- Persistência das chaves de operação após recarga.

Próxima atividade: módulo 02.2 — Núcleo de cobranças.
### Continuação — 17/12/2026: módulo 02.3, backend preparado para validação

Implementados os arquivos `src/{validators/pagamentoValidator.js,services/pagamentoService.js,controllers/pagamentoController.js,routes/pagamentoRoutes.js}` e integrado o endpoint `/payments` em `src/app.js`. Atualizados `src/services/cobrancaService.js`, `src/validators/cobrancaValidator.js`, `src/controllers/cobrancaController.js`, permissões de proprietários em `src/services/plataformaArenaService.js` e nomes no frontend; testes em `tests/module02-payment-validation.test.js`, `tests/module02-payments.integration.js` e adaptação da regressão `tests/module02-charges.integration.js`; incluído script no `package.json` e atualizado `docs/modelo-dados.md`.

Recebimentos usam centavos inteiros, validação de pagador, sessão do operador, assinatura, saldo, alocações, idempotência e auditoria na transação financeira; o movimento registra o líquido. Cobranças derivam saldos das alocações, recusam cancelamento após recebimento e filtram situações no banco antes da paginação. A migration `202612170003_module02_payments` foi revisada estaticamente sem alteração e o schema validado; não foi aplicada em nenhum banco nesta sessão. A única URL configurada aponta a `alla_arena` com usuário `arena_dev`; não foi usada para conexão. Credenciais de `alla_arena_test` não estavam disponíveis.

Executados: `npm run prisma:validate` e `npm run prisma:generate`, aprovados; `npm test` fora do sandbox, 43 testes anteriores aprovados; `node --test tests/module02-payment-validation.test.js`, 1 aprovado; `node --check` nos arquivos conferidos e `git diff --check`, sem erros. A primeira tentativa de `npm test` dentro do sandbox teve cinco arquivos HTTP com falha por bloqueio de portas locais (EPERM), resolvido na execução fora do sandbox. Não foram executados integração PostgreSQL, triggers ou regressões reais de caixa/cobrança; o teste integrado novo foi preparado, mas não validado em banco. Nenhum commit, push, deploy ou alteração na referência.

Pendências críticas: confirmar `alla_arena_test`, usuário `arena_test` e histórico antes de aplicar somente a migration pendente; executar integração de pagamentos e regressões de caixas/cobranças, corrigir eventuais falhas e validar HTTP e concorrência. A etapa 02.3 não está concluída ou homologada. Próximo passo: obter execução local dos comandos em banco de testes e seus resultados, sem compartilhar credenciais; nenhum início das etapas 02.4 a 02.6.

### Continuação — 17/12/2026: frontend de recebimentos 02.3

Laura informou, após a sessão anterior, que a migration `202612170003_module02_payments` foi aplicada exclusivamente no PostgreSQL local `alla_arena_test`, que o Prisma Client foi gerado e as seis migrations estão atualizadas. Informou também aprovação de `npm run test:module02:payments`, `npm run test:module02:cash`, `npm run test:module02:charges` e `git diff --check`. São resultados informados por Laura, não execuções observadas nesta sessão.

Criados `frontend/src/components/financeiro/{ReceberCobranca,ResumoRecebimento,HistoricoRecebimentos}.jsx` e `frontend/src/services/pagamentoService.js`; alterados `frontend/src/pages/ContasReceber.jsx`, `frontend/src/components/financeiro/financeiro.css` e `frontend/src/components/StatusBadge.jsx`. A interface seleciona cobranças entre páginas, aceita distribuição parcial ou integral, identifica pagador e caixa do operador, calcula troco em centavos inteiros, envia o recebimento transacional, atualiza saldos e exibe recebimento confirmado. Em caso de resultado incerto, preserva dados e chave na sessão da aba para reenvio idêntico; essa recuperação não sobrevive ao encerramento da aba. Permissões e respostas do backend permanecem obrigatórias.

Limitação do contrato existente: há consulta de pagamento por ID (`GET /payments/:id`), mas não listagem de pagamentos ou alocações por cobrança; portanto a consulta do histórico completo está pendente e a interface informa isso. A localização do caixa exige `cash.read` ou `cash.read.all`, além de `payments.receive`; o backend de recebimento não oferece busca da própria sessão com apenas a última permissão. Não houve alteração no backend, schema ou migrations.

Executados nesta sessão: `npm run build --prefix frontend` aprovado (Vite informa avisos de diretivas `use client` ignoradas); `npm test` aprovado com 44 testes; `git diff --check` executado ao final. Não foram executados testes PostgreSQL ou de navegador, nem acessado banco de desenvolvimento. Pendente: validação manual por Laura após aplicação da migration no banco de desenvolvimento por ela, histórico completo mediante contrato apropriado, recuperação de operações incertas após encerramento da aba e revisão de concorrência já registrada. Etapa 02.3 não homologada; próximo passo é revisar os resultados manuais e decidir o tratamento das limitações, sem iniciar as etapas seguintes.

### Continuação — 17/12/2026: reestruturação visual de Contas a Receber

Reorganizada `frontend/src/pages/ContasReceber.jsx` com abas de cobranças e recebimentos, filtros compactos e avançados, seleção com soma de saldos e atualização antes do recebimento, e fluxos em diálogo. Criados `frontend/src/components/financeiro/{ModalFinanceiro,TabelaCobrancas,DetalhesCobranca}.jsx`; atualizado `frontend/src/components/financeiro/financeiro.css` para tabela compacta, cartões móveis, menu de ações e modais responsivos. Componentes e serviços existentes de cadastro, cancelamento, recebimento e consulta foram preservados; diálogos nativos mantêm foco e restituem o foco anterior. A operação pendente continua recuperável na sessão da aba.

Os indicadores gerais foram omitidos porque a API existente não fornece totais gerais confiáveis; não se utilizou a página atual como total. A consulta de recebimentos permanece por identificador, pois a listagem de histórico por cobrança continua indisponível. Pendentes homologação visual e funcional por Laura em desktop e celular, histórico completo e indicadores mediante contratos adequados, além das pendências financeiras registradas anteriormente.

Executados `npm run build --prefix frontend` (aprovado; avisos de diretivas `use client` ignoradas pelo Vite) e `git diff --check` ao fim da sessão. Não foram executados testes de navegador ou backend, nem acessados bancos. Nenhuma alteração em backend, schema, migrations ou dependências; nenhum commit, push ou deploy. Próximo passo: revisão visual por Laura, sem iniciar outras etapas.

### Continuação — 18/12/2026: padronização mobile-first em andamento

Laura aprovou a organização visual de Contas a Receber como referência. Registrada a diretriz mobile-first em `docs/arquitetura.md` e `docs/decisoes-tecnicas.md`. Criado `frontend/src/components/Modal.jsx`, com diálogo nativo, título, fechamento, tamanhos, foco, bloqueio da rolagem de fundo e tratamento de processamento; `components/financeiro/ModalFinanceiro.jsx` passou a reutilizá-lo, preservando a recuperação de recebimentos incertos. Atualizado `frontend/src/index.css` para tamanhos de toque, formulários, diálogos e responsividade; tabelas de sessões e extrato de caixa foram adaptadas para cartões móveis em `pages/Caixa.css` e `components/caixa/ExtratoCaixa.jsx`.

Alterados `pages/Clientes.jsx`, `Usuarios.jsx`, `Permissoes.jsx`, `Caixa.jsx`, `Arena.jsx`, `PlataformaArenas.jsx`, `PlataformaPlanos.jsx`, `PlataformaAssinaturas.jsx` e `PlataformaConfiguracoes.jsx`: diálogos para cadastro e edição de clientes e usuários, detalhes de clientes, confirmação da situação de usuário, permissões, operações de caixa, alterações de conta, cadastro de arena e plano, versão de plano e formulário de assinatura. Fluxos existentes, serviços e contratos foram preservados; ações em processamento bloqueiam o fechamento do respectivo diálogo.

Executados `npm run build --prefix frontend` (aprovado; Vite emitiu avisos de diretivas `use client` ignoradas) e `git diff --check` ao fim da sessão. Não houve acesso a bancos, execução de migrations ou suíte backend. A revisão visual nas larguras solicitadas não foi realizada nesta sessão; o build não valida interação, foco, teclado virtual ou responsividade real. Persistem adequações em telas e fluxos administrativos, incluindo apresentação das listagens e menus, edição e estado de arenas/planos, detalhes de sessões e confirmações; componentes e estilos gerais não comprovam que todas as páginas atendam ao padrão mobile-first. Pendentes revisão funcional e visual por Laura, conclusão dessas adequações e verificação em navegador. Nenhuma homologação declarada, alteração de backend/schema, instalação, commit, push ou deploy.

### Continuação — 18/12/2026: ajustes visíveis de clientes e usuários

Após Laura informar que não percebeu mudança visual, reorganizadas as páginas `frontend/src/pages/Clientes.jsx` e `Usuarios.jsx` e os estilos de `frontend/src/index.css`: ação principal junto ao título, busca compacta, listagens com cabeçalho, informações em linhas responsivas e menu de ações; preservados formulários, permissões, busca, paginação e operações. Estas alterações tornam visível a padronização sem abrir um diálogo; não constituem a conclusão de todas as páginas pedidas na sessão anterior.

Executados `npm run build --prefix frontend` (aprovado; avisos de `use client` ignorados pelo Vite) e `git diff --check` ao final. Não houve acesso a banco, testes de navegador ou homologação visual. Pendentes revisão visual e funcional por Laura e conclusão da padronização das demais páginas e fluxos anotados anteriormente. Nenhuma alteração em backend, schema ou migrations; sem commit, push ou deploy.

### Continuação — 18/12/2026: refinamento mobile das telas operacionais

Refinadas apenas as apresentações mobile em `frontend/src/pages/Clientes.jsx`, `Caixa.jsx`, `ContasReceber.jsx`, `components/financeiro/TabelaCobrancas.jsx` e respectivos estilos `index.css`, `pages/Caixa.css` e `components/financeiro/financeiro.css`: busca integrada e listagem compacta de clientes; ação de novo caixa no cabeçalho, abas e cartões compactos, atualização na busca e menu de ações secundárias; abas de recebíveis alinhadas ao estilo de caixas, filtros expansíveis, busca compacta e cobranças com saldo, situação e ação de receber priorizada. Valores original e recebido continuam acessíveis nos detalhes. O recebimento individual preserva as cobranças previamente selecionadas em outras páginas.

Executados `npm run build --prefix frontend` (aprovado; avisos do Vite sobre diretivas `use client` ignoradas) e `git diff --check` ao final. Os estilos dos modais em 320, 360 e 390 px foram revisados no código, mas não houve conferência visual em navegador ou com teclado virtual; essa validação e a homologação por Laura permanecem pendentes. Sem acesso a banco, alteração de backend, schema, migrations ou contratos, e sem commit, push ou deploy.

### 20/12/2026 — Interface de estornos (02.4.3)

- Estado: EM TESTE. Backend de estornos: 48 testes unitários e cinco integrações informados como aprovados pela Laura antes da etapa de interface.
- Preparados histórico líquido, modal integral/parcial, justificativa opcional e retomada idempotente; integração e testes de centavos/escopo verificados em cópia dos arquivos fornecidos.
- Pendente na máquina do projeto: npm test, npm run build --prefix frontend, git diff --check, integração PostgreSQL e homologação visual; testes HTTP e concorrência real continuam pendentes.
- Detalhes em docs/etapa-02-4-interface.md. Nenhuma migration executada pelo script.

### 20/12/2026 — Etapas 02.4 e 02.5.1

- Estornos de recebimentos: commit d56ed0f informado; 51 testes automatizados, cinco suítes PostgreSQL e build aprovados pela Laura. Migration aplicada no banco local de desenvolvimento; estorno parcial/integral e refinamento mobile demonstrados/confirmados pela Laura. Pendentes: verificação visual do caixa, autorização HTTP específica e concorrência real.
- Contas a pagar: EM DESENVOLVIMENTO. Aprovadas origem de pagamento caixa/externa e recorrências fixa/variável, semanal/mensal/anual, vencimento ancorado.
- Preparados fragmento, script, migration aditiva e teste PostgreSQL de integridade. Nenhuma migration foi executada na preparação. Prisma validate e teste de integração na máquina do projeto pendentes; serviços/interface ainda não implementados. Detalhes em docs/etapa-02-5-schema.md.

### 20/12/2026 — Etapa 02.5.2: cadastro de despesas

- Resultado informado pela Laura: migration 202612200002_module02_payables aplicada exclusivamente em alla_arena_test; Prisma gerado, schema válido, teste PostgreSQL estrutural e 51 testes anteriores aprovados.
- Backend preparado: categorias, cadastro, edição com versão, cancelamento, consultas e resumo. Reutiliza lock financeiro por arena, autorização, Decimal, auditoria e paginação. Permissões iniciais para novas arenas e rótulos frontend integrados.
- Nesta etapa ainda não existem rotas de pagamento nem geração de recorrência. O módulo 02 permanece EM DESENVOLVIMENTO.
- Validar npm test, build do frontend, git diff --check e tests/module02-payables-backend.integration.js no PostgreSQL isolado. Resultados da nova integração ainda pendentes.
- Próximo passo: pagamentos de despesas e respectivos estornos, com aprovação da política de correção, seguidos da interface e recorrência. Não executar migration de desenvolvimento nesta etapa.

### 20/12/2026 — Etapa 02.5.3a: estrutura de pagamentos e estornos

- Resultado informado pela Laura: seis suítes PostgreSQL passaram, incluindo cadastro de contas a pagar, schema, reversões de recebimentos, pagamentos, cobranças e caixas. Aviso de depreciação de pg continua pendente, sem falha nos testes.
- Estorno de despesas integral/parcial, motivo opcional, origem preservada, caixa atual quando aplicável e pagamento externo retroativo aprovados.
- Preparados migration 202612200003_module02_payable_reversals, fragmento Prisma, script de integração, leitura líquida de saldos e teste PostgreSQL de estrutura. Nenhuma migration executada na preparação.
- Próximo: validar schema, aplicar exclusivamente em alla_arena_test, gerar Prisma Client, executar teste estrutural e regressão. Teste real de integração ainda pendente.
- Serviços de pagamentos/estornos, concorrência entre conexões, HTTP/CSRF, histórico, interface e recorrência permanecem pendentes. Módulo 02 EM DESENVOLVIMENTO.

### 21/12/2026 — Módulo 05.1: produtos e estoque (base/API)

Evidências informadas anteriormente por Laura: 74 testes unitários aprovados; integração de recorrências e HTTP aprovadas; banco local com 11 migrations; build frontend aprovado; cadastro de recorrência fixa gerou R$ 500,00 em contas a pagar e variável aguardou valor. A confirmação variável/reexecução sem duplicidade e regressão final do módulo financeiro ainda devem ser registradas.
Pacote módulo 05.1 integra schema, migration aditiva, API e testes. Nenhuma migration, commit, push ou deploy é executado pelo instalador. Validar schema, migration no banco isolado, suíte unitária, teste real PostgreSQL e build. Interface de produtos e integração vendas/comandas serão próximas etapas. O novo teste de integração usa fixture sintética e rollback; concorrência com conexões independentes e HTTP/browser ainda pendentes.

### Etapa 05.2 — Interface de produtos e estoque

- Base 05.1: migração de estoque aplicada nos ambientes de teste e desenvolvimento; 79 testes unitários e integração de estoque aprovados conforme resultados registrados por Laura.
- Interface incremental: produtos, categorias, filtros, disponibilidade, entradas, saídas, ajustes, histórico, política de estoque e menu protegido.
- Novos testes de quantidades, preço e previsão de saldo (4) executados no pacote; build e homologação integrada ainda pendentes no projeto local.
- Não há geração de despesa na entrada manual nem baixa automática de venda nesta etapa.
- Próximo passo: validar interface e HTTP; implementar comandas e fechamento transacional com estoque, recebimento e fiado.

### 21/12/2026 — Etapa 06.1: comandas e vendas (MVP inicial)

- Produtos e estoque 05.2: Laura informou 83 testes aprovados, build aprovado e homologação de cadastro/movimentação, estoque negativo e layout responsivo.
- Preparados modelo, duas migrations aditivas, serviço/API e interface de mesas, comandas, venda direta, fechamento, rateio, fiado, caixa e estoque; auditoria e permissões integradas.
- Sete novos testes unitários de vendas e rateio passaram no ambiente de preparação, além de 18 regressões de estoque e recorrência.
- Validar Prisma, migration e integração no banco isolado, suíte completa, build e interface. Não houve execução de migration no ambiente de preparação.
- A etapa 06 permanece EM DESENVOLVIMENTO. Correção/estorno de venda fechada, reabertura autorizada, descontos, transferência de itens e testes HTTP/concorrência permanecem pendentes; priorizar correção de venda antes de operar com o cliente. Detalhes: docs/etapa-06-1-comandas-vendas.md.

### 21/12/2026 — Etapa 06.2: correção integral de vendas
- Laura relatou aprovação de 90 testes unitários, integrações de vendas, estoque, pagamentos e estornos, schema atualizado em teste e desenvolvimento, e build. Homologou seleção de mesas após ajuste 06.1.1.
- Preparada correção integral com histórico imutável, devolução de estoque, reversão de recebimentos líquidos, cancelamento de cobranças e reabertura em novo registro com itens originais. Prévia protegida por fingerprint, motivo auditável e permissões separadas.
- Interface com filtros recolhíveis, resumo de devoluções, vínculo entre registros e política de mesa livre/sem mesa.
- Validar no banco isolado, suíte completa e build antes de aplicar migrations em desenvolvimento. Testes unitários de validação/planejamento passaram no ambiente de preparação; integração e teste visual real ainda pendentes.
- Descontos, transferências de itens, testes HTTP/concorrência e melhorias adicionais seguem pendentes.

### 21/12/2026 — Etapa 06.3: descontos e transferências
- Laura confirmou homologação de 06.2 e autorização por permissão específica para descontos.
- Preparados migration aditiva, serviços/API, permissões, auditoria, interface responsiva e histórico de transferências. Corrigida navegação entre venda original e reabertura: ações de vínculo ficam no detalhe, não no modal de fechamento.
- `node --test tests/module06-sale-discount-transfer.test.js tests/module06-sales-validation.test.js tests/module06-sales-frontend.test.js tests/module06-sale-correction-validation.test.js`: 14/14 aprovados. Sintaxe JS e JSX conferida. A suíte completa no ambiente de preparação não pôde concluir: 67 testes passaram e 11 arquivos falharam por ausência de dependências externas (Express/Argon2). Não executados Prisma, PostgreSQL ou Vite neste ambiente.
- Rodar `validar-teste.sh` no banco isolado e depois homologar desconto, transferência, permissões e layout mobile. O módulo não está concluído até essa conferência. Próxima prioridade do MVP: associação e mensalidades; testes HTTP/concorrência e painel também pendentes.

### 21/12/2026 — 06.4: simplificação e identificação da comanda

- Motivos e justificativas opcionais, preservando auditoria e permissões; fechamento de caixa divergente exige confirmação explícita na interface.
- Novo vínculo opcional de cliente/nome na abertura e pré-seleção editável no fechamento; reabertura preserva identificação.
- 17 testes específicos passaram no ambiente de preparação. Migração, testes PostgreSQL, suíte completa e homologação do frontend devem ser executados pela Laura. A migração 202612210009_module06_opening_client é aditiva; nenhum banco foi alterado na preparação.
- Próximos passos: validar o pacote, homologar mobile e seguir para associação/mensalidades.
- Regressão local de `npm test`: 70 passaram; 11 arquivos não carregaram por ausência de Express/Argon2. Não foi possível executar Prisma, PostgreSQL ou Vite no ambiente de preparação.

### 21/12/2026 — Módulo 04.1: estrutura de associações

- Modelos de planos, grupos, horários e associados preparados.
- Origem financeira MEMBERSHIP vinculada à cobrança existente.
- Unicidade da geração por associado e competência.
- Validação das migrations e regressão ainda pendentes.
- Próximo passo: serviços, permissões, geração automática e interface.

### 21/12/2026 — 04.3: Backend de associações

- Etapa anterior validada: 103 testes unitários aprovados.
- Cadastro de planos, grupos, horários e vínculos de associados.
- Permissões, auditoria, paginação, validação e isolamento por arena.
- Alterações no preço do plano não modificam valores já contratados.
- Integração PostgreSQL pendente de execução local.
- Próxima etapa: geração mensal, edição e encerramento de vínculos, pagamentos e cancelamento de mensalidades.


### 24/12/2026 — Módulo 04: professores, planos e turmas

- Implementados cadastro, consulta, edição e alteração de situação de professores, planos de aulas e turmas.
- Planos com cobrança mensal ou por aula, valores decimais exatos e vencimento mensal.
- Turmas coletivas e individuais, modalidade, capacidade opcional para coletivas e professor opcional.
- Backend com permissões específicas, isolamento por arena, auditoria, paginação e controle de versão.
- Frontend integrado à API com abas Professores, Planos e Turmas, formulários, filtros e tratamento de erros.
- Laura confirmou o cadastro de plano e de turmas coletiva e individual pela interface.
- Validação local: 133 testes unitários aprovados, teste PostgreSQL de integração aprovado, Prisma válido e build frontend aprovado.
- Migration pendente de planos e turmas aplicada no ambiente de desenvolvimento conforme procedimento de validação, seguida de cadastro bem-sucedido pela interface.
- Homologação completa de edição, alteração de situação, permissões HTTP e concorrência permanece pendente de registro.
- Próxima etapa: matrículas de alunos, vínculos com turmas e planos, horários e regras de cobrança, conforme documentação e decisões aprovadas.
- Remuneração de professores e integração financeira de aulas ainda pendentes.
- Módulo 04 permanece EM DESENVOLVIMENTO.


### 24/12/2026 — Módulo 04: matrículas de alunos

- Modelo LessonEnrollment integrado aos cadastros existentes de clientes, turmas e planos.
- Migrations 202612240003_module04_lesson_enrollments e 202612240004_module04_enrollment_lifecycle validadas no banco isolado e disponibilizadas no ambiente local de desenvolvimento.
- Cadastro, consulta, filtros, encerramento agendado e cancelamento antes do início.
- Preservação do valor contratado, forma de cobrança e vencimento.
- Bloqueio de períodos sobrepostos para o mesmo aluno e turma.
- Controle da capacidade por período, incluindo matrículas futuras.
- Proteção contra redução indevida de capacidade e inativação de turmas ocupadas.
- Encerramento com data final inclusiva, sem encerramento retroativo.
- Permissões, isolamento por arena, controle de versão e auditoria.
- Interface de matrículas com busca unificada de alunos, utilizando o cadastro existente de clientes.
- Consulta de alunos diretamente nas turmas, com filtros por situação.
- Laura confirmou o funcionamento da busca de alunos e da consulta de alunos por turma.
- Validação: 140 testes unitários aprovados, integração PostgreSQL aprovada, concorrência real de vagas e duplicidades aprovada, Prisma válido e frontend compilado.
- Testes HTTP específicos de autorização e CSRF e homologação detalhada dos demais fluxos ainda pendentes de registro.
- Avisos de depreciação do pg e otimização do tamanho do bundle permanecem como pendências técnicas.
- Próxima etapa: geração de mensalidades das aulas e integração com contas a receber.
- Pagamentos por aula, horários das aulas e remuneração de professores permanecem pendentes.
- Módulo 04 permanece EM DESENVOLVIMENTO.

### 24/12/2026 — Módulo 04: mensalidades de aulas

- Geração automática de mensalidades individuais por matrícula.
- Valor contratado, primeira mensalidade personalizada e vencimento individual.
- Ajuste do vencimento em meses curtos, preservação de competências e prevenção de cobranças duplicadas.
- Cancelamento individual de mensalidades com auditoria, permissões e preservação do histórico.
- Recebimentos parciais e integrais reutilizam o núcleo financeiro existente.
- Mensalidades integradas ao caixa, contas a receber, ficha do cliente e dashboard.
- Interface com histórico financeiro por matrícula, incluindo matrículas encerradas.
- Migrations 202612240005, 202612240006 e 202612240007 aplicadas nos bancos de teste e desenvolvimento.
- Prisma válido, 149 testes unitários aprovados, cinco suítes de integração e build aprovados.
- Homologação manual confirmada: mensalidade de R$ 100,00, recebimento de R$ 50,00, saldo restante de R$ 50,00 e entrada correspondente no caixa.
- Avisos de depreciação do pg e tamanho dos chunks do frontend permanecem pendentes.
- Testes HTTP e browser automatizados específicos das mensalidades de aulas ainda pendentes.
- Próximas etapas: horários das turmas, integração com agenda, cobrança por aula avulsa e remuneração dos professores.

### 24/12/2026 — Módulo 04: horários das aulas

- Horários semanais recorrentes por turma, com quadra e vigência individual.
- Prevenção de conflitos de professores, turmas, associações e reservas.
- Integração das aulas à agenda de quadras.
- Encerramento de horários com preservação do histórico.
- Cancelamento e restauração de ocorrências individuais, sem alteração das mensalidades.
- Proteção contra inativação de quadras e turmas com horários vigentes.
- Migration 202612240008 aplicada em teste e desenvolvimento.
- 156 testes unitários, seis testes de integração PostgreSQL e build aprovados.
- Cadastro de horário, exibição na agenda, cancelamento e restauração homologados pela Laura.
- Testes automatizados HTTP, browser e concorrência específica entre aulas e reservas ainda pendentes.
- Próximas etapas: cobrança por aula avulsa e remuneração de professores.

### 24/12/2026 — Módulo 04: aulas avulsas

- Lançamento manual de aulas realizadas, com valor contratado na matrícula.
- Cobrança em aberto respeitando o limite de fiado.
- Recebimento integral imediato integrado ao caixa em transação única.
- Histórico, cancelamento, proteção contra duplicidade e retomada de operações incertas.
- 156 testes automatizados e três testes PostgreSQL aprovados.
- Build aprovado e migrations 009 e 010 aplicadas em teste e desenvolvimento.
- Cobrança em aberto e recebimento imediato homologados pela Laura.
- Remuneração dos professores adiada por decisão da Laura.
- Próxima etapa: Day Use.

### 24/12/2026 — Interface: base visual Premium Sport e atendimento mais simples

- Fonte Plus Jakarta Sans, escolhida pela Laura, servida pelo próprio sistema (licença SIL OFL 1.1), sem nova dependência.
- Cores centralizadas em variáveis em frontend/src/index.css. Telas novas devem usar as variáveis. O laranja (--brand) é destaque de marca: não recebe texto branco nem comunica alerta.
- Valores exatos das cores ainda aguardam aprovação da Laura no pull request.
- Menu da arena agrupado em Operação, Financeiro, Cadastros e Administração, respeitando as permissões existentes. No celular e no tablet, atalhos fixos no rodapé.
- Comandas: produtos em grade com categorias e busca ao digitar, atalho para adicionar uma unidade, total e fechamento sempre visíveis, mesas com situação destacada.
- Fechamento: formas de pagamento em botões e divisão da conta sob demanda. Cálculos, validações e contratos da API não foram alterados.
- Produto lançado de novo pelo mesmo preço soma na linha existente da comanda, em vez de criar outra linha.
- Ajustes pedidos pela Laura após ver a primeira versão: mesa ocupada sem botão (o cartão abre a comanda) e com total, topo da comanda em uma faixa e "Quem paga" recolhido no fechamento.
- O total da mesa vem da lista de comandas em aberto já existente (GET /sales), pois GET /sales/tables não traz valores. A API não foi alterada.
- Validação: 156 testes unitários aprovados, build aprovado e fluxo de comandas (lançamento, quantidade fracionada, Pix, desconto, divisão, parcial com fiado e fechamento com aluguel de quadra) executado no navegador com backend e PostgreSQL isolados.
- Pendente: homologação da Laura, teste em aparelho físico, suíte browser-smoke.
- Próxima etapa de interface: agenda em grade por quadra e horário.

### 24/12/2026 — Interface: agenda em grade por quadra e horário

- Visão do dia com uma coluna por quadra e visão da semana com uma coluna por dia, uma quadra por vez. A lista anterior continua disponível.
- Toque em horário livre abre a reserva com quadra, data e horário preenchidos. O término sugerido é de uma hora, ou menos quando a quadra é ocupada antes. O valor e a disponibilidade continuam validados pelo backend.
- Toque em um agendamento abre os detalhes com as ações já existentes, conforme as permissões.
- Reservas canceladas e horários liberados não bloqueiam a grade.
- Grade das 6h às 24h, recuando quando houver evento de madrugada. Outros horários podem ser informados em Nova reserva. O horário de funcionamento da arena ainda não existe no sistema.
- Em datas passadas a API retorna somente reservas; a tela informa essa limitação.
- API, banco, permissões e dependências sem alteração.
- Validação: testes unitários da grade, build e fluxo no navegador com backend e PostgreSQL isolados (reservar, conflito, reagendar, cancelar, reservar no lugar e abrir comanda).
- Pendente: homologação da Laura e conferência com aulas e associações reais na grade.

### 24/12/2026 — Interface: painel do dia e menu lateral

- Tela inicial começa por "Precisa de atenção" (caixa fechado, contas vencidas e estoque baixo) e pelos próximos horários das quadras. Em seguida: comandas, mesas e caixas do momento, resultados, financeiro em aberto e cadastros ativos.
- Resultados abrem em "Hoje", conforme os indicadores do dia da SPEC. Os períodos anteriores continuam disponíveis. Trocar o período não esconde mais o restante do painel.
- Cada bloco respeita as permissões existentes. Dados do resumo, da agenda e das mesas vêm de endpoints que já existiam.
- Menu com três grupos: Atendimento, Financeiro e Administração, este recolhido até ser aberto. Nomes curtos iguais aos dos atalhos do celular. O botão de sair fica sempre visível.
- API, banco, permissões e dependências sem alteração.
- Indicadores da SPEC ainda sem dados na API do painel: alunos cadastrados e aniversariantes do dia.
- Pendente: homologação da Laura.

### 26/12/2026 — Interface: Caixa, Contas a receber e Contas a pagar

- As três telas seguem a organização das comandas: abas e ação principal no topo, situação em botões e uma ação por linha.
- Caixa: quem já tem caixa aberto entra direto nele, com saldo esperado por forma de pagamento, suprimento, sangria e fechamento à vista. "Todos os caixas" volta para a lista. A busca aparece quando há mais de seis caixas ou mais de uma página.
- Fechamento: uma linha por forma de pagamento, com a diferença escrita como falta, sobra ou confere. A confirmação obrigatória da divergência foi mantida.
- Contas a receber e a pagar abrem em "Em aberto"; as demais situações ficam a um toque. Total e valor vencido vêm dos resumos que a API já devolvia. O prazo aparece em palavras.
- Valor original, valor já pago, competência e categoria ficam nos detalhes, assim como o cancelamento de cobrança.
- Forma de pagamento em botões no recebimento (inclusive na ficha do cliente) e no pagamento de despesas. A origem do pagamento continua sendo escolha obrigatória.
- Falha de consulta não aparece mais como lista vazia. Removido um cabeçalho de tabela solto no formulário de filtros de Contas a pagar.
- Regras financeiras, API, banco, permissões e dependências sem alteração.
- Pendente: homologação da Laura e teste em aparelho físico.

### 26/12/2026 — Interface: Clientes, ficha do cliente e Estoque

- Clientes: a linha inteira abre a ficha. A situação só aparece quando o cliente está inativo. A busca aceita telefone e CPF com pontuação.
- Editar, inativar e dados cadastrais ficam na ficha, em vez de um menu em cada linha da lista.
- Cadastro: erros apontados no próprio campo e limite de fiado digitado com vírgula. O servidor continua validando tudo.
- Ficha: total a receber em destaque, com o valor vencido, fiado, mensalidades e limite ao lado. As cobranças usam a mesma lista de Contas a receber.
- Estoque: botões Todos, Para repor e Negativos (filtros que a API já oferecia), saldo e alerta por linha e detalhes ao tocar no produto. O aviso só aparece quando há problema.
- Movimentação com Entrada, Saída e Contagem à vista. A regra para estoque insuficiente aparece escrita abaixo da lista.
- Falha de consulta em Clientes não aparece mais como lista vazia.
- Regras, API, banco, permissões e dependências sem alteração. `TabelaCobrancas.jsx` ficou sem uso e foi mantido até a branch do Day Use ser integrada.
- Pendente: homologação da Laura e teste em aparelho físico.

### 26/12/2026 — Interface: Associações e Aulas

- As duas telas seguem a organização de Clientes, Estoque e Contas a receber: abas e ação principal no topo, situação em botões, uma linha por registro e detalhes ao tocar. A estrutura comum fica em `components/cadastros`.
- As listas abrem no que está ativo, e as mensalidades de associação em "Em aberto". As demais situações ficam a um toque. O aviso de situação só aparece quando foge do normal, como "Começa em" ou "Termina em".
- Associações: quatro abas (Associados, Mensalidades, Grupos e Planos). Mensalidades mostra o total a receber e o valor vencido, do resumo que a API já devolvia. Um associado que começa no futuro aparece na lista logo após o cadastro.
- Aulas: abre em Matrículas. Mensalidades e aulas avulsas do aluno usam a mesma lista de Contas a receber. Cancelar cobrança virou uma janela própria. Alunos fica na linha da turma, e Horários nos detalhes.
- Editar, inativar e encerrar ficam nos detalhes. Tipo de aula, forma de cobrança e forma de pagamento em botões.
- A retomada de operação não confirmada continua igual (mesma chave, sem duplicar).
- Regras, API, banco, permissões e dependências sem alteração.
- Pendente: homologação da Laura e teste em aparelho físico.

### 28/12/2026 — Interface: Day Use na comanda

- Fluxo aprovado pela Laura: Day Use é o primeiro cartão do catálogo, em comandas e vendas diretas, com o mesmo gesto dos produtos. O "+" lança 1 pessoa para hoje.
- Tocar no cartão permite informar a quantidade de pessoas e, se preciso, data, horário e preço. Alterar o preço exige `sales.discount`.
- Mesma data, horário e preço soma na linha existente. Só aceita número inteiro de pessoas, também na conta e na transferência.
- Preço padrão em Configurações, para quem tem `arena.edit` e `sales.read`. Sem preço definido, o Day Use não pode ser lançado.
- Lançamento sem resposta usa a retomada das comandas (mesma chave, sem duplicar).
- Quem edita comandas sem `products.read` passa a ver o catálogo apenas com o Day Use.
- Regras, API, banco, permissões e dependências sem alteração.
- Regra atual do backend: comanda com Day Use e produtos entra no financeiro como Consumo; só a que tem apenas Day Use entra como Day Use.
- Pendente: homologação da Laura e teste em aparelho físico.


### 28/12/2026 — Módulo 07: backend de relatórios

- Relatório financeiro implementado.
- Relatório de vendas, produtos, consumo e Day Use implementado.
- Relatório de quadras e agendamentos implementado.
- Relatório de clientes, associados, alunos e inadimplência implementado.
- Exportação CSV integrada às quatro APIs.
- Isolamento por arena e permissões efetivas preservados.
- Nenhuma nova migration necessária.
- 186 testes da suíte geral aprovados, incluindo 7 de exportação.
- 5 testes de integração dos relatórios aprovados.
- Contrato de integração registrado em docs/api-relatorios.md.
- Frontend dos relatórios e homologação visual pendentes.
- Remuneração de professores permanece adiada.
- Aviso de depreciação do driver pg permanece como débito técnico.

### 28/12/2026 — Interface: Auditoria, Perfis e permissões e Configurações

- As três telas seguem a organização das demais: listas de uma linha, situação em botões e detalhes ao tocar.
- Auditoria: cada operação virou uma frase (quem, o que fez e em quê), agrupada por dia, com o motivo abaixo. Cancelamentos, estornos, descontos e reaberturas têm destaque. Caixa, aulas, agenda, despesas e produtos, que apareciam como "Operação" ou "Registro", agora têm nome. Filtros por operação (parâmetro que a API já aceitava) e por área.
- Perfis e permissões: abas Perfis e Pessoas. As permissões aparecem separadas por área do sistema. Na pessoa, a tela mostra o acesso final e o que foi liberado ou bloqueado só para ela. Casos que o servidor recusa ficam só para consulta, com o motivo escrito. A tela avisa quem precisará entrar de novo e pede confirmação ao voltar sem salvar.
- Configurações: Arena, Day Use e Minha conta, uma configuração por linha. O identificador usado no login aparece para quem tem `arena.read`.
- Correção: "Alterar senha" da arena falhava sempre, porque `authService` não tinha a função que chama a rota existente `/auth/password/change`. Função adicionada; rota e regras de senha sem alteração.
- Regras, API, banco, permissões e dependências sem alteração.
- Validação: testes unitários, build e fluxo no navegador com backend e PostgreSQL isolados.
- Limites do backend encontrados e não alterados: cada gravação aceita até 50 permissões, e o sistema já tem 55; não há rota para remover uma regra individual, só para liberar ou bloquear; a auditoria não guarda o nome do registro afetado.
- `tests/browser-smoke.integration.js` procura formulários que deixaram de existir nestas telas; já estava desatualizado antes desta etapa e não foi executado.
- Pendente: homologação da Laura e teste em aparelho físico.

### 28/12/2026 — Correção: limite de permissões por gravação

- Autorizada pela Laura. O servidor recusava mais de 50 permissões na mesma gravação, e o sistema tem 55: um Administrador com tudo liberado não podia ser salvo.
- O limite passou para 200, no perfil e nas regras individuais. Continua existindo apenas para barrar listas abusivas.
- O aviso e o bloqueio correspondentes saíram da tela de Perfis e permissões.
- Quem pode conceder o quê, banco, rotas e dependências sem alteração.

### 28/12/2026 — Módulo 07: interface dos relatórios

- Nova área Relatórios (`/relatorios`), no grupo Financeiro do menu, com as abas Financeiro, Vendas, Quadras e Pessoas. Contrato em docs/api-relatorios.md.
- Aparece só para Proprietário, Administrador e Financeiro. Cada aba e cada bloco seguem as permissões; seção que a API não devolve não aparece.
- Períodos: Hoje, 7 dias, Este mês, Mês passado e Outro período (até 366 dias). Quadras tem também Próximos 7 dias e filtro por quadra. Aba e período ficam no endereço da página.
- Os valores vêm prontos da API. A tela só soma por mês os valores diários dos gráficos quando o período passa de 62 dias, em centavos inteiros.
- Quadras preserva os avisos de cobertura e não mostra percentual de ocupação.
- Gráficos com leitura por mouse, toque e teclado, e tabela com todos os valores. Sem biblioteca nova.
- Cada bloco exporta o CSV da própria seção. `services/api.js` passou a aceitar `responseType: 'blob'` para downloads.
- Regras, API, banco, permissões e dependências sem alteração.
- Validação: testes unitários, build e fluxo no navegador com backend e PostgreSQL isolados e dados fictícios.
- Limite do backend, não alterado: o CSV sai com os nomes técnicos dos campos e categorias em inglês, datas como AAAA-MM-DD e decimais com ponto.
- Pendente: homologação da Laura e teste em aparelho físico.

### 28/12/2026 — Relatórios: exportação em PDF e Excel

- Decisão da Laura: exportar em PDF e Excel, não em CSV. Os botões de CSV de cada bloco saíram; cada aba tem um botão PDF e um Excel, com o relatório inteiro.
- Excel: uma aba por seção, em português, com valores, horas e datas no formato da planilha. PDF: A4, com tabelas, avisos de cobertura e numeração de páginas; os gráficos não entram, só os valores.
- Os arquivos são gerados no navegador com os dados já carregados (`utils/relatorioDocumento.js`, `arquivoPdf.js` e `arquivoExcel.js`). Sem biblioteca nova.
- No PDF, caracteres fora do alfabeto latino, como emojis, aparecem como "?".
- As rotas CSV do backend continuam existindo, sem uso pela tela. Regras, API, banco, permissões e dependências sem alteração.


### 29/12/2026 — Módulo 08: backend WhatsApp

- Configuração por arena e proteção criptográfica das credenciais.
- Verificação da conexão Evolution API e modalidade oficial.
- Consentimento geral e consentimento específico para aniversários.
- Oito modelos de notificações configuráveis.
- Lembretes de mensalidades, fiado, reservas e recebimentos.
- Aniversários opcionais.
- Fila assíncrona com deduplicação e tentativas seguras.
- Ativação, histórico, webhooks autenticados e reconciliação.
- Reenvio manual restrito a falhas anteriores ao envio e auditado.
- Seis migrations aplicadas e validadas no banco de testes.
- 284 testes da suíte geral aprovados.
- Teste de integração do módulo WhatsApp aprovado.
- Contrato de integração registrado em docs/api-whatsapp.md.
- Backend funcional concluído no ambiente de testes.
- Frontend, homologação real da Evolution API e infraestrutura pendentes.
- Envios reais e webhooks permanecem desabilitados por padrão.
- Remuneração de professores continua adiada.
- Aviso de depreciação do driver pg permanece como débito técnico.

### 30/12/2026 — Módulo 08: interface do WhatsApp

- Nova área WhatsApp (`/whatsapp`), no grupo Administração do menu, com as abas Conexão, Avisos, Modelos e Histórico. Contrato em docs/api-whatsapp.md.
- Aparece só para Proprietário e Administrador com `whatsapp.read`; o Histórico pede também `clients.read`. Alterações, reenvio e consentimento seguem as permissões efetivas de cada rota.
- Conexão: mostra separadamente dados salvos, conexão verificada e envio automático. A chave não volta a aparecer, não é guardada no navegador e só é enviada quando preenchida.
- Avisos: antecedência e atraso de mensalidades, dia do fiado, lembrete de reserva e horários, com a situação do modelo de cada aviso.
- Modelos: os oito tipos, com nome, idioma, variáveis na ordem do modelo e ativação. A tela informa que não cria nem aprova modelos na Meta.
- Histórico: filtros por situação, tipo e cliente, paginação e detalhes. "Reenviar" só aparece com `retryCandidate` e pede motivo.
- Ficha do cliente: autorização geral, avisos ligados ou desligados e autorização específica de aniversário. A origem é sempre escrita e a autorização é confirmada à mão; nada é marcado previamente.
- Conflito de versão (409): a tela busca os dados atuais, mostra o que está salvo e mantém o que foi preenchido.
- Perfis e permissões passou a listar `whatsapp.read` e `whatsapp.manage`, que não apareciam na tela.
- Auditoria: a área WhatsApp aparecia duas vezes no filtro; a repetição saiu.
- Backend, regras financeiras, schema, migrations, permissões do servidor e dependências sem alteração.
- Validação: 297 testes da suíte geral aprovados, 13 deles novos; teste de integração do módulo WhatsApp e build aprovados; fluxo completo no navegador (celular e computador) com backend e PostgreSQL isolados, dados fictícios e Evolution API inacessível.
- Envios externos continuam desligados. "Ligar envio" usa a rota existente, e o servidor recusa enquanto não houver homologação. Nenhuma credencial real foi usada.
- `tests/browser-smoke.integration.js` já estava desatualizado e não foi executado.
- Pendente: homologação da Laura, teste em aparelho físico e homologação real da Evolution API.

### 02/01/2027 — Nova marca do Alla Arena

- Logo aprovado por Laura aplicado no menu (aberto, recolhido e celular) e no login. O símbolo e as letras seguem os arquivos oficiais da ALLA.
- Arquivos do logo em `frontend/src/assets/brand/`; favicon em `frontend/public/favicon.svg` e `frontend/public/favicon.ico`.
- Ícones prontos para o módulo 09 (PWA) em `frontend/public/icons/`: `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png` e `apple-touch-icon.png` (180 × 180). Ainda não estão ligados a nenhum manifest; manifest, service worker e a tag `apple-touch-icon` ficam para a etapa do PWA.
- Cores do logo: #14243B, #F58220 em fundo escuro e #E0670B em fundo claro. Os tokens da interface não mudaram.
- A frase "Gestão inteligente" saiu do menu e continua no rodapé do login.
- Backend, schema, permissões e dependências sem alteração.
- Validação: build aprovado e telas conferidas no navegador (1366 e 390 px) com API simulada. A suíte do backend não foi executada, porque nada do backend mudou.
