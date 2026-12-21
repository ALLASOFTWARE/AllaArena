# Etapa 02.5.3a — Estrutura de pagamentos e estornos de despesas

Estado: EM DESENVOLVIMENTO. RF13/RF14, RN13/RN14/RN22. A etapa 02.5.2 passou nas seis suítes de integração informadas pela Laura.

## Regras aprovadas

- Pagamentos externos não exigem caixa nem criam CashMovement. Podem registrar data anterior; não representam transferência bancária iniciada pelo sistema.
- Pagamentos via caixa exigem sessão aberta do operador; data/hora do movimento automáticas. Dinheiro físico não pode ficar negativo. PIX e modalidades de cartão mantêm a regra financeira já existente.
- Estorno integral/parcial reabre o valor da dívida, preserva pagamento original, método e origem. Via caixa: entrada REVERSAL_IN no caixa aberto atual do ator; fechamento anterior não muda. Externo: nenhum movimento.
- Justificativa opcional em ambos os casos. Para compatibilidade com a constraint antiga de CashMovement, quando omitida fica NULL no estorno e usa a descrição técnica "Estorno de pagamento de despesa" no campo reason do movimento, sem obrigar texto do operador.
- Mantém bloqueio de edição e cancelamento direto de contas com histórico de pagamentos. A possibilidade de cancelar após estorno integral, ainda não definida, ficará para decisão posterior.

## Estrutura

Migration aditiva 202612200003_module02_payable_reversals. Não altera migrations anteriores.

PayablePaymentReversal grava a operação compensatória, a arena, o pagamento, ator, origem, modalidade, valor, justificativa opcional e chave idempotente. Em caixa, o vínculo composto garante sessão, movimento, ator, modalidade, valor e tipo REVERSAL_IN. A origem e método são verificados contra o pagamento; a sessão deve estar aberta e pertencer ao ator. O movimento referencia a saída original; a data do estorno é a data do novo movimento. Externo não tem vínculos de caixa.

PayablePaymentReversalAllocation vincula o estorno à alocação original, com FKs compostas e unicidade por conta no estorno. As constraints diferidas exigem soma exata, impedem estorno acumulado maior que o original por cabeçalho ou alocação e preservam o histórico imutável. Reutiliza o lock financeiro ReadCommitted por arena. Correções avulsas de movimentos de despesas vinculadas exigem um estorno correspondente; a migration recusa dados antigos incompatíveis em vez de mascarar divergência. A mesma chave não gera dois registros; o serviço posterior implementará replay da mesma operação.

PayablePaymentAllocationBalance é a fonte de saldo original, estornado e líquido. O trigger anterior de pagamento passa a conferir o limite líquido e o serviço de contas a pagar passa a ler a view. Assim novos pagamentos podem quitar os valores reabertos. O histórico bruto segue imutável. Não se altera o fluxo de recebimentos.

Permissão payables.reverse adicionada aos proprietários existentes e à criação de novas arenas pela integração. Nenhuma API de pagamento ou estorno de despesas é habilitada nesta entrega.

## Validação

1. Integrar o fragmento com scripts/integrate-payable-reversals-schema.py.
2. npm run prisma:validate; git diff --check.
3. Aplicar a migration somente em alla_arena_test, confirmar banco e usuário, gerar Prisma Client.
4. Executar tests/module02-payable-reversals-schema.integration.js e regressões das contas a pagar e do núcleo financeiro.

O teste estrutural usa dados sintéticos revertidos e savepoints para erros SQL. Confere retrodatação externa, omissão de justificativa, integridade de valores, isolamento, imutabilidade, estorno total e parcial, pagamentos após estorno, caixa atual e fechamento anterior, resumo e saldo. Não comprova concorrência entre conexões independentes nem autorização HTTP. No ambiente de preparação não há PostgreSQL/Prisma CLI; a execução real está pendente.

Próxima etapa: serviços de pagamentos/estornos com permissões e auditoria, validação de data externa civil, replay e testes integrados, histórico, interface, recorrências e créditos. Não aplicar no banco de desenvolvimento nem habilitar pagamento até a conclusão dos serviços correspondentes.
