# Alla Arena — APIs de relatórios

## Módulo 07 — Dashboard e relatórios

Backend implementado. Interface em `/relatorios`, com homologação visual pendente.

A rota existente GET /dashboard/summary permanece preservada.

## Endpoints

| Método | Rota | Finalidade |
|---|---|---|
| GET | /dashboard/reports/financial | Financeiro |
| GET | /dashboard/reports/sales | Vendas e produtos |
| GET | /dashboard/reports/courts | Quadras e agendamentos |
| GET | /dashboard/reports/people | Pessoas e inadimplência |

As respostas JSON utilizam o envelope:

    { "report": { ... } }

## Filtros

- from: data inicial YYYY-MM-DD.
- to: data final YYYY-MM-DD, inclusiva.
- Período padrão: início do mês até hoje.
- Período máximo: 366 dias.
- courtId: filtro opcional exclusivo do relatório de quadras.
- Fuso horário: America/Sao_Paulo.
- Valores monetários são decimais representados como texto.
- A arena é determinada pela sessão autenticada.

## Relatório financeiro

Implementação: src/services/relatorioFinanceiroService.js.

- Vendas líquidas de comandas válidas.
- Recebimentos brutos, estornos e recebimentos líquidos.
- Recebimentos por modalidade, categoria e origem.
- Despesas pagas, estornadas e líquidas.
- Contas a pagar e a receber.
- Resultado financeiro e evolução no período.
- Saldos pendentes e vencidos na data atual.

O resultado financeiro não representa lucro econômico,
margem comercial ou saldo físico de caixa.

Vendido, recebido e pendente são indicadores distintos.

## Relatório de vendas

Implementação: src/services/relatorioVendasService.js.

- Faturamento de vendas.
- Quantidade de vendas.
- Descontos.
- Ticket médio.
- Vendas por produto.
- Produtos mais vendidos.
- Day Use e quantidade de participantes.
- Consumo por pessoa, quando autorizado.
- Vendas agrupadas por período.

Os descontos são distribuídos proporcionalmente entre os
itens, preservando o total exato em centavos.

Comandas corrigidas não são contabilizadas em duplicidade.

Participantes do Day Use não representam pessoas únicas.

## Relatório de quadras

Implementação: src/services/relatorioQuadrasService.js.

- Reservas avulsas.
- Horários de associações.
- Horários de aulas.
- Minutos agendados por quadra.
- Distribuição por dia, horário e dia da semana.
- Reservas canceladas.
- Valores de aluguel, cobranças e recebimentos.
- Liberações de ocorrências recorrentes.

Intervalos sobrepostos não duplicam o total de minutos.

Limitações:

- Não existe percentual de ocupação confiável sem
  horários de funcionamento configurados.
- Recorrências antigas não podem ser reconstruídas
  integralmente a partir da configuração atual.
- Agendamento não representa presença efetiva.
- Day Use não bloqueia automaticamente quadras.

A interface deve preservar os avisos de cobertura
retornados pelo backend e não inventar percentuais.

## Relatório de pessoas

Implementação: src/services/relatorioPessoasService.js.

Seções da resposta:

- clients: total, ativos, inativos, novos e evolução diária.
- associations: vínculos, pessoas únicas, grupos e planos.
- lessons: matrículas, alunos únicos, turmas e planos.
- combined: pessoas únicas entre associados e alunos.
- debts: valores em aberto, vencidos e ranking autorizado.
- monthlyCharges: mensalidades pela competência.
- monthlyReceipts: recebimentos pela data das movimentações.

Os vínculos vigentes são avaliados na data atual.

Uma pessoa pode participar de várias turmas e também
ser associada sem ser duplicada na contagem combinada.

Saldo atual não equivale ao saldo histórico no fim
do período selecionado.

## Permissões

Apenas OWNER, ADMIN e FINANCE podem consultar relatórios,
respeitando as permissões efetivas de cada usuário.

- sales.read: informações de vendas.
- payments.read: recebimentos.
- payables.read: despesas.
- charges.read: cobranças e inadimplência.
- clients.read: cadastro e informações identificadas.
- associations.read: indicadores de associações.
- lessons.read: indicadores de aulas.
- reservations.read e courts.read: relatório de quadras.

Seções não autorizadas não são retornadas.

O ranking nominal de inadimplentes exige também
clients.read.

Garçons não podem acessar relatórios gerais.

## Exportação na interface

A tela exporta cada relatório completo em PDF e em Excel (.xlsx), gerados no
navegador a partir da resposta JSON já carregada, com as mesmas permissões e
filtros. As rotas CSV abaixo permanecem disponíveis, mas a tela não as usa.

## Exportação CSV

| Método | Rota |
|---|---|
| GET | /dashboard/reports/financial/export |
| GET | /dashboard/reports/sales/export |
| GET | /dashboard/reports/courts/export |
| GET | /dashboard/reports/people/export |

Aceita os mesmos filtros do relatório original e section.

Exemplos:

    /dashboard/reports/financial/export?section=summary

    /dashboard/reports/people/export?section=debts.ranking

    /dashboard/reports/people/export?section=monthlyCharges.byCategory

    /dashboard/reports/people/export?section=clients.daily

    /dashboard/reports/financial/export?section=receipts.byCategory

A seção summary exporta indicadores escalares.

Para exportar tabelas, informar o caminho da lista
presente na resposta JSON, separado por pontos.

O CSV utiliza UTF-8 com BOM, separador ponto e vírgula
e proteção contra fórmulas maliciosas.

Os valores decimais preservam a precisão da API.
Os limites dos rankings existentes são preservados.

Não se trata de uma exportação ilimitada da base.

A resposta é um arquivo para download, não JSON.

## Orientações para o frontend

- Preservar a identidade visual existente do Alla Arena.
- Manter o padrão Premium Clean e Sport Performance.
- Criar área própria de relatórios.
- Utilizar filtros de período e atualização dos dados.
- Consumir somente as informações autorizadas da API.
- Não recalcular regras financeiras no navegador.
- Não preencher seções ausentes com números inventados.
- Usar o cliente HTTP autenticado existente.
- Consultar os serviços de origem para o contrato completo
  dos campos antes de desenvolver gráficos e tabelas.
- Priorizar responsividade e acessibilidade.

## Fora do escopo atual

- Remuneração automática de professores.
- Lucro econômico sem base de custos suficiente.
- Percentual de ocupação sem horários de funcionamento.
- Reconstrução histórica integral de recorrências.
