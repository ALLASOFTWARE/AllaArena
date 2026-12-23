# Modelo de dados proposto — revisão pendente

Modelo conceitual e lógico, não schema executável. Escopo, estados e políticas sujeitos às decisões em `decisoes-tecnicas.md`. PostgreSQL/Prisma; valores monetários `Decimal(18,2)`, percentuais `Decimal(9,4)`, quantidades `Decimal(18,3)`; datas civis `date`, instantes `timestamptz`, identificadores UUID ou bigint a decidir. Toda tabela operacional tem `id` PK, `empresaId` FK, `createdAt`, `updatedAt` e, quando necessário, `versao` para concorrência. A tabela Empresa é raiz; PlataformaUsuario é global. Dados históricos usam inativação (`ativo`, `inativadoEm`), nunca apagar lançamentos financeiros ou de estoque. Campos com `?` são opcionais; tabelas auxiliares e constraints precisarão de detalhamento antes de migrations.

```mermaid
erDiagram
 EMPRESA ||--o{ USUARIO : possui
 EMPRESA ||--o{ CLIENTE : possui
 CLIENTE ||--o{ ASSOCIADO : participa
 GRUPO_ASSOCIACAO ||--o{ ASSOCIADO : agrupa
 CLIENTE ||--o{ MATRICULA : possui
 TURMA ||--o{ MATRICULA : recebe
 PROFESSOR ||--o{ TURMA : ministra
 QUADRA ||--o{ AGENDAMENTO : ocupa
 REGRA_RECORRENCIA ||--o{ AGENDAMENTO : gera
 GRUPO_ASSOCIACAO ||--o{ REGRA_RECORRENCIA : possui
 TURMA ||--o{ REGRA_RECORRENCIA : possui
 COMANDA ||--o{ ITEM_COMANDA : contem
 COMANDA ||--o{ PARTICIPANTE : possui
 PARTICIPANTE ||--o{ RATEIO : recebe
 ITEM_COMANDA ||--o{ RATEIO : distribui
 CLIENTE ||--o{ COBRANCA : deve
 COBRANCA ||--o{ ALOCACAO : recebe
 PAGAMENTO ||--o{ ALOCACAO : distribui
 CAIXA ||--o{ SESSAO_CAIXA : abre
 SESSAO_CAIXA ||--o{ MOVIMENTO_CAIXA : registra
 PRODUTO ||--o{ MOVIMENTO_ESTOQUE : movimenta
 EMPRESA ||--o| CONEXAO_WHATSAPP : configura
 CONEXAO_WHATSAPP ||--o{ MENSAGEM : envia
```

## Dicionário lógico

Além dos campos comuns acima, PK/FK e nulidade abaixo são propostas; campos de texto têm limites a definir na revisão. `E` = empresaId; todas as FKs entre tabelas empresariais usam `(E, id)` e alvo `UNIQUE(E,id)`.

