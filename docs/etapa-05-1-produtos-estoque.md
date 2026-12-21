# Etapa 05.1 — Produtos e estoque

## API
Todas as rotas exigem a sessão da arena e permissão específica; mutações exigem CSRF e assinatura operacional, reutilizando a transação e auditoria financeiras. Não aceitar arenaId, actorId ou saldo do cliente HTTP.

- GET /products?search=&status=ALL&stock=ALL&page=1 — `products.read`; status ALL/ACTIVE/INACTIVE, stock ALL/LOW/NEGATIVE, categoryId opcional. Retorna products, page, hasMore; stockQuantity, lowStock, negativeStock, salePrice e minimumStock.
- GET /products/:id — `products.read`.
- POST /products — `products.create` (estoque inicial positivo também exige stock.adjust). Corpo name, categoryId, description opcional, unit, salePrice, minimumStock, initialStock opcional, operationKey. Valores decimais em texto, ponto como separador.
- PATCH /products/:id — `products.update`. Campos completos name, categoryId, description, unit, salePrice, minimumStock, active, expectedUpdatedAt. Não aceita saldo nem estoque inicial. A unidade não muda após movimento.
- GET /products/categories — `products.read`; POST /products/categories e PATCH /products/categories/:id — `products.categories.manage`. POST name; PATCH name, active, expectedUpdatedAt. Inativar categoria não altera produtos existentes.
- GET /products/movements?productId=&page=1 — `stock.read`; retorno movements, page, hasMore.
- POST /products/:id/movements — `stock.adjust`. Corpo kind ENTRY/EXIT/ADJUSTMENT, quantity, reason opcional, operationKey. ENTRY e EXIT recebem quantidade positiva; ADJUSTMENT recebe saldo físico contado não negativo, e registra delta assinado. Ajuste sem alteração de saldo é recusado. Histórico permanece após inativação e permite correção física autorizada.
- GET /products/policy — `products.read`; PATCH /products/policy — `stock.policy.manage`, {allowNegativeStock:boolean}. Padrão true. Se false, bloqueia novas diminuições que resultariam em saldo negativo, mas permite entradas para regularizar o saldo existente.

As respostas não incluem hashes/chaves internas de operação. Reenvio da mesma criação ou movimento não altera o saldo novamente; corpo divergente gera conflito. O saldo retornado em replay é o saldo atual, não o saldo histórico do primeiro retorno.

## Limites e próximo passo
Sem interface operacional de produtos nesta etapa, sem venda real, sem mesa, sem vínculo de estoque à comanda, sem fornecedor. A interface apresentará o aviso de estoque negativo; flags disponíveis na API já permitem essa indicação. Movimentos de venda/estorno serão adicionados com FKs de origem e fechamento atômico. Os testes de integração ainda precisam ser executados em alla_arena_test; o pacote não contém dados reais, segredos ou migrations existentes.
