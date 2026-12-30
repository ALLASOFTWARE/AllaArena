# Decisões e pendências — Alla Arena v0.3

## 1. Decisões confirmadas

- Nome oficial: Alla Arena.
- Sistema SaaS multiempresa.
- Reaproveitamento seletivo do código do Alla Gestão.
- Evolution API para integração com WhatsApp.
- Ausência de módulo de fornecedores.
- Compras registradas como despesas ou contas a pagar.
- Baixa de estoque no fechamento da comanda.
- Grupos fixos de associados, sem controle individual de frequência.
- Alunos sem controle de frequência.
- Professores sem acesso próprio ao sistema.
- Remuneração de professores opcional e configurável.
- Vinculação opcional de mesas às comandas.
- Aplicação responsiva e PWA instalável.

## 2. Autorização de reaproveitamento

Data: 15/12/2026.

O reaproveitamento comercial do código do Alla Gestão está autorizado por Laura Gonçalves e Alan, desenvolvedores do sistema original e responsáveis pelo Alla Arena.

Base técnica de referência:

- Repositório: ALLASOFTWARE/AllaSoftware.
- Branch: main.
- Commit de referência: a4864ae.
- Diretório local: ../AllaGestaoReferencia.
- Estado da referência: cópia limpa do GitHub.

O Alla Gestão original deverá permanecer intacto.

A base de referência deverá ser utilizada exclusivamente para consulta e análise durante o módulo 00.

O reaproveitamento de componentes será seletivo e condicionado à aprovação da arquitetura e da modelagem.

O Alla Arena possuirá repositório, banco de dados, credenciais, configurações e ambiente de publicação independentes.

## 3. Decisões pendentes

- Regra exata de comissão dos professores: matrícula ativa, valor recebido ou aula realizada.
- Arredondamento de mensalidades proporcionais.
- Vencimentos em meses com menos dias.
- Política de créditos dos clientes.
- Política de retenção de dados.
- Versão e modo de conexão da Evolution API.
- Infraestrutura de produção.
- Critérios de cálculo de lucro.
- Política de cache e funcionamento offline da PWA.
- Schema Prisma definitivo.
- Estratégia de migrations.

Essas pendências não devem impedir o planejamento técnico, mas precisam ser validadas antes da implementação dos respectivos fluxos.

A IA deverá apresentar recomendações justificadas, sem transformar decisões pendentes em regras aprovadas.

## 4. Critérios de conclusão

- Requisitos implementados e testados.
- Critérios de aceitação atendidos.
- Isolamento entre empresas validado.
- Integridade financeira garantida.
- Ausência de duplicação de receitas, débitos e movimentações de estoque.
- Testes de regressão aprovados.
- Restauração de backup validada antes da publicação.
- Documentação e registro de progresso atualizados.

## 5. Controle de alterações

Toda decisão que modificar requisitos, regras de negócio ou comportamentos existentes deverá ser registrada neste documento e aprovada pelos responsáveis pelo projeto.

A SPEC permanece como fonte oficial dos requisitos.

O plano de implementação permanece como referência obrigatória para a ordem de desenvolvimento.

Nenhuma implementação deverá ser iniciada antes da aprovação da arquitetura e da modelagem do banco de dados.
## 6. Revisão de arquitetura — sessão 002, 15/12/2026

**Status:** recomendações e hipóteses abaixo aguardam Laura e Alan; não são regras aprovadas. Decisões já confirmadas constam da seção 1 e da SPEC. Implementação e módulo 01 continuam bloqueados até aprovação explícita da arquitetura e modelagem e atendimento dos critérios do módulo 00.