| Entidade | Atributos principais, chaves e relações |
|---|---|
| Empresa | PK id; nome, statusAssinatura, plano, fuso, configuracoes: JSON validado; políticas de sinal, estoque, fiado, atraso e cancelamento versionadas. |
| PlataformaUsuario | PK id; nome, email único, senhaHash, papel, status. Sem acesso operacional implícito. |
| Usuario | E; nome, email, senhaHash, status, perfil; permissões por ação em UsuarioPermissao(E, usuarioId FK, permissao, concedida), UNIQUE(E,usuarioId,permissao). Unicidade de email ainda a decidir. |
| Auditoria | E, atorUsuarioId? ou atorPlataformaId?, ação, entidade, entidadeId, motivo?, antes/depois sanitizados, instante, correlação; índices E/instante e E/entidade/id. |
| Cliente | E, nome, telefone?, email?, nascimento?, status, observações?, limiteFiado Decimal?, consentimento e preferências; unicidade de identidade depende de política aprovada. Índices E/nome e E/telefone normalizado. |
| Modalidade | E, nome, ativa; UNIQUE(E,nome normalizado). |
| Quadra | E, nome, ativa; UNIQUE(E,nome normalizado). QuadraModalidade(E,quadraId,modalidadeId) PK composta e FKs. |
| FaixaPreco | E, quadraId FK, modalidadeId?, diaSemana, horaInicio, horaFim, valor Decimal, vigenciaInicio/fim; CHECK início < fim; concorrência/sobreposição de regras e prioridade pendentes. |
| RegraRecorrencia | E, quadraId FK, origemTipo e origemId (ou FKs explícitas grupo/turma), diaSemana, horaInicio/fim, início/fim vigência, fuso, status; geração idempotente por regra/data. |
| Agendamento | E, quadraId FK, clienteId?, regraId?, modalidadeId?, inicio, fim, tipo ALUGUEL/ASSOCIACAO/AULA/BLOQUEIO, status, preco Decimal, origem, versao; UNIQUE(E,regraId,data da ocorrência) quando recorrente. Índice E/quadra/início. Registro da exceção preserva ocorrência cancelada. |
| PlanoAssociacao | E, nome, descrição, valor Decimal, periodicidade, diaVencimento, vigência, ativo; preço é copiado no vínculo/cobrança. |
| GrupoAssociacao | E, nome, planoId?, valorPadrao Decimal?, ativo. Horários através de RegraRecorrencia. |
| Associado | E, grupoId FK, clienteId FK, planoId FK, valorPersonalizado?, diaVencimento, vigenciaInicio/fim, status; índice E/cliente e restrição de vínculo sobreposto conforme decisão. |
| Professor | E, nome, contato?, ativo; sem credencial. |
| PlanoAula | E, nome, valor Decimal, periodicidade ou por aula, ativo. |
| Turma | E, modalidadeId FK, professorId FK?, nome, capacidade?, status; horários via recorrência e agenda. Relação múltiplos professores dependerá de necessidade aprovada. |
| Matricula | E, clienteId FK, turmaId FK, planoAulaId FK, valor Decimal, vencimento, início/fim, status; várias turmas por cliente. Restringir duplicidade de vigência por turma após decisão. |
| PoliticaRemuneracao | E, professorId FK, tipo SEM_REMUNERACAO/MANUAL/FIXO/COMISSAO, parâmetros, vigência, status; combinações como registros distintos. Base de comissão ainda não aprovada; resultado aprovado origina ContaPagar única. |
| Mensalidade | E, associadoId? ou matriculaId? exatamente um, competência, valor Decimal, vencimento, cobrancaId FK único; UNIQUE parcial por vínculo/competência; preserva valores históricos. Período não mensal requer definição de competência. |
| Mesa | E, identificação, ativa; UNIQUE(E,identificação); estado derivado da comanda ativa. |
| Comanda | E, mesaId?, agendamentoId?, identificador, status, abertaEm, fechadaEm?, versao, cicloFechamento, observações; índice E/status. Restrição parcial para mesa com comanda ativa, sujeita a definição de estados. |
| Participante | E, comandaId FK, clienteId?, identificação avulsa; saldo fiado exige cliente. |
| ItemComanda | E, comandaId FK, produtoId? ou origem tipada (reserva/DayUse), descrição histórica, quantidade Decimal, preçoUnitário Decimal, desconto Decimal, status; movimentos e transferências preservados em ItemEvento. |
| Rateio | E, itemId FK, participanteId FK, valor Decimal, cobrancaId?; soma dos rateios igual ao total líquido, incluindo descontos; itens e participantes devem pertencer à mesma comanda. |
| DayUse | E, clienteId?, comandaId?, início/fim, preço Decimal, status, itemId? ou cobrancaId?; exatamente uma origem de cobrança, sem presença individual. |
| Produto | E, nome, categoria, descrição?, unidade, preço Decimal, estoqueMinimo Decimal, ativo; preço é copiado para item. |
| MovimentoEstoque | E, produtoId FK, quantidade assinada Decimal, tipo ENTRADA/SAIDA/AJUSTE/REVERSAO, origemTipo/id/ciclo/item, movimentoOriginalId?, atorId, motivo, instante; UNIQUE(E,origemTipo,origemId,ciclo,itemId,tipo) com tratamento explícito de nulos. Saldo derivado ou projeção transacional conciliável. |
| Cobranca | E, clienteId? (obrigatório para saldo em fiado), origemTipo/id/parcela/devedor, categoria CONSUMO/MENSALIDADE/RESERVA/OUTRA, valor Decimal, vencimento?, status, versão; UNIQUE(E,origemTipo,origemId,parcela,devedor) definido também para anônimo. Uma origem pode ter parcelas/devedores distintos; cada parcela/devedor é única. |
| Pagamento | E, pagadorClienteId?, atorId, valor Decimal, forma, instante, chaveIdempotencia, status; UNIQUE(E,chaveIdempotencia); valor recebido uma única vez. |
| Alocacao | E, pagamentoId FK, cobrancaId FK, valor Decimal; UNIQUE(E,pagamentoId,cobrancaId); soma de alocações mais crédito/troco explícito não excede pagamento. |
| Credito e MovimentoCredito | E, clienteId FK, origemPagamento/estorno, valor Decimal; movimento de criação/uso/reversão vinculado à operação e cobrança, chave única; saldo calculado e bloqueado na utilização. |
| Estorno | E, pagamentoId ou alocacaoId ou movimentoCaixaId FK, valor Decimal, motivo, ator, instante, chave única; reversões parciais não superam original. |
| ContaPagar | E, descrição, favorecidoTexto?, categoria, valor Decimal, vencimento?, origemTipo/id?, status; sem entidade fornecedor. ParcelaPagamentoPagar(E,contaId,pagamento/movimentoId,valor) registra quitação parcial. Despesa recorrente: RegraDespesa(E,periodicidade,vigência,valor) e UNIQUE(E,regraId,competência). |
| Caixa / SessaoCaixa | E, Caixa identificação/ativo; SessaoCaixa caixaId FK, operadorId FK, abertura/fechamento, saldoInicial Decimal, status, versão. Uma sessão ativa por caixa conforme política a aprovar. |
| MovimentoCaixa | E, sessaoId FK, tipo ENTRADA/SAIDA/AJUSTE, forma, valor Decimal, origemTipo/id, atorId, motivo?, instante; UNIQUE de origem por efeito; fechamento guarda contagem por forma e diferença, sem apagar movimentos. |
| ConexaoWhatsApp | E UNIQUE, URL/referência instância, segredo cifrado ou referência, status, ativo; acesso apenas servidor. |
| ModeloMensagem / RegraMensagem | E, tipo, conteúdo/versionamento ou referência, ativo; regra com horários, fuso, antecedência e frequência configuráveis, sem frequência individual. |
| Mensagem | E, conexãoId, clienteId?, origemTipo/id, destinatário, modelo/versão, janela, status, idempotência, agendadaEm, tentativas, próximoEnsaio, idExterno?, erro sanitizado; UNIQUE(E,chaveIdempotencia). |
| EventoWebhook / JobOutbox | E, conexãoId, idExterno e payload mínimo, recebidoEm, status; UNIQUE(E,conexãoId,idExterno) quando disponível. Job: tipo, origem, chave única, estado, lease, tentativas, próxima execução e erro. |

