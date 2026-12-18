# Arquitetura proposta — módulo 00

Laura e Alan aprovaram a arquitetura, stack e núcleo de dados, com modelagem progressiva por domínio. `spec.md` prevalece; sequência e dependências são as de `plano-implementacao.md`. O histórico de propostas abaixo deve ser lido à luz da aprovação registrada em `decisoes-tecnicas.md`; detalhes futuros ainda exigem revisão.

## Organização e limites

Monólito modular: HTTP → autenticação/contexto da empresa → autorização por ação → validação → serviço de domínio → transação/repositório Prisma → PostgreSQL. Controllers traduzem HTTP, não contêm regra financeira; serviços de domínio são responsáveis pelos invariantes. Comunicação síncrona por interfaces internas explícitas; eventos persistidos em outbox na mesma transação para efeitos externos. Erros de validação, conflito e autorização têm códigos estáveis; falhas internas recebem ID de correlação e logs estruturados sem dados pessoais ou segredos. Não revelar existência de objetos de outra empresa.

| Módulo do plano | Responsabilidade e fronteira | Dependências |
|---|---|---|
| 00 | auditoria, ambiente independente e baseline | nenhuma |
| 01 plataforma, empresa, identidade, clientes | assinatura SaaS, usuários, permissões, cadastro único e auditoria; professor é pessoa sem login | 00 |
| 02 financeiro e caixas | única cobrança, pagamentos, alocações, créditos, estornos, contas a pagar, sessões de caixa | 01 |
| 03 quadras, modalidades, preços, agenda | intervalos, recorrência/exceções, sinal e cancelamento; delega cobrança ao 02 | 01, 02 |
| 04 associações, alunos, professores | planos, grupos, matrículas, mensalidades e remuneração; ocupa agenda e solicita cobrança | 02, 03 |
| 05 produtos, estoque, mesas | catálogo, movimentos e disponibilidade física; sem fornecedor | 01 |
| 06 comandas, rateio, ficha, Day Use | itens, participantes, fechamento e reabertura; usa 02 e 05; ficha é consulta; agenda/aulas quando vinculadas | 02, 03, 04, 05 |
| 07 dashboard e relatórios | projeções por empresa e período de dados de origem; vendido, recebido e aberto separados | 02, 04, 06 |
| 08 Evolution e automações | conexões por empresa, mensagens e jobs persistentes; falha externa não desfaz negócio | 01, 02, 03, 04, 06 |
| 09 PWA e homologação | experiência mobile, instalação, segurança, restauração e publicação autorizada | 01–08 |

Sequência numérica é recomendada e nenhuma etapa inicia com dependências incompletas. Serviços de domínio nunca escrevem diretamente em tabelas de outro domínio fora de contratos explícitos; nas operações atômicas compartilham contexto transacional e registram origem única. Consultas de relatórios não geram lançamentos.

## Segurança e operação

Contexto de empresa vem da identidade autenticada, nunca do corpo da requisição. Verificar usuário ativo, assinatura e permissão em cada operação, inclusive IDs e relações; FKs compostas por empresa complementam filtros. Superadmin é identidade separada; suporte a dados operacionais somente com autorização e auditoria. Recomenda-se sessões curtas e refresh rotativo/revogável, cookies HttpOnly/Secure/SameSite e proteção CSRF quando aplicável; proteção XSS, CSP, hash de senha adequado, rate limiting, validação de entrada e HTTPS. Escolha de sessão depende de aprovação técnica. Auditoria registra ator, empresa, ação, objeto, horário, motivo e correlação, sem segredos, em transação com ação crítica; restringir leitura e retenção conforme política aprovada.

Ambientes desenvolvimento, testes e produção independentes, banco e credenciais distintos; menor privilégio, configurações validadas na inicialização e segredos apenas no servidor/gestor de segredos. Backups criptografados, automatizados e monitorados, cópia isolada, exercícios de restauração em ambiente separado; RPO/RTO, retenção e responsabilidade são pendentes. Monitorar latência, erros, conflitos, jobs, filas e backups sem expor PII. Deploy somente autorizado. Migrations futuras versionadas e revisadas, sem execução nesta etapa. PWA com manifesto e service worker; cache apenas de ativos públicos versionados, sem respostas sensíveis ou mutações offline por padrão; testar instalação em navegadores compatíveis.

