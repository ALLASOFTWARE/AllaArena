# Auditoria da base Alla Gestão — etapa 00

Data: 15/12/2026. Análise estática e seletiva, sem execução. Referência: `../AllaGestaoReferencia`, HEAD `a4864ae52a676278650adaf6362f1e60655435bc`; `git status --short` sem saída antes da análise. Não se afirma segurança ou funcionamento integral. Classificações são candidaturas, não autorização para copiar código.

| Componente | Classificação | Evidência e justificativa |
|---|---|---|
| Stack e organização | Reaproveitar com adaptações | `package.json`: Express ^5.2.1, Prisma ^5.22, Node no Docker 20; `frontend/package.json`: React ^19.2.5, Vite ^8.0.9, Router ^7.14.1, Tailwind ^4.2.2. Versões declaradas, não auditoria de dependências instaladas. Backend em `src/` e `prisma/`, frontend separado. |
| Autenticação | Refatorar | `middlewares/auth.js` verifica JWT, assinatura e, quando há usuário, vínculo/status; `utils/jwt.js` expira access em 2h e refresh em 7d. `frontend/src/services/api.js` guarda tokens no localStorage: exposição em XSS. Fluxos de login/renovação e revogação exigem revisão completa. |
| Autorização e equipe | Reaproveitar com adaptações | `permitirPermissao.js` consulta permissões e libera admin; rotas de agenda, vendas e financeiro as aplicam. `usuarioController.js` administra usuários. Não é prova de cobertura de todas as rotas, ações ou relações; mapear permissões finas e testar isolamento. |
| Plataforma | Reaproveitar com adaptações | `authPlataforma.js` verifica tipo e usuário ativo; `plataformaRoutes.js` oferece login, empresas e reset. `plataformaController.js` cria empresa e usuário em transação. Rever segregação, auditoria e privilégios de suporte. |
| Multiempresa | Refatorar | `auth.js` extrai empresa do token; consultas exemplares em `clienteController.js` e `agendamentoController.js` filtram empresa. `schema.prisma` contém FKs simples de cliente/conta e campos empresaId sem FK composta correspondente; não prova integridade entre empresas. Atualizações por ID após busca requerem revisão transacional. |
| Clientes | Reaproveitar com adaptações | `clienteController.js` cria, lista, detalha e inativa/exclui conforme vínculos; schema não contém data de nascimento nem unicidade de pessoa por empresa. Necessários vínculos e política de identidade. |
| Contas a receber e pagar | Refatorar | Rotas incluem registro de pagamento; `contaPagarController.js` usa transação para pagamento e movimento. Schema usa Float e `PagamentoContaReceber` referencia uma conta; não fornece alocação múltipla nem garantias observadas de concorrência/idempotência. Campo textual `fornecedor` não é entidade; usar favorecido livre. |
| Transações e caixa | Substituir | `transacaoController.js` cria, edita, cancela e estorna transações; schema não modela sessão de caixa nem garante imutabilidade e vínculo completo de alocação. Examinar fluxo de estorno antes de reutilizar qualquer trecho. |
| Produtos e estoque | Refatorar | `produtoController.js` contém CRUD e `vendaController.js` decrementa estoque; schema não modela livro de movimentações. Checagem de disponibilidade em venda ocorre antes da transação, sujeita a corrida. Criar movimentos e controle atômico. |
| Vendas | Substituir | `criarVenda` calcula com Number, usa transação para venda, estoque e registro financeiro; cria venda fechada, sem participantes, rateio e reabertura de comanda. Checagem anterior à transação não garante exclusão concorrente. |
| Agenda | Refatorar | `agendamentoController.js` valida cliente, serviço e profissional por empresa e finaliza com transação; modelo possui dataHora e profissional, não quadra/intervalo ou exclusão de sobreposição. Recorrência e exceções devem ser criadas. |
| Serviços e comissões | Reaproveitar com adaptações | `Servico`, `Comissao`, `comissaoService.js` e controllers existem. Comissões referem usuário/venda/agendamento e usam Float; professor não tem login e base de cálculo exige aprovação. Não automatizar com regras existentes. |
| WhatsApp | Substituir | `whatsappService.js` chama Graph API diretamente e consulta mensagem antes de criar; sem unicidade transacional comprovada. `whatsappReminderJob.js` usa setInterval e janela limitada: reinício, múltiplos processos e falhas exigem tratamento. Não é integração Evolution. |
| Interface | Reaproveitar com adaptações | `frontend/src/components/Modal.jsx`, `CampoInput.jsx`, `PaginacaoLista.jsx`, `ClienteSearchSelect.jsx`, rotas privadas e páginas administrativas existem. Validação visual, acessibilidade, PWA e adequação móvel não foram executadas. |
| Docker | Reaproveitar com adaptações | `Dockerfile` constrói backend Node 20, instala dependências e gera client; `.dockerignore` exclui `.env`, node_modules e dist. Frontend, orquestração, segurança da imagem e deploy não foram validados. |
| Testes | Desenvolver do zero | `package.json` define `test` que termina em erro; busca de nomes `*test*`/`*spec*` não localizou suíte. Não prova ausência de testes com outros nomes. Nada foi executado. |
| Fornecedor e frequência | Não aplicável | Campo textual `ContaPagar.fornecedor` não justifica cadastro de fornecedor; presença/frequência individual não integra escopo. |

## Segurança e limitações

`src/utils/crypto.js` usa AES-GCM mas deriva chave de segredo alternativo e, na ausência de variáveis, recorre a literal de desenvolvimento; falhar fechado e separar chaves em produção é recomendação crítica. `decryptText` aceita valor não formatado como texto: revisar migração e acesso. Busca limitada por padrões de literais de senha/token retornou arquivos de interface que precisam de triagem; não comprova segredos reais nem sua ausência. Não reproduzimos valores. Também não foram inspecionados histórico Git, artefatos ignorados, configurações externas, valores de ambiente nem todos os caminhos de código. Nenhuma varredura de dependências/CVEs ou exploração foi executada.

Foram lidos integralmente os documentos normativos e complementares exigidos; na referência foram inspecionados manifests, Dockerfile, `.dockerignore`, `schema.prisma` por trechos e inventário de modelos, middlewares `auth`, `authPlataforma`, `permitirPermissao`, utilitários `jwt`/`crypto`, serviços WhatsApp e job, rotas de venda/financeiro/produtos/clientes/WhatsApp/plataforma, cliente HTTP do frontend e trechos/pesquisas nos controllers citados. Na sessão anterior migrations foram inventariadas por nome; a revisão posterior consta abaixo. Drift e reversibilidade permanecem desconhecidos. Telas, demais rotas, controllers e componentes não receberam revisão integral. Não foram lidos dados reais nem credenciais externas. As classificações devem ser reavaliadas com auditoria completa e testes isolados antes da reutilização.

## Revisão 00.2 — evidências adicionais

