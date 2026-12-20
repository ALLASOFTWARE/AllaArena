# Etapa 02.4.2 — Integração dos estornos

Estado: backend preparado, aguardando validação local com PostgreSQL.

Em 20/12/2026, Laura confirmou a regra de estorno no caixa aberto atualmente, preservando o fechamento original. A migration 202612200001_module02_payment_reversals foi informada como aplicada exclusivamente no ambiente de testes; 46 testes unitários e os quatro testes integrados anteriores passaram.

## Operação

POST /payments/:id/reversals — permissão payments.reverse, autenticação, CSRF e autorização na transação. O corpo contém sessionId, reason, operationKey e allocations (chargeId e amount). O total é derivado das alocações. Não é permitido selecionar modalidade, operador, arena ou movimento original através do corpo. O estorno usa o método do recebimento original e o caixa aberto do operador; dinheiro físico insuficiente bloqueia a operação. Justificativa e idempotência obrigatórias; pagamento, alocações originais e caixa encerrado permanecem intactos. O saldo disponível de cada alocação original limita estornos sucessivos.

GET /payments/:id preserva amount original e acrescenta reversedAmount, netAmount, reversalStatus (NONE/PARTIAL/FULL), alocações líquidas e detalhes dos estornos. A listagem informa montantes originais/líquidos/estornados no escopo selecionado. Cobranças, resumos, prévia de recebimento, limite de fiado e novos pagamentos usam saldo líquido. Novas arenas recebem a permissão inicial de estorno somente no perfil proprietário.

## Validação

- Script de atualização testado em cópias dos serviços reais de cobrança e fiado e em trechos representativos (não arquivos integrais) dos outros arquivos fornecidos; recusou reaplicação sem modificar o conteúdo.
- Dois testes unitários de fiado passaram sobre a versão atualizada em cópia temporária.
- Sintaxe dos novos arquivos JS e Python validada.
- Testes novos de validação e integração preparados, ainda não executados com as dependências e PostgreSQL do projeto. Verificar execução local e corrigir divergências de integração.
- Teste integrado usa transação externa com rollback e força constraints diferidas; não comprova concorrência real entre conexões independentes.
- Permanecem pendentes: interface, autorização visual, teste HTTP do novo endpoint, concorrência real, testes adversariais das constraints, validação visual e eventual política de cancelamento de cobrança totalmente estornada. A regra atual ainda proíbe cancelar uma cobrança com histórico de recebimento mesmo após estorno integral.
- Não aplicar migration no banco de desenvolvimento nem disponibilizar operação para operadores antes de integrar a apresentação de histórico e conferir os testes.
