> Complemento da SPEC v0.3; em conflito prevalece spec.md. Propostas técnicas não equivalem a implementação.

# Perfis de acesso

Proposta inicial de matriz, a validar com a arena. Permissões individuais podem complementar perfis.

Superadmin: gestão de empresas, planos da plataforma e status de assinatura; acesso a dados operacionais somente quando autorizado e auditado.

Administrador da arena: configurações, usuários, quadras, grupos, turmas, produtos, financeiro e relatórios da própria empresa.

Atendente: agenda, clientes, comandas, Day Use e recebimentos em caixa autorizado. Descontos, reabertura, cancelamentos pagos e fiado dependem de permissões específicas.

Financeiro: contas a pagar/receber, conciliação, caixa, estornos, remuneração e relatórios conforme autorização.

Estoque: cadastro e movimentação de produtos, inventário conforme autorização.

Professor: cadastro sem credencial de acesso. Cliente: sem portal na primeira versão.

Permissões críticas separadas: caixa.abrir, caixa.fechar, comanda.desconto, comanda.reabrir, fiado.autorizar, pagamento.estornar, reserva.cancelar_paga, estoque.ajustar, financeiro.visualizar, usuario.gerenciar. Aplicar no backend, não apenas na interface.


Garçom: mesas, comandas, busca de clientes e produtos, rateio e recebimentos autorizados; consulta limitada de saldo individual. Sem relatórios gerais, alteração de mensalidade, ajuste manual de estoque ou administração. Fiado, descontos e reabertura dependem de autorização. Perfil personalizável pela arena.
