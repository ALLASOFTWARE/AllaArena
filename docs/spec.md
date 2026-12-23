# SPEC — ALLA ARENA

**Versão:** 0.3 | 15/12/2026

> Documento normativo vigente. As seções 14–17 ampliam a estrutura original do Alan; regras numeradas consolidadas prevalecem sobre exemplos. Arquivos históricos não são instruções de implementação.

## 1. OBJETIVO DO SISTEMA

Desenvolver um sistema web de gestão para um estabelecimento que oferece aulas e atividades esportivas, como Beach Tennis, e também possui um espaço comercial com venda de alimentos e bebidas.

O sistema deverá centralizar a gestão de alunos, associados, mensalidades, consumo, vendas, comandas, mesas, estoque e financeiro.

O proprietário deverá conseguir acompanhar toda a operação, inclusive remotamente, enquanto o garçom utilizará o sistema para registrar vendas e administrar comandas.

**Plataforma:** aplicação web responsiva, preferencialmente PWA (Progressive Web App), priorizando a utilização em smartphones. A interface deverá ser simples, rápida e intuitiva, com poucos cliques para executar as operações mais frequentes.

## 2. TIPOS DE ACESSO

O sistema é SaaS multiempresa. Os perfis abaixo são exemplos operacionais, complementados por superadministrador, atendente, financeiro e estoque, com permissões configuráveis por arena. Professor não possui login próprio.

### 2.1. Proprietário

Possui acesso completo ao sistema, incluindo:

- Dashboard geral.
- Cadastro e gerenciamento de alunos.
- Gerenciamento de associados.
- Controle de mensalidades e planos.
- Consulta de fichas individuais e débitos.
- Cadastro e gerenciamento de produtos.
- Controle de estoque.
- Gerenciamento de mesas.
- Consulta de todas as comandas e vendas.
- Relatórios financeiros.
- Controle de pagamentos e recebimentos.
- Configuração de lembretes automáticos pelo WhatsApp.
- Consulta de aniversariantes.
- Gerenciamento de usuários e permissões.

### 2.2. Garçom

Possui acesso operacional, limitado às atividades comerciais:

- Visualizar mesas e comandas abertas.
- Abrir novas comandas.
- Identificar os alunos ou clientes participantes da comanda.
- Adicionar produtos às comandas.
- Alterar quantidades.
- Consultar disponibilidade de produtos.
- Registrar pagamentos.
- Dividir contas entre participantes.
- Transferir valores não pagos para as fichas individuais.
- Consultar o saldo de consumo dos clientes, quando necessário.

O garçom não poderá acessar relatórios financeiros gerais, alterar mensalidades, realizar operações administrativas ou modificar o estoque manualmente.

## 3. MÓDULO DE ALUNOS E ASSOCIADOS

O sistema deverá possuir um cadastro centralizado de pessoas.

Cada pessoa poderá ser classificada como:

- **Associado:** aluno que possui uma mensalidade para utilização das quadras e participação nos treinos.
- **Não associado:** aluno ou cliente que não possui mensalidade, mas pode utilizar os serviços e realizar consumos no estabelecimento.

### 3.1. Cadastro de pessoas

Informações:

- Nome completo.
- Telefone com WhatsApp.
- Data de nascimento.
- Data de cadastro.
- Situação (ativo/inativo).
- Vínculos independentes de associação e matrícula.
- Observações.

Não deverá existir duplicidade de cadastros para uma mesma pessoa.

### 3.2. Controle de associados e planos

O proprietário poderá:

- Criar planos de associação predefinidos.
- Definir nome e descrição dos planos.
- Definir valores e condições de pagamento.
- Definir periodicidade da cobrança.
- Definir dia de vencimento.
- Vincular um cliente a um grupo de associação com plano e horários fixos.
- Personalizar individualmente o valor da mensalidade de um associado.
- Registrar pagamentos.
- Consultar mensalidades pagas e pendentes.
- Consultar histórico financeiro.
- Identificar associados inadimplentes.
- Alterar ou cancelar a associação.

O sistema deverá trabalhar com planos predefinidos, mas permitir valores personalizados por aluno.

Exemplo:

- Plano mensal: R$ 120,00.
- Plano mensal: R$ 150,00.
- Aluno com condição especial: R$ 100,00.

O valor personalizado deverá prevalecer para aquele associado, sem modificar o valor original do plano ou as cobranças anteriores.

