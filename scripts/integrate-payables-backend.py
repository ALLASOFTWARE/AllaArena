#!/usr/bin/env python3
"""Integração aditiva; não executa SQL, migrations, git ou instalação de pacotes."""
from pathlib import Path
import sys

def fail(message):
    sys.exit("Integração cancelada antes de alterar arquivos: " + message)

required = [
    "prisma/migrations/202612200002_module02_payables/migration.sql",
    "src/services/contaPagarService.js", "src/validators/contaPagarValidator.js",
    "src/controllers/contaPagarController.js", "src/routes/contaPagarRoutes.js",
    "tests/module02-payables-validation.test.js", "tests/module02-payables-backend.integration.js",
    "docs/etapa-02-5-backend.md",
]
for filename in required:
    if not Path(filename).is_file():
        fail(f"Arquivo ausente: {filename}")
schema = Path("prisma/schema.prisma").read_text()
if not all(("model " + model + " {") in schema for model in ["ExpenseCategory", "Payable", "PayablePaymentAllocation"]):
    fail("O schema da etapa 02.5.1 precisa ser integrado primeiro.")

changes = {}

def insert_after(filename, anchor, addition):
    path = Path(filename)
    current = changes.get(path, path.read_text())
    if current.count(anchor) != 1:
        fail(f"Âncora ausente ou duplicada em {filename}: {anchor}")
    if addition in current:
        return
    lines = [line.strip() for line in addition.splitlines() if line.strip()]
    if any(line in current for line in lines):
        fail(f"Integração parcial ou diferente em {filename}; conferir manualmente.")
    changes[path] = current.replace(anchor, anchor + addition, 1)

insert_after("src/app.js",
    "import { createPaymentsRouter } from './routes/pagamentoRoutes.js';",
    "\nimport { createPayablesRouter } from './routes/contaPagarRoutes.js';")
insert_after("src/app.js",
    "  app.use('/payments', createPaymentsRouter({ config, database }));",
    "\n  app.use('/payables', createPayablesRouter({ config, database }));")

permissions = {
    "payables.read": "Consultar contas a pagar",
    "payables.create": "Cadastrar despesas",
    "payables.update": "Editar despesas",
    "payables.cancel": "Cancelar despesas",
    "payables.pay": "Pagar despesas",
    "expenses.categories.manage": "Gerenciar categorias de despesa",
    "expenses.recurring.manage": "Gerenciar despesas recorrentes",
}
insert_after("src/services/plataformaArenaService.js", "  'payments.reverse',",
    "\n" + "\n".join(f"  '{name}'," for name in permissions))
insert_after("frontend/src/utils/permissoes.js", "  'payments.reverse': 'Estornar recebimentos',",
    "\n" + "\n".join(f"  '{name}': '{label}'," for name, label in permissions.items()))

path = Path("docs/progresso.md")
progress = path.read_text()
heading = "### 20/12/2026 — Etapa 02.5.2: cadastro de despesas"
if heading not in progress:
    changes[path] = progress.rstrip() + "\n\n" + heading + """

- Resultado informado pela Laura: migration 202612200002_module02_payables aplicada exclusivamente em alla_arena_test; Prisma gerado, schema válido, teste PostgreSQL estrutural e 51 testes anteriores aprovados.
- Backend preparado: categorias, cadastro, edição com versão, cancelamento, consultas e resumo. Reutiliza lock financeiro por arena, autorização, Decimal, auditoria e paginação. Permissões iniciais para novas arenas e rótulos frontend integrados.
- Nesta etapa ainda não existem rotas de pagamento nem geração de recorrência. O módulo 02 permanece EM DESENVOLVIMENTO.
- Validar npm test, build do frontend, git diff --check e tests/module02-payables-backend.integration.js no PostgreSQL isolado. Resultados da nova integração ainda pendentes.
- Próximo passo: pagamentos de despesas e respectivos estornos, com aprovação da política de correção, seguidos da interface e recorrência. Não executar migration de desenvolvimento nesta etapa.
"""
path = Path("docs/permissoes.md")
content = path.read_text()
heading = "### Contas a pagar — módulo 02.5"
if heading not in content:
    changes[path] = content.rstrip() + "\n\n" + heading + "\n\n" + "\n".join(
        f"- `{permission}`: {label}." for permission, label in permissions.items()
    ) + "\n\nPermissões iniciais do proprietário; permissões de pagamento e recorrência reservadas para as próximas etapas. Consultar categorias exige payables.read; alterações exigem expenses.categories.manage.\n"

for path, content in changes.items():
    path.write_text(content)
    print("Atualizado:", path)
print("Backend de contas a pagar integrado. Nenhuma migration executada.")
