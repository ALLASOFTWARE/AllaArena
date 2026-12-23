# 06.4 — Fluxo simples de comandas

- Motivo opcional na sangria, suprimento, fechamento divergente, cancelamento de cobrança, desconto, estorno e reabertura de venda. Outras operações que já aceitam ausência permanecem assim.
- O registro automático de motivo não informado não representa uma justificativa do operador. Auditoria, autorização e validações financeiras continuam.
- Abertura permite selecionar cliente cadastrado, informar nome avulso ou seguir sem identificação. A identificação é persistida, não apenas mantida em estado de tela.
- Fechamento sugere o primeiro participante, permite alteração/rateio e exige escolha real da forma de pagamento. Fiado exige cliente ativo, autorização, limite e confirmação explícita.
- Reabertura preserva vínculo. Se o cliente estiver inativo, mostra o nome histórico sem pré-vincular dívida. Comandas anteriores não têm vínculo inferido pelo título.
- Telas existentes recebem os ajustes preservando versão mobile, filtros e confirmações. Venda direta continua com abertura rápida e escolha do cliente no fechamento.
- Validação: executar validar-teste.sh no PostgreSQL isolado e conferir interface em celular e desktop antes de aplicar no banco de desenvolvimento.
