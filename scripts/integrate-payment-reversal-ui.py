#!/usr/bin/env python3
"""Integra a interface sem aplicar migrations e sem sobrescrever versões desconhecidas."""
from pathlib import Path
import hashlib
import re
import sys

root = Path.cwd()
changes = {}

def read(name):
    path = root / name
    if not path.is_file():
        sys.exit(f'Arquivo ausente: {name}. Execute na raiz do AllaArena.')
    return path.read_text()

def stage(name, new):
    if read(name) != new:
        changes[name] = new

history = 'frontend/src/components/financeiro/HistoricoRecebimentos.jsx'
payload = read('scripts/historico-recebimentos-estornos.jsx')
old = read(history)
if old.strip() != payload.strip():
    digest = hashlib.sha256(old.strip().encode()).hexdigest()
    if digest != 'c0e079bc5506f14c0ba7a64900ca11ed00b362f845d62a7a01ebd3f9b2622fdf':
        sys.exit(f'Conteúdo diferente do fornecido: {history}. Nenhum arquivo existente foi alterado. Envie o arquivo atual.')
    stage(history, payload)

service = 'frontend/src/services/pagamentoService.js'
old = read(service)
if 'reverse(id, data, csrf)' not in old:
    anchor = '  // Consultar recebimento individual'
    if old.count(anchor) != 1:
        sys.exit(f'Ponto de integração não encontrado em {service}.')
    stage(service, old.replace(anchor, '''  // Registrar estorno no caixa atual
  reverse(id, data, csrf) {
    return api(
      `/payments/${id}/reversals`,
      request('POST', data, csrf)
    );
  },

''' + anchor))

props = """
          user={user}
          csrf={csrf}
          canReverse={hasPermission(user, 'payments.reverse')}
          canReadCash={canReadCash}
          onReversed={() => {
            setLastPayment(null);
            setPaymentCharges([]);
            setSelected([]);
            setRevision(value => value + 1);
            setMessage({ type: 'success', text: 'Estorno confirmado.' });
          }}
"""
for file in ('ContasReceber.jsx', 'FichaCliente.jsx'):
    name = 'frontend/src/pages/' + file
    old = read(name)
    matches = list(re.finditer(r'<HistoricoRecebimentos\b.*?/>', old, re.S))
    if len(matches) != 1:
        sys.exit(f'Esperava uma instância de HistoricoRecebimentos em {name}.')
    match = matches[0]
    tag = match.group()
    if 'onReversed=' in tag:
        continue
    if any(symbol not in old for symbol in ('canReadCash', 'setLastPayment', 'setPaymentCharges', 'setSelected', 'setRevision', 'setMessage', 'hasPermission')):
        sys.exit(f'Estado ou permissões não encontrados em {name}.')
    if any(marker in tag for marker in ('canReverse=', 'user=', 'csrf=', 'canReadCash=')):
        sys.exit(f'Integração parcial existente em {name}; revise antes de aplicar.')
    addition = props + ('          refreshKey={revision}\n' if 'refreshKey=' not in tag else '')
    stage(name, old[:match.start()] + tag[:-2].rstrip() + addition + '        />' + old[match.end():])

# Mantém a justificativa realmente opcional na API. A descrição interna
# satisfaz as constraints existentes, sem exigir texto do operador.
validator = 'src/validators/estornoValidator.js'
old = read(validator)
required = """  if (typeof input.reason !== 'string' || !input.reason.trim() || input.reason.trim().length > 1000) {
    throw new Error('Informe uma justificativa para o estorno');
  }"""
if required in old:
    if old.count('reason: input.reason.trim()') != 1:
        sys.exit(f'Retorno do validator diferente do esperado: {validator}.')
    new = old.replace(required, """  if (input.reason != null &&
      (typeof input.reason !== 'string' || input.reason.trim().length > 1000)) {
    throw new Error('Justificativa inválida');
  }
  const reason = input.reason?.trim() || 'Estorno de recebimento';""")
    stage(validator, new.replace('reason: input.reason.trim()', 'reason'))
else:
    print('Validator já alterado ou diferente da versão original. Confira com o novo teste de justificativa opcional.')

validation = 'tests/module02-reversal-validation.test.js'
old = read(validation)
required_assert = "  assert.throws(() => parsePaymentReversal({ ...input, reason: ' ' }), /justificativa/);"
if required_assert in old:
    stage(validation, old.replace(required_assert, "  assert.equal(parsePaymentReversal({ ...input, reason: ' ' }).reason, 'Estorno de recebimento');"))

# Registra a etapa sem declarar o build ou a integração local concluídos.
progress = 'docs/progresso.md'
marker = '### 20/12/2026 — Interface de estornos (02.4.3)'
previous = read(progress)
if marker not in previous:
    stage(progress, previous.rstrip() + "\n\n" + marker + """

- Estado: EM TESTE. Backend de estornos: 48 testes unitários e cinco integrações informados como aprovados pela Laura antes da etapa de interface.
- Preparados histórico líquido, modal integral/parcial, justificativa opcional e retomada idempotente; integração e testes de centavos/escopo verificados em cópia dos arquivos fornecidos.
- Pendente na máquina do projeto: npm test, npm run build --prefix frontend, git diff --check, integração PostgreSQL e homologação visual; testes HTTP e concorrência real continuam pendentes.
- Detalhes em docs/etapa-02-4-interface.md. Nenhuma migration executada pelo script.
""".replace('    \n', '\n'))

# Todos os arquivos existentes são verificados antes da primeira escrita.
for name, new in changes.items():
    (root / name).write_text(new)
    print(f'Atualizado: {name}')
print('Integração preparada. Nenhuma migration executada.')