| Criticidade | Questão, evidência e recomendação | Decisão necessária |
|---|---|---|
| Crítica | SPEC §7.3 exige API/provedor oficial compatível; RF25 e instrução da etapa fixam Evolution API, cuja versão/modo/compatibilidade oficial não foram informados. Não presumir que uma conexão específica satisfaça ambos. | Responsáveis devem esclarecer compatibilidade e, se necessário, aprovar correção da SPEC; nenhuma substituição unilateral. Bloqueia implementação da integração afetada. |
| Crítica | Arquitetura financeira: referência usa Float e não garante os invariantes necessários; proposta usa Decimal, cobrança por origem/devedor/parcela, alocação, caixa e compensações auditadas. | Aprovar modelo, reconciliação de reabertura e exceções antes do módulo 02/06. |
| Crítica | Excesso de pagamento e redução da comanda reaberta podem deixar crédito, troco ou devolução. | Aprovar regras de destino, autorização, limites, validade e uso de créditos; não descartar pagamentos anteriores. |
| Crítica | Concorrência: exclusão de intervalos PostgreSQL e FKs compostas recomendadas; extensão e SQL além da expressividade usual do Prisma exigem validação. | Aprovar estratégia, versão e plano de migrations não destrutivas após avaliação. |
| Alta | Credencial de criptografia tem fallback estático em `src/utils/crypto.js`; JWT no localStorage aumenta impacto de XSS. | Exigir segredo independente e falha segura; decidir sessões, rotação, revogação e tratamento de legado. Não reproduzir valor. |
| Alta | Comissão por aluno/aula e salário combinado: base, momento e estornos ausentes. | Aprovar fórmula, vigência e tratamento de cancelamentos antes de automatizar; professor sem remuneração não gera despesa. |
| Alta | Cliente único: nome/telefone isolados não identificam pessoa inequivocamente. | Definir identificador, duplicidade, cadastro sem telefone, resolução e unificação com histórico. |
| Alta | Preço por faixa e recorrência: sobreposição, intervalo atravessando faixas, fuso, horizonte e conflitos de série não definidos. | Aprovar precedência, cálculo e comportamento parcial; não bloquear planejamento. |
| Alta | Proporcional, arredondamento, vencimento 29–31, competência não mensal e políticas de inadimplência. | Recomendações: centavos determinísticos, último dia do mês curto e políticas configuráveis; responsáveis devem aprovar fórmula e datas. |
| Alta | Rateio em centavos precisa de ordem estável para resto e distribuição de desconto. | Aprovar critério determinístico e tratamento dos pagamentos coletivos, sem alterar total. |
| Alta | Reabrir com mesa já ocupada; itens transferidos entre comandas e estorno de pagamento já conciliado. | Definir destinos permitidos, reconciliação e autorização; proibir efeito automático ambíguo até decisão. |
| Alta | Cancelamento de reserva paga: retenção, devolução parcial, crédito e prazos não especificados. | Aprovar políticas configuráveis, competência de autorização e tratamento contabilístico; registrar vínculo ao pagamento original. |
| Alta | Evolution: versão, modo de conexão, webhook, idempotência remota e infraestrutura não conhecidos. | Identificar instalação e capacidades; timeout de resultado desconhecido exige reconciliação, sem promessa de exatamente uma entrega. |
| Média | Caixa: sessões simultâneas, movimentos fora de sessão e ajustes após fechamento. | Definir regras por caixa/operador e permissão; guardar contagem por meio e trilha. |
| Média | Privacidade, consentimento, retenção, exclusão, auditoria e backups. | Aprovar política LGPD, base de tratamento, prazo, RPO/RTO, testes e responsáveis. Não incluir dados pessoais em logs. |
| Média | Infraestrutura, versão final das dependências, testes, gerenciamento de segredos e PWA offline. | Validar versões e CVEs, ambientes e ferramentas; recomendar cache somente de ativos públicos e nenhuma mutação offline por padrão. |
| Média | Relatórios de lucro sem custo suficiente e critério econômico. | Aprovar definição de resultado de caixa/econômico; não apresentar margem exata sem base confiável. |
| Média | Schema da referência, migrations e todos os controllers não foram revisados integralmente; busca de segredos é limitada. | Concluir auditoria estática, verificar migrations e dependências e executar baseline isolado quando autorizado; nenhuma classificação é garantia. |

Não se recomenda alterar SPEC ou plano sem aprovação. Proposta pontual: esclarecer na SPEC §7 a relação entre exigência de canal oficial e o modo Evolution escolhido após identificação da instalação. Outras políticas podem ser registradas por decisão aprovada antes de eventual alteração normativa.

## 7. Registro de decisões para revisão 00.2

Todas as recomendações permanecem pendentes; a escolha da Evolution API e o reaproveitamento comercial já estão aprovados. Bloqueio imediato significa impedimento para implementação ou operação, não para continuar planejamento documental.

