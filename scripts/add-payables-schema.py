#!/usr/bin/env python3
from pathlib import Path
import re
import sys

root = Path.cwd()
path = root / "prisma/schema.prisma"
fragment_path = root / "scripts/payables-schema.prisma.fragment"
schema = path.read_text()
fragment = fragment_path.read_text().strip()
models = ("ExpenseCategory", "ExpenseRule", "ExpenseOccurrence", "Payable", "PayablePayment", "PayablePaymentAllocation")

fields = {
    "Arena": ["expenseCategories ExpenseCategory[]", "expenseRules ExpenseRule[]", "payables Payable[]", "payablePayments PayablePayment[]"],
    "User": [
        'createdExpenseRules ExpenseRule[] @relation("ExpenseRuleCreator")',
        'skippedExpenseOccurrences ExpenseOccurrence[] @relation("ExpenseOccurrenceSkippedBy")',
        'createdPayables Payable[] @relation("PayableCreator")',
        'canceledPayables Payable[] @relation("PayableCanceledBy")',
        'payablePayments PayablePayment[] @relation("PayablePaymentActor")',
    ],
    "CashSession": ["payablePayments PayablePayment[]"],
    "CashMovement": ["payablePayment PayablePayment?"],
}

existing = [name for name in models if re.search(rf"^model {name}\s*\{{", schema, re.M)]
if existing:
    if fragment in schema and all(
        re.search(rf"^model {name}\s*\{{.*?^\}}", schema, re.M | re.S)
        and all(field in re.search(rf"^model {name}\s*\{{.*?^\}}", schema, re.M | re.S).group() for field in added)
        for name, added in fields.items()
    ):
        print("Schema de contas a pagar já integrado.")
        sys.exit(0)
    sys.exit("Modelos parcialmente existentes ou alterados. Nenhuma alteração aplicada.")

for enum in ("ExpenseRecurrenceMode", "ExpenseFrequency", "PayableStatus", "PayablePaymentSource"):
    if re.search(rf"^enum {enum}\s*\{{", schema, re.M):
        sys.exit(f"Enum {enum} já existe. Nenhuma alteração aplicada.")

if '@@unique([arenaId, id, sessionId, actorId, method, amount, type]' not in schema:
    sys.exit("Chave de identidade do movimento de caixa não encontrada.")
if not re.search(r"^model PaymentReversal\s*\{", schema, re.M):
    sys.exit("Schema de estornos ainda não encontrado.")

for name, added in fields.items():
    pattern = rf"(^model {name} \{{\n)(.*?)(^\}})"
    matches = list(re.finditer(pattern, schema, re.M | re.S))
    if len(matches) != 1:
        sys.exit(f"Modelo {name} não identificado de forma única.")
    m = matches[0]
    body = m.group(2)
    existing_names = {line.split()[0] for line in body.splitlines() if line.strip()}
    if any(f.split()[0] in existing_names for f in added):
        sys.exit(f"Campo já existente em {name}. Nenhuma alteração aplicada.")
    block = "\n".join("  " + f for f in added)
    attr = re.search(r"^\s*@@", body, re.M)
    if attr:
        body = body[:attr.start()].rstrip() + "\n\n" + block + "\n\n" + body[attr.start():].lstrip("\n")
    else:
        body = body.rstrip() + "\n\n" + block + "\n"
    schema = schema[:m.start()] + m.group(1) + body + m.group(3) + schema[m.end():]

path.write_text(schema.rstrip() + "\n\n" + fragment + "\n")
print("Schema preparado para contas a pagar. Nenhuma migration executada.")
