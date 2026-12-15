# Requisitos não funcionais

RNF01 — Isolamento multiempresa: validar empresa e autorização no servidor em toda consulta e mutação; testar acesso cruzado.

RNF02 — Segurança: senhas com hash seguro, segredos fora do Git, tokens protegidos, validação de entradas, rate limiting e HTTPS em produção.

RNF03 — Integridade monetária: Decimal ou centavos inteiros; operações atômicas, arredondamento explícito e prevenção de duplicidade.

RNF04 — Concorrência: impedir sobreposição de reservas e pagamentos acima do saldo; proteger estoque e fechamento simultâneo.

RNF05 — Auditoria: identificar ator, empresa, data, operação e motivo em alterações sensíveis; preservar histórico.

RNF06 — Privacidade: minimizar dados pessoais, restringir acesso e definir retenção e atendimento a direitos LGPD.

RNF07 — Usabilidade: interface responsiva, acessível e adequada ao atendimento rápido.

RNF08 — Confiabilidade: backups automatizados, restauração testada, logs sem segredos e monitoramento de falhas.

RNF09 — Automação: jobs persistentes, idempotentes, com tentativas controladas, fuso por arena e registro de entrega.

RNF10 — Manutenção: migrations versionadas, testes unitários e de integração, ambientes separados e documentação atualizada.