## Integridade e concorrência

`CHECK` de positivos/limites, datas válidas e FKs compostas impedem relações cruzadas; relações polimórficas devem usar FKs tipadas ou tabela de origem com integridade verificável, nunca apenas texto/id sem validação. Para intervalos ativos, recomenda-se restrição de exclusão PostgreSQL por empresa/quadra e intervalo `[inicio,fim)` com `btree_gist`, parcial por status; exige SQL de migration e aprovação técnica. Cancelamento libera intervalo, restauração reinsere proteção. Caso indisponível, serialização com lock por quadra e retry de conflito; simples consulta prévia não basta. Reserva recorrente deve definir horizonte e comportamento de conflitos.

Fechamento, estoque e pagamento: transação única, locks ou versão condicional, restrições únicas de origem e chave idempotente; validar saldo sob lock e atualizar projeções no mesmo commit. Deadlock/serialização podem ser repetidos com mesma chave; nunca repetir efeito externo automaticamente sem reconciliação. Itens e saldos são históricos; correções por eventos e estornos. Rateio em centavos usa divisão inteira e distribuição estável do resto, regra de ordenação a aprovar. FKs restritivas e inativação preservam histórico, sem cascata financeira.

## Comparação com referência

`Empresa`, `PlataformaUsuario`, `Usuario`, `Cliente`, `Produto`, `ContaReceber`, `ContaPagar`, `AuditLog` são candidatos a adaptação conceitual, não cópia direta. `Transacao`, `PagamentoContaReceber`, `Venda`, `ItemVenda`, `Agendamento`, `EmpresaWhatsApp`, `MensagemWhatsApp` e `Comissao` exigem substituição ou refatoração substancial para este modelo; `Servico` informa planos, não representa turmas. A referência usa Float e diversas FKs simples. Quadras, recorrência, associação, matrículas, caixas, alocações, movimentos de estoque, comandas, rateios, créditos e outbox precisam ser criados. Não há migração ou importação de dados nesta fase.