A mensalidade deverá ser gerada automaticamente a cada novo período, respeitando a configuração individual do associado.

### 3.3. Ficha individual de consumo (fiado)

Toda pessoa cadastrada deverá possuir uma ficha financeira individual, independentemente de ser associada ou não.

Essa ficha funcionará como uma conta corrente de consumo, registrando:

- Produtos consumidos.
- Data e horário do consumo.
- Quantidade.
- Valor unitário.
- Valor total.
- Origem do lançamento (comanda ou lançamento direto).
- Pagamentos realizados.
- Saldo pendente.

O sistema deverá apresentar claramente:

- Total consumido.
- Total pago.
- Saldo devedor.

Os consumos não pagos imediatamente deverão ser lançados nas fichas individuais dos respectivos clientes.

A ficha deverá manter um histórico completo, sem apagar movimentações anteriores.

**Importante:** mensalidades e consumo deverão possuir controles financeiros independentes, mas poderão ser apresentados juntos no resumo financeiro individual.

## 4. MÓDULO DE MESAS E COMANDAS

Este será um dos principais módulos utilizados pelo garçom.

### 4.1. Cadastro de mesas

O proprietário poderá cadastrar e gerenciar as mesas físicas do estabelecimento.

Cada mesa deverá possuir:

- Identificação (número ou nome).
- Situação (ativa/inativa).
- Status operacional.

As mesas deverão possuir os seguintes estados:

- **Livre:** não possui comanda aberta.
- **Ocupada:** possui uma comanda aberta.
- **Aguardando fechamento:** comanda em processo de finalização, quando aplicável.

O sistema deverá apresentar uma representação visual das mesas, facilitando a identificação das que estão livres ou ocupadas.

O proprietário poderá consultar todas as mesas e comandas, enquanto o garçom poderá operar as mesas.

### 4.2. Abertura de comanda

O garçom poderá:

- Selecionar uma mesa disponível, se aplicável; mesa é opcional.
- Abrir uma comanda.
- Identificar um ou mais participantes.
- Adicionar produtos consumidos.
- Alterar quantidades.
- Consultar o total parcial.
- Adicionar novos participantes durante o atendimento.
- Registrar observações.

Uma comanda poderá conter vários participantes, associados ou não.

O sistema deverá permitir que uma pessoa participe de uma comanda sem necessariamente possuir cadastro prévio, mas deverá solicitar sua identificação antes de transferir valores para uma ficha individual.

### 4.3. Divisão inteligente de comandas

Implementar uma lógica que permita dividir uma mesma comanda entre várias pessoas.

Exemplo:

Uma mesa possui três alunos e uma comanda de R$ 120,00.

No fechamento, o garçom poderá:

1. Dividir igualmente o valor entre os três participantes.
2. Definir manualmente quanto cada participante deverá pagar.
3. Atribuir produtos específicos a cada participante.
4. Registrar um pagamento coletivo de uma ou mais pessoas.
5. Combinar pagamentos imediatos com valores lançados nas fichas individuais.

Exemplo de fechamento:

- Aluno A: R$ 40,00 pagos na hora.
- Aluno B: R$ 30,00 lançados na ficha.
- Aluno C: R$ 50,00, sendo R$ 20,00 pagos e R$ 30,00 lançados na ficha.

O sistema deverá permitir diferentes formas de divisão na mesma comanda.

**Regra fundamental:** cada centavo da comanda deverá ser contabilizado uma única vez. O sistema deverá impedir duplicidade de cobranças, pagamentos ou lançamentos nas fichas.

### 4.4. Formas de pagamento

Permitir o registro de:

- Dinheiro.
- PIX.
- Cartão de débito.
- Cartão de crédito.
- Lançamento na ficha (fiado, não é recebimento em caixa).

Uma comanda poderá ter pagamentos por diferentes modalidades.

### 4.5. Fechamento de comandas

Ao finalizar uma comanda:

- Os pagamentos imediatos deverão ser registrados no financeiro.
- Os valores não pagos deverão ser lançados nas fichas dos respectivos participantes.
- A comanda deverá ser marcada como encerrada.
- O histórico deverá permanecer disponível para consulta.
- A mesa deverá voltar automaticamente ao status de livre.

O sistema deverá impedir o encerramento quando houver valores sem destinação.

O proprietário poderá consultar todas as comandas, inclusive as abertas e encerradas.

## 5. MÓDULO DE PRODUTOS E ESTOQUE

