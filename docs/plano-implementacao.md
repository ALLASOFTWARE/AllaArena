# PLANO DE IMPLEMENTAÇÃO — ALLA ARENA

**Documento relacionado:** `docs/spec.md`
**Versão:** 0.3

## 1. OBJETIVO

Este documento estabelece a estratégia de implementação do sistema de gestão esportiva e comercial.

A implementação deverá seguir dez módulos independentes, mas integrados entre si.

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

### MÓDULO 00 — PREPARAÇÃO E AUDITORIA

**Dependências:** Nenhuma.

**Funcionalidades:** Inventariar código, autorização, segredos, dependências, schema e migrations; criar ambiente independente e suíte baseline.

**Critérios de conclusão e testes obrigatórios:** Banco novo; original intacto; testes executáveis; autorização registrada; proposta de arquitetura e modelo revisada.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

### MÓDULO 01 — MULTIEMPRESA, AUTENTICAÇÃO E PESSOAS

**Dependências:** 00.

**Funcionalidades:** RF01, RF02, RF18; perfis, permissões, clientes, auditoria e administração da plataforma.

**Critérios de conclusão e testes obrigatórios:** Testes de acesso cruzado por ID e relações; garçom sem acesso administrativo; cadastro único por arena.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

### MÓDULO 02 — NÚCLEO FINANCEIRO E CAIXAS

**Dependências:** 01.

**Funcionalidades:** RF13, RF14; cobranças, pagamentos, alocações, créditos, estornos, despesas e caixas; Decimal e transações.

**Critérios de conclusão e testes obrigatórios:** Pagamento parcial e múltiplo; concorrência não excede saldo; dívida não entra no caixa; estorno rastreável; fechamento por operador.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

### MÓDULO 03 — QUADRAS, PREÇOS E AGENDA

**Dependências:** 01, 02.

**Funcionalidades:** RF03, RF04, RF15; recorrência, sinal, cancelamento, reagendamento e política de crédito.

**Critérios de conclusão e testes obrigatórios:** Duas reservas simultâneas conflitantes: apenas uma aceita; cancelar ocorrência libera data; devolução/crédito/retenção conciliados.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

### MÓDULO 04 — ASSOCIAÇÕES, ALUNOS E PROFESSORES

**Dependências:** 02, 03.

**Funcionalidades:** RF05, RF06, RF08, RF09; grupos fixos, turmas, matrículas, remuneração e mensalidades.

**Critérios de conclusão e testes obrigatórios:** Geração repetida não duplica mensalidade; cancelamento preserva dívida; sem frequência; professor sem remuneração não gera despesa; validar comissão antes de automatizar.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

### MÓDULO 05 — PRODUTOS, ESTOQUE E MESAS

**Dependências:** 01.

**Funcionalidades:** RF12, RF19, RF22; catálogo, preço histórico, estoque mínimo, mapa de mesas e movimentos.

**Critérios de conclusão e testes obrigatórios:** Entrada e ajuste auditados; garçom não ajusta estoque; preço antigo preservado; sem fornecedor obrigatório.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

### MÓDULO 06 — COMANDAS, RATEIO, FICHAS E DAY USE

**Dependências:** 02, 03, 04, 05.

**Funcionalidades:** RF07, RF10, RF11, RF20, RF21; venda direta, descontos, transferências, fiado e reabertura.

**Critérios de conclusão e testes obrigatórios:** Rateio exato em centavos; fechamento atômico; estoque baixa uma vez; reabertura preserva pagamentos; fiado exige cliente; mesa liberada; Day Use não duplica cobrança.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

### MÓDULO 07 — DASHBOARD E RELATÓRIOS

**Dependências:** 02, 04, 06.

**Funcionalidades:** RF16, RF26; vendas, recebimentos, despesas, ocupação, inadimplência e estoque.

**Critérios de conclusão e testes obrigatórios:** Relatórios reconciliam com dados de origem; vendido separado de recebido; filtros por arena e período.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

### MÓDULO 08 — EVOLUTION API E AUTOMAÇÕES

**Dependências:** 01, 02, 03, 04, 06.

**Funcionalidades:** RF17, RF23, RF25; instância por arena, QR quando aplicável, webhook, modelos, jobs e aniversariantes.

**Critérios de conclusão e testes obrigatórios:** Credenciais protegidas; webhook repetido não duplica evento; cobrança paga não recebe lembrete; falha externa não desfaz pagamento; respeitar preferências.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

### MÓDULO 09 — PWA, HOMOLOGAÇÃO E PUBLICAÇÃO

**Dependências:** 01–08.

**Funcionalidades:** RF24; responsividade, instalação, testes ponta a ponta, backup, restauração, deploy e operação.

**Critérios de conclusão e testes obrigatórios:** Fluxo de garçom no celular; instalação em navegador compatível; sem cache sensível; restauração validada; regressão e isolamento aprovados.

Executar testes unitários de regras, integração com PostgreSQL isolado e fluxos de interface aplicáveis. Registrar comandos, resultados e evidências em progresso.md.

## 4. DEPENDÊNCIAS ENTRE OS MÓDULOS

- 00: Nenhuma.
- 01: 00.
- 02: 01.
- 03: 01, 02.
- 04: 02, 03.
- 05: 01.
- 06: 02, 03, 04, 05.
- 07: 02, 04, 06.
- 08: 01, 02, 03, 04, 06.
- 09: 01–08.

A ordem numérica é a sequência recomendada; não iniciar módulo com dependências incompletas.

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

O objetivo não é desenvolver dez sistemas separados, mas um único sistema integrado, organizado em módulos.

A IA deverá preservar a consistência arquitetural e funcional durante todo o desenvolvimento.

`docs/spec.md` permanece como fonte oficial dos requisitos.

Em caso de conflito entre este plano e a SPEC, prevalece a SPEC. Qualquer alteração necessária deverá ser documentada e aprovada antes de modificar o comportamento do sistema.

### Ordem de entrega do MVP — 21/12/2026

Prioridade aprovada: financeiro, produtos/estoque, comandas e venda direta, associação/mensalidades, painel básico e homologação. Agenda avançada adiada. O núcleo de comandas não exigirá reserva; vínculos opcionais com agenda serão integrados posteriormente. A modificação da ordem não elimina os critérios de segurança, isolamento, concorrência e rastreabilidade da SPEC. Créditos e outros requisitos não homologados permanecem pendentes de definição antes da entrega.