| ID | Questão e alternativas | Recomendação e justificativa | Impacto / módulo | Limite para aprovação | Bloqueio imediato? |
|---|---|---|---|---|---|
| D01 | Arquitetura/modelo: aprovar ou revisar | revisar integralmente antes de aprovar, preservando SPEC | estrutura e banco / 00–09 | antes de implementar | Sim, implementação |
| D02 | Evolution e canal: modo oficial compatível ou outro modo suportado | identificar versão, modo e compatibilidade; manter Evolution aprovada e esclarecer §7/RF25 | adaptador, política e operação / 08 | antes de implementar integração | Não ao planejamento |
| D03 | Associação individual: manter grupo obrigatório ou permitir vínculo sem grupo | preservar RN02/RF05 até aprovação; se ampliar, aprovar mudança normativa | relacionamento e agenda / 04 | antes de implementar associação | Não ao planejamento |
| D04 | Benefícios, horas e descontos: nenhum, descritivo ou saldo utilizável | definir condições, vigência e consumo rastreável antes de operacionalizar | modelo e cobrança / 04 | antes de implementar benefícios | Não |
| D05 | Comissão: por matrícula, recebimento, aula ou combinação | validar base, competência, cancelamentos e aprovação; sem cálculo automático até então | remuneração e contas / 04 | antes da automação | Não |
| D06 | Vencimento e proporcional: último dia ou outra regra; arredondamento | último dia e centavos determinísticos são recomendações, com fórmula a aprovar | mensalidades / 04 | antes da geração | Não |
| D07 | Cancelamento e crédito: devolver, reter, creditar e prazos | política configurável com vínculo ao pagamento e autorização explícita | financeiro/agenda / 02–03 | antes desses fluxos | Não |
| D08 | Rateio: ordem para centavo residual e descontos | ordenação estável aprovada e soma exata | alocações / 06 | antes do fechamento | Não |
| D09 | Reabertura com mesa ocupada ou excesso pago: negar, desvincular ou remanejar; crédito/troco/devolução | impedir reocupação sem tratamento aprovado e preservar pagamentos | caixa/estoque/comanda / 06 | antes da reabertura | Não |
| D10 | Cliente único: documento, telefone, combinação ou revisão manual | combinar identificadores com resolução humana para casos ambíguos; evitar dedução por nome | clientes e privacidade / 01 | antes do cadastro definitivo | Não |
| D11 | Preços/recorrência: precedência, faixas atravessadas, horizonte e conflitos | definir precedência e transações por intervalo; nenhum overwrite silencioso | agenda / 03 | antes de reservar | Não |
| D12 | Concorrência: exclusão PostgreSQL ou locks serializáveis | exclusão por quadra/intervalo e locks por saldo, sujeito a validação técnica | migrations/Prisma / 02–06 | antes de implementar invariantes | Não |
| D13 | Sessões de caixa: uma por caixa ou simultâneas; lançamentos fora de sessão | uma sessão ativa por caixa é hipótese, sujeita à rotina real | caixa / 02 | antes de abertura/fechamento | Não |
| D14 | Privacidade: retenção, anonimização, consentimento, RPO/RTO | política documentada, menor privilégio e restauração testada | todos, backup / 01/08/09 | antes de dados reais e publicação | Não |
| D15 | PWA: offline para ativos ou para operações | somente ativos públicos em cache inicialmente; evita dados sensíveis obsoletos | experiência / 09 | antes da implementação PWA | Não |
| D16 | Day Use coletivo: bloqueio de quadra, preço por período, capacidade | definir por arena sem frequência individual; não presumir direitos | agenda/comanda / 03/06 | antes do fluxo | Não |
| D17 | Planos SaaS: vigência, limites, vencimento e suspensão | histórico versionado e suspensão sem apagar dados; decidir limites comerciais | plataforma / 01 | antes de gerir assinaturas | Não |
| D18 | Sessão e segredos: cookies ou tokens e rotação | sessão curta, refresh revogável e segredo independente; validar CSRF/XSS | identidade/operação / 01 | antes de autenticação | Não |
| D19 | Receita/lucro: caixa versus competência e custo disponível | separar recebido, vendido e pendente; não calcular margem exata sem custo | relatórios / 07 | antes de publicar indicador | Não |
| D20 | Ambiente baseline: ferramentas, banco e migrations | banco novo isolado, dados sintéticos e suíte executável; não executar referência | critérios módulo 00 | antes de concluir 00 | Sim para concluir 00, não para planejar |

