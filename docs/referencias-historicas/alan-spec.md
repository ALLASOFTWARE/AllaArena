# SPEC — SISTEMA DE GESTÃO ESPORTIVA E COMERCIAL

**Versão:** 2.0

## 1. OBJETIVO DO SISTEMA

Desenvolver um sistema web de gestão para um estabelecimento que oferece aulas e atividades esportivas, como Beach Tennis, e também possui um espaço comercial com venda de alimentos e bebidas.

O sistema deverá centralizar a gestão de alunos, associados, mensalidades, consumo, vendas, comandas, mesas, estoque e financeiro.

O proprietário deverá conseguir acompanhar toda a operação, inclusive remotamente, enquanto o garçom utilizará o sistema para registrar vendas e administrar comandas.

**Plataforma:** aplicação web responsiva, preferencialmente PWA (Progressive Web App), priorizando a utilização em smartphones. A interface deverá ser simples, rápida e intuitiva, com poucos cliques para executar as operações mais frequentes.

## 2. TIPOS DE ACESSO

O sistema terá dois perfis de acesso.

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
- Tipo de cadastro (associado/não associado).
- Observações.

Não deverá existir duplicidade de cadastros para uma mesma pessoa.

### 3.2. Controle de associados e planos

O proprietário poderá:

- Criar planos de associação predefinidos.
- Definir nome e descrição dos planos.
- Definir valores e condições de pagamento.
- Definir periodicidade da cobrança.
- Definir dia de vencimento.
- Associar um aluno a determinado plano.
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

- Selecionar uma mesa disponível.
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
- Lançamento na ficha (fiado).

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

As vendas realizadas nas comandas deverão gerar automaticamente a baixa correspondente no estoque.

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
6. Uma comanda deverá estar vinculada a uma mesa quando aberta no atendimento presencial.
7. Uma comanda poderá ser dividida entre várias fichas individuais.
8. Uma pessoa poderá pagar apenas parte do seu consumo.
9. O restante deverá ser lançado na ficha correspondente.
10. O sistema deverá impedir lançamentos e pagamentos duplicados.
11. Alterações de preços não poderão modificar vendas anteriores.
12. As vendas deverão gerar baixa automática no estoque.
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

A tecnologia deverá ser escolhida considerando facilidade de manutenção, segurança e possibilidade de evolução.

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
