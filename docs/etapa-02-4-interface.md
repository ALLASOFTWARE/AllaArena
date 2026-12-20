# Etapa 02.4.3 — Interface de estornos

**Estado: EM TESTE.** Regras aprovadas em 20/12/2026: estorno no caixa aberto atualmente, sem alterar fechamento anterior; justificativa opcional. A API preenche internamente "Estorno de recebimento" quando omitida, para manter o registro e a constraint existente. Nenhuma migration adicional é necessária.

## Operação

- Contas a receber e Ficha do cliente, aba Recebimentos: Detalhes → Estornar recebimento.
- Consulta dos dados atualizados antes de liberar a ação. Exige payments.read, payments.reverse e consulta do próprio caixa; backend valida todas as operações.
- Integral: utiliza o saldo líquido estornável de cada alocação exibida. Parcial: informa valores por cobrança, em centavos exatos. A ficha mantém o escopo daquelas cobranças, inclusive para pagamentos históricos com vários clientes.
- A modalidade original é preservada. O lançamento registra saída no caixa atualmente aberto e recompõe o saldo em aberto das cobranças; não executa Pix, cancelamento de cartão nem devolução externa automaticamente.
- Se a resposta for incerta, sessionStorage mantém a chave e a mesma requisição para reenvio na mesma aba. A API protege a idempotência. O operador pode retomar em Contas a receber.
- Histórico mostra bruto, estornado, líquido e estornos registrados; recarrega indicadores, lista e ficha após sucesso.
- Não altera o layout de outros módulos nem instala dependências.

## Validação

Confirmados pela Laura antes desta etapa: 48 testes unitários; integração PostgreSQL de estorno, fiado, pagamentos, cobranças e caixas; build frontend anterior. A migration de estornos foi aplicada ao banco de testes, não ao banco de desenvolvimento.

Na preparação deste pacote: script de integração aplicado e reaplicado em uma cópia composta dos arquivos fornecidos (serviço frontend representativo); dois testes de centavos e escopo passaram; sintaxe dos módulos JS não JSX verificada. O frontend completo e a API real não estavam disponíveis nesta cópia.

Na raiz do projeto, após aplicar:

    npm test
    npm run build --prefix frontend
    git diff --check

Conferir se o teste de justificativa opcional passa. Depois, repetir a integração com PostgreSQL isolado e homologar no navegador (desktop, mobile 320, 360 e 390 px). Testar estorno parcial sem justificativa, integral após parcial, estorno em caixa atual de pagamento de caixa fechado, histórico/fiado/caixa, bloqueio sem permissão e reenvio idempotente. Continuam pendentes testes HTTP específicos e concorrência real entre conexões. Não avançar ao módulo 03 antes de concluir o núcleo financeiro e seus testes.
