# Módulo 01 — plano de implementação para aprovação

**Estado:** planejamento em desenvolvimento, sem autorização para código ou migrations nesta etapa. Módulo 00 concluído e homologado no commit `106d371`; execução do módulo 01 dependerá de autorização posterior e das decisões abaixo. A SPEC prevalece; este plano detalha o núcleo aprovado sem criar regras comerciais.

## Escopo e limites

- RF01, RNF01/02/05/06 e UC10: gestão de arenas, usuários, permissões individuais e assinaturas SaaS pelo superadmin; isolamento por empresa e identidade da plataforma distinta.
- RF02/RN01: cadastro único por arena de clientes, dados pessoais previstos na SPEC, status, observações e limite opcional de fiado; matrículas e associação coexistirão sobre o mesmo cliente nos módulos próprios. O histórico financeiro depende do módulo 02: preparar referência sem criar cobrança, ficha paralela ou dados financeiros fictícios.
- RF18: histórico auditável de operações críticas. Perfis operacionais configuráveis incluem proprietário, garçom, atendente, financeiro e estoque; professor não tem login próprio. Cliente não tem portal na primeira versão conforme `permissoes.md`.
- Recuperação de senha e sessões seguras completam identidade; telas responsivas cobrem esses fluxos. Não implementar agenda, mensalidades, estoque, comandas, pagamentos, notificações Evolution ou dashboard comercial. Assinatura SaaS é diferente de plano de associação; sem cobrança automática ou condições comerciais presumidas.
- Status, vigência, limites e suspensão de assinaturas, critério de identidade e regras de recuperação permanecem sujeitos às decisões no fim deste documento. Enquanto não aprovados, os fluxos afetados não serão tratados como concluídos.

## Modelo Prisma proposto

Os nomes e campos são lógicos; tipos, nulidade e índices finais serão revisados antes da migration. UUID é proposta técnica, não requisito de negócio. Instantes UTC, datas civis sem fuso e valores monetários `Decimal`, sem `Float`.

| Modelo | Responsabilidade e relações/integridade |
|---|---|
| `Empresa` | Raiz de isolamento da arena: ID, nome, situação e metadados aprovados. 1:N usuários, clientes e assinaturas. Configurações operacionais só quando os requisitos correspondentes forem detalhados. |
| `PlataformaUsuario` | Identidade individual global de plataforma, email normalizado, hash e estado; credenciais e autorização separadas da arena. Superadmin gerencia plataforma; nenhum acesso implícito aos dados operacionais. |
| `Usuario` | Conta individual vinculada a `empresaId`, nome, identificador de login, hash e estado; `UNIQUE(empresaId,id)` para referências empresariais. Política de email e acesso de uma pessoa a várias arenas permanece aberta; o núcleo aprovado é empresa 1:N usuário. |
| `Perfil` / `PerfilPermissao` / `UsuarioPermissao` | Perfis e catálogo de ações com escopo; vínculos/overrides por usuário/arena, unicidade composta e FKs empresariais; precedência de concessões e revogações definida antes de codificar. Não confiar no papel ou permissão enviados pelo cliente. |
| `Sessao` | Referência tipada ao ator de plataforma ou arena, identificador aleatório protegido, criação, expiração, revogação e informações mínimas necessárias; um ator válido por sessão. Mecanismo exato D18 pendente. |
| `RecuperacaoSenha` | Referência tipada ao ator, digest do token aleatório, expiração e consumo/revogação; único uso por atualização condicional atômica, sem token em logs. Entrega depende de canal aprovado. |
| `PlanoSaaS`, `VersaoPlanoSaaS`, `AssinaturaSaaS` | Plano global, versão histórica e vínculo da empresa à versão, vigência e estado conforme D17; histórico imutável/preservado, sem outro campo concorrente como fonte oficial. Evitar sobreposição e transições não definidas pela decisão. |
| `Cliente` | `empresaId`, nome completo, telefone WhatsApp, nascimento, cadastro, situação, observações e limite opcional `Decimal`; quais campos são obrigatórios e chave de identidade são parte da decisão D10, preservando os dados previstos pela SPEC. `UNIQUE(empresaId,id)`, índices por arena; uniqueness específico somente após definição. |
| `Auditoria` | Ator de plataforma ou usuário, contexto empresarial quando aplicável, ação, objeto, data, motivo quando exigido, correlação e resumo sanitizado; garantir ator válido e FKs de mesma empresa quando aplicável. Gravar atomicamente com a operação crítica e manter dados necessários ao histórico. |

Relacionamentos empresariais usam FKs compostas `(empresaId, id)` quando ambos os extremos são da arena; índices e restrições serão exercitados contra PostgreSQL real. Dados globais de plataforma requerem trilha própria sem empresa obrigatória. Acesso de suporte a dados de uma arena só mediante autorização específica e auditada, não por bypass de superadmin.

## Segurança e comportamento

