# Módulo 02 — Validação do limite de fiado

## Alterações propostas

- `src/services/fiadoService.js`: validação transacional da capacidade do cliente.
- `src/services/cobrancaService.js`: valida antes de criar cobrança manual, após verificar idempotência.
- `src/services/financeiroAccessService.js`: torna explícito o isolamento ReadCommitted e mantém o bloqueio da arena.
- `src/controllers/cobrancaController.js`: responde HTTP 409 ao exceder o limite.
- `tests/fiado.test.js`: testes unitários da consulta e dos casos de erro.
- `tests/module02-fiado.integration.js`: roteiro automatizado de integração com dados sintéticos e rollback.

## Regra

Limite nulo é ilimitado; zero impede novo fiado. O saldo considera somente cobranças ativas não mensais e desconta os recebimentos alocados. O saldo existente mais o novo fiado pode atingir, mas não superar, o limite. Reduzir o limite não modifica dívidas anteriores nem impede recebimentos. O código não cria migrations.

## Validação desta entrega

- `node --check` nos seis arquivos JavaScript: aprovado.
- `node --test tests/fiado.test.js` em ambiente isolado: 2 testes aprovados (consultas simuladas).
- Pendente: executar integração no PostgreSQL de testes, regressões dos módulos e validação visual na ficha do cliente. O teste de integração não foi executado aqui e não simula concorrência entre conexões independentes.
- A validação de fiado das futuras comandas deverá reutilizar o serviço no momento da criação do débito dentro de uma transação protegida.

Registrar os resultados no progresso.md do projeto após a validação local. Não considerar o módulo homologado antes disso.