## Evolution API e jobs

Versão, modo e garantias da instalação são desconhecidos. Adaptador exclusivamente no servidor por empresa, armazenando referência de instância, URL autorizada e segredo cifrado com chave externa e rotação. Provisionamento/QR, status e webhooks dependem da versão e do mecanismo de autenticação efetivamente suportado; validar assinatura ou segredo, transporte, associação instância–empresa, replay e ID do evento conforme capacidades verificadas; se não houver autenticação adequada, não expor webhook até definir proteção. Nenhuma conexão realizada.

Outbox transacional e job persistente em PostgreSQL são recomendação inicial sem nova infraestrutura; worker separado logicamente, pode ser processo da mesma aplicação. Chave única por empresa/tipo/origem/destinatário/janela, claim com lock e lease, tentativas com backoff, limite, estado e fila de falhas, monitoramento e recuperação após interrupção. Revalidar saldo, consentimento, horário e conexão imediatamente antes do envio. Templates e regras por arena cobrem mensalidades, fiado, pagamentos, reservas, vencimentos e aniversários. Eventos recebidos têm chave única e histórico, rejeitando duplicatas. Limites configuráveis por arena e capacidade real do canal.

A unicidade local evita duplicação interna, mas timeout após aceitação remota deixa resultado indeterminado: não reenviar cegamente; consultar/reconciliar por identificador se a versão permitir, senão manter estado incerto para decisão operacional. Entrega exatamente uma vez não pode ser garantida sem suporte do provedor. Desconexão pausa, alerta e preserva pendências; na retomada revalidar elegibilidade e expiração. Disponibilidade, bloqueios e compatibilidade oficial do canal permanecem riscos.


## Estrutura adotada — módulo 01

O Alla Arena utiliza um monólito modular organizado
em camadas, seguindo o padrão estrutural do Alla Gestão,
com implementação, repositório e banco independentes.

```text
AllaArena/
├── src/
│   ├── config/
│   ├── controllers/
│   ├── middlewares/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── validators/
│   ├── app.js
│   └── server.js
├── frontend/
│   └── src/
│       ├── components/
│       ├── layouts/
│       ├── pages/
│       ├── routes/
│       ├── services/
│       ├── utils/
│       ├── App.jsx
│       ├── ArenaPanel.jsx
│       ├── PlatformPanel.jsx
│       ├── index.css
│       └── main.jsx
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── scripts/
├── tests/
├── docs/
├── AGENTS.md
├── README.md
└── package.json
```

### Responsabilidades do backend

- config: configuração e validação do ambiente.
- controllers: tratamento das requisições e respostas HTTP.
- middlewares: autenticação, autorização, CSRF e erros.
- routes: definição dos endpoints e permissões.
- services: regras de negócio, transações e persistência.
- utils: funções auxiliares reutilizáveis.
- validators: validação e normalização de entradas.
- app.js: configuração e composição da aplicação Express.
- server.js: inicialização e encerramento da aplicação.

### Responsabilidades do frontend

- components: componentes reutilizáveis da interface.
- layouts: estruturas compartilhadas de apresentação.
- pages: telas específicas de cada funcionalidade.
- routes: navegação e proteção de rotas.
- services: comunicação com a API.
- utils: funções auxiliares e permissões.
- App.jsx: composição principal da aplicação.
- ArenaPanel.jsx: organização do painel operacional.
- PlatformPanel.jsx: organização do painel SaaS.
- index.css: estilos globais e identidade visual.
- main.jsx: inicialização do React.

### Diretrizes de implementação

- Preservar a separação entre os domínios comerciais.
- Concentrar regras de negócio nos services.
- Definir permissões explicitamente nas rotas protegidas.
- Obter o contexto empresarial da sessão autenticada.
- Manter identidades operacionais e de plataforma separadas.
- Reutilizar componentes sem duplicar regras de negócio.
- Criar novas estruturas somente quando necessárias.
- Preservar transações, auditoria e isolamento multiempresa.
- Modelar progressivamente os módulos futuros.

