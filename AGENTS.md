# AGENTS.md — Alla Arena

1. Leia docs/spec.md, docs/plano-implementacao.md e docs/progresso.md antes de editar código. SPEC prevalece; referências históricas não são normativas.
2. Identifique módulo atual, dependências, requisitos e critérios de aceite. Não avance com falhas críticas.
3. Inspecione código existente antes de reutilizar. Não altere o Alla Gestão original, não copie dados reais ou segredos. Não reutilize comercialmente sem autorização.
4. Preserve funcionalidades existentes; não duplique serviços, cobranças ou estoque. Valide tenant e permissões no backend e nas relações. Use Decimal, transações, idempotência e auditoria.
5. Não invente regras de negócio. Registre ambiguidades em docs/decisoes-tecnicas.md e solicite aprovação.
6. Execute testes unitários, integração e regressão; interface pronta não significa módulo concluído. Nunca declare teste aprovado sem execução.
7. Atualize progresso.md ao fim de cada sessão com arquivos, comandos, resultados, pendências e próximo passo. Atualize documentação técnica e registre limitações.
8. Evolution API isolada, credenciais no servidor, mensagens sem duplicidade; não criar fornecedor nem frequência individual.
9. Não executar migrações destrutivas, deploy ou alterações em produção sem autorização explícita.
