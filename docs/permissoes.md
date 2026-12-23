> Complemento da SPEC v0.3; em conflito prevalece spec.md. Propostas técnicas não equivalem a implementação.

# Perfis de acesso

Proposta inicial de matriz, a validar com a arena. Permissões individuais podem complementar perfis.

Superadmin: gestão de empresas, planos da plataforma e status de assinatura; acesso a dados operacionais somente quando autorizado e auditado.

Administrador da arena: configurações, usuários, quadras, grupos, turmas, produtos, financeiro e relatórios da própria empresa.

Atendente: agenda, clientes, comandas, Day Use e recebimentos em caixa autorizado. Descontos, reabertura, cancelamentos pagos e fiado dependem de permissões específicas.

Financeiro: contas a pagar/receber, conciliação, caixa, estornos, remuneração e relatórios conforme autorização.

Estoque: cadastro e movimentação de produtos, inventário conforme autorização.

Professor: cadastro sem credencial de acesso. Cliente: sem portal na primeira versão.

Permissões críticas separadas: caixa.abrir, caixa.fechar, comanda.desconto, comanda.reabrir, fiado.autorizar, pagamento.estornar, reserva.cancelar_paga, estoque.ajustar, financeiro.visualizar, usuario.gerenciar. Aplicar no backend, não apenas na interface.


Garçom: mesas, comandas, busca de clientes e produtos, rateio e recebimentos autorizados; consulta limitada de saldo individual. Sem relatórios gerais, alteração de mensalidade, ajuste manual de estoque ou administração. Fiado, descontos e reabertura dependem de autorização. Perfil personalizável pela arena.

### Contas a pagar — módulo 02.5

- `payables.read`: Consultar contas a pagar.
- `payables.create`: Cadastrar despesas.
- `payables.update`: Editar despesas.
- `payables.cancel`: Cancelar despesas.
- `payables.pay`: Pagar despesas.
- `expenses.categories.manage`: Gerenciar categorias de despesa.
- `expenses.recurring.manage`: Gerenciar despesas recorrentes.

Permissões iniciais do proprietário; permissões de pagamento e recorrência reservadas para as próximas etapas. Consultar categorias exige payables.read; alterações exigem expenses.categories.manage.

### Estorno de despesas — módulo 02.5.3a

- `payables.reverse`: estornar pagamentos de despesas. Permissão inicial apenas para OWNER, personalizável conforme a autorização existente; a rota será criada na próxima etapa.

### Produtos e estoque — módulo 05

- `products.read`: Consultar produtos e disponibilidade.
- `products.create`: Cadastrar produtos.
- `products.update`: Editar e inativar produtos.
- `products.categories.manage`: Gerenciar categorias de produtos.
- `stock.read`: Consultar histórico de estoque.
- `stock.adjust`: Movimentar e ajustar estoque.
- `stock.policy.manage`: Configurar política de estoque.

Somente OWNER recebe automaticamente as novas permissões. Garçom/atendente/estoque recebem acessos conforme configuração do perfil. Nenhum garçom recebe ajuste de estoque automaticamente.

### Comandas, vendas e mesas — etapa 06.1
- `sales.read`: consultar comandas, vendas e mesas; requisito para acessar o módulo.
- `sales.open`: abrir comanda ou venda direta.
- `sales.edit`: adicionar, alterar quantidade e remover itens de comandas abertas; consulta do catálogo usa adicionalmente `products.read`.
- `sales.close`: fechar comanda/venda, receber no próprio caixa e consultar identificação mínima dos clientes.
- `sales.fiado`: autorizar saldo em fiado de fechamento, respeitando limite e cadastro.
- `sales.cancel`: cancelar comandas abertas, sem efeitos financeiros/estoque.
- `tables.manage`: cadastrar, editar e inativar mesas livres.
Proprietário recebe as novas permissões por padrão; os demais perfis precisam de concessão explícita. Não se concede permissões de estorno nem reabertura de vendas fechadas nesta etapa.

### Correção de vendas fechadas — etapa 06.2
- `sales.reverse`: consultar prévia e registrar estorno integral da venda (inclusive alocações posteriores, cancelamento do fiado e devolução de estoque). Exige `sales.read`.
- `sales.reopen`: reabrir por meio de nova comanda vinculada à venda estornada. Exige também `sales.reverse`, `sales.read`, `sales.open` e `sales.edit`.
- Proprietários existentes e novos recebem ambas as permissões. Os demais perfis não as recebem automaticamente. Estorno de recebimento original da venda continua bloqueado no fluxo isolado de contas a receber.

### Descontos e transferências (06.3)
- `sales.discount`: concede desconto no fechamento, além de `sales.read` e `sales.close`. Não substitui permissões de fiado ou de caixa.
- `sales.transfer`: transfere itens entre duas comandas/vendas abertas da mesma arena, além de `sales.read`. Não autoriza outras edições de itens.
- Proprietário recebe ambas por padrão; outros funcionários, inclusive garçom, recebem conforme autorização por perfil ou exceção individual. Negações individuais prevalecem.

### 06.4 — Identificação na abertura

A consulta mínima de clientes ativos (id e nome, somente na arena autenticada) exige sales.read e pelo menos sales.open ou sales.close. Motivos opcionais não dispensam permissões, confirmação de ações de impacto, autorização de desconto ou autorização de fiado. Nenhum novo privilégio é concedido por esta etapa.

### Associações — 04.3

- associations.read: consultar planos, grupos e associados.
- associations.manage: cadastrar e editar planos e grupos, vincular clientes e consultar clientes ativos para seleção.
- Proprietário recebe as permissões inicialmente. Outros perfis dependem de autorização.
- As permissões de recebimento e estorno continuam independentes.