### 5.1. Cadastro de produtos

Permitir o cadastro e gerenciamento dos produtos comercializados.

Informações:

- Nome.
- Categoria.
- Descrição.
- Preço de venda.
- Quantidade em estoque.
- Estoque mínimo.
- Unidade de medida.
- Situação (ativo/inativo).

Exemplos de categorias:

- Bebidas.
- Espetinhos.
- Alimentos.
- Outros.

O sistema deverá permitir alterações de preços sem modificar o histórico das vendas anteriores.

### 5.2. Controle simples de estoque

Implementar controle básico de entrada e saída de produtos.

O proprietário poderá:

- Registrar entrada de produtos.
- Registrar saída manual.
- Realizar ajustes de estoque.
- Consultar quantidade disponível.
- Definir estoque mínimo.
- Consultar histórico de movimentações.
- Identificar produtos com estoque baixo.

A baixa ocorre somente no fechamento da comanda, atomicamente; consumo direto equivale a venda finalizada.

Exemplo:

- Estoque inicial de água: 50 unidades.
- Venda de 3 águas: 47 unidades.
- Entrada de 20 unidades: 67 unidades.

O sistema deverá registrar a origem de cada movimentação, diferenciando vendas, entradas e ajustes manuais.

Quando um produto atingir o estoque mínimo, o proprietário deverá receber um alerta no sistema.

O garçom poderá consultar a disponibilidade dos produtos, mas não poderá realizar ajustes manuais de estoque.

**Não faz parte do escopo inicial:** controle de fornecedores, compras automatizadas, custos detalhados, fichas técnicas ou gestão avançada de inventário.

## 6. MÓDULO FINANCEIRO

O financeiro deverá centralizar as movimentações do estabelecimento.

### 6.1. Contas a receber

Apresentar:

- Mensalidades dos associados.
- Consumos lançados nas fichas.
- Pagamentos parciais.
- Valores pendentes.
- Valores vencidos.

Permitir consultar os débitos por pessoa, período e categoria.

### 6.2. Registro de pagamentos

O proprietário poderá registrar pagamentos de mensalidades e consumos.

O sistema deverá permitir pagamentos parciais, mantendo o saldo restante atualizado.

Todo pagamento deverá possuir:

- Data e horário.
- Valor.
- Modalidade.
- Pessoa responsável pelo pagamento.
- Dívida correspondente.
- Usuário responsável pelo registro.

O sistema deverá permitir quitar débitos específicos, evitando que um pagamento seja atribuído incorretamente a outra cobrança.

### 6.3. Relatórios financeiros

Disponibilizar relatórios de:

- Vendas por período.
- Vendas por produto.
- Consumo por pessoa.
- Mensalidades recebidas.
- Mensalidades pendentes.
- Total de valores em aberto.
- Recebimentos por modalidade de pagamento.
- Histórico de movimentações financeiras.
- Produtos mais vendidos.

Diferenciar valores vendidos, valores efetivamente recebidos e valores ainda pendentes.

## 7. LEMBRETES E NOTIFICAÇÕES PELO WHATSAPP

O sistema deverá possuir integração com WhatsApp para envio automático de mensagens.

A integração deverá utilizar uma API ou provedor oficial compatível, com configuração de credenciais pelo proprietário.

### 7.1. Cobranças automáticas

O proprietário poderá configurar lembretes automáticos para:

- Mensalidades próximas do vencimento.
- Mensalidades vencidas.
- Pessoas com saldo de consumo pendente.

Permitir configurar antecedência e frequência dos lembretes.

Exemplo:

- 3 dias antes do vencimento.
- No dia do vencimento.
- 3 dias após o vencimento.

Os lembretes deverão considerar o histórico de pagamentos, evitando cobranças de valores já quitados.

As mensagens deverão apresentar informações como:

- Nome do cliente.
- Descrição da cobrança.
- Valor devido.
- Data de vencimento.
- Orientação para pagamento.

O sistema deverá manter um histórico dos envios, com data, destinatário e situação (enviado, entregue, falha, quando disponibilizado pelo provedor).

Deverá existir uma opção para habilitar ou desabilitar os lembretes por pessoa.

### 7.2. Aniversariantes

O sistema deverá identificar automaticamente os aniversariantes do dia e apresentar alertas ao proprietário.

Disponibilizar também uma consulta de aniversariantes por período.

A integração poderá permitir o envio de mensagens de aniversário pelo WhatsApp, mediante configuração e autorização apropriada.

