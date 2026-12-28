import React, { useState } from 'react';
import { Link } from 'react-router-dom';

import { arenaPaths } from '../../routes/paths.js';
import {
  chargeCategoryLabel, formatCurrency, formatDateOnly, paymentMethodLabel,
} from '../../utils/financeiro.js';
import {
  count, dateSeries, isZero, originLabel, paymentSourceLabel,
} from '../../utils/relatorios.js';
import { FiltroSituacao } from '../financeiro/ListaContas.jsx';
import GraficoColunas from './GraficoColunas.jsx';
import { Barras, Bloco, Indicadores, Vazio } from './Partes.jsx';
import { currencyTick } from './formatos.js';

const reversals = ({ grossAmount, reversedAmount }) => (isZero(reversedAmount)
  ? 'Sem estornos no período'
  : `${formatCurrency(grossAmount)} menos ${formatCurrency(reversedAmount)} em estornos`);

// Um bloco só, com a divisão escolhida nos botões.
function Divisao({ title, options, exportar }) {
  const [selected, setSelected] = useState(options[0].value);
  const option = options.find(item => item.value === selected);
  const items = option.rows
    .map(row => ({
      key: option.name(row),
      label: option.name(row),
      note: isZero(row.reversedAmount) ? null : `${formatCurrency(row.reversedAmount)} em estornos`,
      value: formatCurrency(row.netAmount),
      size: Number(row.netAmount),
    }))
    .sort((a, b) => b.size - a.size);

  return (
    <Bloco title={title} exportar={exportar} exportSection={items.length ? option.section : null}
      exportName={`${title.toLowerCase()} por ${option.label.toLowerCase()}`}>
      <FiltroSituacao label={`Dividir ${title.toLowerCase()} por`} options={options} value={selected} onChange={setSelected} />
      <Barras items={items} />
    </Bloco>
  );
}

function EmAberto({ title, data, open, today, to, linkLabel, children, ...block }) {
  return (
    <Bloco title={title} note={`Posição de hoje, ${formatDateOnly(today)}. Não muda com o período.`} {...block}>
      <Indicadores items={[
        { label: 'Em aberto', value: formatCurrency(data.outstandingAmount), detail: count(data.openCount, open[0], open[1]) },
        {
          label: 'Já venceu',
          value: formatCurrency(data.overdueAmount),
          detail: count(data.overdueCount, open[0], open[1]),
          tone: data.overdueCount > 0 ? 'danger' : undefined,
        },
      ]} />
      {children}
      <Link className="report-link" to={to}>{linkLabel}</Link>
    </Bloco>
  );
}

export default function RelatorioFinanceiro({ report, exportar }) {
  const { sales, receipts, expenses, receivables, payables } = report;

  const series = [
    receipts && { key: 'receivedNet', label: 'Recebido', color: 1 },
    expenses && { key: 'expensesNet', label: 'Despesas pagas', color: 2 },
  ].filter(Boolean);
  const hasResult = report.financialResult !== undefined;
  const empty = Object.fromEntries(
    [...series.map(item => item.key), ...(hasResult ? ['financialResult'] : [])].map(key => [key, '0.00'])
  );
  const daily = report.daily && dateSeries(report.period, report.daily, 'day', empty);
  const moved = report.daily?.some(row => series.some(item => !isZero(row[item.key])));

  return (
    <>
      {(sales || receipts || expenses) && (
        <Bloco title="Resumo do período" exportar={exportar} exportSection="summary" exportName="resumo financeiro">
          <Indicadores items={[
            receipts && { label: 'Recebido', value: formatCurrency(receipts.netAmount), detail: reversals(receipts) },
            expenses && { label: 'Despesas pagas', value: formatCurrency(expenses.netAmount), detail: reversals(expenses) },
            hasResult && {
              label: 'Resultado financeiro',
              value: formatCurrency(report.financialResult),
              detail: 'Recebido menos despesas pagas. Não é o lucro nem o saldo do caixa.',
              tone: report.financialResult.startsWith('-') ? 'danger' : undefined,
            },
            sales && {
              label: 'Vendido em comandas e vendas',
              value: formatCurrency(sales.totalAmount),
              detail: `${count(sales.closedCount, 'venda fechada', 'vendas fechadas')}. Inclui o que ainda não foi pago.`,
            },
          ]} />
        </Bloco>
      )}

      {daily && (
        <Bloco title={series.length > 1 ? 'Recebido e despesas pagas' : `${series[0].label} no período`}
          note={daily.monthly ? 'Por mês' : 'Por dia'} exportar={exportar} exportSection={moved ? 'daily' : null} exportName="movimento por dia">
          {moved
            ? <GraficoColunas
                label={series.map(item => item.label).join(' e ')}
                rows={daily.rows} series={series}
                extra={hasResult ? [{ key: 'financialResult', label: 'Resultado' }] : []}
                format={formatCurrency} formatTick={currencyTick}
                rowLabel={daily.monthly ? 'Mês' : 'Dia'} />
            : <Vazio>Nenhum recebimento ou despesa paga neste período.</Vazio>}
        </Bloco>
      )}

      {(receipts || expenses) && (
        <div className="report-pair">
          {receipts && <Divisao title="Recebimentos" exportar={exportar} options={[
            { value: 'method', label: 'Forma de pagamento', section: 'receipts.byMethod', rows: receipts.byMethod, name: row => paymentMethodLabel[row.method] ?? row.method },
            { value: 'category', label: 'Tipo', section: 'receipts.byCategory', rows: receipts.byCategory, name: row => chargeCategoryLabel[row.category] ?? row.category },
            {
              value: 'origin', label: 'Origem', section: 'receipts.byOrigin', rows: receipts.byOrigin,
              name: row => `${originLabel[row.origin] ?? row.origin} (${(chargeCategoryLabel[row.category] ?? row.category).toLowerCase()})`,
            },
          ]} />}
          {expenses && <Divisao title="Despesas pagas" exportar={exportar} options={[
            { value: 'category', label: 'Categoria', section: 'expenses.byCategory', rows: expenses.byCategory, name: row => row.category },
            { value: 'method', label: 'Forma de pagamento', section: 'expenses.byMethod', rows: expenses.byMethod, name: row => paymentMethodLabel[row.method] ?? row.method },
            { value: 'source', label: 'Saída', section: 'expenses.bySource', rows: expenses.bySource, name: row => paymentSourceLabel[row.source] ?? row.source },
          ]} />}
        </div>
      )}

      {(receivables || payables) && (
        <div className="report-pair">
          {receivables && (
            <EmAberto title="A receber" data={receivables} open={['cobrança', 'cobranças']} today={report.asOf}
              to={arenaPaths.receivables} linkLabel="Abrir contas a receber"
              exportar={exportar} exportSection={receivables.openCount ? 'receivables.byCategory' : null} exportName="a receber por tipo">
              {receivables.openCount > 0 && <Barras items={receivables.byCategory
                .filter(row => row.openCount > 0)
                .map(row => ({
                  key: row.category,
                  label: chargeCategoryLabel[row.category] ?? row.category,
                  note: row.overdueCount ? `${formatCurrency(row.overdueAmount)} já venceu` : null,
                  value: formatCurrency(row.outstandingAmount),
                  size: Number(row.outstandingAmount),
                }))
                .sort((a, b) => b.size - a.size)} />}
            </EmAberto>
          )}
          {payables && (
            <EmAberto title="A pagar" data={payables} open={['despesa', 'despesas']} today={report.asOf}
              to={arenaPaths.payables} linkLabel="Abrir contas a pagar" />
          )}
        </div>
      )}
    </>
  );
}
