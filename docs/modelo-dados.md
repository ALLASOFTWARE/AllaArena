> Complemento da SPEC v0.3; em conflito prevalece spec.md. Propostas técnicas não equivalem a implementação.

# Modelagem conceitual do banco

Proposta inicial, não é schema Prisma executável. Todas as entidades operacionais devem possuir vínculo verificável com Empresa.

Empresa 1:N Usuario, Cliente, Quadra, Produto, Caixa, GrupoAssociacao, Professor, Turma. PlataformaUsuario administra empresas sem acesso operacional irrestrito por padrão.

Cliente 1:N Associado, Matricula, ContaReceber; GrupoAssociacao 1:N Associado e HorarioAssociacao. Associado liga Cliente ao grupo e guarda vigência, valor individual e dia de vencimento.

Quadra 1:N FaixaPreco e Agendamento. Agendamento possui início, fim, tipo (ALUGUEL, ASSOCIACAO, AULA, BLOQUEIO), status e origem. RegraRecorrencia gera ocorrências; exceções preservam cancelamentos e reagendamentos.

Professor 1:N Turma (ou vínculo N:N se necessário); Turma 1:N Matricula e horários. Matricula liga Cliente à turma, plano, vigência, valor e vencimento. RemuneracaoProfessor guarda política e vigência.

Mensalidade liga vínculo de associado ou matrícula à competência e ContaReceber. Restrição única por vínculo e competência. Dia 29–31 em mês curto: proposta de último dia do mês, a validar.

Comanda 1:N ItemComanda; item guarda quantidade, preço histórico, desconto e origem (produto, aluguel, Day Use). DayUse registra cliente quando identificado, período, preço e origem da cobrança. Não criar tabela de frequência.

Cobranca/ContaReceber identifica origem e devedor. Pagamento 1:N AlocacaoPagamento; cada alocação liquida parte de uma cobrança. A mesma cobrança não pode ser duplicada ao vincular reserva a comanda. Modelo final deve compatibilizar ContaReceber existente.

Caixa 1:N SessaoCaixa; sessão vincula operador e arena. Transacao registra entrada/saída efetiva e origem; CréditoCliente mantém saldo e utilização; Estorno referencia operação original.

Produto 1:N MovimentacaoEstoque; ContaPagar 1:N PagamentoContaPagar. Movimentações de estoque têm referência ao fechamento/reabertura.

EmpresaWhatsApp 1:N MensagemWhatsApp; Job/Outbox guarda chave de idempotência, estado, tentativas e próxima execução. AuditLog registra ações críticas.

Estados propostos: agendamento RESERVADO/CANCELADO/CONCLUIDO; comanda ABERTA/FECHADA/CANCELADA; cobrança PENDENTE/PARCIAL/PAGA/CANCELADA, atraso derivado do vencimento; vínculo ATIVO/SUSPENSO/CANCELADO.

Restrições: valores não negativos onde aplicável, início anterior ao fim, chaves estrangeiras coerentes com empresa, índices por empresa/data/status e prevenção transacional de conflitos.


## Extensões da consolidação
Mesa 1:N Comanda (vínculo opcional); ParticipanteComanda liga cliente opcional ou identificação avulsa; RateioComanda distribui itens/valores e devedor. Ficha individual é consulta de ContaReceber, itens e alocações. Venda direta pode usar fechamento interno sem comanda visível (decisão técnica proposta). Produto guarda unidade, estoque mínimo e situação. ContaPagar aceita descrição de favorecido sem FK de fornecedor. EmpresaWhatsApp guarda referência da instância Evolution e credenciais protegidas; mensagens e eventos vinculados à empresa. Cliente guarda nascimento e preferências de mensagens. Não criar tabela de frequência nem fornecedor.