### 7.3. Configuração da integração

O proprietário deverá conseguir configurar a integração com WhatsApp e consultar seu status.

O sistema deverá possuir mecanismo de tentativas de reenvio em caso de falhas, evitando mensagens duplicadas.

O envio automático deverá respeitar as regras e os modelos de mensagem exigidos pelo provedor utilizado.

## 8. DASHBOARD DO PROPRIETÁRIO

Criar uma tela inicial com visão geral do estabelecimento.

Apresentar indicadores como:

- Quantidade de alunos cadastrados.
- Quantidade de associados ativos.
- Mensalidades pendentes.
- Total de consumo em aberto.
- Vendas realizadas no dia.
- Recebimentos do dia.
- Comandas abertas.
- Mesas ocupadas e livres.
- Aniversariantes do dia.
- Produtos com estoque baixo.

Disponibilizar atalhos para as operações mais utilizadas.

## 9. REGRAS DE NEGÓCIO IMPORTANTES

1. Toda pessoa poderá possuir uma ficha individual, independentemente de ser associada.
2. A associação representa uma cobrança recorrente, não uma condição obrigatória para consumir no estabelecimento.
3. Mensalidades e consumo deverão possuir controles financeiros independentes.
4. O sistema deverá permitir planos predefinidos e valores personalizados por associado.
5. Uma comanda poderá possuir vários participantes.
6. Uma comanda pode ter mesa, reserva ou nenhum desses vínculos.
7. Uma comanda poderá ser dividida entre várias fichas individuais.
8. Uma pessoa poderá pagar apenas parte do seu consumo.
9. O restante deverá ser lançado na ficha correspondente.
10. O sistema deverá impedir lançamentos e pagamentos duplicados.
11. Alterações de preços não poderão modificar vendas anteriores.
12. O fechamento da comanda ou venda direta finalizada gera baixa automática no estoque.
13. Movimentações de estoque deverão possuir histórico.
14. O sistema deverá impedir que um mesmo item seja baixado duas vezes por causa de operações repetidas.
15. Movimentações financeiras deverão possuir histórico e rastreabilidade.
16. O proprietário terá acesso geral às informações e o garçom terá acesso somente às funcionalidades operacionais autorizadas.
17. Nenhuma movimentação financeira deverá ser apagada definitivamente. Correções deverão ser feitas por meio de estornos ou ajustes devidamente registrados.
18. O sistema deverá utilizar operações transacionais para garantir a consistência de comandas, pagamentos, fichas e estoque.

## 10. REQUISITOS DE INTERFACE E USABILIDADE

A aplicação deverá ser desenvolvida priorizando smartphones.

Requisitos:

- Layout responsivo.
- Interface limpa e intuitiva.
- Navegação simples.
- Botões e elementos adequados ao toque.
- Poucas etapas para abrir e fechar comandas.
- Busca rápida de alunos e produtos.
- Valores financeiros com destaque visual.
- Indicadores claros de pagamentos pendentes.
- Feedback imediato após operações.
- Instalação como PWA.

O garçom deverá conseguir abrir uma comanda, adicionar produtos e realizar o fechamento sem precisar navegar por diversas telas.

A tela de mesas deverá utilizar identificação visual clara para mesas livres e ocupadas.

A aplicação deverá ser utilizável em diferentes tamanhos de smartphones e também em computadores.

## 11. REQUISITOS TÉCNICOS E ARQUITETURA

A IA responsável pelo desenvolvimento deverá:

- Planejar a arquitetura antes de implementar.
- Utilizar banco de dados relacional.
- Garantir integridade das movimentações financeiras.
- Implementar autenticação e autorização por perfil.
- Garantir que operações financeiras e de estoque sejam transacionais.
- Manter histórico das operações.
- Implementar validações no backend, não apenas na interface.
- Estruturar o sistema em módulos independentes.
- Preparar a aplicação para futuras expansões.
- Priorizar desempenho em dispositivos móveis.
- Implementar rotinas agendadas para mensalidades e lembretes.
- Implementar processamento assíncrono para envio de mensagens pelo WhatsApp.
- Proteger credenciais e tokens da integração externa.
- Implementar mecanismos de prevenção de operações duplicadas.

Base candidata: Node.js/Express, Prisma/PostgreSQL e React/Vite. Evolution API é a integração escolhida. Validar o código existente antes de reutilizar.

