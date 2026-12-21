# Etapa 05.2 — Interface de produtos e estoque

## Escopo

- Rota operacional /produtos, menu e controle de acesso por products.read.
- Cadastro e edição de produtos e categorias, sem exclusão física.
- Estoque inicial (somente com stock.adjust), saldo atual, mínimo, filtros e indicadores de disponibilidade.
- Entradas, saídas e ajustes por contagem física, com previsão de saldo e histórico.
- Política de saldo negativo, configurável por stock.policy.manage. Por padrão, permite operação com aviso.
- Movimentação física não cria pagamento ou despesa. A baixa em vendas será realizada no fechamento transacional da comanda ou venda direta, em etapa posterior.
- Quantidades em milésimos, preços decimais textuais, versões em edição. Os valores finais e as autorizações são decididos pelo backend.

Uma criação ou movimentação sem resposta definitiva guarda a chave da operação no sessionStorage da aba. Retomar reenvia os mesmos campos e chave. Se o erro persistir, conferir o histórico antes de iniciar nova operação; fechar a aba perde essa recuperação local. Não existe sincronização offline ou recuperação entre dispositivos.

## Verificação

- node --test tests/module05-stock-frontend.test.js
- npm test
- npm run build --prefix frontend
- git diff --check

No pacote, os quatro testes de funções passaram. A interface não foi compilada ou executada com o projeto completo nesta preparação.

## Aceite no ambiente local

1. Sair e entrar na conta com permissões atualizadas; conferir acesso ao menu.
2. Criar categoria Bebidas e produto Água mineral: preço R$ 4,00; unidade UN; mínimo 3; estoque inicial 10.
3. Saída manual de 12: aviso e saldo -2 quando permitido.
4. Entrada de 5: saldo 3 e alerta de estoque baixo.
5. Ajustar quantidade contada para 7: saldo 7 e movimento +4.
6. Conferir histórico, filtros, edição, inativação e layout no celular.
7. Testar bloqueio de saída com política restritiva e restaurar a política aprovada pela arena.
8. Validar autorização/CSRF e regressões em integração real antes de disponibilizar ao cliente.

Não há alteração de schema ou migration neste pacote.