O detalhamento e as alternativas são propostas. Revisão de D01 por Laura Gonçalves e Alan e autorização de implementação são condições explícitas; as demais decisões só bloqueiam seus fluxos conforme indicado. Sessão de preparação depende de autorização para operações hoje proibidas.

## 8. Priorização para a transição incremental

**Proposta, não aprovação.** A matriz D01–D20 permanece como histórico e detalhamento; o quadro abaixo define o momento de revisão, sem adiar invariantes estruturais de segurança, tenant e financeiro.

| Quando | Decisões / foco | Efeito |
|---|---|---|
| Agora, antes de implementar | D01: aprovar ou revisar arquitetura, núcleo de dados e modelagem progressiva; confirmar stack recomendada e independência dos ambientes. D12/D18: concordar com os invariantes de isolamento, autorização, auditoria, Decimal, origem única, idempotência e concorrência, sem escolher cada detalhe físico. | Sem aprovação explícita de Laura e Alan, implementação bloqueada. A decisão não aprova operações de preparação hoje proibidas. |
| Preparação do 00 | D20: autorizar explicitamente instalação, ambiente/banco e, separadamente, código/migrations quando necessários; escolher ferramentas e versões e demonstrar testes. | Critérios do plano permanecem obrigatórios antes de 01. |
| Antes do módulo 01 | D10 identidade única do cliente; D17 planos e suspensão SaaS; detalhes de D18 sobre sessão/revogação e permissões. | Definir e aprovar critérios antes dos respectivos fluxos; não enfraquecer isolamento. |
| Antes do módulo 02 e antes de usar nos demais | D07 créditos/estornos, D12 estratégia física de locks/constraints, D13 sessões de caixa; especificar operação de alocação e origem. | Necessários antes de implementar o núcleo financeiro; invariantes já são pressupostos para aprovação central. |
| Antes do módulo 03 | D11 preços/recorrência e políticas de cancelamento pago relacionadas a D07. | Evitar conflito de agenda e dupla receita. |
| Antes do módulo 04 | D03 associação individual apenas se alteração/interpretação da SPEC for aprovada; D04 benefícios, D05 comissão, D06 vencimento/proporcional. | Não alterar RN02 nem automatizar comissão sem decisão. |
| Antes do módulo 06 | D08 rateio, D09 reabertura, D16 Day Use e configuração de estoque. | Proteger centavos, pagamentos e estoque. |
| Antes dos módulos 07–09 | D19 resultado/lucro; D02 versão/modo da Evolution e divergência §7/RF25; D14 retenção/backup e D15 PWA. | Definir cada política antes do fluxo e antes de dados reais/publicação quando aplicável. |

Perguntas indispensáveis agora: (1) aprovam a abordagem de modelagem progressiva, preservando SPEC e critérios do plano? (2) aprovam a arquitetura e o núcleo de dados/invariantes propostos, inclusive a stack recomendada, ou indicam ajustes? (3) após essa revisão, autorizam em etapa própria a preparação independente e quais operações dentre instalação, criação de banco, código de baseline e migrations? A aprovação técnica e a autorização operacional devem ser registradas separadamente para cada responsável/ação aplicável.

## Aprovação e fundação técnica — sessão 007

Laura e Alan aprovaram expressamente monólito modular, Node/Express, React/Vite, PostgreSQL/Prisma, modelo central e invariantes, modelagem progressiva e reaproveitamento seletivo. Autorizaram fundação técnica local e suas dependências/testes; não autorizaram módulo 01, produção, deploy ou alterações destrutivas. Os detalhes de cada domínio continuam sujeitos a aprovação anterior à respectiva implementação.

