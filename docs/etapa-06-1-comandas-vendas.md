# Etapa 06.1 — Comandas e vendas (MVP)

## Fluxo operacional
- Comandas com nome ou numeração automática, com mesa opcional; mesas livres, ocupadas ou inativas; venda direta sem mesa. Uma única comanda aberta por mesa.
- Adicionar produtos do catálogo ativo, ajustar quantidades e remover linhas enquanto a comanda estiver aberta. Preço, nome e unidade são fotografados no momento do lançamento; a venda não altera o estoque até o fechamento.
- Fechar uma comanda com pagamento à vista, misto (dinheiro com troco, Pix, cartões) ou saldo em fiado; divisão manual ou igualitária entre participantes. O saldo convertido em obrigação individual exige cliente ativo, confirmação de fiado, permissão e limite disponível. Consumidor avulso precisa liquidar sua parte integralmente.
- Uma cobrança por participante; os recebimentos imediatos são alocados à cobrança correspondente e registrados no caixa aberto do operador. Fechar integralmente em fiado não exige caixa, porque não recebe dinheiro. Pagamentos posteriores de fiado usam o módulo financeiro.
- Saída automática única por produto no fechamento, considerando quantidades agregadas. Estoque negativo permitido por padrão, com aviso; a política da arena pode bloquear. Não há reserva de estoque durante a abertura da comanda.
- Cancelamento de comanda aberta preserva histórico, sem cobrança ou saída de estoque.

## Segurança e consistência
A arena e o operador provêm da sessão. As rotas exigem autorização; o servidor verifica versões, calcula preços/totais, confirma assinatura nas mutações, bloqueia a arena dentro da transação financeira, verifica estoque e fiado e cria cobranças, pagamentos, alocações, movimentos de caixa, saídas de estoque e auditoria atomicamente. Chaves de operação protegem abertura, lançamento e encerramento; alteração de quantidade usa versão otimista. O PostgreSQL exige reconciliação entre totais, rateios e movimentos no commit.
Preços e quantidades são decimais exatos (centavos e milésimos). Arredondamento comercial por linha, e divisão igualitária distribui centavos restantes aos primeiros participantes, sem diferença de soma.

## Permissões
As migrations e o provisionamento atualizam somente o proprietário por padrão. Atribuir aos funcionários conforme suas funções: sales.read (necessária para todo o módulo); sales.open; sales.edit; products.read (catálogo); sales.close; sales.fiado; sales.cancel; tables.manage. Para abrir e gerenciar o caixa, usar permissões cash já existentes. A consulta limitada de clientes no fechamento retorna somente id e nome.

## Limites e validação
Esta é a primeira entrega: não inclui descontos, transferência de itens entre comandas, reabertura, estorno de pagamentos originais de vendas fechadas, cancelamento pós-fechamento, antecipação de pagamentos enquanto aberta, vendas vinculadas a reservas ou emissão fiscal. Pagamento fechado não pode ser estornado isoladamente no financeiro para evitar divergência; estornos de recebimentos posteriores do fiado seguem o fluxo existente. Implementar e homologar a correção de vendas fechadas antes de operação comercial.
Novos testes: module06-sales-validation.test.js, module06-sales-frontend.test.js, module06-sales.integration.js. O último exige PostgreSQL exclusivo de teste e verifica constraints, idempotência, rateio, caixa, estoque, limite e isolamento usando rollback sintético. Validação real de migration/Prisma, build, HTTP, concorrência com conexões independentes e homologação de desktop/mobile permanecem pendentes.
