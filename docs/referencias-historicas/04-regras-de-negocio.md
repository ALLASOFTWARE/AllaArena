# Regras de negócio

RN01 — Todo aluno e associado é cliente; vínculos podem coexistir. Não duplicar cadastro.

RN02 — Associação é grupo fixo; exemplo: Clara, Walace, Edgard e Vanessa, seg/qua/sex 18h–20h, R$ 60 por pessoa/mês. Valores e horários são exemplos configuráveis.

RN03 — A ocorrência do grupo ocupa a quadra inteira. Cancelar uma ocorrência libera apenas aquela data; restaurar ou reagendar exige disponibilidade. Não controlar presença individual.

RN04 — Cancelar encontro não reduz mensalidade automaticamente. Cancelar vínculo encerra cobranças futuras conforme vigência, preservando dívidas anteriores.

RN05 — Vencimentos individuais; gerar uma cobrança por vínculo e competência. Adesão parcial e inadimplência seguem política configurada.

RN06 — Day Use pode ser diário ou por horário, com cobrança direta ou via comanda; não implica associação.

RN07 — Aulas bloqueiam agenda; aluno pode ter várias matrículas; não há frequência individual. Professor não tem acesso próprio.

RN08 — Remuneração de professor é opcional. Comissão por aluno/aula e salário fixo ou despesa manual conforme configuração; base exata de comissão deve ser validada antes de automatizar.

RN09 — Comanda pode ser anônima; fiado exige cliente identificado e respeita limite opcional. Comanda fechada pode permanecer devedora.

RN10 — Pagamentos coletivos identificam valores e responsáveis pelo saldo; pagamentos mistos e parciais não podem exceder o saldo sem tratamento explícito de crédito/troco.

RN11 — Reabertura exige permissão e auditoria; preservar pagamentos e reverter/reaplicar estoque sem duplicidade. Transferências e descontos preservam histórico.

RN12 — Estoque baixa somente no fechamento, com política de saldo insuficiente configurável e validação atômica.

RN13 — Caixa registra recebimentos efetivos; dívida não é entrada de dinheiro. Uma cobrança vinculada à comanda não pode gerar receita duplicada.

RN14 — Quitação múltipla distribui valores entre dívidas selecionadas; saldo e status são atualizados atomicamente.

RN15 — Cancelamento de reserva paga registra devolução, crédito ou retenção; crédito não é novo recebimento.

RN16 — Cada arena configura exigência de sinal, políticas de cancelamento, estoque, atraso, limite de fiado e WhatsApp.

RN17 — Cobranças automáticas verificam saldo antes do envio, respeitam preferências e evitam duplicidade.

RN18 — Fechamento de caixa não apaga movimentações; ajustes posteriores exigem registro e autorização.


RN19 — Mesa opcional (prevalece a regra do Alla Arena sobre a obrigatoriedade presencial do spec do Alan). Estado derivado das comandas ativas; reabertura não pode ocupar mesa já comprometida sem tratamento explícito.

RN20 — Ficha individual é visão das cobranças e pagamentos, não um segundo saldo independente. Fiado exige cadastro e autorização. Lançamento direto é uma venda finalizada atomicamente, com baixa de estoque e cobrança única; proposta técnica para conciliar com a regra de baixa no fechamento.

RN21 — Rateio deve fechar exatamente em centavos; arredondamento determinístico. Preservar preços históricos. Fiado não é meio de recebimento em caixa.

RN22 — Sem entidade de fornecedor. Despesa pode ter descrição livre do favorecido; entrada de estoque não gera automaticamente uma segunda despesa. Compras a prazo podem ser contas a pagar.

RN23 — Evolution API isolada do financeiro; falha de mensagem não desfaz pagamento. Respeitar consentimento, preferências, horários e regras do canal. Credenciais somente no servidor.

RN24 — Sem frequência individual em aulas ou associações. Para comissão por aula, confirmar realização/cancelamento da ocorrência, não presença de alunos.