## Complemento 00.2 — lacunas identificadas e proposta de revisão

As tabelas abaixo complementam o dicionário anterior. `id`, `empresaId`, timestamps e FKs compostas seguem as convenções já descritas; `?` indica anulável, demais campos são obrigatórios. Tipos `ID`, `D`, `T`, `M`, `Q` representam respectivamente identificador, data, instante UTC, Decimal(18,2), Decimal(18,3). Para relações opcionais, o par `(empresaId, alvoId)` aponta a `(empresaId,id)` da tabela alvo; conferir nullability e comportamento `RESTRICT` na implementação. As regras são desenho proposto, não schema definitivo.

| Entidade proposta | Campos próprios e relações | Restrições e índice |
|---|---|---|
| PlanoSaaS (global) | id ID PK, nome texto, ativo boolean; 1:N VersaoPlanoSaaS | nome normalizado único conforme política |
| VersaoPlanoSaaS (global) | id ID PK, planoSaaSId ID FK, início D, fim D?, preço M, limites JSON validado | vigência válida; impedir sobreposição por plano; preservar histórico |
| AssinaturaSaaS | id ID PK, empresaId ID FK, versaoPlanoId ID FK global, início D, fim D?, vencimento D?, status enum | 1 empresa:N históricos; no máximo uma vigente conforme política; índices empresa/status/vigência |
| EventoAssinaturaSaaS | id ID PK, assinaturaId ID FK com empresa, atorPlataformaId ID FK?, instante T, evento enum, motivo texto?, dados JSON? | append-only; histórico de suspensão, reativação e alteração de limites |
| BeneficioPlanoAssociacao | id ID PK, planoAssociacaoId ID FK, tipo enum, descrição texto, quantidade Q?, descontoPercentual Decimal(9,4)?, vigência D/D? | 1 plano:N benefícios; limites não negativos; vigência e interpretação pendentes |
| ResultadoRemuneracao | id ID PK, professorId ID FK, politicaId ID FK, competência D, versão int, valor M, status enum, aprovadoPor ID FK Usuario?, aprovadoEm T?, contaPagarId ID FK? | UNIQUE empresa/política/competência/versão; aprovação e criação de conta idempotentes; preservar cálculo e entradas |
| BaseRemuneracao | id ID PK, resultadoId ID FK, ocorrênciaId ID FK Agendamento? ou matrículaId ID FK?, valorBase M, quantidade Q, parâmetros JSON | exatamente uma origem tipada conforme regra aprovada; restrição UNIQUE por resultado/origem |
| RegraPrecoDayUse | id ID PK, modalidadeId ID FK?, quadraId ID FK?, período enum DIA/HORARIO, início D, fim D?, horaInicio/horaFim?, valor M | vigências válidas; sobreposição e precedência dependem de decisão; 1 regra:N DayUse |
| OcorrenciaDayUse | id ID PK, quadraId ID FK, início T, fim T, status enum, regraPrecoId ID FK? | 1 ocorrência:N DayUse; bloqueio de quadra e capacidade coletiva dependem de política aprovada, sem presença individual |
| ItemEvento | id ID PK, itemId ID FK, comandaOrigemId ID FK, comandaDestinoId ID FK?, tipo enum, quantidade Q, instante T, atorId ID FK, motivo texto? | remoção/transferência registra evento; CHECK quantidade > 0; origem/destino mesma empresa; sem baixa na transferência |
| CicloFechamento | id ID PK, comandaId ID FK, número int, estado enum, fechadoEm T?, reabertoEm T?, atorId ID FK | UNIQUE empresa/comanda/número; no máximo ciclo ativo; 1 ciclo:N movimentos de estoque |
| OperacaoConsumoDireto | id ID PK, clienteId ID FK, status enum, concluidaEm T?, chaveIdempotencia texto, atorId ID FK | UNIQUE empresa/chave; 1:N ItemConsumoDireto; conclusão atômica como venda finalizada, sem comanda visível |
| ItemConsumoDireto | id ID PK, operacaoId ID FK, produtoId ID FK, quantidade Q, preçoUnitario M, subtotal M | quantidade positiva; origem única de cobrança e movimento; 1 item:N rateios/alocações conforme resultado |
| ContagemCaixa | id ID PK, sessaoId ID FK, forma enum, esperado M, contado M, diferença M | UNIQUE empresa/sessão/forma; histórico mantido após fechamento |
| RegraDespesa | id ID PK, descrição texto, valor M, periodicidade enum, início D, fim D?, status enum | 1:N ContaPagar; UNIQUE por regra/competência; limites de periodicidade pendentes |
| ModeloMensagem | id ID PK, tipo enum, versão int, conteúdo texto, ativo boolean | 1:N Mensagem; UNIQUE empresa/tipo/versão |
| RegraMensagem | id ID PK, modeloId ID FK, evento enum, horários JSON, antecedência int?, frequência JSON, ativa boolean | 1 modelo:N regras; fuso da empresa; preferências por cliente não são frequência de presença |

