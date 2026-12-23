# Fluxos operacionais e integridade financeira

Propostas de desenho; permissões são exemplos de ações individuais a mapear na matriz antes da implementação. Estados abaixo são propostas, salvo regras expressas na SPEC. Cada comando valida empresa, ator, autorização, versão e chave idempotente; falha reverte toda a transação. Políticas ainda pendentes não são regras aprovadas.

## Cadastro, agenda e ensino

| Fluxo | Transição, autorização e efeito |
|---|---|
| Cliente | `cliente.criar/editar`: pesquisar identificadores, alertar possível duplicidade e cadastrar; inativar preserva histórico. Critério de identidade e resolução de colisão aguardam aprovação. Aluno e associado usam o mesmo cliente. |
| Reserva e preço | `agenda.criar`: selecionar quadra/modalidade, intervalo e cliente; resolver preço por faixa vigente e verificar política de sinal; garantir exclusão concorrente; gravar preço histórico e cobrança única. `RESERVADA → CONCLUIDA/CANCELADA`; valor antecipado é pagamento alocado, não nova receita ao anexar à comanda. |
| Recorrência | `agenda.criar/editar`: regra gera ocorrências por data com chave única; conflito não sobrescreve reserva. Horizonte e tratamento parcial precisam ser aprovados. Alterações futuras preservam passado e exceções. |
| Cancelamento/reagendamento | `agenda.cancelar` e permissão adicional para reserva paga; motivo opcional, confirmar a operação e liberar intervalo; devolução, crédito ou retenção segue política e autorização. Reagendar valida nova disponibilidade atomicamente e mantém histórico/origem financeira. |
| Associação | `associacao.gerenciar`: vincular cliente, plano e grupo fixo, valor/vencimento próprios e horários recorrentes. Cancelar uma ocorrência libera somente aquela quadra/data e não altera mensalidades ou futuras ocorrências. Cancelar vínculo respeita vigência e preserva débitos. |
| Turmas e professor | `turma.gerenciar/matricula.gerenciar`: cadastrar professor sem login, modalidade e turma; reservar horários; matricular cliente em várias turmas. Remuneração sem pagamento automático quando desabilitada; salário/despesa manual conforme configuração; comissão somente depois de base aprovada. |
| Mensalidades | Job identifica vínculo e competência vigente, registra mensalidade e cobrança única sob UNIQUE e transação; `PENDENTE → PARCIAL → PAGA`, vencida é condição derivada. Reexecução não duplica; proporcional e dias inexistentes dependem de política. Cancelamento não elimina débitos. |
| Day Use | `dayuse.registrar`: período diário ou horário e preço; cobrar diretamente ou acrescentar item na comanda, com uma origem financeira única. Sem controle de frequência individual. |

```mermaid
sequenceDiagram
 participant O as Operador
 participant A as Agenda
 participant B as PostgreSQL
 participant F as Financeiro
 O->>A: Reservar intervalo e chave
 A->>B: Transação: validar quadra e exclusão de intervalo
 B-->>A: conflito ou reserva única
 A->>F: Criar cobrança e alocar sinal, se aplicável
 F->>B: Registrar pagamento e movimento efetivo
 B-->>O: Commit ou conflito sem efeitos parciais
```

## Comandas, estoque e caixa

| Fluxo | Transição, autorização e efeito |
|---|---|
| Abertura e itens | `comanda.abrir/editar`: com ou sem mesa, reserva ou cliente; vários participantes e comandas por cliente. Estados propostos ABERTA → EM_FECHAMENTO → FECHADA; falha retorna ABERTA. Alterações, remoções e transferências registram evento; sem baixar estoque na inclusão. Desconto exige permissão e registro. |
| Rateio e fechamento | `comanda.fechar`, `pagamento.receber` e, para saldo, `fiado.autorizar`: distribuir por pessoa/item/valor, verificar soma exata e identificação do devedor, limite e permissões. Em transação bloquear comanda/produtos/cobranças, registrar alocações, saldos e uma baixa por item/ciclo; pagamentos anteriores permanecem alocados; liberar mesa. Anônimo não pode ficar devendo. |
| Consumo direto | `consumo.registrar`: venda finalizada em operação atômica, um item, cobrança e baixa única, visível na ficha sem comanda operacional. Ficha é projeção de consumo/cobranças e pagamentos, separando mensalidades. |
| Reabertura | `comanda.reabrir`, confirmação e auditoria (motivo opcional): bloquear comanda e mesa, validar disponibilidade; `FECHADA → ABERTA`, preservar pagamentos, reverter estoque uma vez por ciclo. Não sobrescrever alocações; alterações de valor exigem conciliação explícita, estorno/crédito quando cabível e decisão para saldo excedente. Refechamento aplica estoque uma vez no novo ciclo. Mesa já ocupada exige tratamento explícito aprovado. |
| Estoque | `estoque.entrada/ajustar`: movimento com ator e motivo opcional; venda direta e fechamento são saídas; política de negativo validada sob lock. Compra financeira e entrada física são operações independentes, sem gerar despesa duplicada. Garçom não ajusta estoque. |
| Caixa | `caixa.abrir/fechar/movimentar`: sessão por caixa/operador, registrar valores reais por modalidade e comparar contagem com movimentos; `ABERTO → FECHADO`; ajustes posteriores autorizados e auditados. Dívida não entra no caixa. Política de sessões simultâneas depende de decisão. |
| Despesa e conta a pagar | `financeiro.criar/pagar`: criar despesa ou conta com favorecido livre; na baixa registrar pagamento parcial e saída real em caixa, sem duplicar origem; recorrência usa chave competência. |
| Múltiplas dívidas | `pagamento.receber`: selecionar débitos, bloquear em ordem estável, validar saldo; um pagamento e uma entrada efetiva por modalidade, alocações para contas selecionadas, atualização atômica. Excesso exige troco ou crédito explícito. |
| Estorno/devolução/crédito | `pagamento.estornar`: referenciar pagamento/alocação original, limitar montante reversível, registrar contrapartida e motivo quando informado; saída de caixa somente quando há devolução. Crédito não é novo recebimento, seu uso reduz crédito e aloca na cobrança, sem nova entrada. |
| WhatsApp | `whatsapp.configurar` para ajustes; job identifica evento/vencimento, respeita preferências, fuso e saldo, grava mensagem única e processa após commit. PENDENTE → EM_ENVIO → ENVIADA/INCERTA/FALHA; entrega quando o canal informar. Falha nunca reverte pagamento; reenvio incerto depende de reconciliação. |