Leitura integral: `prisma/schema.prisma` (18 modelos). As 28 migrations SQL foram lidas integralmente em três lotes após a primeira saída truncada; `migration_lock.toml` foi inventariado; manifests e metadados dos dois `package-lock.json` (lockfile v3: 298 e 275 entradas respectivamente, incluindo raiz). `rg` examinou declarações exportadas, transações e remoções de todos os controllers/serviços e padrões de segurança nos caminhos `src`, `frontend/src`, `prisma`, `scripts`; rotas e middlewares foram listados/lidos para identificar fronteiras. Componentes `frontend/src/components/*.jsx` foram inspecionados; páginas, controllers extensos e serviços não foram auditados integralmente, nem conteúdo completo dos locks ou histórico Git. A leitura de migrations não substitui aplicar em banco isolado nem detectar drift. O inventário exato de arquivos abrangidos por padrões pode ser reproduzido com `rg --files src/controllers src/routes src/services src/middlewares frontend/src/components prisma/migrations`; o escopo integral versus pesquisa direcionada está indicado acima.

Achados verificáveis adicionais: migrations usam `DOUBLE PRECISION` monetário e FKs simples; `20260521101500_add_venda_cliente_relation` executa UPDATE de dados; `20260422221922_create_venda` usa `ON DELETE CASCADE` em itens, enquanto `schema.prisma` define cascade em pagamento de conta a pagar e migration `20260527120000` define RESTRICT: divergência estática a confirmar por comparação Prisma/banco isolado, sem presumir estado implantado. `contaReceberController.js:269-331` e `contaPagarController.js:340-417` leem conta e calculam novo saldo antes da transação; pagamentos concorrentes podem partir de saldo obsoleto, exigindo teste. `transacaoController.js:347-358` cria estorno e atualiza original em chamadas separadas, exigindo revisão de atomicidade. `Modal.jsx` não demonstra gerenciamento de foco ou semântica de diálogo; testar acessibilidade. A busca simples por literais apontou apenas duas páginas de perfil/plataforma, sem evidência suficiente de credenciais reais; `utils/crypto.js` contém fallback estático de desenvolvimento já registrado. Não houve varredura de segredos exaustiva ou análise de vulnerabilidades das versões.

### Matriz adicional de reaproveitamento por arquivo

| Arquivo / componente | Responsabilidade e destino | Classificação e mudanças | Risco / testes necessários |
|---|---|---|---|
| `src/controllers/authController.js`, `src/routes/authRoutes.js`, `src/utils/jwt.js` | cadastro/login/refresh → identidade | Adaptar; transacionar cadastro, rever expiração, rotação e revogação | sessão, conta inativa, replay, tenant e cadastro parcial |
| `src/middlewares/auth.js`, `authPlataforma.js`, `permitirPermissao.js`, `permitirRoles.js` | contexto e política → identidade/plataforma | Refatorar; validar todas relações e ações e separar principal de plataforma | IDs cruzados, permissão revogada e token inválido |
| `src/controllers/usuarioController.js`, `plataformaController.js` e rotas | equipe e empresas → 01 | Adaptar; assinatura histórica, privilégios e auditoria | concorrência em limites, suspensão, suporte e isolamento |
| `src/controllers/clienteController.js`, `clienteRoutes.js` | cadastro/ficha → clientes e projeções | Adaptar; unicidade, nascimento, preferências e histórico | identidade ambígua, acesso cruzado e preservação de histórico |
| `src/controllers/contaReceberController.js`, `contaPagarController.js` e rotas | contas e baixas → financeiro 02 | Refatorar preservando conceitos funcionais; Decimal, alocações e locks | concorrência, falha intermediária e idempotência |
| `src/controllers/transacaoController.js` | entradas, saídas e estorno → caixa 02 | Refatorar substancialmente; movimento imutável e compensação atômica | estorno concorrente, rollback, conciliação |
| `src/controllers/produtoController.js`, `vendaController.js` | catálogo/venda → estoque 05, comanda 06 | Adaptar catálogo; substituir fluxo de venda por domínio com rateio e movimentos | estoque concorrente, preço histórico e reabertura |
| `src/controllers/agendamentoController.js`, `servicoController.js` | agenda e serviços → agenda/ensino | Adaptar conceitos; quadra, intervalo, recorrência e conflitos transacionais | reservas simultâneas, cancelamento de ocorrência |
| `src/controllers/comissaoController.js`, `src/services/comissaoService.js` | comissão por usuário/venda → remuneração professor | Adaptar somente após aprovação das bases; professor sem login | competência, cálculo, duplicação e alteração de política |
| `src/controllers/dashboardController.js`, `relatorioController.js`, `alertaController.js` | indicadores/relatórios/alertas → 07 | Adaptar estrutura, recalcular a partir das origens | reconciliação, filtros, dados cruzados |
| `src/services/auditoria.js` | registrar eventos → auditoria 01 | Refatorar; cobertura transacional e remoção de PII/segredo | rollback, ator, motivo, visibilidade |
| `src/services/whatsappService.js`, `whatsappReminderJob.js`, `whatsappController.js` | Graph e job em memória → integração 08 | Substituir adaptador/agenda; conservar apenas conceitos seguros de status/opt-in | timeout incerto, duplicação, preferências, webhook e tenant |
| `src/services/emailService.js`, `comprovanteService.js`, `passwordController.js` | email, documentos e recuperação → serviços auxiliares | Avaliar adaptação após necessidade e inspeção integral | segredo, expiração, saída de dados, caminho e falha externa |
| `src/middlewares/security.js`, `rateLimiter.js`, `errorHandler.js`, `src/validators/schemas.js` | segurança, limites e erros → infraestrutura | Adaptar; cobertura real e configurações por ambiente | limites, payload, vazamento e falha segura |
| `frontend/src/components/CampoInput.jsx`, `CampoSelect.jsx`, `CampoTextarea.jsx`, `PaginacaoLista.jsx`, `StatusBadge.jsx`, `ResumoCard.jsx` | formulários e visualização → UI compartilhada | Adaptar; estados e temas do Arena | teclado, leitores de tela, mobile e limites |
| `frontend/src/components/Modal.jsx`, `ModalAviso.jsx`, `ClienteSearchSelect.jsx` | diálogo e busca → UI operacional | Adaptar; foco, acessibilidade e busca isolada | foco/escape, navegação móvel, tenant e dados vazios |
| `frontend/src/components/Sidebar.jsx`, `PermissaoRoute.jsx`, `BrandLogo.jsx` | navegação, proteção visual e marca → layout | Adaptar; autorização definitiva no servidor e identidade visual | acesso direto, perfil garçom e responsividade |
| `prisma/schema.prisma`, `prisma/migrations/*` | persistência da referência → insumo de modelagem | Não copiar migrations automaticamente; projetar banco independente | drift, integridade por tenant e restauração isolada |