## 12. CRITÉRIOS DE ACEITAÇÃO

O sistema será considerado funcional quando for possível:

1. Cadastrar associados e não associados.
2. Criar planos de associação.
3. Configurar mensalidades e vencimentos personalizados.
4. Gerar mensalidades automaticamente.
5. Consultar fichas individuais.
6. Registrar consumo diretamente em uma ficha.
7. Cadastrar mesas e identificar sua ocupação.
8. Abrir comandas com múltiplos participantes.
9. Adicionar produtos e calcular automaticamente os valores.
10. Dividir uma comanda entre diferentes participantes.
11. Registrar pagamentos totais e parciais.
12. Transferir automaticamente valores não pagos para as fichas individuais.
13. Controlar entradas e saídas de estoque.
14. Realizar baixa automática do estoque nas vendas.
15. Consultar histórico de vendas e pagamentos.
16. Visualizar relatórios financeiros.
17. Identificar mensalidades vencidas e aniversariantes.
18. Enviar lembretes automáticos pelo WhatsApp.
19. Visualizar alertas de estoque mínimo.
20. Utilizar todas as operações principais pelo celular.

## 13. DIRETRIZ DE DESENVOLVIMENTO

Antes de iniciar a implementação, analise toda a especificação e apresente:

- Arquitetura proposta.
- Modelagem do banco de dados.
- Relacionamentos entre entidades.
- Fluxos operacionais.
- Regras de negócio.
- Estrutura de módulos e telas.
- Estratégia de implementação.
- Estratégia de integração com WhatsApp.
- Estratégia de controle de estoque.

Identifique possíveis ambiguidades e apresente decisões recomendadas antes de consolidar a especificação.

Não implemente funcionalidades que contrariem as regras financeiras descritas.

O desenvolvimento deverá ser modular, organizado e incremental, garantindo que cada funcionalidade esteja integrada às demais e seja testada antes de avançar.

A prioridade é entregar um sistema confiável, simples de operar e adequado à rotina real do estabelecimento.

## 14. REQUISITOS FUNCIONAIS CONSOLIDADOS


RF01 — Cadastrar arenas, usuários e permissões individuais; permitir gestão de assinaturas da plataforma pelo superadmin.

RF02 — Cadastrar clientes únicos, com histórico financeiro, limite opcional de fiado e vínculos simultâneos de aluno e associado.

RF03 — Cadastrar quadras, modalidades, disponibilidade e preços por dia e faixa de horário.

RF04 — Criar reservas avulsas ou semanais, com sinal, pagamento antecipado ou posterior conforme configuração; cancelar, reagendar e vincular a comanda.

RF05 — Cadastrar grupos de associação com participantes fixos, horários semanais, quadra, valor padrão e vencimentos individuais. Permitir alteração de recorrência e cancelamento de ocorrência, liberando a quadra.

RF06 — Gerar mensalidades de associados, permitir valor integral ou proporcional na adesão e configurar política de atraso, suspensão e cancelamento.

RF07 — Registrar Day Use por dia ou horário, com preço configurável, cobrança direta ou via comanda, sem lista de presença da associação.

RF08 — Cadastrar alunos, professores, turmas, modalidades, planos de aula, matrículas múltiplas, aulas individuais/coletivas e mensalidades ou cobrança por aula. Bloquear quadra durante aulas. Sem frequência individual.

RF09 — Configurar professor sem remuneração, despesa manual, salário fixo, comissão por aluno ou aula, ou combinação; sem login de professor.

RF10 — Abrir comandas individuais ou coletivas, com ou sem reserva e cadastro de cliente; identificar por nome ou número; permitir múltiplas comandas por cliente.

RF11 — Adicionar, remover e transferir itens, aplicar desconto autorizado, dividir valores e pagamentos entre pessoas, receber parcialmente, fechar com saldo em fiado identificado e reabrir com autorização.

RF12 — Cadastrar produtos, categorias, movimentações de estoque; baixar estoque no fechamento; política configurável de estoque zerado.

RF13 — Abrir e fechar múltiplos caixas por arena e funcionário, conferir valores por forma de pagamento e registrar movimentações.

RF14 — Gerenciar contas a pagar e receber, despesas recorrentes, pagamentos parciais, quitação de várias dívidas e histórico individual.

RF15 — Cancelar reserva paga com devolução, crédito ou retenção conforme política e autorização.

RF16 — Exibir dashboard e relatórios de receitas por origem, despesas, inadimplência, faturamento, resultado e ocupação.