As antigas pastas src/http e src/modules foram
removidas após a migração dos componentes e imports.

A organização em camadas não altera as fronteiras
dos domínios nem as dependências do plano de implementação.

## Complemento 00.2: SaaS, Evolution e preparação futura

Plano comercial SaaS é global e versionado, diferente de plano de associação por arena. Assinaturas vinculam empresa e versão contratada, vigência, vencimento, limites e eventos de suspensão/reativação. A política de suspensão, cobrança e limites requer decisão; não presumir exclusão de dados. Remuneração do professor possui cálculo por competência, aprovação e vínculo à conta a pagar, com base ainda pendente. Day Use e associação individual são descritos como alternativas condicionadas em `modelo-dados.md`, sem mudar RN02.

A Evolution API está aprovada; alternativas **internas à Evolution**, a verificar na versão efetivamente instalada: conexão por sessão/QR quando suportada e modo integrado a canal oficial quando a edição e configuração o oferecerem. Não se afirma suporte ou equivalência oficial sem documentação da versão, credenciais e arquitetura efetiva. Comparar capacidade de autenticação webhook, status, recibos, limites, templates, idempotência, operação e termos do canal; identificar versão, edição, modo, hospedagem, fluxo de QR, mecanismo de webhook e garantias de entrega antes de desenhar o adaptador específico. Risco de bloqueio/desconexão e incerteza após timeout varia conforme modo; não substituir Evolution.

Proposta para revisão da SPEC, **sem editá-la**: esclarecer na seção 7 que a integração usa Evolution API e que a exigência de canal oficial se aplica ao modo de conexão escolhido, especificando se modo não oficial é permitido; manter RF25 e registrar condições de operação aprovadas. Essa redação não resolve a escolha nem autoriza exceção sem Laura e Alan.

### Planejamento para concluir módulo 00 em sessão futura

Após autorização explícita para preparação e aprovação aplicável, definir ambiente independente, versões de Node/npm/PostgreSQL/Prisma, diretório e banco descartável, dados sintéticos e variáveis locais sem segredos reais. Exemplos de comandos **planejados, não executados**: `node --version`, `npm --version`, `psql --version`, `npm ci`, `npm ci --prefix frontend`, `npx prisma validate`, `npx prisma migrate status`, `npm test`, `npm run lint --prefix frontend`. `npm ci` e scripts só após autorização, revisão de dependências/lock e em cópia independente; não executar scripts contra a referência. `migrate status` requer DATABASE_URL explicitamente apontando ao banco isolado; não executar enquanto não houver banco autorizado. O script `test` da referência termina com erro e não é baseline; é necessário criar uma suíte real após autorização de código. Para banco novo, definir previamente procedimento local descartável, usuário de menor privilégio e confirmação de destino; não fornecer conexão de produção nem executar SQL agora. A estratégia de migrations do Arena deve ser aprovada antes de criar/aplicar qualquer migration. Registrar versões, comandos, resultados, isolamento, integridade da referência e testes unitários/integração/regressão em progresso; validar restauração no ambiente de homologação apropriado. Não avançar ao módulo 01 enquanto critérios e aprovações não forem atendidos.

## Consolidação para aprovação — transição de estratégia

**Proposta de trabalho, aguardando Laura e Alan.** O Alla Arena é produto independente; a auditoria estática registrada encerra a investigação geral no escopo declarado. Consultar a referência apenas quando um componente relevante oferecer benefício concreto, revisando suas dependências, riscos e testes antes de qualquer reaproveitamento. A autorização comercial já registrada não é aprovação de código específico.

Recomenda-se aprovar agora o monólito modular e o núcleo descrito abaixo, mantendo PostgreSQL/Prisma e Evolution API conforme escopo já definido. Node/Express e React/Vite são a recomendação para reduzir mudança tecnológica, sujeitos à escolha dos responsáveis e à validação das versões. Backend na raiz, frontend separado e estrutura sugerida anteriormente permanecem proposta lógica, não reorganização autorizada.

