# Etapa 02.5.2 — Contas a pagar: cadastro e consultas

RF14, RN13, RN14 e RN22. Mantém o schema da etapa 02.5.1, sem migration nova.
Não altera a API de recebimentos nem cria fornecedor.

## Rotas

Todas sob /payables, autenticadas, com CSRF em escritas e escopo da arena derivado da sessão.

| Método e rota | Permissão | Retorno |
|---|---|---|
| GET /categories | payables.read | categories, page, hasMore |
| POST /categories | expenses.categories.manage | category |
| PATCH /categories/:id | expenses.categories.manage | category |
| GET /summary | payables.read | summary |
| GET / | payables.read | payables, page, hasMore |
| GET /:id | payables.read | payable |
| POST / | payables.create | payable |
| PATCH /:id | payables.update | payable |
| POST /:id/cancel | payables.cancel | payable |

Categorias: name; edição também active. Não são excluídas. A categoria é criada pela arena; não há seed de categorias. Consulta por search e status ALL/ACTIVE/INACTIVE.
Conta: categoryId, description (obrigatória no schema atual), beneficiary opcional, amount em string decimal positiva, competenceDate, dueDate opcional e operationKey. Edição aceita os campos comerciais e expectedUpdatedAt (timestamp devolvido pela consulta); rejeita edição de conta recorrente até módulo de origem e de contas com histórico de pagamentos. Cancelamento usa cancelKey e cancelReason opcional; preserva histórico original. Reenvios de criação com mesmos dados e ator, ou cancelamento com mesma chave, ator e motivo, não geram novo lançamento. Se os dados originais de uma criação tiverem sido editados, o reenvio pode resultar em conflito, sem duplicidade.

Consulta: page, search (descrição, favorecido ou categoria), categoryId, from/to (competência, inclusivos) e status ALL/OPEN/PENDING/PARTIAL/OVERDUE/PAID/CANCELED.
Status calculado e separado do status persistido ACTIVE/CANCELED; parcial vencido mantém PARTIAL e isOverdue=true, aparecendo no filtro OVERDUE. Vencimento no fuso America/Sao_Paulo. Canceladas não compõem saldo aberto nem montante original ativo. Resumo usa os mesmos filtros, exceto status e paginação, para manter cartões globais do recorte; valores em strings decimais.
Criação/cancelamento não movimentam caixa. A listagem já lê as alocações existentes, mas não expõe pagamento de despesa até a etapa que implementará pagamentos e sua correção.

## Validação

- npm test
- npm run build --prefix frontend
- git diff --check
- NODE_ENV=test node --test tests/module02-payables-backend.integration.js (com a configuração isolada e guardada do projeto; jamais apontar ao desenvolvimento).

O teste PostgreSQL cria arenas sintéticas e faz rollback ao final; exige banco alla_arena_test, usuário arena_test e 127.0.0.1. Exercita categorias, permissões, isolamento, replay, valores e alocações, edição, cancelamento e resumo.
Os testes da etapa estrutural e regressões financeiras devem continuar passando. Testes reais de HTTP/CSRF, concorrência, UI e pagamentos ficam pendentes. Não marcar módulo 02 concluído.