RF17 — Configurar WhatsApp próprio por arena, modelos, horários e frequência; enviar cobranças de mensalidades no vencimento e atraso, confirmação/lembrete de reserva, confirmação de pagamento e cobrança de fiado.

RF18 — Registrar auditoria de operações críticas e oferecer histórico de alterações.


RF19 — Cadastrar mesas por nome/número, ativar/desativar e mostrar livre, ocupada ou aguardando fechamento. Vínculo opcional com comanda; liberar mesa quando não houver comanda ativa.

RF20 — Ficha individual com produto, quantidade, preço histórico, data, origem, pagamentos e saldo; separar consumo de mensalidades no resumo. Lançamento direto de consumo sem comanda visível.

RF21 — Ratear igualmente, por valor manual, por itens ou combinação; pagamentos coletivos e mistos (dinheiro, PIX, débito, crédito), com destino explícito de todo saldo.

RF22 — Estoque mínimo, unidade de medida, descrição, situação, alertas e histórico de entradas, saídas e ajustes. Registrar compras como despesas, independentemente da entrada física.

RF23 — Aniversariantes por dia/período, mensagens opcionais autorizadas, habilitação de lembretes por cliente.

RF24 — PWA instalável, responsiva, priorizando celular, busca rápida e operações comerciais com poucos cliques.

RF25 — Evolution API: URL, chave, instância por arena, status, conexão por QR quando aplicável, webhooks, histórico, erros e reenvios. Usar documentação da versão instalada.

RF26 — Relatórios de vendas por produto/período, consumo por pessoa, recebimentos por modalidade, mensalidades, produtos mais vendidos, mesas e comandas abertas.


## 15. REGRAS DE NEGÓCIO CONSOLIDADAS


RN01 — Todo aluno e associado é cliente; vínculos podem coexistir. Não duplicar cadastro.

RN02 — Associação é grupo fixo; exemplo: Clara, Walace, Edgard e Vanessa, seg/qua/sex 18h–20h, R$ 60 por pessoa/mês. Valores e horários são exemplos configuráveis.

RN03 — A ocorrência do grupo ocupa a quadra inteira. Cancelar uma ocorrência libera apenas aquela data; restaurar ou reagendar exige disponibilidade. Não controlar presença individual.

RN04 — Cancelar encontro não reduz mensalidade automaticamente. Cancelar vínculo encerra cobranças futuras conforme vigência, preservando dívidas anteriores.

RN05 — Vencimentos individuais; gerar uma cobrança por vínculo e competência. Adesão parcial e inadimplência seguem política configurada.

RN06 — Day Use pode ser diário ou por horário, com cobrança direta ou via comanda; não implica associação.

RN07 — Aulas bloqueiam agenda; aluno pode ter várias matrículas; não há frequência individual. Professor não tem acesso próprio.

RN08 — Remuneração de professor é opcional. Comissão por aluno/aula e salário fixo ou despesa manual conforme configuração; base exata de comissão deve ser validada antes de automatizar.

RN09 — Comanda pode ser anônima; fiado exige cliente identificado e respeita limite opcional. Comanda fechada pode permanecer devedora.

RN10 — Pagamentos coletivos identificam valores e responsáveis pelo saldo; pagamentos mistos e parciais não podem exceder o saldo sem tratamento explícito de crédito/troco.

RN11 — Reabertura exige permissão e auditoria; preservar pagamentos e reverter/reaplicar estoque sem duplicidade. Transferências e descontos preservam histórico.

RN12 — Estoque baixa somente no fechamento, com política de saldo insuficiente configurável e validação atômica.

RN13 — Caixa registra recebimentos efetivos; dívida não é entrada de dinheiro. Uma cobrança vinculada à comanda não pode gerar receita duplicada.

RN14 — Quitação múltipla distribui valores entre dívidas selecionadas; saldo e status são atualizados atomicamente.

RN15 — Cancelamento de reserva paga registra devolução, crédito ou retenção; crédito não é novo recebimento.

RN16 — Cada arena configura exigência de sinal, políticas de cancelamento, estoque, atraso, limite de fiado e WhatsApp.

RN17 — Cobranças automáticas verificam saldo antes do envio, respeitam preferências e evitam duplicidade.

RN18 — Fechamento de caixa não apaga movimentações; ajustes posteriores exigem registro e autorização.