Esta matriz não declara implementação segura, funcional ou auditada integralmente. Complementar análise linha a linha dos controllers, serviços, frontend e locks e executar testes isolados antes de aprovar reaproveitamento.

Revisão em três lotes confirmou também backfill de comissões em `20260522120000_create_comissao`, calculado a partir de vendas e agendamentos existentes; a migration `20260521101500` limpa vínculos órfãos antes da FK. Nenhuma delas deve ser aplicada ou copiada automaticamente ao Arena. Os 28 arquivos são os listados por `rg --files prisma/migrations -g migration.sql`; a leitura estática não determina o estado de qualquer banco.

## Etapa 00.3 — inventário rastreado por arquivo

Referência: `git ls-files` no HEAD `a4864ae52a676278650adaf6362f1e60655435bc`. Integral indica leitura estática do conteúdo, não prova de correção; parcial inclui apenas inspeção de trechos ou metadados. Não aplicável está justificado por arquivo. Nomes abaixo são caminhos relativos à referência. Arquivos não rastreados/ignorados, histórico Git e infraestrutura externa não integram a contagem. Inventário é instantâneo, não uma conclusão da auditoria.

Total rastreado: 160; relevantes: 146; integrais: 146; parciais: 0; não analisados: 0; não aplicáveis: 14. Pendentes relevantes = parciais + não analisados.

| Arquivo | Estado | Evidência ou próxima ação |
|---|---|---|
| `.claude/settings.local.json` | Não aplicável | Configuração local de outra ferramenta; não integra código nem ambiente de execução da aplicação. |
| `.dockerignore` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `.gitignore` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `Dockerfile` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/.gitignore` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `frontend/README.md` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `frontend/eslint.config.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/index.html` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/package-lock.json` | Integral | Análise estruturada do lock na continuação 00.3, lote 6; sem instalar dependências. |
| `frontend/package.json` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/public/favicon.png` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/public/favicon.svg` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/public/icons.svg` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/App.css` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `frontend/src/App.jsx` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `frontend/src/assets/brand/ALLA-BAIXO-AZUL.png` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/assets/brand/ALLA-BAIXO-BRANCO.png` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/assets/brand/ALLA-HORIZONTAL-AZUL.png` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/assets/brand/ALLA-HORIZONTAL-BRANCO.png` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/assets/brand/ALLA.png` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/assets/brand/all-icon-DnPp3Dj_.png` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/assets/brand/alla-gold.png` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/assets/hero.png` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/assets/react.svg` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/assets/vite.svg` | Não aplicável | Imagem ou ícone binário/vetorial; conteúdo visual não é código auditável para esta tarefa. |
| `frontend/src/components/BrandLogo.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/CampoInput.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/CampoSelect.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/CampoTextarea.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/ClienteSearchSelect.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/Modal.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/ModalAviso.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/PaginacaoLista.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/PermissaoRoute.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/ResumoCard.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/Sidebar.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/components/StatusBadge.jsx` | Integral | Leitura integral na continuação 00.3, lote 2; não executado. |
| `frontend/src/index.css` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `frontend/src/layouts/AppLayout.jsx` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `frontend/src/main.jsx` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `frontend/src/pages/AcessoNegado.jsx` | Integral | Leitura integral na continuação 00.3, lote 3; não executado. |
| `frontend/src/pages/Agendamentos.jsx` | Integral | Leitura integral em trechos sobrepostos na continuação 00.3, lote 12; não executado. |
| `frontend/src/pages/CadastroEmpresa.jsx` | Integral | Leitura integral na continuação 00.3, lote 3; não executado. |
| `frontend/src/pages/ClienteDetalhe.jsx` | Integral | Leitura integral na continuação 00.3, lote 5; não executado. |
| `frontend/src/pages/ClienteFinanceiro.jsx` | Integral | Leitura integral na continuação 00.3, lote 5; não executado. |
| `frontend/src/pages/Clientes.jsx` | Integral | Leitura integral na continuação 00.3, lote 13; não executado. |
| `frontend/src/pages/Comissoes.jsx` | Integral | Leitura integral na continuação 00.3, lote 3; não executado. |
| `frontend/src/pages/ContasPagar.jsx` | Integral | Leitura integral na continuação 00.3, lote 14; não executado. |
| `frontend/src/pages/ContasReceber.jsx` | Integral | Leitura integral na continuação 00.3, lote 14; não executado. |
| `frontend/src/pages/Dashboard.jsx` | Integral | Leitura integral na continuação 00.3, lote 10; não executado. |
| `frontend/src/pages/DashboardFInanceiro.jsx` | Integral | Leitura integral na continuação 00.3, lote 10; não executado. |
| `frontend/src/pages/Empresa.jsx` | Integral | Leitura integral na continuação 00.3, lote 7; não executado. |
| `frontend/src/pages/Equipe.jsx` | Integral | Leitura integral na continuação 00.3, lote 17; não executado. |
| `frontend/src/pages/EsqueceuSenha.jsx` | Integral | Leitura integral na continuação 00.3, lote 3; não executado. |
| `frontend/src/pages/Login.jsx` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/src/pages/Perfil.jsx` | Integral | Leitura integral na continuação 00.3, lote 8; não executado. |
| `frontend/src/pages/PlataformaEmpresas.jsx` | Integral | Leitura integral na continuação 00.3, lote 8; não executado. |
| `frontend/src/pages/PlataformaLogin.jsx` | Integral | Leitura integral na continuação 00.3, lote 3; não executado. |
| `frontend/src/pages/Produtos.jsx` | Integral | Leitura integral na continuação 00.3, lote 16; não executado. |
| `frontend/src/pages/Relatorio.jsx` | Integral | Leitura integral na continuação 00.3, lote 9; não executado. |
| `frontend/src/pages/ResetarSenha.jsx` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/src/pages/Servicos.jsx` | Integral | Leitura integral na continuação 00.3, lote 15; não executado. |
| `frontend/src/pages/Transacoes.jsx` | Integral | Leitura integral na continuação 00.3, lote 15; não executado. |
| `frontend/src/pages/Usuarios.jsx` | Integral | Leitura integral na continuação 00.3, lote 3; não executado. |
| `frontend/src/pages/Vendas.jsx` | Integral | Leitura integral na continuação 00.3, lote 11; não executado. |
| `frontend/src/pages/WhatsAppConfig.jsx` | Integral | Leitura integral na continuação 00.3, lote 7; não executado. |
| `frontend/src/routes/PlatformPrivateRoute.jsx` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/src/routes/PrivateRoute.jsx` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/src/services/api.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/src/utils/formatters.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/src/utils/permissoes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `frontend/vite.config.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `package-lock.json` | Integral | Análise estruturada do lock na continuação 00.3, lote 6; sem instalar dependências. |
| `package.json` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260414211254_init/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260415000628_cliente/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260415154533_cliente_status_observacoes/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260415165914_transacao/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260415180801_transacao_status/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260416025301_contas_receber/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260418200155_transacao_forma_pagamento/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260419022606_usuario_roles/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260422154034_create_servico/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260422190306_create_produto/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260422221922_create_venda/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260428112214_add_auditlog/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260429183530_add_venda_conta_receber/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260504222850_create_agendamentos/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260511181114_add_dados_empresa_perfil/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260511192104_add_equipe_permissoes/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260512141943_add_profissional_agendamento/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260512151558_add_tipo_equipe_usuario/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260513151518_add_custo_produto_item_venda/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260515140617_add_comissao/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260515140724_add_agendamento_concluido_em/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260521101500_add_venda_cliente_relation/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260522120000_create_comissao/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260527100000_add_whatsapp_config/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260527120000_create_contas_pagar/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260529143000_add_fornecedor_conta_pagar/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260602100000_add_plataforma_admin/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/20260605143000_add_whatsapp_message_limit/migration.sql` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/migrations/migration_lock.toml` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `prisma/prisma.config.ts` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `prisma/schema.prisma` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `scripts/criar-plataforma-usuario.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/.gitignore` | Integral | Leitura integral na continuação 00.3, lote 4; não executado. |
| `src/config/prisma.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/agendamentoController.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/alertaController.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/controllers/authController.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/clienteController.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/comissaoController.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/controllers/contaPagarController.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/contaReceberController.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/dashboardController.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/controllers/passwordController.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/plataformaController.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/produtoController.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/relatorioController.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/controllers/servicoController.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/controllers/transacaoController.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/controllers/usuarioController.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/controllers/vendaController.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/controllers/whatsappController.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/middlewares/auth.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/middlewares/authPlataforma.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/middlewares/errorHandler.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/middlewares/permitirPermissao.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/middlewares/permitirRoles.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/middlewares/rateLimiter.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/middlewares/security.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/agendamentoRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/alertaRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/authRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/clienteRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/comissaoRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/contaPagarRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/contaReceberRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/dashboardRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/passwordRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/plataformaRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/produtoRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/relatorioRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/servicoRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/transacaoRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/usuarioRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/vendaRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/routes/whatsappRoutes.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/server.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/services/auditoria.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/services/comissaoService.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/services/comprovanteService.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/services/emailService.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/services/whatsappReminderJob.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/services/whatsappService.js` | Integral | Leitura integral na continuação 00.3, lote 1; não executado. |
| `src/utils/crypto.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/utils/jwt.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/utils/pagination.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |
| `src/validators/schemas.js` | Integral | Leitura integral do arquivo; funcionamento não executado. |

