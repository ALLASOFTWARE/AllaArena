# Rastreabilidade da SPEC — revisão 00.2

Cobertura **documental parcial** em todas as linhas: há proposta e cenários, mas nenhum requisito está implementado ou testado no Alla Arena. A coluna teste remete aos cenários identificados em `estrategia-testes.md`; aceite objetivo é o invariante descrito, verificável pelo cenário. Permissões são nomes conceituais a aprovar, sempre com empresa e ação verificadas no backend. Pendências não são decisões aprovadas. Módulos seguem o plano, na sequência 00–09.

## Requisitos funcionais

| ID e descrição | Módulo | Entidades | Fluxo | Permissões | Restrição / aceite | Teste | Cobertura | Pendência |
|---|---|---|---|---|---|---|---|---|
| RF01 — Arenas, usuários, permissões e assinaturas | 01 | Empresa, Usuario, AssinaturaSaaS | cadastro/plataforma | plataforma.gerenciar; usuario.gerenciar | tenant e vigência | A01 | parcial | limites e suspensão |
| RF02 — Cliente único, ficha, fiado e vínculos | 01/06 | Cliente, Cobranca, Matricula, Associado | cadastro/ficha | cliente.gerenciar; fiado.autorizar | identidade e tenant | A01, F06 | parcial | identificador único |
| RF03 — Quadras, modalidades e preços | 03 | Quadra, Modalidade, FaixaPreco | cadastro/preço | quadra.gerenciar | faixas válidas | A03 | parcial | precedência das faixas |
| RF04 — Reserva avulsa/recorrente, sinal e comanda | 03/06 | Agendamento, RegraRecorrencia, Cobranca | reserva | agenda.criar; pagamento.receber | intervalo e origem única | A03, F02 | parcial | horizonte |
| RF05 — Grupos fixos e ocorrência liberada | 04/03 | GrupoAssociacao, Associado, RegraRecorrencia, Agendamento | associação | associacao.gerenciar | vínculo e intervalo | A04 | parcial | associação individual |
| RF06 — Mensalidade e política de inadimplência | 04/02 | Associado, Mensalidade, Cobranca | mensalidade | associacao.gerenciar; job | vínculo/competência único | A04, F02 | parcial | proporcional e vencimento |
| RF07 — Day Use flexível | 06 | DayUse, OcorrenciaDayUse, Cobranca, Comanda | day use | dayuse.registrar | origem única | F06 | parcial | capacidade e preço |
| RF08 — Turmas, matrículas, professores e aulas | 04/03 | Cliente, Turma, Matricula, Professor, Agendamento | ensino | matricula.gerenciar; turma.gerenciar | múltiplas matrículas e agenda | A04, A03 | parcial | regras de planos |
| RF09 — Remuneração professor configurável | 04/02 | Professor, PoliticaRemuneracao, ResultadoRemuneracao, ContaPagar | remuneração | remuneracao.aprovar | origem/competência única | A04, F02 | parcial | base de comissão |
| RF10 — Comandas individuais/coletivas | 06 | Comanda, Participante, Mesa, Agendamento | abertura | comanda.abrir | mesa opcional; tenant | F06 | parcial | identificador operacional |
| RF11 — Itens, descontos, rateio e reabertura | 06 | Comanda, ItemComanda, ItemEvento, Rateio | fechamento/reabertura | comanda.editar; desconto; reabrir | centavos e ciclos únicos | F06 | parcial | excesso e mesa ocupada |
| RF12 — Produtos e baixa no fechamento | 05/06 | Produto, MovimentoEstoque, CicloFechamento | estoque | estoque.gerenciar; comanda.fechar | origem/ciclo único | F05, F06 | parcial | estoque negativo |
| RF13 — Múltiplos caixas e conferência | 02 | Caixa, SessaoCaixa, MovimentoCaixa, ContagemCaixa | caixa | caixa.abrir; fechar | movimento efetivo único | F02 | parcial | sessões simultâneas |
| RF14 — Contas, despesas e pagamentos | 02 | Cobranca, ContaPagar, Pagamento, Alocacao | financeiro | financeiro.gerenciar; pagamento.receber | saldo e alocações | F02 | parcial | crédito e despesas |
| RF15 — Cancelamento de reserva paga | 03/02 | Agendamento, Pagamento, Estorno, Credito | cancelamento | reserva.cancelar_paga; pagamento.estornar | contrapartida rastreada | A03, F02 | parcial | retenção e prazo |
| RF16 — Dashboard e resultados | 07 | Cobranca, Pagamento, ContaPagar, Agendamento | relatórios | relatorio.visualizar | origem e tenant | R07 | parcial | definição de lucro |
| RF17 — Mensagens e cobranças automáticas | 08 | Mensagem, RegraMensagem, Cobranca | mensagens | whatsapp.configurar; job | consentimento e idempotência | W08 | parcial | versão Evolution |
| RF18 — Auditoria de operações críticas | 01 | Auditoria, Usuario | auditoria | auditoria.visualizar | ator, origem e imutabilidade | A01 | parcial | retenção |
| RF19 — Mesas e estado operacional | 05/06 | Mesa, Comanda | mesa | mesa.gerenciar; comanda.abrir | ocupação derivada | F05, F06 | parcial | reabertura com mesa ocupada |
| RF20 — Ficha e consumo direto | 06/02/05 | OperacaoConsumoDireto, ItemConsumoDireto, Cobranca, MovimentoEstoque | consumo direto | consumo.registrar | cobrança e baixa únicas | F06 | parcial | idempotência |
| RF21 — Rateio e pagamentos mistos | 06/02 | Rateio, Participante, Pagamento, Alocacao | rateio | comanda.fechar; pagamento.receber | soma exata | F06, F02 | parcial | ordem do resto |
| RF22 — Estoque mínimo e movimentos | 05 | Produto, MovimentoEstoque | estoque | estoque.ajustar | origem única; sem fornecedor | F05 | parcial | unidade e custo |
| RF23 — Aniversários e preferências | 08 | Cliente, Mensagem, RegraMensagem | aniversário | cliente.visualizar; whatsapp.configurar | preferência e tenant | W08 | parcial | consentimento |
| RF24 — PWA responsiva | 09 | Usuario, Comanda, Mesa | interface móvel | permissões por ação | cache sem dados sensíveis | P09 | parcial | suporte offline |
| RF25 — Evolution por arena, QR e webhook | 08 | ConexaoWhatsApp, EventoWebhook, Mensagem | integração | whatsapp.configurar | segredos e eventos únicos | W08 | parcial | versão/modo/oficialidade |
| RF26 — Relatórios de venda, consumo e mesas | 07 | ItemComanda, Cobranca, Pagamento, Mesa | relatórios | relatorio.visualizar | reconciliação por empresa | R07 | parcial | custos insuficientes |

