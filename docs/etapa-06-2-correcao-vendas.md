# Etapa 06.2 — Correção integral e reabertura (MVP)

## Comportamento
- Venda original permanece fechada e imutável. A correção append-only informa estorno ou reabertura; listagens destacam esses estados.
- Todos os pagamentos líquidos alocados **àquela venda** são compensados no próprio caixa aberto do operador, inclusive recebimentos posteriores de fiado. Em recebimento misto, somente a parte da venda é devolvida.
- Cobranças da venda são canceladas após saldo líquido zero; produtos voltam ao estoque por movimento SALE_REVERSAL. Nenhum recebimento, item ou movimento original é apagado.
- Reabrir cria **novo número** com os itens e preços históricos, sem reaproveitar pagamentos. Mantém a mesa somente se livre e ativa e se o operador optar por isso.
- Motivo obrigatório (até 500 caracteres), confirmação e chave idempotente. Alteração de recebimentos após a prévia exige atualização. A própria arena é bloqueada durante toda a operação.
- É registro de devolução, não integração automática com Pix/cartão. O caixa anterior não é reescrito. Sem pagamentos líquidos, não exige caixa aberto.
- Novas permissões `sales.reverse` e `sales.reopen` ficam com OWNER por padrão. Reabertura também exige abrir e editar comandas.
- No mobile, busca e botões principais continuam acessíveis; filtros recolhidos com situação visível.

## Validação
Migrations aditivas 202612210006 e 202612210007; não alteram os arquivos de migrations aplicadas. Execute validar-teste.sh, depois homologue visualmente em desenvolvimento. A preparação não dispõe do PostgreSQL/Prisma Client/dependências do projeto; aprovação completa depende dos testes locais. Não aplicar em produção antes dos testes.

## Fora deste incremento
Descontos, transferência de itens, integração automática de pagamentos, testes concorrentes reais/HTTP e demais módulos.