Ambiente observado: Node 22.22.1, npm 10.9.4, cliente `psql` 15.5; versão do servidor PostgreSQL não verificada. Fixados Express 5.3.0, React/React DOM 19.3.1, Vite 7.3.8, Prisma/adapter 7.10.1, pg 8.23.1, cors 2.8.6 e dotenv 18.0.10 nos manifests/locks. Node 22 instalado atende aos requisitos oficiais do Prisma 7; a linha Node 22 é LTS e Express 5 suporta Node 18+. Prisma 6.19.3 inicialmente apresentou avisos altos; a atualização para 7.10.1 e override de `effect` 3.22.6 eliminaram os avisos reportados na instalação. O override deve ser revisado em atualizações do Prisma e após alterações de dependências; `npm audit` não prova ausência de vulnerabilidades. Referências: [Prisma 7 requisitos](https://www.prisma.io/docs/orm/v7/reference/system-requirements), [Prisma adapters](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/database-drivers), [Express suporte](https://expressjs.com/en/support/), [Node releases](https://nodejs.org/en/about/previous-releases).

Escolhida baseline sem modelos e sem migration, pois nenhuma tabela é necessária para verificar conectividade. Na sessão 008, os responsáveis informaram a configuração dos bancos e usuários isolados e a aprovação das validações, registradas em `progresso.md`.

## Revisão para planejamento do módulo 01

A autorização atual cobre o planejamento, não implementação nem migrations. `plano-modulo-01.md` apresenta as decisões por fluxo: D10 identidade e duplicidade de cliente; D17 planos, transições e suspensão SaaS; D18 sessões, recuperação, canal de entrega e bootstrap; e identidade por arena versus conta compartilhada, junto à precedência de permissões e à atribuição de administrador. As propostas não estão aprovadas e não alteram a SPEC nem o núcleo aprovado; em particular, substituir usuário por arena por identidade compartilhada exige aprovação explícita. D14 permanece necessária antes de dados reais/publicação. Detalhes financeiros, agenda e Evolution aguardam seus respectivos módulos.

## Decisões aprovadas por Laura — implementação do módulo 01

Em 15/12/2026, Laura aprovou o plano e autorizou implementação progressiva: cliente com nome obrigatório, CPF opcional validado e único por arena, telefone opcional com alerta de duplicidade e nomes iguais permitidos; contas independentes por arena, e-mail único na arena e login com slug; perfis proprietário, administrador, financeiro, atendente e garçom, overrides com negativa prevalente, proteção contra escalada e do último proprietário, administração atribuída só pelo proprietário. Sessões opacas revogáveis em cookies protegidos com CSRF, Argon2id, recuperação por e-mail com token de uso único, rate limiting e criação do primeiro superadmin por script sem credenciais fixas. Assinatura SaaS manual com estados em teste, ativa, vencida, suspensa e cancelada, planos configuráveis, sem gateway ou exclusão automática; administrador de arena suspensa pode consultar dados enquanto operações comerciais novas ficam bloqueadas. As regras não autorizam recursos de módulos posteriores ou acesso a produção. Outras ambiguidades seguem pendentes quando pertinentes.

## Limite de usuários SaaS — decisão de Laura

A SPEC prevê limite configurável de usuários por plano. Laura decidiu que contam somente usuários ativos, incluindo o proprietário, e que não se criam usuários além do proprietário inicial enquanto a arena não tiver assinatura vigente. A reativação de usuários também exige assinatura vigente e respeita o mesmo limite. A contagem, o cadastro e a reativação devem ser protegidos contra concorrência.


## Complemento D17 e D18 — 17/12/2026

Regras de assinatura e hierarquia aprovadas por Laura.

- Política centralizada em assinaturaService.js.
- Validação de vigência compartilhada entre cadastro e
  reativação de usuários.
- Tolerância calculada por dias civis, adotando provisoriamente
  America/Sao_Paulo.
- Gestão dos estados da assinatura permanece manual.
- Assinatura vencida sem data de vencimento não autoriza
  operações dependentes de vigência.
- Hierarquia baseada nas permissões efetivas e na proteção
  dos perfis OWNER e ADMIN.
- Nenhuma migration adicional foi necessária.
- Os módulos comerciais deverão reutilizar a política central
  de vigência, sem duplicar sua implementação.

### Diretriz visual — mobile-first

Laura aprovou Contas a Receber como referência de organização e determinou prioridade para uso em celulares, preservando a identidade existente. Adotar componentes reutilizáveis para formulários e diálogos acessíveis, listagens adaptadas e ações compatíveis com toque, sem criar indicadores sem suporte confiável da API. A diretriz vale para os próximos módulos. A aplicação a telas existentes é progressiva e sua homologação depende de revisão manual responsiva.

## Refinamento das regras operacionais — 18/12/2026

Decisões aprovadas por Laura, considerando o fluxo real
de atendimento da arena de Léo.

### Clientes e ficha individual

- Cada cliente cadastrado possui uma ficha individual.
- Cobranças manuais exigem cliente cadastrado.
- Comandas avulsas não exigem cadastro completo.
- O cadastro será obrigatório quando houver saldo fiado.
- A ficha consulta os registros financeiros existentes,
  sem constituir um segundo controle financeiro.

### Fiado e recebimentos

- Fiado e mensalidades permanecem identificados separadamente.
- O operador pode receber somente o fiado, somente as
  mensalidades ou ambos.
- Recebimentos podem ser integrais ou parciais.
- A baixa prioriza automaticamente as cobranças mais antigas
  dentro do conjunto selecionado.
- O cliente da cobrança será identificado automaticamente.
- Não exigir preenchimento manual do nome do pagador
  no recebimento normal de dívidas do cliente.
- O recebimento convencional de múltiplas cobranças
  será restrito ao mesmo cliente.

### Limite de fiado

- Cada cliente pode possuir limite individual de fiado.
- A definição do limite é opcional.
- Usuários autorizados podem alterar o limite.
- Pagamentos liberam o limite correspondente.
- Mensalidades são controladas separadamente do fiado.
- Ao atingir o limite, bloquear novos valores fiados,
  mas permitir atendimento com pagamento imediato.
- Verificar o limite também no fechamento da comanda.
- Alterações de limite devem ser auditadas.

### Caixas

- A duração de uma sessão de caixa é flexível.
- Não exigir fechamento diário ou automático à meia-noite.
- Relatórios consideram a data real das movimentações.
- Preservar abertura, suprimento, sangria, conferência
  e fechamento.

### Contas a pagar

- Não exigir cadastro de fornecedores.
- Permitir despesas futuras e despesas pagas imediatamente.
- Permitir pagamentos integrais e parciais.
- Somente pagamentos efetivos representam saídas financeiras.

### Quadras e reservas

- Permitir reserva sem pagamento antecipado.
- Sinal e pagamento antecipado são opcionais.
- Receber o valor da quadra diretamente na reserva
  ou mediante vínculo com uma comanda.
- Não duplicar cobranças ou pagamentos da reserva.
- Cancelamentos liberam o horário.
- Não gerar multas ou dívidas automaticamente.
- Eventuais pagamentos antecipados serão tratados
  conforme as regras de devolução e crédito.

### Associações

- Utilizar grupos fixos com dias e horários recorrentes.
- Gerar mensalidades individuais automaticamente.
- Permitir cancelar a mensalidade de um mês específico
  quando o participante não participar naquele período.
- Não encerrar a associação automaticamente por esse motivo.
- Permitir liberar ocorrências específicas na agenda.
- Não exigir controle individual de frequência.

### Aulas e professores

- Utilizar turmas, alunos, professores e horários recorrentes.
- Integrar aulas à agenda de quadras.
- Receber mensalidades pela arena.
- Gerar mensalidades individuais automaticamente.
- Permitir cancelamento da mensalidade de um mês específico.
- Não exigir controle de frequência.
- Professores não precisam possuir acesso ao sistema.
- Remuneração fixa ou comissão é opcional.
- A política de cálculo da comissão será detalhada
  antes da implementação correspondente.

### Produtos e estoque

- Realizar a baixa definitiva no fechamento da comanda.
- Avisar sobre estoque insuficiente sem bloquear a venda.
- Permitir saldo negativo de estoque.
- Preservar o histórico de movimentações e ajustes.
- Evitar duplicidade de baixa em reaberturas.

### Comandas

- Permitir comandas individuais e coletivas.
- Permitir comandas avulsas por nome, número ou mesa.
- Exigir cliente cadastrado somente para atribuição de fiado.
- Permitir pagamentos por itens, por valores livres
  e divisão igualitária.
- Preservar itens já pagos no histórico da comanda.
- Permitir fechamento com saldo pendente atribuído
  às fichas dos clientes responsáveis.
- Permitir reabertura por usuário autorizado.
- Não exigir justificativa para a reabertura.
- Registrar automaticamente a reabertura e as alterações
  na auditoria.
- Atualizar estoque e financeiro apenas pelas diferenças.

### Rateio de saldo pendente

- Permitir atribuição integral a um cliente.
- Permitir divisão igualitária entre clientes selecionados.
- Permitir distribuição manual dos valores.
- Validar que a soma distribuída corresponde ao saldo.
- Verificar individualmente os limites de fiado.
- Vincular as cobranças à comanda original.

### Day Use

- Registrar Day Use como serviço na comanda.
- Utilizar preço padrão configurado pela arena.
- Permitir ajuste de preço por usuário autorizado.
- Cobrar individualmente por participante.
- Permitir lançamento individual ou coletivo.
- Utilizar quadras conforme disponibilidade.
- Não movimentar estoque.

### WhatsApp

- Enviar lembretes de mensalidades automaticamente.
- Enviar cobrança de fiado somente mediante ação do operador.
- Permitir envio manual da ficha financeira.
- Permitir escolher se a mensagem inclui fiado,
  mensalidades e detalhes dos consumos.
- Apresentar prévia antes do envio manual.

### Dashboard operacional

Priorizar:

- Agenda do dia.
- Quadras disponíveis e ocupadas.
- Comandas abertas.
- Caixa atual.
- Recebimentos do dia.
- Fiado pendente.
- Mensalidades pendentes.

Manter relatórios financeiros detalhados em área própria.

### Diretriz de implementação

- Priorizar a utilização pelo celular.
- Preservar a arquitetura modular e o isolamento entre arenas.
- Reutilizar o núcleo de cobranças, pagamentos e alocações.
- Preservar transações, idempotência e auditoria.
- Não criar controles financeiros paralelos.
- Conciliar estas decisões com a SPEC antes de implementar
  os fluxos afetados.
- Estas decisões não representam funcionalidades já
  implementadas ou homologadas.

### 20/12/2026 — Contas a pagar: pagamentos e recorrência (aprovado)

Laura aprovou pagamento de despesas via caixa aberto do operador ou externo, sem alteração de saldo do caixa no segundo caso. Sem entidade fornecedor; favorecido em texto opcional. Despesas fixas recorrentes geram obrigações reais, variáveis geram lembretes até o valor ser informado. Periodicidades semanal, mensal e anual; fim opcional e vencimento ajustado ao último dia do mês curto mantendo a âncora original. Complementa RF14/RN22, sem modificar regras de recebimentos. Política de estorno de despesas e janela de geração ainda serão validadas.

### 20/12/2026 — Pagamentos e estornos de despesas (aprovado)

Laura aprovou estorno integral ou parcial de despesas com justificativa opcional. Origem preservada: pagamento por caixa estornado em caixa aberto atual do operador (entrada REVERSAL_IN), sem alterar fechamento anterior; pagamento externo estornado sem caixa. Pagamento por caixa tem data/hora automáticas; externo permite data anterior, sem data futura. O estorno preserva o pagamento e reabre o saldo correspondente. Não há integração bancária real. A política anterior de bloqueio de alteração/cancelamento de contas com histórico de pagamento permanece; eventual cancelamento após estorno integral deverá ser aprovado separadamente.

### 21/12/2026 — Entrega incremental do MVP e política de estoque

Laura confirmou foco em comandas, produtos/vendas/fiado e mensalidades de associados; agenda avançada fica para etapa posterior, sem excluir os requisitos originais. Estoque negativo permitido com aviso, política por arena com padrão permitido. O saldo é a soma dos movimentos assinados Decimal(18,3); produtos usam preço Decimal(18,2). Ajuste informa quantidade física não negativa e o serviço calcula a diferença. A compra/entrada física é independente da despesa financeira. Histórico imutável e inativação preservam registros. Baixa de venda somente no fechamento; integração de venda e estorno será implementada com as comandas. Não foram criados vínculos fictícios de venda nesta etapa.

### Etapa 06.1 — Fechamento de comandas
Mantida a decisão aprovada de permitir estoque negativo por padrão, exibindo aviso e respeitando configuração da arena. A baixa ocorre no fechamento, não no lançamento. Implementação inicial usa arredondamento comercial por linha (centavos x milésimos), rateio integral em centavos e uma origem por participante. Fiado exige cliente e confirmação explícita, somente o saldo remanescente consome limite. O recebimento imediato ocorre apenas no fechamento, no caixa do operador. Não habilitar alteração/estorno isolado ou reabertura de venda fechada sem fluxo transacional específico de correção. Limitações e requisitos de homologação registrados em docs/etapa-06-1-comandas-vendas.md.

### 21/12/2026 — 06.3
Laura confirmou que concessão de desconto depende de autorização, não do cargo. Desconto e transferência são permissões distintas, concedidas inicialmente ao proprietário.
Critérios propostos para homologação do MVP: desconto fixo ou percentual no fechamento, motivo obrigatório, até o subtotal inclusive (cortesia integral), arredondamento comercial em centavos e sem reaplicação automática ao reabrir. Transferência integral ou fracionada entre registros abertos, com preço histórico e cálculo por linha; eventual diferença de um centavo por divisão é exibida antes da confirmação. Esses detalhes devem ser conferidos na homologação, não são regras comerciais aprovadas separadamente.

### 21/12/2026 — 06.4: simplificação da operação (aprovado)

Laura solicitou que motivos e justificativas sejam opcionais em todo o sistema, inclusive desconto, correção, sangria, suprimento, cancelamento e divergência de caixa. Esta decisão prevalece sobre exigências anteriores. Operações sensíveis mantêm confirmação, auditoria, permissões e efeitos transacionais. Onde o schema exige texto não vazio, o backend registra indicação automática explícita de motivo não informado.

Uma comanda pode ser aberta com cliente cadastrado, nome avulso ou sem identificação. O primeiro participante do fechamento recebe a identificação sugerida, editável, sem pressupor forma de pagamento ou fiado. Nenhuma cobrança nasce na abertura. Fiado continua exigindo cadastro ativo, autorização e confirmação. Reabertura preserva identificação original; cliente inativado é sugerido apenas como nome avulso.

### 21/12/2026 — Associações e mensalidades no MVP

- Associações utilizam grupos fixos e cadastro de clientes existente.
- Cobrança mensal com valor e vencimento individual.
- Primeira mensalidade integral ou personalizada pelo operador.
- Inadimplência sinalizada, sem suspensão automática.
- Cancelamento de mensalidade específica sem encerrar o vínculo.
- Mensalidades integradas ao núcleo financeiro existente.
- Horários semanais cadastrados por grupo, sem frequência individual.
- Integração com as quadras e agenda na etapa correspondente.


### 28/12/2026 — Critérios dos relatórios (D19)

- Faturamento, recebimentos e valores pendentes são separados.
- Resultado financeiro corresponde aos recebimentos líquidos
  menos as despesas efetivamente pagas, líquidas de estornos.
- Resultado financeiro não é lucro econômico nem saldo de caixa.
- Não apresentar margem de lucro sem base confiável de custos.
- Descontos de vendas são distribuídos proporcionalmente,
  preservando os centavos.
- Contagens de pessoas únicas não duplicam vínculos.
- Day Use não implica ocupação automática de quadras.
- Não calcular percentual de ocupação sem horários operacionais.
- Exportação CSV reutiliza os filtros e permissões das APIs.


### Módulo 08 — Implementação e limites operacionais

- A implementação preserva Evolution API como integração escolhida na SPEC.
- O adaptador utiliza o modo oficial WHATSAPP-BUSINESS, com versão candidata 2.4.0, sujeita à homologação da instalação real.
- Não há substituição automática por Baileys nem conexão por QR fora da modalidade oficial prevista.
- Modelos são cadastrados localmente e devem estar aprovados no provedor antes dos envios.
- O consentimento é individual, vinculado ao telefone autorizado; aniversários exigem autorização adicional.
- A automação é isolada do processamento financeiro.
- Resultados externos desconhecidos são preservados sem reenvio automático.
- São admitidas até três tentativas automáticas e reenvio manual seguro até o limite total de quatro.
- Webhooks utilizam autorização por arena, deduplicação e reconciliação por identificador externo.
- As chaves e os segredos permanecem no servidor.
- A infraestrutura, a instalação real, a licença, a retenção de dados e a homologação externa continuam pendentes.
- Os bloqueios globais de entrega e recebimento de webhooks permanecem desabilitados.
- A documentação técnica não substitui nem altera unilateralmente a SPEC de Alan.