## Etapa 00.3 — achados e matriz prioritária

Os itens abaixo complementam a matriz anterior e não significam validação funcional. Códigos de destino referem-se aos módulos do plano. Os testes são planejados, não executados.

| Arquivo e função | Evidência e responsabilidade atual | Destino e classificação | Adaptações/dependências | Risco e testes necessários |
|---|---|---|---|---|
| `frontend/src/pages/Login.jsx:26-27`, `handleLogin` | A resposta de login e o access token são escritos no console; tokens também ficam em localStorage | 01; **Refatorar** o fluxo de login | remover logs sensíveis; rever política de sessão e API | exposição no console e XSS; testar que logs não contêm tokens e que sessão/revogação funcionam |
| `src/controllers/authController.js`, `login` e `register`; `src/middlewares/auth.js`, `auth` | login da empresa emite token admin sem usuário individual; `register` cria empresa e usuário em chamadas separadas; middleware aceita ausência de usuário após validar empresa | 01; **Refatorar** | identidade individual, criação atômica, trilha de auditoria e validação de contexto | ação sem ator individual e cadastro parcial; testar revogação, inativação e falha entre gravações |
| `src/controllers/passwordController.js`, `solicitarRecuperacaoSenha`/`resetarSenha`; `src/routes/passwordRoutes.js` | JWT de recuperação expira, mas fluxo não registra consumo único; respostas diferem para email existente e inexistente; rotas não aplicam limiter específico de login | 01; **Refatorar** | token de uso único, respostas uniformes e limitação específica, além do limite geral | replay até expiração e enumeração de contas; testar replay e tentativas repetidas |
| `src/services/auditoria.js`, `registrarAuditoria` | grava usando cliente Prisma global e captura erro sem propagar | 01; **Refatorar** | aceitar contexto transacional para ações críticas e política de falha | falha pode deixar ação sem auditoria; injetar erro e verificar atomicidade |
| `src/controllers/clienteController.js`, `criarCliente`/`detalharCliente` | criação exige nome e não verifica unicidade; total pago soma apenas contas a receber. `vendaController.js`, `criarVenda`, só cria conta mensal quando há saldo | 01/06; **Reaproveitar com adaptações** | critério de identidade aprovado e ficha baseada em pagamentos e alocações efetivas | venda integral pode ficar fora do total pago da ficha; testar integral, parcial e tenant |
| `src/controllers/contaReceberController.js`, `registrarPagamentoConta`; `contaPagarController.js`, `pagarContaPagar` | conta e valor calculado antes da transação; transação agrupa pagamento, atualização e movimento | 02; **Refatorar** | Decimal, lock/versionamento, chave idempotente e referência de origem | concorrência pode registrar pagamentos com saldo desatualizado; executar concorrência, rollback e repetição |
| `src/controllers/vendaController.js`, `obterOuCriarContaMensal`/`criarVenda` | procura qualquer conta aberta do cliente criada no mês; valida estoque antes da transação; guarda preço e executa decremento na transação | 02/05/06; **Refatorar** | preservar captura de preço, substituir agregação genérica por origens explícitas e controle concorrente | mistura de dívidas, corrida de estoque e cálculo Number; testar dois lançamentos e separação de mensalidade/consumo |
| `src/controllers/agendamentoController.js`, `criarAgendamento`/`concluirAgendamento` | associa cliente/serviço/profissional por empresa; conclusão consulta agendamento antes da transação e cria venda e comissão; não modela quadra/intervalo | 03/04; **Refatorar** | bloqueio/versionamento, intervalo e associação a cobrança única; validar comissão aprovada | conclusões simultâneas podem criar vendas antes de sobrescrever vínculo; testar concorrência, rollback e conflito de quadra |
| `src/controllers/plataformaController.js`, `criarEmpresaPlataforma`/`resetarSenhaAdminEmpresa`; `src/routes/plataformaRoutes.js` | criação e reset de empresa/admin usam transações; rotas protegidas por `authPlataforma`, sem middleware adicional de papel nas rotas examinadas | 01; **Reaproveitar com adaptações** | conservar atomicidade, validar papéis de plataforma, trilha e política de suporte | privilégio de usuário ativo da plataforma precisa ser diferenciado; testar menor privilégio e auditoria |
| `src/services/emailService.js`, inicialização e recuperação | `transporter.verify` ocorre no carregamento do módulo; interpolação em HTML e envio tratado com catch | 01; **Reaproveitar com adaptações** | separar inicialização, escapar conteúdo e revisar segredos, erro e entrega | efeito externo ao importar e respostas sem garantia de envio; testar falha SMTP e conteúdo não confiável |
| `src/routes/*.js`, registradores de rotas; `src/validators/schemas.js`, `validarDados` | rotas operacionais aplicam auth/permissões em diversas ações; schemas Zod definidos, mas busca `rg validarDados` não encontrou uso nas rotas rastreadas | 01–08; **Reaproveitar com adaptações** | ligar validação adequada e revisar permissões por ação e relação | não presumir que schemas são executados; testar payload inválido e acesso direto a cada rota |
| `src/services/whatsappReminderJob.js`, `processarLembretesWhatsApp` | janela de 24h, lote 100 e intervalo em memória | 08; **Substituir** o mecanismo de job, preservar conceitos úteis | fila persistente, claim, reconciliação, adaptador Evolution | perda por parada e execução concorrente; testar backlog, repetição, falha e isolamento |
| `src/utils/pagination.js`, `getPaginationParams` | limita page/limit com máximo 100 | 01–08; **Reaproveitar com adaptações** | manter limites, padronizar contratos e testar consultas por tenant | endpoint que não utiliza utilitário pode retornar lista inteira; testar limites e paginação |

