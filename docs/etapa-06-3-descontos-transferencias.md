# Etapa 06.3 — Descontos e transferências
- RF11 e RN11: desconto autorizado com histórico e transferência autorizada com histórico.
- Desconto no fechamento: valor em R$ ou percentual, com justificativa. Subtotal, desconto e total líquido destacados; aplicar ou retirar recalcula o rateio e redefine pagamentos ainda não registrados. Permite desconto integral, sem cobrança ou entrada em caixa, com baixa normal dos produtos.
- Reabertura conserva itens/preços e histórico do desconto original; um novo desconto depende de autorização no novo fechamento.
- Transferir item: origem e destino abertos, mesma arena, quantidade parcial ou total, preço original, versões e chave idempotente. Sem movimentação de estoque, caixa ou cobranças. A tela avisa se uma divisão fracionada altera a soma em um centavo por arredondamento comercial.
- Direitos distintos no perfil e na autorização individual: `sales.discount` e `sales.transfer`. Proprietário inicialmente autorizado.
- Ações acessíveis em telas móveis, botão de filtros existente preservado e histórico recente com links entre origem/destino.
- Validação local necessária: rodar script de testes, verificar proprietário e garçom sem/com autorização, fechar com desconto em Pix/fiado e testar reabertura, transferir integral/parcialmente, repetir solicitação, verificar estoque e histórico. Confirmar regras de desconto integral e arredondamento com Laura/cliente.
