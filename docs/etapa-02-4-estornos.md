# Etapa 02.4 — Estornos de recebimentos

Estado: estrutura proposta, não homologada.

## Contexto registrado em 20/12/2026

Laura informou a execução real de integração PostgreSQL: fiado, pagamentos, cobranças e caixas passaram (quatro suites, uma aprovação em cada). A regressão unitária anterior teve 46 testes aprovados. Persistiu aviso de depreciação do driver pg. Concorrência real com conexões independentes continua pendente.

## Preparação

O script `scripts/add-payment-reversal-schema.py` acrescenta relações e dois modelos ao schema existente, sem substituir o arquivo inteiro. A migration nova cria estornos e alocações imutáveis, vínculos compostos por arena, constraints diferidas e uma view de alocações líquidas. Preserva as migrations já aplicadas e não exclui registros. Atualiza somente a função existente que valida o teto da cobrança para considerar o líquido.

Proposta para aprovação: estorno integral ou parcial com motivo, autorização e chave idempotente; saída na modalidade original, no caixa aberto do operador, mesmo após o fechamento do caixa original. Não deve reduzir saldo físico abaixo de zero. O registro original e o fechamento anterior permanecem intactos. A distribuição parcial deve identificar explicitamente quanto volta para cada cobrança, sem inferir rateio invisível.

## Limites

- Esta entrega não implementa endpoint, serviço ou interface de estorno.
- Não habilitar estornos nem inserir estornos manualmente em um banco operacional: as consultas de saldo e fiado, prévias de recebimento, históricos e serviços ainda precisam usar saldo líquido.
- A proteção que impede cancelamento de cobrança com qualquer histórico de pagamento permanece inalterada nesta fase.
- A migration contém backfill da permissão payments.reverse para proprietários existentes; o cadastro de novas arenas e catálogo de permissões serão atualizados junto ao serviço.
- O modelo foi criado para suportar o fluxo proposto; a regra de usar o caixa de hoje após fechamento anterior depende de confirmação antes de disponibilizar a operação.
- O patch Python foi testado em uma cópia reconstruída do schema textual fornecido, incluindo segurança da reaplicação. Não foi possível executar Prisma Validate, PostgreSQL ou regressões aqui.
- Validar a migration primeiro e apenas no banco alla_arena_test, sem reset. Não aplicar em desenvolvimento ou produção até integrar e homologar o serviço e as consultas.
- Testes futuros: estorno integral/parcial, concorrência, pagamento posterior ao estorno, limite por alocação, idempotência, isolamento, caixa encerrado e caixa atual, dinheiro insuficiente, histórico imutável e regressões.

Registrar o resultado da execução local em docs/progresso.md. Manter módulo 02 em desenvolvimento.