Recomendações para etapa posterior, sem editar arquitetura/modelagem agora: revisar origem única de cobranças na venda, rastreamento individual de atores, uso único de recuperação, cálculos Decimal e controle de concorrência em estoque, contas e conclusão de agendamento. A ausência de `validarDados` nas rotas não significa ausência total de validação: controllers possuem validações manuais.

A busca de segredos por padrões foi limitada a conteúdo rastreado disponível e não verifica histórico, binários, dados ignorados, configuração externa ou credenciais reais. Os valores não foram copiados para esta documentação. `src/utils/crypto.js` contém fallback estático para derivação de chave; `src/services/emailService.js` contém valores de exemplo para configuração ausente. Nenhuma conclusão de comprometimento ou ausência de segredos é possível a partir da busca.

## Continuação 00.3 — lote 1: backend (11 arquivos)

Leitura integral: os oito controllers, dois serviços e o script marcados como lote 1 no inventário. Nenhum arquivo foi executado. Estado após lote: 98 integrais, 18 parciais, 30 não analisados, 14 não aplicáveis. A matriz abaixo complementa as anteriores; classificação refere-se ao componente indicado e depende de autorização e testes futuros.

| Arquivo e função | Evidência/responsabilidade; destino e classificação | Adaptações, riscos e testes planejados |
|---|---|---|
| `alertaController.js` `alertasVencimento`/`alertasOperacionais` | Consulta vencimentos, estoque e agenda por empresa; 07, **Reaproveitar com adaptações**. | `alertaRoutes.js` permite qualquer permissão de uma lista enquanto `alertasOperacionais` retorna também detalhes financeiros, contatos e erros WhatsApp; limitar cada bloco conforme permissão. Testar usuário só com produtos/agenda e ausência de dados financeiros; estoque mínimo fixo deve ser por produto. |
| `comissaoController.js` `minhasComissoes`/`listarComissoesEquipe`/`comissoesPorUsuario` | Resume comissões por usuário e período com empresaId; 04, **Reaproveitar com adaptações**. | Number, período do servidor, consultas por usuário e comissão de funcionário não correspondem automaticamente a professor; aprovar base, Decimal, escala e testar arredondamento, isolamento e acesso. |
| `dashboardController.js` `dashboardFinanceiro`/`dashboardCobrancas`/`dashboardVendasSerie` | Soma transações e vendas por empresa ou profissional; 07, **Refatorar**. | GET financeiro atualiza status de todas as contas; rateio por proporção da conta mensal pode imputar recebimento a venda sem alocação real; totalEmAberto empresarial exclui vencidas enquanto outra visão inclui. Separar leitura e reconciliar fontes; testes de período, atraso e tenant. |
| `relatorioController.js` `gerarRelatorioPDF`/`relatorioFinanceiro` | Exporta PDF e dados financeiros, filtros por empresa; 07, **Reaproveitar com adaptações**. | Faturamento por subtotal de itens não desconta desconto da venda, lucro de caixa não é lucro econômico; limitar resultados, Decimal e histórico. Testar desconto, estorno, fuso, isolamento e conciliação. |
| `servicoController.js` `criarServico`/`listarServicos`/`atualizarServico`/`excluirServico` | CRUD de serviço, inativa com histórico, busca por empresa; 04, **Reaproveitar com adaptações**. | Validar números, Decimal, tenant em mutações e modelo de aula; testar preço inválido, histórico e relações cruzadas. |
| `transacaoController.js` `criarTransacao`/`atualizarTransacao`/`cancelarTransacao`/`estornarTransacao` | Registra e edita transações; estorno cria contrapartida e atualiza original em operações separadas; 02, **Refatorar**. | Operação atômica, idempotência e origem estruturada; validar valor positivo e histórico imutável. Testar concorrência, erro intermediário e reconciliação. |
| `usuarioController.js` `deletarUsuario`/`alterarStatusUsuario`/`atualizarPerfil` | CRUD e perfil por empresa; 01, **Refatorar** preservando cadastro. | `deletarUsuario` retorna objeto completo ao inativar, incluindo hash; `alterarStatusUsuario` reativa sem validar limite, ao contrário de `atualizarUsuario`; perfil atualiza dados de usuário antes de negar alteração de empresa a não admin. Selecionar campos seguros e transacionar/validar antes; testar sigilo, limite, rollback e acesso cruzado. |
| `whatsappController.js` `salvarConfiguracaoWhatsApp`/`testarConfiguracaoWhatsApp`/`listarMensagensWhatsApp` | Configura Graph por empresa, oculta token criptografado na resposta; 08, **Reaproveitar com adaptações** da gestão e **Substituir** adaptador Graph pela Evolution já definida. | Teste cria mensagem pendente antes de envio e erro não atualiza registro; proteger credenciais, estados e tenant; testar falha, concorrência e não exposição. |
| `whatsappService.js` `enviarMensagemAgendamento`/`enviarTemplateWhatsApp` | Verifica opt-in, limite e existência antes de enviar Graph; 08, **Substituir** integração, aproveitar normalização quando validada. | Busca e criação não são atomicamente únicas; falha remota incerta pode duplicar; fila persistente e reconciliação. Testar corrida, timeout, consentimento e versões Evolution. |
| `comprovanteService.js` `gerarComprovanteVenda`/`gerarComprovantePagamentoConta`/`imprimirTermico` | Gera PDF/texto e impressão opcional; 02/06, **Reaproveitar com adaptações**. | Fuso fixo e arquivo temporário com nome baseado em milissegundo; chamadas sem PDF não imprimem; proteger dados temporários e testar paralelismo, falha, ambiente e saída sem impacto financeiro. |
| `scripts/criar-plataforma-usuario.js` | Lê variáveis, verifica usuário e cria owner com hash; 01, **Reaproveitar com adaptações**. | Não executar agora; controlar segredo e auditoria, concorrência de criação e privilégio operacional; testar variáveis ausentes, duplicidade e ambiente isolado. |