## Requisitos não funcionais

| ID e descrição | Módulo | Entidades | Fluxo | Permissões | Restrição / aceite | Teste | Cobertura | Pendência |
|---|---|---|---|---|---|---|---|---|
| RNF01 — Isolamento por empresa | 01 | Empresa, todas entidades | autorização | ações por domínio | FK composta e filtro | A01 | parcial | cobertura de relações |
| RNF02 — Segurança | 01/09 | Usuario, Auditoria | sessão | autenticar | segredo/hash/HTTPS | A01, P09 | parcial | sessão e rotação |
| RNF03 — Precisão monetária | 02 | Cobranca, Pagamento | financeiro | pagamento.receber | Decimal e arredondamento | F02 | parcial | regra residual |
| RNF04 — Concorrência | 02/03/06 | Agendamento, Cobranca, Comanda | transações | ações por domínio | locks e unicidade | A03, F02, F06 | parcial | mecanismo final |
| RNF05 — Auditoria | 01 | Auditoria | evento crítico | auditoria.visualizar | ator/motivo imutável | A01 | parcial | retenção |
| RNF06 — Privacidade | 01/08 | Cliente, Mensagem | preferências | cliente.editar | minimização e tenant | A01, W08 | parcial | LGPD/retenção |
| RNF07 — Usabilidade | 09 | Comanda, Mesa | mobile | comanda.abrir | acessibilidade | P09 | parcial | testes reais |
| RNF08 — Confiabilidade | 00/09 | Backup, JobOutbox | recuperação | administração | restauração verificável | P09 | parcial | RPO/RTO |
| RNF09 — Automação persistente | 08 | JobOutbox, Mensagem | job | job autorizado | idempotência e fuso | W08 | parcial | limites |
| RNF10 — Manutenção | 00–09 | todas | migrations/testes | operador autorizado | ambientes separados | B00 | parcial | ferramentas |

