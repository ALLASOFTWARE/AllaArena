# Decisões e pendências — Alla Arena v0.3

## 1. Decisões confirmadas

- Nome oficial: Alla Arena.
- Sistema SaaS multiempresa.
- Reaproveitamento seletivo do código do Alla Gestão.
- Evolution API para integração com WhatsApp.
- Ausência de módulo de fornecedores.
- Compras registradas como despesas ou contas a pagar.
- Baixa de estoque no fechamento da comanda.
- Grupos fixos de associados, sem controle individual de frequência.
- Alunos sem controle de frequência.
- Professores sem acesso próprio ao sistema.
- Remuneração de professores opcional e configurável.
- Vinculação opcional de mesas às comandas.
- Aplicação responsiva e PWA instalável.

## 2. Autorização de reaproveitamento

Data: 15/12/2026.

O reaproveitamento comercial do código do Alla Gestão está autorizado por Laura Gonçalves e Alan, desenvolvedores do sistema original e responsáveis pelo Alla Arena.

Base técnica de referência:

- Repositório: ALLASOFTWARE/AllaSoftware.
- Branch: main.
- Commit de referência: a4864ae.
- Diretório local: ../AllaGestaoReferencia.
- Estado da referência: cópia limpa do GitHub.

O Alla Gestão original deverá permanecer intacto.

A base de referência deverá ser utilizada exclusivamente para consulta e análise durante o módulo 00.

O reaproveitamento de componentes será seletivo e condicionado à aprovação da arquitetura e da modelagem.

O Alla Arena possuirá repositório, banco de dados, credenciais, configurações e ambiente de publicação independentes.

## 3. Decisões pendentes

- Regra exata de comissão dos professores: matrícula ativa, valor recebido ou aula realizada.
- Arredondamento de mensalidades proporcionais.
- Vencimentos em meses com menos dias.
- Política de créditos dos clientes.
- Política de retenção de dados.
- Versão e modo de conexão da Evolution API.
- Infraestrutura de produção.
- Critérios de cálculo de lucro.
- Política de cache e funcionamento offline da PWA.
- Schema Prisma definitivo.
- Estratégia de migrations.

Essas pendências não devem impedir o planejamento técnico, mas precisam ser validadas antes da implementação dos respectivos fluxos.

A IA deverá apresentar recomendações justificadas, sem transformar decisões pendentes em regras aprovadas.

## 4. Critérios de conclusão

- Requisitos implementados e testados.
- Critérios de aceitação atendidos.
- Isolamento entre empresas validado.
- Integridade financeira garantida.
- Ausência de duplicação de receitas, débitos e movimentações de estoque.
- Testes de regressão aprovados.
- Restauração de backup validada antes da publicação.
- Documentação e registro de progresso atualizados.

## 5. Controle de alterações

Toda decisão que modificar requisitos, regras de negócio ou comportamentos existentes deverá ser registrada neste documento e aprovada pelos responsáveis pelo projeto.

A SPEC permanece como fonte oficial dos requisitos.

O plano de implementação permanece como referência obrigatória para a ordem de desenvolvimento.

Nenhuma implementação deverá ser iniciada antes da aprovação da arquitetura e da modelagem do banco de dados.