1. Login e vínculo ativos; contexto da arena derivado da sessão autenticada e validado em cada requisição. Se houver seletor de arena, o ID recebido é apenas uma seleção a validar contra o vínculo, nunca prova de acesso. Listas, detalhes, mutações e relações aplicam filtro empresarial e permissão no servidor; negar por padrão e não revelar existência de objeto alheio.
2. Ações por permissão explícita e privilégios mínimos; garçom sem acesso administrativo, ajuste de estoque ou relatórios gerais. Nenhum usuário pode elevar o próprio papel ou delegar privilégio que não possa administrar; alteração de papel/permissão exige autorização específica, trilha e teste. Os direitos exatos configuráveis serão validados com os responsáveis, sem conceder por presunção.
3. Proposta D18: sessão opaca em cookie `HttpOnly`, `Secure` em HTTPS e `SameSite` apropriado, com expiração, rotação e revogação no servidor; proteção CSRF explícita e CORS restrito com credenciais. Prazo e eventual refresh serão definidos na aprovação técnica; ambiente local pode precisar de configuração HTTP isolada e explicitamente não produtiva. Não guardar tokens em `localStorage`; invalidar sessão no logout, troca de senha, desativação e alteração crítica de privilégio.
4. Senhas com Argon2id, salt e parâmetros calibrados; validação e rate limiting por identidade e IP sem facilitar enumeração; mensagens de login e recuperação uniformes. Política de senha, prazos e mecanismo de bootstrap do primeiro superadmin devem ser aprovados; nunca credencial padrão.
5. Recuperação: resposta pública uniforme; token aleatório de uso único com digest no banco, prazo e invalidação de sessões após troca, consumido atomicamente. Adaptador de entrega abstraído; em testes, transporte simulado sem envio real. Provedor/canal real e bootstrap ainda não estão definidos; não registrar token, link, senha, cookie nem dados pessoais em logs.
6. Auditoria transacional inclui alterações de arena/assinatura, acesso privilegiado autorizado, usuários, papéis, permissões, dados sensíveis de clientes, autenticação e recuperação nos eventos pertinentes; evitar payload completo, senhas, tokens e dados financeiros. Falhas de auditoria em ações críticas devem impedir o efeito.
7. Cadastro de cliente deve impedir duplicidade conforme D10, com revisão humana de ambiguidades; nome e telefone isolados não identificam com segurança uma pessoa. Limite de fiado é opcional e sua aplicação operacional pertence ao financeiro/comandas. Nenhuma regra de retenção, consentimento presumido ou exclusão de histórico deve ser inventada.