- **Fronteira SaaS e identidade:** Empresa é o limite de dados operacionais; usuários individuais e permissões são verificados no backend em cada ação. Plataforma possui identidade separada; acesso operacional de suporte exige autorização e auditoria. Plano SaaS e assinatura são distintos de planos de associação.
- **Núcleo financeiro:** cada cobrança tem origem identificável e destino; pagamentos efetivos são eventos próprios, com alocações a cobranças. Caixa registra entrada/saída efetiva; crédito, estorno e devolução referenciam operação original. Ficha individual consulta esses registros e não mantém saldo financeiro paralelo.
- **Integração e integridade:** todos os domínios chamam o núcleo financeiro por contratos internos; compartilham transação quando a operação exige atomicidade. Empresa é validada também nas relações, com FKs compostas onde cabíveis. Decimal, chave idempotente, restrições de origem, controle de concorrência e trilha de auditoria são invariantes a preservar em todos os módulos.
- **Efeitos externos:** mensagens são processadas separadamente por mecanismo persistente e isolado por arena, após commit; falha da Evolution não desfaz pagamento. Detalhes do adaptador dependem da versão/modo efetivamente escolhidos.

A modelagem será progressiva: o mapa conceitual dos domínios e os invariantes estruturais são revisados agora; atributos, estados, constraints e fluxos específicos serão detalhados e aprovados **antes da implementação do respectivo módulo**, sem reduzir a cobertura da SPEC. A ordem e as dependências do plano permanecem: 01 depende de 00; 02 de 01; 03 de 01/02; 04 de 02/03; 05 de 01; 06 de 02/03/04/05; 07 de 02/04/06; 08 de 01/02/03/04/06; 09 de 01–08.

A SPEC exige planejamento e apresentação da arquitetura/modelagem; o plano exige proposta revisada, não especifica que todo o esquema físico dos módulos futuros esteja fechado no módulo 00. **Interpretação proposta:** o núcleo e os relacionamentos entre domínios devem estar revisados agora e cada domínio será detalhado antes de ser implementado. Não se identificou alteração normativa indispensável para essa interpretação; Laura e Alan devem confirmá-la. Se entenderem que a SPEC exige modelo físico completo antecipado, apresentar proposta de alteração para aprovação antes de mudar a SPEC.

### Preparação objetiva após aprovação e autorização específica

1. Confirmar versões e ferramentas de desenvolvimento/teste; manter repositório Arena e referência independentes e a referência somente de leitura.
2. Definir ambiente local e de teste isolados, segredos sintéticos fora do Git, PostgreSQL novo com usuário de menor privilégio e um mecanismo explícito de bloqueio a destinos de produção.
3. Após autorização para instalar dependências e criar ambiente/banco, preparar a estrutura aprovada e uma suíte baseline real; a referência tem `npm test` que falha por não haver suíte configurada e não constitui baseline aprovada.
4. Após autorização aplicável para código e migrations, criar e aplicar somente migrations revisadas no banco novo isolado; não executar scripts contra a referência. Executar testes unitários, integração PostgreSQL e regressão/interface aplicáveis; registrar comandos, ambiente e resultados reais.
5. Verificar referência intacta, rastreabilidade, testes executáveis e ausência de falha crítica; obter revisão/aprovação requerida antes de marcar módulo 00 concluído e autorizar 01. A restauração de backup deverá ser testada conforme o plano antes da publicação.

Nenhuma dessas operações foi executada nesta sessão. Aprovar arquitetura/modelo, autorizar preparação, autorizar implementação e satisfazer os critérios do módulo são atos distintos; a aprovação proposta não os presume.

## Fundação implementada — sessão 007

A estrutura inicial aprovada está em `src/config`, `src/http`, `src/server.js`, `prisma`, `tests` e `frontend`. O Express separa criação da aplicação e inicialização; lê configuração validada, restringe CORS, padroniza erros e registra mensagens sem conteúdo de exceções ou URLs. `/health` verifica o processo; `/health/database` executa `SELECT 1` via Prisma/adapter PostgreSQL e não expõe detalhes de falhas. SIGINT/SIGTERM fecham servidor e conexão. A página temporária consulta `/health`; não implementa domínios comerciais.