RN19 — Mesa opcional (prevalece a regra do Alla Arena sobre a obrigatoriedade presencial do spec do Alan). Estado derivado das comandas ativas; reabertura não pode ocupar mesa já comprometida sem tratamento explícito.

RN20 — Ficha individual é visão das cobranças e pagamentos, não um segundo saldo independente. Fiado exige cadastro e autorização. Lançamento direto é uma venda finalizada atomicamente, com baixa de estoque e cobrança única; proposta técnica para conciliar com a regra de baixa no fechamento.

RN21 — Rateio deve fechar exatamente em centavos; arredondamento determinístico. Preservar preços históricos. Fiado não é meio de recebimento em caixa.

RN22 — Sem entidade de fornecedor. Despesa pode ter descrição livre do favorecido; entrada de estoque não gera automaticamente uma segunda despesa. Compras a prazo podem ser contas a pagar.

RN23 — Evolution API isolada do financeiro; falha de mensagem não desfaz pagamento. Respeitar consentimento, preferências, horários e regras do canal. Credenciais somente no servidor.

RN24 — Sem frequência individual em aulas ou associações. Para comissão por aula, confirmar realização/cancelamento da ocorrência, não presença de alunos.


## 16. REQUISITOS NÃO FUNCIONAIS


RNF01 — Isolamento multiempresa: validar empresa e autorização no servidor em toda consulta e mutação; testar acesso cruzado.

RNF02 — Segurança: senhas com hash seguro, segredos fora do Git, tokens protegidos, validação de entradas, rate limiting e HTTPS em produção.

RNF03 — Integridade monetária: Decimal ou centavos inteiros; operações atômicas, arredondamento explícito e prevenção de duplicidade.

RNF04 — Concorrência: impedir sobreposição de reservas e pagamentos acima do saldo; proteger estoque e fechamento simultâneo.

RNF05 — Auditoria: identificar ator, empresa, data e operação em alterações sensíveis; motivo opcional, com registro técnico automático quando necessário; preservar histórico.

RNF06 — Privacidade: minimizar dados pessoais, restringir acesso e definir retenção e atendimento a direitos LGPD.

RNF07 — Usabilidade: interface responsiva, acessível e adequada ao atendimento rápido.

RNF08 — Confiabilidade: backups automatizados, restauração testada, logs sem segredos e monitoramento de falhas.

RNF09 — Automação: jobs persistentes, idempotentes, com tentativas controladas, fuso por arena e registro de entrega.

RNF10 — Manutenção: migrations versionadas, testes unitários e de integração, ambientes separados e documentação atualizada.


## 17. FLUXOS E ACEITAÇÃO COMPLEMENTAR


UC01 — Atendente reserva quadra: selecionar intervalo, cliente e preço; validar conflito; registrar sinal se houver. Aceite: duas solicitações simultâneas não ocupam a mesma quadra.

UC02 — Administrador cancela encontro de associação: escolher data, cancelar e liberar intervalo. Aceite: demais semanas e mensalidades permanecem intactas; novo aluguel pode ocupar o horário.

UC03 — Atendente fecha comanda coletiva: distribuir valores, registrar pagamentos e atribuir saldo a clientes identificados. Aceite: total de pagamentos e dívidas corresponde ao total líquido; estoque baixado uma vez.

UC04 — Financeiro quita dívidas: selecionar contas, informar valor e forma, distribuir pagamento. Aceite: saldo de cada conta correto e uma única entrada efetiva no caixa.

UC05 — Administrador matricula aluno: selecionar turma e plano, valor e vencimento. Aceite: matrícula múltipla permitida, sem duplicar cliente; cobrança recorrente única.

UC06 — Administrador configura professor proprietário sem remuneração. Aceite: nenhuma despesa automática gerada.

UC07 — Job gera mensalidades e envia cobrança: localizar competências e vencimentos, verificar saldo e preferências. Aceite: reexecução não duplica cobrança ou mensagem; mensalidade paga não recebe cobrança.

UC08 — Financeiro cancela reserva paga: escolher destino do valor e confirmar a operação; motivo opcional. Aceite: devolução, crédito ou retenção conciliáveis com pagamento original.

UC09 — Atendente reabre comanda autorizada. Aceite: pagamentos preservados, estoque revertido e reaplicado uma vez no novo fechamento.

UC10 — Superadmin cadastra arena. Aceite: usuário de outra arena não consegue ler ou alterar seus dados.