## Regras de negócio consolidadas

| ID e descrição | Módulo | Entidades | Fluxo | Permissões | Restrição / aceite | Teste | Cobertura | Pendência |
|---|---|---|---|---|---|---|---|---|
| RN01 — Cliente único e vínculos simultâneos | 01/04 | Cliente, Matricula, Associado | cadastro | cliente.gerenciar | identidade única | A01 | parcial | identificador |
| RN02 — Associação em grupo fixo | 04 | GrupoAssociacao, Associado | associação | associacao.gerenciar | vínculo fixo | A04 | parcial | alternativa individual |
| RN03 — Cancelar ocorrência libera quadra | 03/04 | Agendamento, RegraRecorrencia | cancelamento | agenda.cancelar | intervalo livre | A03 | parcial | restauração |
| RN04 — Cancelamento preserva mensalidade e dívida | 04/02 | Associado, Mensalidade | cancelamento | associacao.gerenciar | histórico | A04 | parcial | vigência |
| RN05 — Uma cobrança por vínculo e competência | 04/02 | Mensalidade, Cobranca | mensalidade | job | unique parcial | A04 | parcial | mês curto |
| RN06 — Day Use sem associação | 06 | DayUse | day use | dayuse.registrar | origem única | F06 | parcial | quadra |
| RN07 — Aulas ocupam quadra sem frequência | 04/03 | Turma, Agendamento, Matricula | ensino | turma.gerenciar | sem sobreposição | A03, A04 | parcial | ocorrência |
| RN08 — Remuneração opcional e comissão pendente | 04/02 | PoliticaRemuneracao, ResultadoRemuneracao | remuneração | remuneracao.aprovar | sem cálculo não aprovado | A04 | parcial | fórmula |
| RN09 — Fiado exige cliente e limite | 06/02 | Participante, Cliente, Cobranca | fechamento | fiado.autorizar | identidade/limite | F06 | parcial | limite |
| RN10 — Pagamento misto sem excesso não tratado | 02/06 | Pagamento, Alocacao, Credito | pagamento | pagamento.receber | soma <= saldo | F02 | parcial | troco/crédito |
| RN11 — Reabertura auditada e estoque reversível | 06/05 | Comanda, CicloFechamento, MovimentoEstoque | reabertura | comanda.reabrir | uma reversão por ciclo | F06 | parcial | mesa ocupada |
| RN12 — Baixa de estoque no fechamento | 05/06 | MovimentoEstoque, Comanda | fechamento | comanda.fechar | unicidade por ciclo | F05, F06 | parcial | negativo |
| RN13 — Caixa registra recebimento, não dívida | 02 | MovimentoCaixa, Cobranca | caixa | caixa.movimentar | uma entrada efetiva | F02 | parcial | formas |
| RN14 — Quitação múltipla atômica | 02 | Pagamento, Alocacao, Cobranca | pagamento | pagamento.receber | locks e soma | F02 | parcial | ordem |
| RN15 — Reserva paga: devolução/crédito/retenção | 03/02 | Agendamento, Estorno, Credito | cancelamento | reserva.cancelar_paga | origem rastreada | A03, F02 | parcial | política |
| RN16 — Políticas por arena | 01/02/03 | Empresa | configuração | empresa.configurar | tenant | A01 | parcial | valores de política |
| RN17 — Cobranças automáticas sem duplicar | 08 | Mensagem, Cobranca | job | job | revalidar saldo/consentimento | W08 | parcial | timeout remoto |
| RN18 — Fechamento de caixa preserva histórico | 02 | SessaoCaixa, MovimentoCaixa | caixa | caixa.fechar | imutabilidade | F02 | parcial | ajuste posterior |
| RN19 — Mesa opcional e estado derivado | 05/06 | Mesa, Comanda | mesa | comanda.abrir | uma ocupação válida | F06 | parcial | mesa comprometida |
| RN20 — Ficha é visão, consumo direto finalizado | 06 | OperacaoConsumoDireto, Cobranca | consumo direto | consumo.registrar | sem saldo paralelo | F06 | parcial | origem tipada |
| RN21 — Rateio exato e preço histórico | 06 | Rateio, ItemComanda | rateio | comanda.fechar | soma centavos | F06 | parcial | critério do resto |
| RN22 — Sem fornecedor; despesa separada de estoque | 02/05 | ContaPagar, MovimentoEstoque | compra | financeiro.criar; estoque.entrada | sem duplicação | F05, F02 | parcial | favorecido |
| RN23 — Evolution isolada e consentimento | 08 | Mensagem, ConexaoWhatsApp | mensagem | whatsapp.configurar | outbox e tenant | W08 | parcial | modo oficial |
| RN24 — Sem frequência individual | 04 | Turma, Agendamento | ensino | turma.gerenciar | sem tabela de presença | A04 | parcial | comissão por aula |

