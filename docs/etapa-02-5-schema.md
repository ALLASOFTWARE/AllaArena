# Etapa 02.5.1 — Estrutura de contas a pagar e despesas

**Estado: EM DESENVOLVIMENTO / aguardando validação estrutural no ambiente de testes.**

Base informada: commit d56ed0f (estornos integrais e parciais). Requisitos: RF14, RF13, RN13, RN22, UC13 e integração futura RF09/RF22. A SPEC exige histórico e correções rastreáveis; nenhum endpoint de despesas é habilitado nesta etapa.

## Decisões aprovadas por Laura — 20/12/2026

- Pagamento de despesa pode ser registrado em caixa aberto do operador OU como pagamento externo. A segunda opção não cria CashMovement nem exige caixa aberto. Não representa integração bancária ou movimentação de saldo bancário real.
- Categoria própria por arena, personalizável; sem entidade fornecedor, favorecido em texto opcional.
- Despesa futura ou paga no momento, pagamentos parciais, integrais e múltiplos; somente pagamento efetivo é saída financeira.
- Recorrência fixa gera conta automaticamente; variável gera lembrete e aguarda valor real sem criar dívida de valor estimado.
- Periodicidades semanal, mensal e anual; data final opcional. Dia 29–31 se ajusta ao último dia do mês curto e retorna à âncora original no período seguinte; 29/02 anual ajusta para 28/02 nos anos comuns. Não duplicar por competência.
- Estoque e despesa têm efeitos independentes. Integração de compras/professores usará vínculos tipados quando os módulos de origem existirem.

## Modelo físico aditivo

ExpenseCategory, ExpenseRule, ExpenseOccurrence, Payable, PayablePayment, PayablePaymentAllocation. A ocorrência de recorrência não é uma dívida independente: Payable é a fonte única das contas a pagar. A ocorrência guarda categoria, descrição, favorecido, modalidade e valor planejado da época. Competência canônica: segunda-feira (semanal), primeiro dia do mês (mensal), primeiro dia do ano (anual). A data de vencimento é derivada do dia âncora (anchorDay, preservado mesmo se a primeira data for em mês curto) e da primeira data, não do período anterior. Para semanal usa o dia da semana da primeira data; para anual usa seu mês. Para variável, expectedAmount é NULL e o lembrete torna-se uma obrigação quando um operador informa valor positivo. Para fixa, a obrigação e ocorrência nascem no mesmo commit; ator nulo apenas para geração fixa automática, com referência à regra criada por um usuário. A rotina de geração e a auditoria automática serão implementadas no serviço.

PayablePayment aceita EXTERNAL sem vínculo a caixa, ou CASH_SESSION com vínculo composto ao CashMovement do tipo PAYMENT, método/valor/operador/sessão e data compatíveis. As alocações somam exatamente ao pagamento. Não se mantém coluna de saldo duplicada. O saldo será calculado pelas alocações líquidas quando os estornos de despesas forem incorporados.

Integridade: FKs compostas por arena; Decimal(18,2) positivo; chaves de operação únicas; uma ocorrência por regra/competência; uma conta por ocorrência; movimentos vinculados imutáveis; lock por arena compatível com o núcleo; constraints diferidas para soma de alocações e limite; caixa físico não negativo. Somente OWNER recebe permissões iniciais (a lista de novas arenas e os rótulos serão atualizados antes de expor endpoints).

Decisões técnicas de proteção para a etapa: impedir mudar a âncora/frequência de série com ocorrências anteriores; alteração do calendário cria nova série. Conta cancelada ou com pagamento não pode ser modificada diretamente; a correção deverá ser compensatória. Essas proteções não apagam histórico. Cancelamento de uma conta sem pagamento não elimina a recorrência. Não se impõe nesta migration uma regra global a todos os CashMovement do tipo PAYMENT, preservando compatibilidade com movimentos existentes; o futuro serviço criará o movimento e seu vínculo na mesma transação.

## Antes de habilitar pagamentos

- Implementar serviços, validação, permissões e API para categorias, contas a pagar, pagamentos, recorrência e histórico.
- Implementar cálculo de datas e mecanismo idempotente de geração; decidir janela de geração/aviso e frequência de execução do job. Não inventar valor de despesa variável.
- Implementar compensação/estorno de pagamentos de despesa, incluindo a política de caixa fechado/externo, antes de homologar o fluxo operacional. A presente migration não implementa esse recurso, nem altera estornos de recebimentos.
- Implementar e validar cálculo do resumo financeiro e da interface, sem contar ambos CashMovement e PayablePayment como duas despesas.
- Garantir operação atômica sem movimento de caixa órfão; testes de concorrência entre conexões distintas, autorização HTTP, isolamento e regressão. Nenhum endpoint financeiro novo será publicado com apenas o schema.

## Validação

A migration foi construída a partir dos modelos atuais fornecidos. A cópia de preparação não contém Prisma CLI nem PostgreSQL. O script Python e o arquivo JS de integração tiveram a sintaxe verificada; a integração do schema deve ser verificada com npm run prisma:validate no projeto atual. O teste PostgreSQL usa transação sintética com rollback e savepoints; não substitui teste de concorrência real.

Primeiro aplicar apenas o script e validar schema/diff. Depois revisar migration e executá-la exclusivamente no banco alla_arena_test, sob NODE_ENV=test e usuário arena_test. Rodar prisma generate, tests/module02-payables-schema.integration.js e todas as regressões do núcleo financeiro. Não aplicar ao banco de desenvolvimento nesta etapa.