Referências de segurança para revisão: [OWASP autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) e [recuperação](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

## Endpoints e interfaces previstos

Rotas ilustrativas sujeitas à revisão de contratos, validação e permissões; não são APIs existentes. Usar paginação e payloads explícitos sem hash ou segredos.

| Grupo | Endpoints previstos | Interface |
|---|---|---|
| Sessão | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`; renovação somente se mecanismo aprovado a exigir | Login, saída, conta e troca de contexto autorizado quando aplicável. |
| Recuperação | `POST /auth/password/forgot`, `POST /auth/password/reset`, `POST /auth/password/change` | Solicitação, redefinição e alteração de senha, com feedback seguro. |
| Plataforma | `POST /platform/auth/login`, `POST /platform/auth/logout`, `GET /platform/auth/me`; `GET/POST /platform/arenas`, `GET/PATCH /platform/arenas/:id`; `GET/POST /platform/plans`, `GET/POST /platform/arenas/:id/subscriptions` e edição/transições após D17 | Acesso de plataforma separado, lista/cadastro/edição de arenas e gestão de planos/assinaturas conforme decisões. |
| Arena e usuários | `GET/PATCH /arena`, `GET/POST /users`, `GET/PATCH /users/:id`, `PATCH /users/:id/status`, `GET /roles`, `GET/PUT /users/:id/permissions` | Perfil da arena, usuários, inativação, perfis e permissões; controles visíveis não substituem checagem do servidor. |
| Clientes | `GET/POST /clients`, `GET/PATCH /clients/:id`, `PATCH /clients/:id/status` | Lista com busca e paginação, cadastro/edição, detalhe e situação; sem ficha financeira duplicada. |
| Auditoria | `GET /audit` e detalhe sujeito a política de acesso; consulta de plataforma separada | Histórico filtrável para usuários autorizados, com dados minimizados. |

Telas usáveis em celular e teclado, com rótulos, erros claros e estados de carregamento/vazio; a interface reflete permissões atuais e trata revogação sem prometer segurança pelo frontend. Não expor gestão de plano ou assinatura sem política D17 aprovada.

## Ordem e testes

1. Aprovar as decisões abaixo; confirmar baseline e destino isolado de testes. Detalhar schema/constraints e revisar migration **antes de executar**, com backup e operação não destrutiva autorizada. Não usar referência nem bancos reais em testes.
2. Implementar e testar identidade separada de plataforma/arena, sessões, recuperação, bootstrap seguro e middleware de autenticação/autorização/tenant; acrescentar teste com transporte de recuperação simulado.
3. Plataforma: criação atômica de arena e administrador inicial, planos e gestão de assinaturas segundo D17; auditoria de plataforma.
4. Arena: gestão de usuários, perfis, permissões e auditoria transacional; depois cliente único conforme D10 e histórico sem dados financeiros inventados.
5. Integrar telas responsivas, erros e permissões; executar regressão do módulo 00 e testes unitários, API, PostgreSQL isolado, concorrência e interface. Registrar resultados reais, validação e solicitar homologação antes do próximo módulo.

**Aceite mínimo:**

- Duas arenas com dados sintéticos: acesso cruzado negado em GET, busca/listagem, PATCH, status, relacionamentos e auditoria, mesmo alterando IDs/corpo; FKs compostas impedem vínculo cruzado diretamente no banco.
- Garçom negado em operações administrativas e financeiras gerais; usuário inativo, vínculo removido, arena/assinatura em estado bloqueante definido e permissão revogada não operam; usuário não escala ou atribui poderes indevidos; plataforma não lê operação sem suporte autorizado e auditado.
- Login, logout, expiração, CSRF, rotação/revogação e alteração de senha verificados; recuperação genérica para conta inexistente, token expirado/usado negado, concorrência consome uma vez e invalida sessões; sem credenciais em respostas ou logs.
- Clientes duplicados recusados ou resolvidos conforme D10 inclusive concorrência; nomes iguais de pessoas distintas não são confundidos. Limite opcional preserva centavos e ausência de limite não significa zero. Vínculos de aluno/associado e histórico financeiro real serão testados quando seus módulos existirem, sem declarar implementados agora.
- Operações críticas registram ator/contexto/data/ação/motivo aplicável; falha da auditoria reverte a mudança; leitura indevida e exposição de dados sensíveis negadas. Gestão SaaS preserva histórico e respeita D17.
- Navegação e formulários em tamanhos móveis, teclado e feedback de erros; testes automatizados de interface e API, integração em `alla_arena_test` com dados sintéticos, baseline 00 e regressão aprovados. O simples clique ou tela pronta não é aceite.

## Consulta seletiva à referência

Consulta baseada na auditoria concluída, sem copiar indiscriminadamente: `src/controllers/plataformaController.js` (transação de criação de empresa), `src/controllers/clienteController.js` (cadastro e escopo), `src/middlewares/auth.js` e permissões (ideias de isolamento a validar), `src/utils/pagination.js` (limite/paginação), `frontend/src/pages/Clientes.jsx`, `Equipe.jsx`, `PlataformaEmpresas.jsx` e `EsqueceuSenha.jsx` (fluxos e componentes). Confirmar nomes e inspecionar novamente apenas componentes efetivamente reutilizados antes de copiar ou adaptar. Revisar riscos documentados: tokens em `localStorage`/logs, recuperação sem uso único, escalada de papel, respostas com hash, validação ausente e consentimento pré-marcado. A classificação é candidata a reaproveitamento com adaptações, não aprovação de segurança.

## Decisões necessárias para os fluxos afetados

1. **D10 — cliente único:** qual identificador ou combinação é confiável por arena, como tratar ausência, candidatos ambíguos e unificação preservando histórico? Proposta: buscar candidatos, não presumir igualdade por nome/telefone e exigir revisão humana; a chave de bloqueio deve ser escolhida pelos responsáveis.
2. **D17 — assinatura SaaS:** quais estados, vigência e transições, limites e consequências de suspensão devem existir no módulo 01? Proposta: histórico por versão, alteração explícita e auditada, sem cobrança automática ou preços inventados; campos e bloqueios dependem da decisão.
3. **D18 — sessão/recuperação:** aprovam sessão opaca em cookie e revogação no servidor? Qual canal/provedor entrega a recuperação, como criar o primeiro superadmin e quais prazos/política de senha serão adotados? Desenvolvimento usa adaptador de teste; entrega real não é presumida.
4. **Identidade e permissões:** uma pessoa com acesso a mais de uma arena deve usar contas independentes por arena (núcleo aprovado) ou identidade única com vínculos? Como resolver precedência de permissões individuais sobre o perfil e quem pode atribuir administrador? Uma identidade global compartilhada alteraria o modelo aprovado e exige aprovação explícita.

Retenção, base legal e atendimento de direitos de dados pessoais precisam de definição antes de dados reais/publicação (D14); não há motivo para presumir políticas durante o planejamento. Outras decisões financeiras, de agenda e Evolution permanecem nos respectivos módulos.

## Aprovação de implementação — 15/12/2026

Laura aprovou a implementação e definiu as decisões D10, D17, D18 e de identidade/permissões conforme registro em `decisoes-tecnicas.md`. As perguntas e hipóteses anteriores ficam preservadas como histórico. Migrations devem ser revisadas e não destrutivas; testes automatizados usam exclusivamente `alla_arena_test`. O módulo não está concluído até comprovação dos critérios e homologação.