## Casos de uso

| ID e descrição | Módulo | Entidades | Fluxo | Permissões | Restrição / aceite | Teste | Cobertura | Pendência |
|---|---|---|---|---|---|---|---|---|
| UC01 — Atendente reserva quadra | 03 | Agendamento, Cobranca | reserva | agenda.criar | exclusão concorrente | A03 | parcial | preço |
| UC02 — Cancela ocorrência de associação | 04/03 | Agendamento, Associado | cancelamento | agenda.cancelar | restantes intactas | A03, A04 | parcial | restauração |
| UC03 — Fecha comanda coletiva | 06 | Comanda, Rateio, MovimentoEstoque | fechamento | comanda.fechar; fiado.autorizar | total e baixa únicos | F06 | parcial | rateio |
| UC04 — Quita dívidas selecionadas | 02 | Pagamento, Alocacao, Cobranca | pagamento | pagamento.receber | um recebimento | F02 | parcial | ordem |
| UC05 — Matrícula múltipla | 04 | Matricula, Cliente, Mensalidade | matrícula | matricula.gerenciar | cliente único | A04 | parcial | competência |
| UC06 — Professor sem remuneração | 04 | Professor, PoliticaRemuneracao | remuneração | professor.gerenciar | sem despesa | A04 | parcial | nenhuma |
| UC07 — Job de mensalidade e cobrança | 04/08 | Mensalidade, Mensagem | automação | job | idempotência e saldo | A04, W08 | parcial | timeout |
| UC08 — Cancela reserva paga | 03/02 | Agendamento, Estorno, Credito | cancelamento | reserva.cancelar_paga | reconciliação | A03, F02 | parcial | política |
| UC09 — Reabre comanda | 06/05 | Comanda, MovimentoEstoque | reabertura | comanda.reabrir | reversão única | F06 | parcial | mesa |
| UC10 — Superadmin cadastra arena | 01 | Empresa, PlataformaUsuario | plataforma | plataforma.gerenciar | isolamento | A01 | parcial | limites |
| UC11 — Garçom opera mesa e rateio | 06 | Mesa, Comanda, Rateio | comanda | comanda.abrir; fechar | todo centavo | F06 | parcial | resto |
| UC12 — Consumo direto na ficha | 06/05 | OperacaoConsumoDireto, ItemConsumoDireto | consumo direto | consumo.registrar | cobrança e estoque únicos | F06 | parcial | origem |
| UC13 — Compra como despesa e entrada separada | 02/05 | ContaPagar, MovimentoEstoque | compra | financeiro.criar; estoque.entrada | sem duplicação | F05 | parcial | favorecido |
| UC14 — Conecta Evolution por arena | 08 | ConexaoWhatsApp, Mensagem | integração | whatsapp.configurar | tenant e opt-in | W08 | parcial | versão |
| UC15 — Garçom usa PWA | 09 | Comanda, Mesa, Usuario | mobile | comanda.abrir | perfil restrito | P09 | parcial | navegadores |

## Lacunas de representação

Modelagem de benefícios de associação individual é alternativa pendente por possível conflito com RN02/RF05. Operação de Day Use coletivo, assinatura SaaS, remuneração por competência, consumo direto, constraints de origem tipada e acesso administrativo foram complementados; seus campos, relações e políticas ainda não são suficientemente fechados para migrations. O modelo físico completo, auditoria de todas as rotas/serviços e testes executáveis permanecem pendentes. Divergência SPEC §7/RF25 e modo Evolution: ver decisões.
