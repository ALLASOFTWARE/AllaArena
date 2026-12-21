#!/usr/bin/env python3
from pathlib import Path

updates = {
    "docs/decisoes-tecnicas.md": (
        "### 20/12/2026 — Contas a pagar: pagamentos e recorrência (aprovado)",
        """
Laura aprovou pagamento de despesas via caixa aberto do operador ou externo, sem alteração de saldo do caixa no segundo caso. Sem entidade fornecedor; favorecido em texto opcional. Despesas fixas recorrentes geram obrigações reais, variáveis geram lembretes até o valor ser informado. Periodicidades semanal, mensal e anual; fim opcional e vencimento ajustado ao último dia do mês curto mantendo a âncora original. Complementa RF14/RN22, sem modificar regras de recebimentos. Política de estorno de despesas e janela de geração ainda serão validadas.
"""
    ),
    "docs/modelo-dados.md": (
        "### Etapa 02.5.1 — Modelo físico de contas a pagar",
        """
ExpenseCategory, ExpenseRule e ExpenseOccurrence organizam categorias, séries e identidade única por competência. Payable é a obrigação; PayablePayment e PayablePaymentAllocation registram a saída efetiva e seus destinos. Pagamento externo não tem CashMovement. Pagamento pelo caixa guarda identidade composta do movimento PAYMENT. Valores Decimal, alocações exatas e vínculos por arena. Ver docs/etapa-02-5-schema.md; estornos de despesas, geração e API ainda pendentes.
"""
    ),
    "docs/progresso.md": (
        "### 20/12/2026 — Etapas 02.4 e 02.5.1",
        """
- Estornos de recebimentos: commit d56ed0f informado; 51 testes automatizados, cinco suítes PostgreSQL e build aprovados pela Laura. Migration aplicada no banco local de desenvolvimento; estorno parcial/integral e refinamento mobile demonstrados/confirmados pela Laura. Pendentes: verificação visual do caixa, autorização HTTP específica e concorrência real.
- Contas a pagar: EM DESENVOLVIMENTO. Aprovadas origem de pagamento caixa/externa e recorrências fixa/variável, semanal/mensal/anual, vencimento ancorado.
- Preparados fragmento, script, migration aditiva e teste PostgreSQL de integridade. Nenhuma migration foi executada na preparação. Prisma validate e teste de integração na máquina do projeto pendentes; serviços/interface ainda não implementados. Detalhes em docs/etapa-02-5-schema.md.
"""
    ),
}
# Preflight de todos os documentos antes de editar.
changes = {}
for name, (heading, body) in updates.items():
    path = Path(name)
    previous = path.read_text()
    if heading not in previous:
        changes[path] = previous.rstrip() + "\n\n" + heading + "\n\n" + body.strip() + "\n"
for path, content in changes.items():
    path.write_text(content)
    print("Atualizado:", path)
print("Documentação da etapa registrada.")