UC11 — Garçom abre mesa, adiciona participantes e produtos, divide por itens/valores e fecha. Aceite: mesa liberada, estoque baixado uma vez e todo centavo destinado.

UC12 — Operador lança consumo direto na ficha. Aceite: cobrança e estoque consistentes, sem duplicidade em reenvio.

UC13 — Proprietário registra compra como despesa e entrada de produtos separadamente. Aceite: sem fornecedor obrigatório e sem despesa duplicada.

UC14 — Arena conecta instância Evolution API. Aceite: status e histórico isolados por empresa; falhas e reenvios tratados sem duplicação; cliente desabilitado não recebe lembrete.

UC15 — Garçom usa PWA no celular. Aceite: instalar em navegador compatível, operar mesas e comandas, sem acesso a relatórios gerais ou ajuste manual de estoque.


Sem cadastro de fornecedor, sem frequência individual e sem portal de professor. Não automatizar comissão sem validar sua base de cálculo. A definição de lucro deve distinguir resultado de caixa e resultado econômico; não apresentar margem exata sem dados de custo suficientes.

## 18. DECISÕES APROVADAS PARA O MÓDULO 01

Aprovadas por Laura para implementação do módulo 01; complementam as regras anteriores sem alterar os demais domínios.

**Clientes:** nome obrigatório; CPF e telefone opcionais. CPF informado deve ser normalizado, validado e único por arena; telefone normalizado gera alerta de possível duplicidade, sem impedir cadastro. Nomes iguais são permitidos. Cada cliente possui identificador interno único e seus dados são independentes entre arenas. Fiado exige cliente cadastrado conforme as regras desta SPEC.

**Assinaturas SaaS:** estados em teste, ativa, vencida, suspensa e cancelada; gestão manual pelo superadmin, sem integração a gateway nesta etapa. Planos têm valores, vencimentos, período experimental, tolerância e limites de usuários e quadras configuráveis. Permitir ativação, suspensão e reativação. Na arena suspensa, administrador pode consultar dados, mas novas operações comerciais são bloqueadas. Sem exclusão automática de dados. Assinaturas da plataforma são independentes de mensalidades de associados.

**Autenticação:** sessões opacas revogáveis e armazenadas de forma segura; cookies HttpOnly, Secure em produção e SameSite adequado, com proteção CSRF. Senhas usam Argon2id. Recuperação por e-mail usa token temporário de uso único, armazenado de forma segura, e respostas que não revelem existência de contas. Primeiro superadmin é criado por script seguro em terminal, sem credenciais fixas. Limitar tentativas; revogar sessões no logout, alteração de senha, inativação ou perda de acesso. Usar provedor de e-mail local em desenvolvimento e testes, sem tokens em logs.

**Identidade e autorização:** contas operacionais são independentes por arena; mesmo e-mail pode existir em arenas distintas, com unicidade na arena. O login identifica explicitamente a arena por identificador exclusivo. Credenciais, sessões, perfis e permissões são independentes por arena, e a identidade do superadmin é separada. Perfis iniciais: proprietário, administrador, financeiro, atendente e garçom; perfis operacionais são personalizáveis. Permissões individuais podem complementar ou restringir o perfil, prevalecendo a negativa explícita. Nenhum usuário pode elevar seus privilégios ou conceder privilégios superiores aos seus; apenas proprietário atribui perfil de administrador. Proteger o último proprietário ativo contra remoção ou inativação indevida. Toda autorização é obrigatória no backend.

**Limite de usuários SaaS:** contam os usuários ativos, incluindo o proprietário inicial. Uma arena sem assinatura vigente não pode cadastrar outros usuários além do proprietário inicial. A reativação exige assinatura vigente e respeita o mesmo limite. Decisão de Laura registrada durante a implementação do módulo 01.


### Complemento aprovado — 17/12/2026

Assinatura ativa ou em teste permite operações. Assinatura
vencida permite operações durante a tolerância configurada.
Assinaturas suspensas, canceladas, encerradas ou vencidas fora
da tolerância bloqueiam cadastro e reativação de funcionários
e deverão bloquear novas operações comerciais nos módulos
correspondentes. Dados existentes são preservados.

Somente proprietários podem modificar o acesso de administradores.
Alterações de usuários e perfis devem respeitar as permissões
efetivas do responsável pela operação, incluindo concessões
e restrições individuais. É proibida a elevação dos próprios
privilégios. A proteção do último proprietário ativo permanece.