`PlanoSaaS` e `VersaoPlanoSaaS` são globais e separados de `PlanoAssociacao`, que pertence à empresa. A relação AssinaturaSaaS→Empresa é N:1 e permite histórico; suspensão e limite são eventos e decisões de política, sem impor cancelamento automático. Associação individual sem grupo é **alternativa a aprovar**, pois SPEC RF05/RN02 descreve grupos fixos; até aprovação o `grupoId` obrigatório do dicionário original prevalece. Benefícios, descontos e horas incluídas são possibilidades sob avaliação, não direito adquirido ou fórmula aprovada. Uma possível `RegraBeneficio` deve ter vigência, unidade e origem de utilização auditável; não converter em presença individual. Se aprovada associação individual, alterar apenas conceitualmente grupoId para opcional com restrição de elegibilidade definida.

Day Use coletivo significa uma ocorrência com quadra e janela comuns, à qual podem corresponder lançamentos comerciais opcionais; não criar lista de frequência. A decisão de bloquear toda a quadra, capacidade e cálculo por período ainda depende dos responsáveis. `ResultadoRemuneracao` registra cálculo versionado, aprovação e eventual conta a pagar única; status propostos RASCUNHO/CALCULADO/APROVADO/CANCELADO; nenhum cálculo de comissão é automatizado sem base aprovada.