## Continuação 00.3 — lote 2: componentes (12 arquivos)

Todos em `frontend/src/components/`, leitura integral; estado após lote: 110 integrais, 6 parciais e 30 não analisados. Componentes são candidatos a **Reaproveitar com adaptações**, sem afirmar funcionamento.

| Arquivo / função | Evidência e destino | Adaptação, risco e testes |
|---|---|---|
| `BrandLogo.jsx` `BrandLogo` | variantes e imagens de marca; layout 01/09 | adequar identidade, direitos/alt; testar variantes e responsividade. |
| `CampoInput.jsx` `CampoInput` | input controlado e label; formulários 01–09 | label não possui associação por id; adicionar acessibilidade; testar teclado, erro e disabled. |
| `CampoSelect.jsx` `CampoSelect` | select controlado mapeia opções; formulários 01–09 | associar label, validar opção ausente e teclado. |
| `CampoTextarea.jsx` `CampoTextarea` | textarea controlada; formulários 01–09 | associar label; testar limites, erro e acessibilidade. |
| `ClienteSearchSelect.jsx` `ClienteSearchSelect` | filtra lista local e permite limpar cliente; 01/06 | listas extensas/teclado e acessibilidade de combobox; testar seleção, limpeza, busca e tenant dos dados de origem. |
| `Modal.jsx` `Modal` | diálogo visual responsivo com fechar; 01–09 | falta semântica de diálogo, foco preso/retorno e Escape; testar acessibilidade e mobile. |
| `ModalAviso.jsx` `ModalAviso` | confirmação/aviso sobre Modal; 01–09 | herda limites de foco e necessita ação segura; testar cancelar, confirmar e acessibilidade. |
| `PaginacaoLista.jsx` `PaginacaoLista` | limita navegação entre páginas, opções de tamanho; 01–09 | tratar paginação zero/inválida e resposta do servidor; testar limites e troca de tamanho. |
| `PermissaoRoute.jsx` `PermissaoRoute` | redireciona por permissão no cliente; 01 | proteção de UI não é autorização; exigir servidor e testar acesso direto e revogação. |
| `ResumoCard.jsx` `ResumoCard`/`inferirIcone` | mostra indicador e escolhe ícone por texto; 07 | chave calendar não existe em ICONS, usa fallback; testar indicadores e valores reais reconciliados. |
| `Sidebar.jsx` `Sidebar` | navegação e condicionais por permissão/localStorage; 01/09 | tratar JSON inválido, sincronizar sessão e não confiar no menu como segurança; testar mobile e rotas diretas. |
| `StatusBadge.jsx` `StatusBadge` | rótulos de estados de contas/transações/agenda; 01–09 | adequar enums ao Arena, testar estados desconhecidos e contraste. |


## Continuação 00.3 — lote 3: páginas de identidade e equipe (6 arquivos)

Leitura integral em `frontend/src/pages/`; total: 116 integrais, 5 parciais, 25 não analisados. Classificações são candidatas e testes planejados.

| Arquivo e função | Evidência, destino e classificação | Adaptações, riscos e testes |
|---|---|---|
| `AcessoNegado.jsx` `AcessoNegado` | Mensagem e retorno ao dashboard, 01; **Reaproveitar com adaptações** | ajustar rota de retorno ao perfil, testar navegação e acessibilidade. |
| `EsqueceuSenha.jsx` `handleSubmit` | POST recuperação e mostra mensagem, 01; **Reaproveitar com adaptações** | label associado, resposta uniforme e erro; testar enumeração pelo backend, teclado e mensagens. |
| `PlataformaLogin.jsx` `handleLogin` | autentica plataforma e armazena token no localStorage, 01; **Refatorar** | isolar e proteger sessão, limpar refresh anterior; testar troca entre sessões e privilégio. |
| `CadastroEmpresa.jsx` `handleCadastro` | envia registro e registra resposta no console, que pode conter tokens; 01; **Refatorar** | remover log sensível, validar uso do registro público e acessibilidade; testar falhas e ausência de tokens no console. |
| `Comissoes.jsx` `carregarComissoes`/`resumo` | lê e apresenta comissões de funcionários por período, 04; **Reaproveitar com adaptações** | cálculo e modelo do professor aguardam aprovação; tratar erro e datas/fuso, testar permissões e valores. |
| `Usuarios.jsx` `carregarUsuarios`/`criarUsuario`/`deletarUsuario` | lista, cria e remove usuário; 01; **Reaproveitar com adaptações** | preservar autorização no backend, confirmação acessível e feedback de erro; testar remoção com histórico e restrições. |


## Continuação 00.3 — lote 4: navegação e configurações (10 arquivos)

Leitura integral, sem execução; estado: 126 integrais, 4 parciais, 16 não analisados.

| Arquivo / componente | Evidência, classificação e destino | Riscos, adaptações e testes |
|---|---|---|
| `frontend/src/App.jsx` `App` | React Router e lazy load, guardas visuais, rota WhatsApp apenas PrivateRoute; 01/09, **Reaproveitar com adaptações** | autorização final da API, estados e rotas novas; testar navegação por perfil e acesso direto. |
| `frontend/src/main.jsx` | monta App em StrictMode; 09, **Reaproveitar com adaptações** | testar inicialização, efeitos duplicados em desenvolvimento e PWA futura. |
| `frontend/src/layouts/AppLayout.jsx` `AppLayout`/`logout` | carrega perfil no foco, estado local de menus e limpa tokens no logout; 01/09, **Reaproveitar com adaptações** | logout local não comprova revogação no servidor; testar expiração, troca de usuário, foco e mobile. |
| `frontend/src/index.css` | Tailwind e tamanho de fontes móveis; 09, **Reaproveitar com adaptações** | testar legibilidade, overflow e acessibilidade. |
| `frontend/src/App.css` | estilos de template não importados pelo ponto de entrada lido; 09, **Não aplicável** ao fluxo atual como componente reutilizável | confirmar imports em revisão global; não apagar. |
| `frontend/README.md` | documentação genérica React/Vite; 00, **Reaproveitar com adaptações** | substituir instruções genéricas por documentação própria após aprovação; verificar comandos. |
| `.gitignore`, `frontend/.gitignore`, `src/.gitignore` | regras para dependências, builds e `.env`; 00, **Reaproveitar com adaptações** | `.env` literal não cobre todas variantes; revisar políticas sem copiar segredos e testar `git check-ignore` em ambiente autorizado. |
| `prisma/migrations/migration_lock.toml` | provider PostgreSQL; 00, **Reaproveitar com adaptações** | gerar controle para novo histórico somente após decisão e autorização; não executar migrations. |


