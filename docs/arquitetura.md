> Complemento da SPEC v0.3; em conflito prevalece spec.md. Propostas técnicas não equivalem a implementação.

# Arquitetura e reaproveitamento

Fonte inspecionada: AllaGestao-projeto.zip, arquivos package.json, frontend/package.json, lista de controllers e nomes dos models em prisma/schema.prisma. O ZIP contém 18 models, não 17. Não houve execução nem auditoria completa.

Base confirmada: Node.js/Express, Prisma 5.22, React 19/Vite, Tailwind, React Router, Recharts, JWT como dependência. Backend na raiz (src/ e prisma/), frontend em frontend/. Não introduzir pasta backend/ sem decisão de migração.

Candidatos a reaproveitamento: authController, usuarioController, plataformaController, clienteController, produtoController, contaPagarController, contaReceberController, transacaoController e whatsappReminderJob. Validar dependências, segurança e testes antes de reutilizar.

Reformular agendamentoController, vendaController (substituir por comandas), dashboardController e relatorioController. Avaliar servicoController e comissaoController para aulas e professores.

Arquitetura proposta: rotas/middlewares -> controllers -> serviços de domínio -> Prisma/PostgreSQL; frontend separado; jobs persistentes para mensalidades e WhatsApp.

Criar repositório e banco novos, sem copiar dados reais, segredos ou configuração de produção. Preservar original. Confirmar autorização de reutilização comercial.

O package.json original possui script test que retorna erro por ausência de testes configurados; implementar suíte antes de alterações financeiras. Validar schema, migrations e endpoints em ambiente isolado.


## Integração consolidada
Evolution API é a escolha confirmada. O plano de Alan exige URL, API Key, instância, QR quando aplicável, webhooks, status e histórico. Validar versão instalada, modo de conexão e compatibilidade com regras do WhatsApp; conexões não oficiais podem sofrer bloqueios. PWA com manifesto e service worker; não armazenar respostas financeiras sensíveis em cache compartilhado nem prometer operações offline. O schema original contém Empresa, PlataformaUsuario, Usuario, Cliente, Transacao, ContaReceber, PagamentoContaReceber, ContaPagar, PagamentoContaPagar, Servico, Produto, Venda, ItemVenda, AuditLog, Agendamento, EmpresaWhatsApp, MensagemWhatsApp e Comissao. Reaproveitamento é candidato, não garantia de compatibilidade.