Estado operacional de comanda (ABERTA/EM_FECHAMENTO/FECHADA) é independente de situação financeira derivada (SEM_SALDO/PARCIAL/DEVEDORA/QUITADA, sujeito a convenção). Pagamentos antecipados permanecem no mesmo conjunto de alocações; anexar reserva usa referência à cobrança existente e nunca gera outra receita. Transferências de itens entre comandas abertas geram eventos, sem movimento de estoque; na reabertura reverter a saída do ciclo antigo uma vez e, no novo fechamento, aplicar saída do ciclo novo uma vez. `OperacaoConsumoDireto` é finalização própria e sua cobrança é a mesma exibida na ficha.

## Diagramas complementares

```mermaid
erDiagram
 PLANOSAAS ||--o{ VERSAOPLANOSAAS : versiona
 VERSAOPLANOSAAS ||--o{ ASSINATURASAAS : contratada
 EMPRESA ||--o{ ASSINATURASAAS : historico
 ASSINATURASAAS ||--o{ EVENTOASSINATURASAAS : registra
 PLANOASSOCIACAO ||--o{ BENEFICIOPLANOASSOCIACAO : inclui
 PROFESSOR ||--o{ RESULTADOREMUNERACAO : recebe
 POLITICAREMUNERACAO ||--o{ RESULTADOREMUNERACAO : calcula
 RESULTADOREMUNERACAO ||--o{ BASEREMUNERACAO : fundamenta
 RESULTADOREMUNERACAO o|--o| CONTAPAGAR : origina
```

```mermaid
erDiagram
 QUADRA ||--o{ OCORRENCIADAYUSE : hospeda
 REGRAPRECODAYUSE o|--o{ OCORRENCIADAYUSE : precifica
 OCORRENCIADAYUSE o|--o{ DAYUSE : referencia
 COMANDA ||--o{ CICLOFECHAMENTO : possui
 ITEMCOMANDA ||--o{ ITEMEVENTO : historico
 CLIENTE ||--o{ OPERACAOCONSUMODIRETO : consome
 OPERACAOCONSUMODIRETO ||--|{ ITEMCONSUMODIRETO : contem
 PRODUTO ||--o{ ITEMCONSUMODIRETO : referencia
 SESSAOCAIXA ||--o{ CONTAGEMCAIXA : confere
 MODELOMENSAGEM ||--o{ REGRAMENSAGEM : configura
```

## Aplicação de constraints

Prisma pode expressar tipos, nulidade, PKs, FKs compostas, índices e UNIQUE comuns e enums, sujeitos à versão aprovada. CHECKs, exclusão de intervalos, índices únicos parciais e unicidade específica de nulos exigem SQL complementar versionado e revisão de compatibilidade Prisma/PostgreSQL. Somas entre linhas, limites de estorno, consistência comanda/item/participante e saldo exigem operação transacional com locks/serialização ou gatilhos cuidadosamente avaliados: CHECK de linha não garante agregados. Uma chave idempotente deve armazenar hash do pedido e resultado: mesma chave e mesmo conteúdo retorna resultado; chave com conteúdo diferente é conflito. Retentativas por falha de serialização preservam a chave. Exclusão física de histórico financeiro/estoque é vedada; cadastros são inativados; retenção e anonimização dependem de decisão.

Este complemento ainda não constitui dicionário físico completo: campos de entidades anteriores, relações polimórficas, estados de todas as tabelas, índices parciais, cardinalidades detalhadas e estratégia de transição dos dados precisam revisão e aprovação antes de gerar schema/migrations. Diagramas são recortes lógicos e não afirmam cobrir todas as entidades. Ver rastreabilidade e decisões para lacunas abertas.

## Núcleo conceitual para aprovação progressiva

