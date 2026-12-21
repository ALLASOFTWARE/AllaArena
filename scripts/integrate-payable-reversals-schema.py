#!/usr/bin/env python3
"""Adiciona o modelo de estornos e troca somente a leitura do saldo.
Não executa migrations, Prisma, SQL ou git.
"""
from pathlib import Path
import re
import sys

def fail(message):
    sys.exit("Integração cancelada antes de alterar os arquivos: " + message)

required = [
    "prisma/migrations/202612200002_module02_payables/migration.sql",
    "prisma/migrations/202612200003_module02_payable_reversals/migration.sql",
    "scripts/payable-reversals-schema.prisma.fragment",
    "docs/etapa-02-5-estornos-despesas-schema.md",
    "tests/module02-payable-reversals-schema.integration.js",
]
for filename in required:
    if not Path(filename).is_file():
        fail("Arquivo ausente: " + filename)

changes = {}
path = Path("prisma/schema.prisma")
schema = path.read_text()
fragment = Path("scripts/payable-reversals-schema.prisma.fragment").read_text().strip()
fields = {
    "Arena": "payablePaymentReversals PayablePaymentReversal[]",
    "User": 'payablePaymentReversals PayablePaymentReversal[] @relation("PayablePaymentReversalActor")',
    "CashSession": "payablePaymentReversals PayablePaymentReversal[]",
    "CashMovement": "payablePaymentReversal PayablePaymentReversal?",
    "PayablePayment": "reversals PayablePaymentReversal[]",
    "PayablePaymentAllocation": "reversals PayablePaymentReversalAllocation[]",
}
models = ("PayablePaymentReversal", "PayablePaymentReversalAllocation")

def model_pattern(name):
    return rf"(^model {name}\s*\{{\n)(.*?)(^\}})"

existing = [name for name in models if re.search(rf"^model {name}\s*\{{", schema, re.M)]
if existing:
    if fragment not in schema:
        fail("Modelos de estorno parcialmente integrados ou formatados de modo diferente.")
    for name, field in fields.items():
        match = re.search(model_pattern(name), schema, re.M | re.S)
        if not match or field not in match.group(2):
            fail(f"Relação ausente em {name}.")
else:
    if not all(re.search(rf"^model {name}\s*\{{", schema, re.M) for name in ("ExpenseCategory", "Payable", "PayablePayment", "PayablePaymentAllocation")):
        fail("Schema de contas a pagar não integrado.")
    if "@@unique([arenaId, id, sessionId, actorId, method, amount, type]" not in schema:
        fail("Identidade do movimento de caixa ausente.")
    if "@@unique([arenaId, paymentId, payableId]" not in schema:
        fail("Identidade da alocação original ausente.")
    for name, field in fields.items():
        matches = list(re.finditer(model_pattern(name), schema, re.M | re.S))
        if len(matches) != 1:
            fail(f"Modelo {name} não identificado de forma única.")
        match = matches[0]
        body = match.group(2)
        if field.split()[0] in {line.split()[0] for line in body.splitlines() if line.strip()}:
            fail(f"Campo de estorno já existe em {name}.")
        attr = re.search(r"^\s*@@", body, re.M)
        block = "  " + field
        if attr:
            body = body[:attr.start()].rstrip() + "\n\n" + block + "\n\n" + body[attr.start():].lstrip("\n")
        else:
            body = body.rstrip() + "\n\n" + block + "\n"
        schema = schema[:match.start()] + match.group(1) + body + match.group(3) + schema[match.end():]
    changes[path] = schema.rstrip() + "\n\n" + fragment + "\n"

def replace_once(filename, old, new):
    path = Path(filename)
    content = changes.get(path, path.read_text())
    if new in content:
        if content.count(new) != 1:
            fail(f"Integração duplicada em {filename}.")
        return
    if content.count(old) != 1:
        fail(f"Texto esperado não identificado em {filename}.")
    changes[path] = content.replace(old, new, 1)

