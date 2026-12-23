> Complemento da SPEC v0.3; em conflito prevalece spec.md. Propostas técnicas não equivalem a implementação.

# Casos de uso e critérios de aceitação

UC01 — Atendente reserva quadra: selecionar intervalo, cliente e preço; validar conflito; registrar sinal se houver. Aceite: duas solicitações simultâneas não ocupam a mesma quadra.

UC02 — Administrador cancela encontro de associação: escolher data, cancelar e liberar intervalo. Aceite: demais semanas e mensalidades permanecem intactas; novo aluguel pode ocupar o horário.

UC03 — Atendente fecha comanda coletiva: distribuir valores, registrar pagamentos e atribuir saldo a clientes identificados. Aceite: total de pagamentos e dívidas corresponde ao total líquido; estoque baixado uma vez.

UC04 — Financeiro quita dívidas: selecionar contas, informar valor e forma, distribuir pagamento. Aceite: saldo de cada conta correto e uma única entrada efetiva no caixa.

UC05 — Administrador matricula aluno: selecionar turma e plano, valor e vencimento. Aceite: matrícula múltipla permitida, sem duplicar cliente; cobrança recorrente única.

UC06 — Administrador configura professor proprietário sem remuneração. Aceite: nenhuma despesa automática gerada.

UC07 — Job gera mensalidades e envia cobrança: localizar competências e vencimentos, verificar saldo e preferências. Aceite: reexecução não duplica cobrança ou mensagem; mensalidade paga não recebe cobrança.

UC08 — Financeiro cancela reserva paga: escolher destino do valor e confirmar a operação; motivo opcional. Aceite: devolução, crédito ou retenção conciliáveis com pagamento original.

UC09 — Atendente reabre comanda autorizada. Aceite: pagamentos preservados, estoque revertido e reaplicado uma vez no novo fechamento.

UC10 — Superadmin cadastra arena. Aceite: usuário de outra arena não consegue ler ou alterar seus dados.


UC11 — Garçom abre mesa, adiciona participantes e produtos, divide por itens/valores e fecha. Aceite: mesa liberada, estoque baixado uma vez e todo centavo destinado.

UC12 — Operador lança consumo direto na ficha. Aceite: cobrança e estoque consistentes, sem duplicidade em reenvio.

UC13 — Proprietário registra compra como despesa e entrada de produtos separadamente. Aceite: sem fornecedor obrigatório e sem despesa duplicada.

UC14 — Arena conecta instância Evolution API. Aceite: status e histórico isolados por empresa; falhas e reenvios tratados sem duplicação; cliente desabilitado não recebe lembrete.

UC15 — Garçom usa PWA no celular. Aceite: instalar em navegador compatível, operar mesas e comandas, sem acesso a relatórios gerais ou ajuste manual de estoque.