Esta seção identifica o mínimo estrutural a revisar agora; o dicionário anterior permanece material de trabalho e não representa schema físico aprovado. Os campos e constraints dos domínios futuros serão especificados antes de seus módulos. A escolha de tipos de identificador e detalhes físicos pode aguardar o desenho técnico do 01, desde que isolamento e integridade não sejam enfraquecidos.

| Domínio central | Entidades e relacionamentos essenciais | Invariantes a aprovar |
|---|---|---|
| SaaS | `Empresa` 1:N `AssinaturaSaaS`; cada assinatura referencia versão de `PlanoSaaS`; `PlataformaUsuario` é identidade global separada | histórico de vigência e status; plano comercial não é plano de associação. Campos `plano`/`statusAssinatura` descritos no primeiro dicionário são uma visão possível da assinatura vigente, não uma segunda fonte independente. |
| Identidade | `Empresa` 1:N `Usuario`; `Usuario` 1:N `UsuarioPermissao`; `Auditoria` referencia ator e contexto empresarial ou de plataforma | identidade individual, autorização por ação, privilégio mínimo; alterações sensíveis registradas, sem permitir escalada de papéis. |
| Pessoas | `Empresa` 1:N `Cliente`; cliente pode ter simultaneamente vínculos de associado e matrículas em várias turmas | cadastro único por empresa conforme critério a decidir; vínculos futuros referenciam o mesmo cliente e preservam histórico. |
| Cobrança | `Cliente` 1:N `Cobranca` quando identificado; origem de domínio gera uma parcela/devedor identificável; comanda anônima quitada pode não ter cliente | não duplicar origem; fiado exige cliente; mensalidade e consumo têm categorias distintas, com ficha como visão das mesmas cobranças. |
| Pagamentos | `Pagamento` 1:N `Alocacao` N:1 `Cobranca`; crédito e estorno apontam para operações de origem | pagamentos parciais e múltiplos não excedem saldo sem tratamento explícito; Decimal e operações atômicas; crédito não é novo recebimento. |
| Despesas e caixa | `ContaPagar` 1:N pagamentos parciais; `Caixa` 1:N `SessaoCaixa` 1:N `MovimentoCaixa` | um efeito efetivo por origem e modalidade; dívida não é entrada, estorno/devolução rastreáveis e histórico preservado. |
| Domínios futuros | agenda, mensalidade, Day Use e comanda referenciam origens e o núcleo financeiro; produtos referenciam movimentos de estoque e ciclos de fechamento | nenhuma cobrança ou baixa duplicada ao vincular domínios; fechamento e reabertura preservam pagamentos e estoque conforme SPEC. |

Cada relação empresarial deve assegurar igualdade de empresa entre extremos: autorização e filtros no servidor mais integridade referencial composta onde aplicável. Uma origem financeira não deve depender apenas de `(tipo,id)` sem integridade verificável; a forma física de chave tipada e alocação ainda precisa ser detalhada e validada antes do módulo 02. Índices/UNIQUE, locks, transação e operação idempotente devem ser desenhados em conjunto, incluindo operações anônimas e multi-devedores. As soluções físicas e tratamento de nulos serão aprovados no respectivo desenho, não substituem os invariantes aqui propostos.

### Etapa 02.3 — recebimentos e alocações (implementação pendente de validação PostgreSQL)

`Payment` registra uma modalidade, pagador identificado, operador, sessão de caixa, valor líquido, valor entregue, troco e chave por arena. `PaymentAllocation` distribui integralmente esse valor por cobranças da mesma arena. O movimento `RECEIPT` espelha o valor líquido e referencia o mesmo caixa, operador e modalidade. O serviço usa centavos inteiros, transação com bloqueio da arena e auditoria; a migration não aplicada complementa essas verificações com FKs, checks e gatilhos diferidos. O valor original da cobrança é preservado; saldo e situação são derivados das alocações. Créditos, devoluções e estornos não estão implementados. A validação real da migration e do fluxo permanece pendente no banco local de testes.

### Etapa 02.5.1 — Modelo físico de contas a pagar

