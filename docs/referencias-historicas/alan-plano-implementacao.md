# PLANO DE IMPLEMENTAÇÃO — SISTEMA DE GESTÃO ESPORTIVA E COMERCIAL

**Documento relacionado:** `docs/spec.md`  
**Versão:** 1.0

## 1. OBJETIVO

Este documento estabelece a estratégia de implementação do sistema de gestão esportiva e comercial.

A implementação deverá seguir seis módulos independentes, mas integrados entre si.

A especificação `docs/spec.md` é a fonte oficial dos requisitos funcionais e das regras de negócio.

Este documento define a ordem de desenvolvimento, as dependências entre módulos e os critérios para considerar cada etapa concluída.

## 2. REGRAS GERAIS DE DESENVOLVIMENTO

A IA desenvolvedora deverá respeitar as seguintes diretrizes:

1. Consultar `docs/spec.md` antes de implementar qualquer funcionalidade.
2. Não criar funcionalidades que contrariem a especificação.
3. Não duplicar entidades, serviços ou regras de negócio já implementados.
4. Manter uma arquitetura modular.
5. Garantir integração entre os módulos.
6. Desenvolver e testar cada módulo antes de avançar.
7. Não considerar uma funcionalidade concluída apenas porque sua interface está pronta.
8. Garantir que as operações financeiras sejam consistentes e rastreáveis.
9. Não remover funcionalidades existentes para facilitar novas implementações.
10. Atualizar a documentação técnica sempre que houver mudanças relevantes.

Cada módulo deverá possuir seus próprios testes e critérios de aceitação.

## 3. ETAPAS DE IMPLEMENTAÇÃO

### MÓDULO 01 — AUTENTICAÇÃO, USUÁRIOS E PESSOAS

**Objetivo:** construir a estrutura básica do sistema e o cadastro centralizado de pessoas.

Funcionalidades:

- Autenticação.
- Gerenciamento de usuários.
- Perfis de acesso (proprietário e garçom).
- Controle de permissões.
- Cadastro de alunos e clientes.
- Classificação entre associado e não associado.
- Consulta e edição de cadastros.
- Histórico básico de pessoas.

Critérios de conclusão:

- Proprietário consegue acessar todas as funcionalidades administrativas.
- Garçom consegue acessar somente as funcionalidades autorizadas.
- É possível cadastrar, editar e consultar pessoas.
- O sistema impede cadastros duplicados conforme as regras definidas.
- As permissões são validadas também no backend.

### MÓDULO 02 — PLANOS, MENSALIDADES E FICHAS INDIVIDUAIS

**Objetivo:** implementar o controle financeiro individual dos alunos.

Funcionalidades:

- Cadastro de planos.
- Valores predefinidos.
- Valores personalizados por associado.
- Configuração de periodicidade e vencimento.
- Geração automática de mensalidades.
- Registro de pagamentos.
- Pagamentos parciais.
- Fichas individuais de consumo.
- Histórico de débitos e pagamentos.
- Separação entre mensalidades e consumo.

Critérios de conclusão:

- É possível associar uma pessoa a um plano.
- O sistema gera cobranças recorrentes corretamente.
- Alterações de planos não modificam cobranças antigas.
- Pessoas não associadas também possuem fichas.
- É possível registrar pagamentos parciais.
- O saldo devedor é calculado corretamente.
- Todas as movimentações possuem histórico.

### MÓDULO 03 — PRODUTOS, ESTOQUE, MESAS E COMANDAS

**Objetivo:** implementar a operação comercial do estabelecimento.

Funcionalidades:

- Cadastro de produtos.
- Categorias de produtos.
- Preços de venda.
- Controle simples de estoque.
- Registro de entradas e saídas.
- Estoque mínimo.
- Cadastro de mesas.
- Visualização de mesas livres e ocupadas.
- Abertura de comandas.
- Identificação de participantes.
- Adição e remoção de produtos.
- Atualização do total da comanda.

Critérios de conclusão:

- É possível cadastrar e gerenciar produtos.
- O estoque é atualizado corretamente.
- As mesas apresentam seus estados corretamente.
- O garçom consegue abrir comandas pelo celular.
- É possível adicionar vários produtos a uma comanda.
- O sistema mantém o histórico das operações.
- O estoque não sofre baixas duplicadas.

### MÓDULO 04 — DIVISÃO DE COMANDAS E PAGAMENTOS

**Objetivo:** implementar o fechamento financeiro das comandas e sua integração com as fichas individuais.

Funcionalidades:

- Divisão igualitária.
- Divisão por valores personalizados.
- Atribuição de produtos a participantes.
- Pagamentos individuais.
- Pagamentos coletivos.
- Pagamentos parciais.
- Combinação de pagamentos imediatos e fiado.
- Transferência automática de valores pendentes para as fichas.
- Fechamento de comandas.
- Liberação automática das mesas.

Critérios de conclusão:

- Uma comanda pode ter vários participantes.
- Cada participante pode pagar de maneira independente.
- Os valores não pagos são lançados nas fichas corretas.
- Não existem cobranças duplicadas.
- A soma dos pagamentos e dos valores lançados nas fichas corresponde ao total da comanda.
- O estoque é atualizado uma única vez.
- A operação de fechamento é atômica e consistente.

