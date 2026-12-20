from pathlib import Path
import re

# Carrega todos os arquivos antes de editar. Divergências abortam o patch.
changes = {}

def read(name):
    path = Path(name)
    if path not in changes:
        changes[path] = path.read_text()
    return changes[path]

def replace(name, old, new, count=1):
    text = read(name)
    if text.count(old) != count:
        raise SystemExit(f"Trecho divergente em {name}: {old[:100]!r}. Nenhum arquivo existente foi alterado.")
    changes[Path(name)] = text.replace(old, new, count)

def regex_replace(name, pattern, new):
    text = read(name)
    result, n = re.subn(pattern, lambda _: new, text, flags=re.M | re.S)
    if n != 1:
        raise SystemExit(f"Trecho divergente em {name}: {pattern[:100]!r}. Nenhum arquivo existente foi alterado.")
    changes[Path(name)] = result

def prepend(name, statement):
    text = read(name)
    if statement.strip() in text:
        raise SystemExit(f"Alteração já aplicada em {name}. Nenhum arquivo existente foi alterado.")
    changes[Path(name)] = statement + "\n" + text

# Todas as consultas SQL financeiras agora leem o valor líquido.
for name, count in [
    ("src/services/cobrancaService.js", 2),
    ("src/services/fiadoService.js", 1),
    ("src/services/recebimentoClienteService.js", 1),
]:
    replace(name, 'SUM(pa."amount")', 'SUM(pa."netAmount")', count)
    replace(name, '"PaymentAllocation" pa', '"PaymentAllocationBalance" pa', count)

charge = "src/services/cobrancaService.js"
prepend(charge, "import { sumNetAllocations } from './paymentBalanceService.js';")
replace(charge, "allocations: { select: { amount: true } },",
        "allocations: { select: { amount: true, reversals: { select: { amount: true } } } },")
replace(charge,
        "const paid = charge.allocations.reduce((sum, item) => sum + moneyToCents(item.amount.toString()), 0n);",
        "const paid = sumNetAllocations(charge.allocations);")

# Os recebimentos posteriores a um estorno voltam a usar o saldo em aberto.
payment = "src/services/pagamentoService.js"
prepend(payment, "import { sumNetAllocations, serializeAllocationBalance, paymentBalanceFields } from './paymentBalanceService.js';")
regex_replace(payment, r"^const include = \{.*?^\};", """const include = {
  allocations: {
    orderBy: { chargeId: 'asc' },
    include: { reversals: { select: { amount: true } } },
  },
  reversals: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      actor: { select: { id: true, name: true } },
      allocations: { orderBy: { chargeId: 'asc' } },
    },
  },
};""")
regex_replace(payment, r"^function serialize\(payment\) \{.*?^\}", """function serialize(payment) {
  const { allocations, reversals, ...fields } = payment;
  return {
    ...fields,
    amount: payment.amount.toFixed(2),
    tenderedAmount: payment.tenderedAmount.toFixed(2),
    changeAmount: payment.changeAmount.toFixed(2),
    ...paymentBalanceFields(allocations),
    allocations: allocations.map(serializeAllocationBalance),
    reversals: reversals.map(reversal => ({
      ...reversal,
      amount: reversal.amount.toFixed(2),
      allocations: reversal.allocations.map(item => ({
        ...item, amount: item.amount.toFixed(2),
      })),
    })),
  };
}""")
regex_replace(payment,
    r"allocations:\s*\{\s*select:\s*\{\s*amount:\s*true,\s*\},\s*\},",
    """allocations: {
                select: {
                  amount: true,
                  reversals: { select: { amount: true } },
                },
              },""")
regex_replace(payment, r"const paid = charge\.allocations\.reduce\(.*?\n\s*\);",
    "const paid = sumNetAllocations(charge.allocations);")

# Histórico mantém valores originais e explicita os valores líquidos.
history = "src/services/historicoRecebimentosService.js"
prepend(history, "import { serializeAllocationBalance, paymentBalanceFields } from './paymentBalanceService.js';")
regex_replace(history, r"amount: true,\s*\n\s*charge: \{",
    "amount: true,\n\n          reversals: { select: { amount: true } },\n\n          charge: {")
regex_replace(history, r"const allocations\s*=\s*payment\.allocations\.map\(.*?\n\s*\);",
    "const allocations = payment.allocations.map(serializeAllocationBalance);")
replace(history, "      allocations,\n    };",
    "      ...paymentBalanceFields(payment.allocations),\n\n      allocations,\n    };")

# Endpoint protegido por permissão própria.
controller = "src/controllers/pagamentoController.js"
prepend(controller, "import { reversePayment } from '../services/estornoService.js';\nimport { parsePaymentReversal } from '../validators/estornoValidator.js';")
replace(controller, "const statuses = new Map([", """const statuses = new Map([
  ['Cobrança não pertence ao pagamento', 400],
  ['Valor excede saldo disponível para estorno', 409],
  ['Saldo em dinheiro insuficiente para estorno', 409],""")
regex_replace(controller, r"status = 200\s*\) \{",
    "status = 200,\n    key = 'payment'\n  ) {")
replace(controller, "payment: await action(),", "[key]: await action(),")
replace(controller, "    get(req, res) {", """    reverse(req, res) {
      if (!isValidId(req.params.id)) {
        return res.status(404).json({ error: 'Pagamento não encontrado' });
      }
      try {
        parsePaymentReversal(req.body);
      } catch (error) {
        return res.status(400).json({ error: error.message });
      }
      return handle(res, () => reversePayment(database, req.actor, req.params.id, req.body), 201, 'reversal');
    },

    get(req, res) {""")

route = "src/routes/pagamentoRoutes.js"
replace(route, "  return router;", """  router.post(
    '/:id/reversals',
    permitirPermissao('payments.reverse'),
    controller.reverse
  );

  return router;""")
replace("src/services/plataformaArenaService.js", "  'payments.receive',", "  'payments.receive',\n  'payments.reverse',")
replace("frontend/src/utils/permissoes.js", "  'payments.receive': 'Registrar recebimentos',", "  'payments.receive': 'Registrar recebimentos',\n  'payments.reverse': 'Estornar recebimentos',")

# Teste existente deve verificar a nova consulta de saldo líquido.
replace("tests/fiado.test.js", 'SUM\\(pa\\."amount"\\)', 'SUM\\(pa\\."netAmount"\\)')
replace("tests/fiado.test.js", "  assert.deepEqual(tx.calls[1].values,", "  assert.match(tx.calls[1].sql, /PaymentAllocationBalance/);\n  assert.deepEqual(tx.calls[1].values,")

# Confere as alterações necessárias antes de escrever qualquer arquivo existente.
for path, text in changes.items():
    if not text.endswith("\n"):
        text += "\n"
    path.write_text(text)
    print(f"Atualizado: {path}")
print("Integração de estornos preparada. Não foi executada nenhuma migration.")
