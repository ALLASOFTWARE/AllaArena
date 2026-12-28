import React from 'react';
import { Link } from 'react-router-dom';

import { clientPath } from '../../routes/paths.js';
import { formatQuantity } from '../../utils/estoque.js';
import { formatCurrency, formatDateOnly } from '../../utils/financeiro.js';
import { count, dateSeries, isZero, saleKindLabel } from '../../utils/relatorios.js';
import GraficoColunas from './GraficoColunas.jsx';
import { Barras, Bloco, Indicadores, Tabela, Vazio } from './Partes.jsx';
import { currencyTick } from './formatos.js';

const orders = total => count(total, 'venda', 'vendas');

export default function RelatorioVendas({ report, exportar }) {
  const { sales, products, dayUse, consumption } = report;

  if (!sales.closedCount) {
    return (
      <section className="bill-card">
        <div className="financial-empty">
          <strong>Nenhuma venda fechada neste período</strong>
          <p>Comandas abertas entram aqui quando são fechadas. Vendas estornadas não são contadas.</p>
        </div>
      </section>
    );
  }

  const daily = dateSeries(report.period, sales.byDay, 'day', { netAmount: '0.00', closedCount: 0 });
  const { anonymous } = consumption ?? {};

  return (
    <>
      <Bloco title="Resumo das vendas" note="Pela data em que a comanda ou venda foi fechada." exportar={exportar} exportSection="summary">
        <Indicadores items={[
          { label: 'Vendido', value: formatCurrency(sales.netAmount), detail: 'Já com os descontos. Inclui o que ainda não foi pago.' },
          { label: 'Vendas fechadas', value: sales.closedCount.toLocaleString('pt-BR') },
          { label: 'Ticket médio', value: formatCurrency(sales.averageTicket), detail: 'Valor médio por venda' },
          {
            label: 'Descontos', value: formatCurrency(sales.discountAmount),
            detail: isZero(sales.discountAmount) ? null : `Sobre ${formatCurrency(sales.grossAmount)}`,
          },
        ]} />
      </Bloco>

      <Bloco title="Vendido" note={daily.monthly ? 'Por mês' : 'Por dia'} exportar={exportar} exportSection="sales.byDay" exportName="vendas por dia">
        <GraficoColunas label="Vendido" rows={daily.rows} series={[{ key: 'netAmount', label: 'Vendido', color: 1 }]}
          format={formatCurrency} formatTick={currencyTick} rowLabel={daily.monthly ? 'Mês' : 'Dia'} />
      </Bloco>

      <Bloco title="Produtos mais vendidos" note="Em ordem de quantidade. O valor já desconta a parte de cada produto nos descontos da venda."
        exportar={exportar} exportSection={products.items.length ? 'products.items' : null}>
        <Tabela
          label="Produtos mais vendidos"
          rows={products.items}
          rowKey={row => `${row.productId}:${row.unit}:${row.name}`}
          empty="Nenhum produto vendido neste período."
          columns={[
            { label: 'Produto', render: row => row.name },
            { label: 'Quantidade', numeric: true, render: row => `${formatQuantity(row.quantity)} ${row.unit}` },
            { label: 'Vendas', numeric: true, render: row => row.orderCount.toLocaleString('pt-BR') },
            { label: 'Valor', numeric: true, render: row => formatCurrency(row.attributedNetAmount) },
          ]}
        />
        {products.truncated && <Vazio>Lista limitada aos {products.limit} mais vendidos, de {products.totalProductGroups}.</Vazio>}
      </Bloco>

      <div className="report-pair">
        <Bloco title="Comandas e vendas diretas" exportar={exportar} exportSection="sales.byKind">
          <Barras items={sales.byKind.map(row => ({
            key: row.kind,
            label: saleKindLabel[row.kind] ?? row.kind,
            note: `${orders(row.closedCount)}, média de ${formatCurrency(row.averageTicket)}`,
            value: formatCurrency(row.netAmount),
            size: Number(row.netAmount),
          }))} />
        </Bloco>

        <Bloco title="Day Use" exportar={exportar} exportSection={dayUse.orderCount ? 'dayUse.byUsageDate' : null}
          exportName="day use por data" note={dayUse.orderCount ? 'Por data de uso. Quem veio mais de uma vez conta em cada vez.' : null}>
          {dayUse.orderCount ? (
            <>
              <Indicadores items={[
                { label: 'Participantes', value: Number(dayUse.participants).toLocaleString('pt-BR') },
                { label: 'Valor', value: formatCurrency(dayUse.attributedNetAmount), detail: orders(dayUse.orderCount) },
              ]} />
              <Tabela
                label="Day Use por data de uso"
                rows={dayUse.byUsageDate}
                rowKey={row => row.date}
                limit={5}
                columns={[
                  { label: 'Data de uso', render: row => formatDateOnly(row.date) },
                  { label: 'Participantes', numeric: true, render: row => Number(row.participants).toLocaleString('pt-BR') },
                  { label: 'Valor', numeric: true, render: row => formatCurrency(row.attributedNetAmount) },
                ]}
              />
            </>
          ) : <Vazio>Nenhum Day Use vendido neste período.</Vazio>}
        </Bloco>
      </div>

      {consumption && (
        <Bloco title="Consumo por pessoa" note="Quem consumiu, conforme a divisão da conta. Pode não ser quem pagou."
          exportar={exportar} exportSection={consumption.clients.length ? 'consumption.clients' : null}>
          <Tabela
            label="Consumo por pessoa"
            rows={consumption.clients}
            rowKey={row => row.clientId}
            empty="Nenhum cliente identificado nas vendas deste período."
            columns={[
              { label: 'Cliente', render: row => <Link to={clientPath(row.clientId)}>{row.name}</Link> },
              { label: 'Vendas', numeric: true, render: row => row.orderCount.toLocaleString('pt-BR') },
              { label: 'Consumo', numeric: true, render: row => formatCurrency(row.netAmount) },
            ]}
          />
          {consumption.truncated && <Vazio>Lista limitada aos {consumption.limit} maiores, de {consumption.identifiedClientCount}.</Vazio>}
          {anonymous.shareCount > 0 && (
            <Vazio>Mais {formatCurrency(anonymous.netAmount)} sem cliente identificado, em {orders(anonymous.orderCount)}.</Vazio>
          )}
        </Bloco>
      )}
    </>
  );
}