replace_once("src/services/contaPagarService.js",
    'SELECT SUM(pa."amount") AS paid FROM "PayablePaymentAllocation" pa',
    'SELECT SUM(pa."netAmount") AS paid FROM "PayablePaymentAllocationBalance" pa')
replace_once("src/services/contaPagarService.js",
    '// As alocações ainda não possuem estorno de despesas nesta etapa.',
    '// O valor líquido desconta somente os estornos da alocação original.')
replace_once("src/services/plataformaArenaService.js",
    "  'payables.pay',", "  'payables.pay',\n  'payables.reverse',")
replace_once("frontend/src/utils/permissoes.js",
    "  'payables.pay': 'Pagar despesas',",
    "  'payables.pay': 'Pagar despesas',\n  'payables.reverse': 'Estornar pagamentos de despesas',")

docs = {
    "docs/decisoes-tecnicas.md": (
        "### 20/12/2026 — Pagamentos e estornos de despesas (aprovado)",
        """Laura aprovou estorno integral ou parcial de despesas com justificativa opcional. Origem preservada: pagamento por caixa estornado em caixa aberto atual do operador (entrada REVERSAL_IN), sem alterar fechamento anterior; pagamento externo estornado sem caixa. Pagamento por caixa tem data/hora automáticas; externo permite data anterior, sem data futura. O estorno preserva o pagamento e reabre o saldo correspondente. Não há integração bancária real. A política anterior de bloqueio de alteração/cancelamento de contas com histórico de pagamento permanece; eventual cancelamento após estorno integral deverá ser aprovado separadamente."""
    ),
    "docs/modelo-dados.md": (
        "### Etapa 02.5.3a — Estornos de despesas",
        """PayablePaymentReversal e PayablePaymentReversalAllocation são compensações imutáveis vinculadas ao pagamento e à alocação original por arena. Reutiliza PayablePaymentSource. O estorno de caixa usa REVERSAL_IN e identidade composta do movimento; o externo não tem movimento. PayablePaymentAllocationBalance fornece valor original, estornado e líquido e é usada nas consultas e constraints. Nova migration aditiva, sem editar migrations anteriores."""
    ),
    "docs/permissoes.md": (
        "### Estorno de despesas — módulo 02.5.3a",
        """- `payables.reverse`: estornar pagamentos de despesas. Permissão inicial apenas para OWNER, personalizável conforme a autorização existente; a rota será criada na próxima etapa."""
    ),
    "docs/progresso.md": (
        "### 20/12/2026 — Etapa 02.5.3a: estrutura de pagamentos e estornos",
        """- Resultado informado pela Laura: seis suítes PostgreSQL passaram, incluindo cadastro de contas a pagar, schema, reversões de recebimentos, pagamentos, cobranças e caixas. Aviso de depreciação de pg continua pendente, sem falha nos testes.
- Estorno de despesas integral/parcial, motivo opcional, origem preservada, caixa atual quando aplicável e pagamento externo retroativo aprovados.
- Preparados migration 202612200003_module02_payable_reversals, fragmento Prisma, script de integração, leitura líquida de saldos e teste PostgreSQL de estrutura. Nenhuma migration executada na preparação.
- Próximo: validar schema, aplicar exclusivamente em alla_arena_test, gerar Prisma Client, executar teste estrutural e regressão. Teste real de integração ainda pendente.
- Serviços de pagamentos/estornos, concorrência entre conexões, HTTP/CSRF, histórico, interface e recorrência permanecem pendentes. Módulo 02 EM DESENVOLVIMENTO."""
    ),
}

for filename, (heading, body) in docs.items():
    path = Path(filename)
    content = path.read_text()
    if heading not in content:
        changes[path] = content.rstrip() + "\n\n" + heading + "\n\n" + body + "\n"

for path, content in changes.items():
    path.write_text(content)
    print("Atualizado:", path)
print("Estrutura de estornos de despesas integrada. Nenhuma migration executada.")