## Continuação 00.3 — lote 5: ficha de cliente (2 arquivos)

Leitura integral; 128 integrais, 4 parciais e 14 não analisados.

| Arquivo / função | Evidência, destino e classificação | Adaptações, riscos e testes |
|---|---|---|
| `frontend/src/pages/ClienteDetalhe.jsx` `carregarCliente`/`carregarAgendamentosCliente` | obtém lista inteira de clientes e filtra ID no cliente, consulta agenda; 01/03, **Reaproveitar com adaptações** | buscar detalhe autorizado, tratar falha de permissão como erro e status inativo; testar listas grandes, acesso cruzado e estados. |
| `frontend/src/pages/ClienteFinanceiro.jsx` `carregarDados`/`registrarPagamento` | mostra histórico e envia pagamento para uma conta; 02/06, **Reaproveitar com adaptações** | refletir alocações e pagamentos integrais reais; não há bloqueio local de submissão repetida nem idempotência observada. Testar repetição, permissão e conciliação. |


## Continuação 00.3 — lote 6: locks gerados (2 arquivos)

Análise estruturada com parser JSON percorreu todas entradas, comparou dependências de raiz com os manifests e classificou origens e presença de integridade. Estado: 130 analisados integralmente ou por método adequado, 2 parciais, 14 não analisados.

| Arquivo | Evidência, classificação e destino | Limitações e testes necessários |
|---|---|---|
| `package-lock.json` | lockfile v3; 298 entradas incluindo raiz, 297 resoluções HTTPS no registro npm; todas as resolvidas têm integrity; raiz coincide com `package.json`. 00, **Reaproveitar com adaptações** como insumo de versões, não copiar cegamente. | Não verifica vulnerabilidades, conteúdo baixado, assinaturas ou transitive suitability; antes de instalar em ambiente independente, revisar pacotes e licenças e executar varredura autorizada. |
| `frontend/package-lock.json` | lockfile v3; 275 entradas incluindo raiz, 274 resoluções HTTPS no registro npm; todas as resolvidas têm integrity; raiz coincide com `frontend/package.json`. 00/09, **Reaproveitar com adaptações** como insumo. | Mesmas limitações; validar compatibilidade Node, dependências transitivas e build sem usar ambiente de produção. |

Não foi feito acesso à rede, instalação ou execução do npm. Integridade declarada não prova ausência de código malicioso ou falhas conhecidas.


## Continuação 00.3 — lote 7: empresa e WhatsApp (2 arquivos)

Leitura integral; 132 integrais, 2 parciais e 12 não analisados.

| Arquivo/função | Evidência, destino, classificação | Adaptações, riscos e testes |
|---|---|---|
| `frontend/src/pages/Empresa.jsx` `carregarEmpresa`/`salvarEmpresa` | usa `/perfil` e restringe edição visual por papel; 01, **Reaproveitar com adaptações** | exigir autorização no backend e validar campos; testar perfil sem permissão, tenant, falha e mobile. |
| `frontend/src/pages/WhatsAppConfig.jsx` `carregar`/`salvar`/`testar` | configuração Graph, lista mensagens e coleta token sem persistir no estado após salvar; 08, **Reaproveitar com adaptações** da tela e **Substituir** campos específicos Graph conforme Evolution aprovada | chamadas de carregar capturam erros retornando estado vazio, ocultando falha ou acesso negado; remover preço/limite presumidos e proteger credenciais; testar falhas, estado incerto, isolamento e autorização. |


## Continuação 00.3 — lote 8: perfil e plataforma (2 arquivos)

Leitura integral; 134 integrais, zero parciais e 12 não analisados.

| Arquivo / função | Evidência, destino e classificação | Adaptações, riscos e testes |
|---|---|---|
| `frontend/src/pages/Perfil.jsx` `carregarPerfil`/`confirmarAlteracaoNome`/`salvarSenha` | consulta e atualiza perfil, solicita senha atual; 01, **Reaproveitar com adaptações** | fortalecer política de senha e revogação no servidor, tratamento de JSON local e acessibilidade do modal; testar sessão, erro e alteração simultânea. |
| `frontend/src/pages/PlataformaEmpresas.jsx` `carregarEmpresas`/`salvarEmpresa`/`salvarResetSenha` | administra empresas e planos via API da plataforma; 01, **Reaproveitar com adaptações** | não presumir preços ou limites da referência, confirmação/auditoria de reset e separação de papéis; `CampoInput` não repassa `min` informado pela tela. Testar validação no backend, reset e suspensão. |


## Continuação 00.3 — lote 9: relatório (1 arquivo)

`frontend/src/pages/Relatorio.jsx` `carregarRelatorio`/`limparFiltros` carrega indicadores e pagina em memória transações e vendas; 07, **Reaproveitar com adaptações**. Depende da API de relatório e de valores de origem corretos; falhas são apenas registradas no console e a lista inteira chega ao navegador. Planejar paginação no servidor, feedback de erro e reconciliação dos indicadores; testar filtros, desconto, grandes volumes, tenant e permissão. Leitura integral; estado após lote: 135 integrais, zero parciais e 11 não analisados.


## Continuação 00.3 — lote 10: dashboards (2 arquivos)

Leitura integral; 137 integrais, zero parciais, 9 não analisados.

| Arquivo/função | Evidência, destino e classificação | Riscos, adaptações e testes |
|---|---|---|
| `frontend/src/pages/Dashboard.jsx` `carregarResumo`/`AlertaOperacionalCard` | combina dados de clientes, cobranças, vendas e alertas, 07, **Reaproveitar com adaptações** | falha dos alertas vira lista vazia e pode exibir operação sem alertas; depende da autorização granular do endpoint. Testar falhas, permissões, isolamento e indicadores. |
| `frontend/src/pages/DashboardFInanceiro.jsx` `carregarDados`/`DashboardFinanceiro` | apresenta resultado da API e gráficos; 07, **Reaproveitar com adaptações** | rotula saldo de caixa como lucro e aceita valores derivados sem reconciliação; tratar JSON local inválido e falha de API. Testar comparações por período, fonte e permissões. |


## Continuação 00.3 — lote 11: vendas (1 arquivo)

`frontend/src/pages/Vendas.jsx` `adicionarItem`/`salvarVenda`/`Carrinho` implementa venda e carrinho responsivo, consulta listas inteiras e envia uma forma de pagamento; 06, **Reaproveitar com adaptações** da interface e **Refatorar** integração comercial para comandas/rateio. `descricaoConta` é enviada mas não consumida pelo controller de venda inspecionado; cálculos usam Number e proteção `salvando` não é idempotência de servidor. Testar centavos, formas múltiplas, estoques simultâneos, falhas e duplo envio. Leitura integral; estado: 138 integrais, zero parciais e 8 não analisados.