ExpenseCategory, ExpenseRule e ExpenseOccurrence organizam categorias, séries e identidade única por competência. Payable é a obrigação; PayablePayment e PayablePaymentAllocation registram a saída efetiva e seus destinos. Pagamento externo não tem CashMovement. Pagamento pelo caixa guarda identidade composta do movimento PAYMENT. Valores Decimal, alocações exatas e vínculos por arena. Ver docs/etapa-02-5-schema.md; estornos de despesas, geração e API ainda pendentes.

### Etapa 02.5.3a — Estornos de despesas

PayablePaymentReversal e PayablePaymentReversalAllocation são compensações imutáveis vinculadas ao pagamento e à alocação original por arena. Reutiliza PayablePaymentSource. O estorno de caixa usa REVERSAL_IN e identidade composta do movimento; o externo não tem movimento. PayablePaymentAllocationBalance fornece valor original, estornado e líquido e é usada nas consultas e constraints. Nova migration aditiva, sem editar migrations anteriores.

### Módulo 05 — Base de produtos e estoque

ProductCategory e Product pertencem à arena. StockMovement referencia produto e ator por FKs compostas. Saldo = SUM(quantity) por arena/produto, nulo representa ausência de movimentos e resulta em zero. Tipos iniciais: INITIAL/ENTRY/EXIT/ADJUSTMENT. Chaves idempotentes e hash normalizado preservam reenvios. Categoria e produto são inativados, movimentos nunca são atualizados/excluídos. A unidade não pode mudar depois de movimentações. Arena.allowNegativeStock controla bloqueio opcional. Os tipos e FKs de venda serão adicionados na etapa de comandas.

### Etapa 06.1 — Consumo e vendas
`DiningTable`, `SalesOrder` (TAB/DIRECT, OPEN/CLOSED/CANCELED), `SalesOrderItem` (snapshot e remoção lógica), `SalesOrderShare` (participante, cliente opcional, origem individual, valor e recebido no fechamento). `ChargeOrigin.kind = SALE`, `Charge.category = CONSUMPTION`; `Payment.saleOrderId` identifica o recebimento inicial, `StockMovement.kind = SALE` vincula baixa ao pedido. Rateio e estoque conciliados por constraints diferidas; histórico de venda fechada protegido. Todas as relações operacionais usam arenaId para impedir vínculo entre arenas.

### Correção de venda (06.2)
`SalesCorrection`: vínculo único ao fechamento original, ator, motivo, ação REVERSE ou REOPEN, valor devolvido, chave idempotente e, na reabertura, vínculo único à nova comanda. `PaymentReversal.saleCorrectionId` identifica compensações financeiras e `StockMovement.saleCorrectionId` identifica retorno de estoque (SALE_REVERSAL). Constraints diferidas reconciliam os valores e quantidades, preservando históricos.

### 06.3 — Desconto e transferências de itens
- SalesOrder: `discountAmount`, `discountRate` opcional, `discountReason` obrigatório quando há desconto. O total persistido no fechamento é líquido; subtotal = total + desconto. Comandas abertas têm desconto zero. Rateio, recebimentos e fiado reconciliam com o líquido.
- SalesItemTransfer: histórico imutável com vínculos compostos por arena para origem, destino, itens e operador, quantidade e valores antes/depois. Uma transferência cria linha no destino e reduz/inativa a linha original. Ambos os totais e versões são atualizados na mesma transação. Chave única e fingerprint evitam repetição.

### 06.4 — Identificação opcional da abertura

SalesOrder.openingClientId (opcional, FK composta por arena e cliente) e openingName (opcional, snapshot do nome) ficam imutáveis após a criação e são preservados na reabertura. O vínculo não cria cobrança, recebimento ou movimento de estoque. Registros anteriores à migração não são reinterpretados a partir do título da comanda. Textos exigidos pelo histórico de operações sensíveis podem receber indicação explícita de motivo não informado gerada pelo servidor.