### MÓDULO 05 — FINANCEIRO, DASHBOARD E RELATÓRIOS

**Objetivo:** oferecer ao proprietário uma visão consolidada da operação.

Funcionalidades:

- Dashboard administrativo.
- Total de vendas.
- Total recebido.
- Valores pendentes.
- Mensalidades recebidas e vencidas.
- Consumo individual.
- Relatórios por período.
- Relatórios por produto.
- Relatórios por modalidade de pagamento.
- Consulta de inadimplentes.
- Histórico financeiro.
- Indicadores de estoque.

Critérios de conclusão:

- Os relatórios refletem os dados reais do sistema.
- Valores vendidos são diferenciados dos valores recebidos.
- Débitos são apresentados corretamente.
- É possível consultar informações por período.
- O dashboard apresenta informações atualizadas.
- O proprietário possui visão consolidada da empresa.

### MÓDULO 06 — EVOLUTION API, AUTOMAÇÕES E PWA

**Objetivo:** implementar as automações de comunicação e finalizar a experiência de utilização.

#### 6.1. Integração com Evolution API

Implementar integração com a Evolution API para comunicação pelo WhatsApp.

Funcionalidades:

- Configuração da URL da Evolution API.
- Configuração da API Key.
- Configuração da instância.
- Gerenciamento da conexão.
- Consulta do estado da conexão.
- Processo de conexão da instância por QR Code, quando aplicável.
- Serviço centralizado de envio de mensagens.
- Recebimento e processamento de eventos por webhook, quando disponíveis.
- Histórico de mensagens.
- Tratamento de erros.
- Tentativas de reenvio.
- Proteção das credenciais.

A integração deverá ser isolada em um módulo próprio, evitando dependência direta entre a Evolution API e as regras financeiras do sistema.

A implementação deverá utilizar a documentação correspondente à versão efetivamente instalada da Evolution API.

#### 6.2. Automações

Implementar:

- Lembretes de mensalidades próximas do vencimento.
- Lembretes de mensalidades vencidas.
- Lembretes de consumo pendente.
- Mensagens de aniversário.
- Configuração de antecedência e frequência.
- Habilitação e desabilitação por pessoa.
- Histórico de mensagens enviadas.

Garantir que cobranças quitadas não gerem novos lembretes indevidos.

Implementar processamento assíncrono e mecanismos para evitar mensagens duplicadas.

#### 6.3. PWA

Implementar:

- Instalação da aplicação.
- Layout responsivo.
- Ícones e identificação do aplicativo.
- Experiência otimizada para smartphones.
- Navegação simplificada.
- Tratamento de conectividade.
- Feedback visual das operações.

A interface deverá priorizar o uso em celulares, principalmente nas telas de mesas, comandas e vendas.

Critérios de conclusão:

- Integração com Evolution API funcional.
- Mensagens automatizadas funcionando.
- Histórico de envios disponível.
- Falhas de comunicação tratadas.
- PWA instalável.
- Interface adaptada a smartphones e computadores.

## 4. DEPENDÊNCIAS ENTRE OS MÓDULOS

A ordem de implementação deverá respeitar as dependências:

- Módulo 01 é pré-requisito para todos os demais.
- Módulo 02 depende do Módulo 01.
- Módulo 03 depende do Módulo 01.
- Módulo 04 depende dos Módulos 02 e 03.
- Módulo 05 depende dos Módulos 02, 03 e 04.
- Módulo 06 depende principalmente dos Módulos 02 e 05 para as automações de cobrança, e dos Módulos 01 a 05 para a experiência final.

Os módulos poderão compartilhar serviços e entidades, mas não deverão duplicar responsabilidades.

## 5. CONTROLE DE PROGRESSO

Manter um arquivo `docs/progresso.md` contendo:

- Módulo atual.
- Funcionalidades concluídas.
- Funcionalidades pendentes.
- Testes realizados.
- Problemas identificados.
- Decisões técnicas tomadas.
- Próximas atividades.

Utilizar os seguintes estados:

- NÃO INICIADO.
- EM DESENVOLVIMENTO.
- EM TESTE.
- CONCLUÍDO.
- BLOQUEADO.

Uma etapa somente poderá ser marcada como concluída após implementação, integração e testes.

## 6. REGRAS PARA AVANÇAR ENTRE MÓDULOS

Antes de iniciar um novo módulo:

1. Verificar se as dependências estão concluídas.
2. Consultar a documentação atualizada.
3. Verificar se existem pendências no módulo anterior.
4. Garantir que os testes existentes continuam passando.

Ao concluir um módulo:

1. Executar os testes automatizados.
2. Realizar testes de integração.
3. Validar os critérios de aceitação.
4. Atualizar `docs/progresso.md`.
5. Atualizar a documentação técnica.
6. Registrar eventuais limitações conhecidas.

Não avançar deixando erros críticos ou inconsistências financeiras.

## 7. DIRETRIZ FINAL

O objetivo não é desenvolver seis sistemas separados, mas um único sistema integrado, organizado em módulos.

A IA deverá preservar a consistência arquitetural e funcional durante todo o desenvolvimento.

`docs/spec.md` permanece como fonte oficial dos requisitos.

Em caso de conflito entre este plano e a SPEC, prevalece a SPEC. Qualquer alteração necessária deverá ser documentada e aprovada antes de modificar o comportamento do sistema.