## Continuação 00.3 — lote 12: agendamentos (1 arquivo)

`frontend/src/pages/Agendamentos.jsx` `carregarAgendamentos`/`salvarAgendamento`/`concluirAgendamento` e visões mês/semana/dia/lista mostram agendamentos por horário/profissional; 03, **Reaproveitar com adaptações** as visões e **Refatorar** fluxo para quadra, intervalos, recorrência e sinal. Conversões usam fuso local do navegador e botão de conclusão depende do backend para concorrência; calendário usa slots horários e não comprova disponibilidade. Testar fuso, reservas sobrepostas, permissões e reenvio. Leitura integral em trechos sobrepostos após saída truncada; 139 integrais, zero parciais e 7 não analisados.


## Continuação 00.3 — lote 13: clientes (1 arquivo)

`frontend/src/pages/Clientes.jsx` `carregarClientes`/`salvarNovoCliente`/`confirmarExclusaoComSenha` possui busca paginada, edição e opt-in; 01, **Reaproveitar com adaptações**. Checkbox de autorização inicia marcado; política e evidência de consentimento precisam revisão. Fluxo de confirmação por senha pressupõe resposta `temContasPendentes`, não identificada no controller lido, que inativa cliente com histórico; alinhar contrato e texto. Testar identidade, opt-in, resposta de exclusão, tenant e acessibilidade. Leitura integral; 140 integrais, zero parciais e 6 não analisados.


## Continuação 00.3 — lote 14: contas (2 arquivos)

Leitura integral; 142 integrais, zero parciais e 4 não analisados.

| Arquivo/função | Evidência, destino e classificação | Adaptações, riscos e testes |
|---|---|---|
| `frontend/src/pages/ContasReceber.jsx` `carregarDados`/`salvarNovaConta`/`registrarPagamento` | lista paginada, criação e baixa de uma conta por vez; 02, **Reaproveitar com adaptações** | Number, ausência de trava de envio e chave idempotente; tratar valores/erros e alocação múltipla no backend. Testar duplicação, concorrência, tenant e permissão. |
| `frontend/src/pages/ContasPagar.jsx` `carregarContas`/`salvarConta`/`registrarPagamento`/`confirmarCancelamento` | fluxo de despesas com permissões visuais; 02, **Reaproveitar com adaptações** | não depende de fornecedor, mas usa Number e não impede reenvio; manter confirmação/auditoria no servidor. Testar cancelamento, pagamento parcial, repetição e autorização. |


## Continuação 00.3 — lote 15: transações e serviços (2 arquivos)

Leitura integral; 144 integrais, zero parciais, 2 não analisados.

| Arquivo/função | Evidência, destino e classificação | Adaptações, riscos e testes |
|---|---|---|
| `frontend/src/pages/Transacoes.jsx` `carregarTransacoes`/`criarTransacao`/`estornarTransacao` | lista e totaliza no navegador, permite cancelamento e estorno; 02, **Reaproveitar com adaptações** visual e **Refatorar** fluxo financeiro | Number, sem idempotência e paginação apenas local; ações dependem de autorização e atomicidade no backend. Testar estorno, duplo envio, permissão e reconciliação. |
| `frontend/src/pages/Servicos.jsx` `carregarServicos`/`salvarNovoServico`/`salvarEdicaoServico` | CRUD, preço e comissão por serviço; 04, **Reaproveitar com adaptações** | não presumir regra de comissão de professor, implementar validação/precisão no servidor; testar preço, vigência, tenant e mobile. |


## Continuação 00.3 — lote 16: produtos (1 arquivo)

`frontend/src/pages/Produtos.jsx` `carregarProdutos`/`salvarNovoProduto`/`salvarEdicaoProduto` exibe catálogo paginado e edita diretamente o estoque; 05, **Reaproveitar com adaptações** cadastro e **Refatorar** movimentação de estoque. Ao abrir edição, estoque numérico zero é falsy e ao salvar sem alteração é enviado como null, alterando o significado de estoque controlado; substituir por movimento auditado e tratar zero explicitamente. Testar zero/null, histórico, permissões e concorrência. Leitura integral; 145 integrais, zero parciais e um não analisado.


## Continuação 00.3 — lote 17: equipe (1 arquivo)

`frontend/src/pages/Equipe.jsx` `salvarUsuario`/`alternarStatus`/`alterarPermissao` oferece edição de papel e permissões e reativação pela rota PATCH; 01, **Reaproveitar com adaptações** da interface e **Refatorar** contrato de autorização. O backend `usuarioController.js` `atualizarUsuario` aceita `role` e `permissoes` para o próprio usuário quando autorizado a editar equipe; `permitirPermissao` concede bypass ao papel admin. Assim, conceder `usuarios.editar` a um funcionário pode permitir sua promoção a admin: vulnerabilidade potencial de escalada que precisa ser confirmada por teste isolado e corrigida antes de reaproveitar. A rota PATCH de reativação também não aplica limite já registrado. Testar autogestão, criação/alteração de admin, limite de usuários, auditoria, tenant e acessibilidade. Leitura integral; estado: 146 integrais ou método adequado, zero parciais e zero não analisados.

## Encerramento da inspeção estática e limites

Os 160 arquivos rastreados foram inventariados: 146 analisados integralmente ou pelo método adequado aos dois locks gerados e 14 não aplicáveis individualmente justificados. A matriz anterior e lotes 1–17 classificam os componentes analisados; classificações são recomendações sujeitas a revisão, não garantia de prontidão nem prova de ausência de falhas. A auditoria de arquivos rastreados no commit indicado está concluída neste escopo estático; não abrange histórico Git, arquivos ignorados/não rastreados, conteúdo de pacotes externos, infraestrutura, dados reais, segredos em ambientes externos, análise de CVEs ou execução funcional. Testes de segurança, concorrência, isolamento, integração e regressão, além de validação de dependências, permanecem pendentes em ambiente independente autorizado. Nenhum segredo foi reproduzido. A confirmação de estado Git dos dois projetos e `git diff --check` é registrada em progresso. O módulo 00 permanece EM ANDAMENTO; arquitetura e modelagem aguardam revisão e aprovação, ambiente/banco e baseline ainda não foram preparados.

Varredura adicional de padrões em texto rastreado: leitura local de caminhos do `git ls-files`, excluindo imagens `.png`/`.svg`, com expressões para cabeçalhos de chave privada, alguns prefixos conhecidos de token e atribuições literais sensíveis na mesma linha; zero correspondências nesses padrões específicos. O fallback de `src/utils/crypto.js` já identificado não é capturado por essa expressão de atribuição em mesma linha. A varredura é heurística, não examina histórico, ignorados, binários ou credenciais armazenadas externamente e não autoriza declarar ausência de segredos. Nenhum valor foi impresso ou copiado.