O Prisma 7 usa `prisma.config.js`, schema sem modelos e adapter `pg`; nenhuma migration foi criada. A URL é validada para localhost e o nome exclusivo de desenvolvimento ou testes, sem parâmetros de conexão adicionais. Conforme validação informada pelos responsáveis na sessão 008, os bancos e usuários independentes estão configurados, o acesso cruzado foi negado e o teste real de integração passou. A validação da URL é uma proteção adicional, não substitui as permissões do PostgreSQL. A configuração atual é restrita ao desenvolvimento local, não é configuração de produção.

## Módulo 01 em desenvolvimento

O schema agora contém os modelos do módulo 01 e três migrations incrementais; os registros anteriores descrevem a baseline histórica. Sessões opacas de arena e plataforma usam cookies distintos, hash no banco, expiração e CSRF, com autorização e escopo aplicados no backend. Perfis e permissões individuais têm negativa explícita prevalente; alterações de acesso revogam sessões. A criação e reativação de usuários serializam a contagem de ativos pela arena. Operações críticas implementadas gravam auditoria em transação. Essas propriedades devem continuar sendo verificadas nos testes e não substituem revisão de segurança.

O limitador usa contadores no PostgreSQL compartilhados entre instâncias e limpeza limitada de expirados. Recuperações respondem antes da busca e do envio para reduzir diferenças de tempo, e o SMTP implementado é restrito a captura local. A fila em memória não garante entrega após encerramento; capacidade sob carga, infraestrutura de produção, segredos e operação ainda exigem trabalho específico. O módulo permanece em desenvolvimento; consulte `progresso.md` para testes reais e pendências.


## Consolidação estrutural — módulo 01

Em 17/12/2026, foi consolidada a organização em camadas
do backend e frontend, seguindo o padrão estrutural
do Alla Gestão sem modificar o repositório de referência.

O frontend possui painéis independentes para plataforma
SaaS e operação da arena, com navegação por rotas,
layouts compartilhados e componentes reutilizáveis.

A autorização administrativa passou a utilizar permissões
explícitas em cada endpoint, eliminando a dependência
de comparações textuais com o caminho da requisição.

A sequência administrativa é:

1. Autenticação da sessão.
2. Validação CSRF para métodos de alteração.
3. Identificação do contexto empresarial.
4. Verificação da permissão específica da rota.
5. Execução do controller e service.

Foram aprovados testes de regressão contra variações
de maiúsculas, minúsculas e barras finais nas URLs
administrativas.

A suíte unitária e HTTP com dependências simuladas
possui 43 testes aprovados e nenhuma falha.

A homologação definitiva depende dos testes reais
de integração e da validação funcional do módulo 01.


## Complemento da arquitetura — 17/12/2026

Estrutura atual do backend:

- src/config
- src/controllers
- src/middlewares
- src/routes
- src/services
- src/utils
- src/validators
- src/app.js
- src/server.js

Estrutura atual do frontend:

- frontend/src/components
- frontend/src/layouts
- frontend/src/pages
- frontend/src/routes
- frontend/src/services
- frontend/src/utils

A função requireOperationalSubscription centraliza a
verificação de vigência. Operações comerciais futuras deverão
utilizá-la na transação correspondente, respeitando o lock
da arena e os controles de concorrência.

A função canManageUser centraliza a comparação da hierarquia
e das permissões efetivas para alterações administrativas.

### Padrão de interface mobile-first

As interfaces existentes e dos próximos módulos devem priorizar operação em celulares e adaptar-se a tablets e desktops. Utilizar a identidade visual da aplicação, componentes compartilhados, controles com área de toque adequada, formulários legíveis, navegação móvel e listagens responsivas. Apresentar valores apenas quando fornecidos por fonte confiável. Formulários e confirmações devem usar diálogos acessíveis quando apropriado; fluxos complexos podem permanecer em telas dedicadas. Alterações visuais preservam as permissões, contratos, validações e operações financeiras do servidor.