```mermaid
flowchart TD
 A[Comanda aberta] --> B[Ratear todo valor líquido]
 B --> C{Saldo sem destino ou fiado sem cliente?}
 C -- Sim --> B
 C -- Não --> D[Transação: bloquear e validar versão]
 D --> E[Alocar pagamentos e débitos]
 E --> F[Baixar estoque uma vez no ciclo]
 F --> G[Fechar e liberar mesa]
 G --> H{Reabertura autorizada?}
 H -- Sim --> I[Preservar pagamentos; reverter estoque uma vez]
 I --> A
```

## Exemplos numéricos de conciliação

Valores em reais; exemplos ilustram efeitos, sem definir políticas pendentes. Cobrança representa valor devido bruto da origem; saldo = cobrança − alocações válidas − ajustes válidos. Vendido, recebido e aberto são medidas distintas.

1. Integral: comanda 100, pagamento 100; cobrança 100, alocação 100, caixa +100, saldo 0, estoque baixa uma vez.
2. Parcial e fiado: comanda 100, pagamento 40, cliente identificado assume 60; cobrança 100, alocação 40, caixa +40, saldo 60. Fechamento não gera outra cobrança de 60.
3. Coletiva 100/3: rateio determinístico proposto 33,34 + 33,33 + 33,33 = 100; A paga 33,34, B e C assumem 33,33 cada; caixa +33,34, aberto 66,66. A ordem para centavo residual depende de aprovação.
4. Múltiplas dívidas: contas 30 e 70, pagamento único 80; alocar 30 e 50, caixa +80, saldos 0 e 20. Não são duas entradas de 80.
5. Reabertura: venda 100 com pagamento 40 e saldo 60; reabrir reverte a baixa de estoque e preserva 40. Novo fechamento sem alteração: valor 100, saldo 60, nenhuma nova entrada, nova baixa única. Se total mudar, conciliar antes de fechar; destino de eventual excesso depende da política.
6. Reserva paga 100: entrada original 100. Cancelamento com devolução integral gera saída 100 e saldo de caixa líquido 0; alternativa de crédito gera crédito 100, sem segunda entrada; retenção mantém caixa 100, tratamento da cobrança conforme política aprovada. Não aplicar simultaneamente destinos integrais.
7. Mensalidade 120, vencida, com pagamento 50: recebido 50, aberto 70; job repetido não cria outra competência e mensagem usa saldo 70. Juros/multa dependem de política aprovada.

## Complemento 00.2 — propostas sob revisão

Plano SaaS é contratado pela empresa por versão e vigência, com eventos auditados de troca, suspensão e reativação; acesso de plataforma usa identidade e permissão próprias. Limites e efeitos de inadimplência aguardam aprovação. Associação continua vinculada a grupo conforme SPEC; associação individual, benefícios em horas e descontos são alternativas que exigem alteração ou interpretação aprovada da regra. Alterar preço de plano nunca altera cobranças anteriores.

Na remuneração, configurar política sem login para professor; registrar base e resultado por competência, revisar e aprovar; somente então originar conta a pagar única. Sem política, nenhum pagamento automático; base de comissão e tratamento de cancelamentos continuam pendentes. Day Use pode ter regra por dia ou intervalo e ocorrência coletiva em quadra; cada venda aponta uma origem, comanda ou cobrança direta, sem lista de presença. Uso exclusivo da quadra, capacidade e conflitos dependem de decisão.

Fechamento da comanda reconcilia todas as alocações existentes com as parcelas rateadas antes de criar qualquer saldo restante. Um pagamento antecipado gera apenas seu movimento de caixa original; vincular a reserva à comanda referencia cobrança original. Transferência entre comandas abertas registra evento e não move estoque; consumo direto conclui operação própria atomicamente e dá baixa única. Status operacional e financeiro são independentes: comanda fechada pode ser devedora; caixa registra apenas pagamento efetivo.
