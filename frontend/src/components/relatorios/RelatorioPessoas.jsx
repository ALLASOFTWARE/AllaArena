import React from 'react';
import { Link } from 'react-router-dom';

import { clientPath } from '../../routes/paths.js';
import { chargeCategoryLabel, formatCurrency, formatDateOnly } from '../../utils/financeiro.js';
import { count, dateSeries, isZero } from '../../utils/relatorios.js';
import GraficoColunas from './GraficoColunas.jsx';
import { Barras, Bloco, Indicadores, Tabela, Vazio } from './Partes.jsx';

const number = value => value.toLocaleString('pt-BR');
const people = total => count(total, 'pessoa', 'pessoas');

function Vinculos({ title, data, today, links, groupLabel, section, exportar }) {
  const lists = [
    { title: groupLabel, rows: data.byGroup, section: `${section}.byGroup` },
    { title: 'Por plano', rows: data.byPlan, section: `${section}.byPlan` },
  ];
  const others = [
    data.scheduledLinks && count(data.scheduledLinks, 'começa depois de hoje', 'começam depois de hoje'),
    data.endedLinks && count(data.endedLinks, 'já terminou', 'já terminaram'),
    data.canceledLinks && count(data.canceledLinks, 'cancelada', 'canceladas'),
  ].filter(Boolean);

  return (
    <Bloco title={title} note={`Situação de hoje, ${formatDateOnly(today)}.`} exportar={exportar}
      exportSection={data.byGroup.length ? lists[0].section : null} exportName={`${title.toLowerCase()} ${groupLabel.toLowerCase()}`}>
      <Indicadores items={[
        {
          label: 'Pessoas ativas', value: number(data.activePeople),
          detail: data.activeLinks === data.activePeople ? null : count(data.activeLinks, links[0], links[1]),
        },
        { label: 'Começaram no período', value: number(data.startedInPeriod) },
      ]} />
      {data.activeLinks > 0 && lists.map(list => (
        <div className="report-group" key={list.title}>
          <h3>{list.title}</h3>
          <Barras items={list.rows.map(row => ({
            key: row.id, label: row.name, value: people(row.activePeople), size: row.activePeople,
          }))} />
        </div>
      ))}
      {others.length > 0 && <Vazio>Fora da contagem: {others.join(', ')}.</Vazio>}
    </Bloco>
  );
}

export default function RelatorioPessoas({ report, exportar }) {
  const { clients, associations, lessons, combined, debts, monthlyCharges, monthlyReceipts } = report;
  const daily = clients && dateSeries(report.period, clients.daily, 'date', { count: 0 });

  return (
    <>
      {debts && (
        <Bloco title="Quem está devendo" note={`Posição de hoje, ${formatDateOnly(report.asOf)}. Não muda com o período.`}
          exportar={exportar} exportSection={debts.ranking?.length ? 'debts.ranking' : null} exportName="clientes em atraso">
          <Indicadores items={[
            {
              label: 'Em atraso', value: formatCurrency(debts.overdueAmount),
              detail: `${count(debts.overdueCount, 'cobrança vencida', 'cobranças vencidas')}, ${people(debts.overdueClients)}`,
              tone: debts.overdueCount > 0 ? 'danger' : undefined,
            },
            {
              label: 'Total em aberto', value: formatCurrency(debts.outstandingAmount),
              detail: `${count(debts.openCount, 'cobrança', 'cobranças')}, com as que ainda vão vencer`,
            },
          ]} />
          {debts.ranking && (
            <Tabela
              label="Clientes em atraso"
              rows={debts.ranking}
              rowKey={row => row.clientId}
              empty="Ninguém em atraso hoje."
              columns={[
                { label: 'Cliente', render: row => <Link to={clientPath(row.clientId)}>{row.name}</Link> },
                { label: 'Vencidas', numeric: true, render: row => number(row.overdueCount) },
                { label: 'Mais antiga', numeric: true, render: row => formatDateOnly(row.oldestDueDate) },
                { label: 'Em atraso', numeric: true, render: row => formatCurrency(row.overdueAmount) },
              ]}
            />
          )}
          {debts.ranking?.length === debts.rankingLimit && <Vazio>Lista limitada às {debts.rankingLimit} maiores dívidas.</Vazio>}
        </Bloco>
      )}

      {(monthlyCharges || monthlyReceipts) && (
        <div className="report-pair">
          {monthlyCharges && (
            <Bloco title="Mensalidades cobradas" note="Associações e aulas, pelo mês a que a mensalidade se refere." exportar={exportar}
              exportSection={monthlyCharges.byCategory.length ? 'monthlyCharges.byCategory' : null}>
              <Indicadores items={[
                { label: 'Cobrado', value: formatCurrency(monthlyCharges.billedAmount), detail: count(monthlyCharges.chargeCount, 'mensalidade', 'mensalidades') },
                {
                  label: 'Falta receber', value: formatCurrency(monthlyCharges.outstandingAmount),
                  detail: isZero(monthlyCharges.overdueAmount) ? null : `${formatCurrency(monthlyCharges.overdueAmount)} já venceu`,
                },
              ]} />
              {monthlyCharges.byCategory.length > 0 && <Barras items={monthlyCharges.byCategory.map(row => ({
                key: row.category,
                label: chargeCategoryLabel[row.category] ?? row.category,
                note: `${formatCurrency(row.paidAmount)} já pago`,
                value: formatCurrency(row.billedAmount),
                size: Number(row.billedAmount),
              }))} />}
            </Bloco>
          )}
          {monthlyReceipts && (
            <Bloco title="Mensalidades recebidas" note="Pagamentos feitos no período, de mensalidades de qualquer mês." exportar={exportar}
              exportSection={monthlyReceipts.byCategory.length ? 'monthlyReceipts.byCategory' : null}>
              <Indicadores items={[{
                label: 'Recebido', value: formatCurrency(monthlyReceipts.netAmount),
                detail: isZero(monthlyReceipts.reversedAmount) ? null : `Já descontados ${formatCurrency(monthlyReceipts.reversedAmount)} em estornos`,
              }]} />
              {monthlyReceipts.byCategory.length > 0 && <Barras items={monthlyReceipts.byCategory.map(row => ({
                key: row.category,
                label: chargeCategoryLabel[row.category] ?? row.category,
                value: formatCurrency(row.netAmount),
                size: Number(row.netAmount),
              }))} />}
            </Bloco>
          )}
        </div>
      )}

      {combined && (
        <p className="report-footnote">
          Hoje, <strong>{people(combined.activePeople)}</strong> {combined.activePeople === 1 ? 'participa' : 'participam'} de associações ou aulas. Quem está nas duas conta uma vez.
        </p>
      )}

      {(associations || lessons) && (
        <div className="report-pair">
          {associations && <Vinculos title="Associados" data={associations} today={report.asOf} links={['associação', 'associações']}
            groupLabel="Por grupo" section="associations" exportar={exportar} />}
          {lessons && <Vinculos title="Alunos" data={lessons} today={report.asOf} links={['matrícula', 'matrículas']}
            groupLabel="Por turma" section="lessons" exportar={exportar} />}
        </div>
      )}

      {clients && (
        <Bloco title="Clientes cadastrados" exportar={exportar} exportSection={clients.newCount ? 'clients.daily' : null} exportName="novos clientes por dia">
          <Indicadores items={[
            { label: 'Novos no período', value: number(clients.newCount) },
            { label: 'Ativos hoje', value: number(clients.activeCount) },
            { label: 'Inativos hoje', value: number(clients.inactiveCount), detail: `${number(clients.totalCount)} no total` },
          ]} />
          {clients.newCount > 0 && (
            <GraficoColunas label="Novos clientes" rows={daily.rows} series={[{ key: 'count', label: 'Novos clientes', color: 1 }]}
              integer format={number} rowLabel={daily.monthly ? 'Mês' : 'Dia'} />
          )}
        </Bloco>
      )}
    </>
  );
}
