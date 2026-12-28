import React from 'react';
import { Info } from 'lucide-react';

import { formatCurrency } from '../../utils/financeiro.js';
import {
  busyHours, count, courtCoverageText, dateSeries, formatMinutes, isZero, weekDays,
} from '../../utils/relatorios.js';
import GraficoColunas from './GraficoColunas.jsx';
import { Barras, Bloco, Indicadores, Tabela, Vazio } from './Partes.jsx';

const hours = minutes => minutes / 60;
const hourTick = value => `${value.toLocaleString('pt-BR')}h`;
const scheduled = [{ key: 'scheduledMinutes', label: 'Agendado', color: 1 }];

export default function RelatorioQuadras({ report, exportar }) {
  const { schedule, reservations, billing, receipts, coverage } = report;
  const { totals } = schedule;
  const warning = courtCoverageText(report.period, coverage);
  const daily = dateSeries(report.period, schedule.daily, 'date', { scheduledMinutes: 0 });
  const billed = new Map(billing?.byCourt.map(row => [row.courtId, row]));
  const received = new Map(receipts?.byCourt.map(row => [row.courtId, row]));

  return (
    <>
      {warning && <p className="report-warning"><Info size={18} aria-hidden="true" /> {warning}</p>}

      <Bloco title="Resumo das quadras" note="Horário agendado não quer dizer que as pessoas compareceram. Day Use não ocupa quadra."
        exportar={exportar} exportSection="summary">
        <Indicadores items={[
          {
            label: 'Horas agendadas', value: formatMinutes(totals.scheduledMinutes),
            detail: totals.overlapMinutes ? `${formatMinutes(totals.overlapMinutes)} em horários sobrepostos, contados uma vez` : null,
          },
          { label: 'Reservas avulsas', value: reservations.activeCount.toLocaleString('pt-BR'), detail: `${formatCurrency(reservations.scheduledAmount)} em aluguéis combinados` },
          { label: 'Reservas canceladas', value: reservations.canceledCount.toLocaleString('pt-BR') },
        ]} />
      </Bloco>

      {!coverage.operatingHoursConfigured && (
        <p className="report-footnote">O percentual de ocupação não aparece porque o horário de funcionamento da arena não está cadastrado no sistema.</p>
      )}

      <Bloco title="Horas agendadas" note={daily.monthly ? 'Por mês' : 'Por dia'} exportar={exportar}
        exportSection={totals.scheduledMinutes ? 'schedule.daily' : null} exportName="horas agendadas por dia">
        {totals.scheduledMinutes
          ? <GraficoColunas label="Horas agendadas" rows={daily.rows} series={scheduled} size={hours}
              format={formatMinutes} formatTick={hourTick} rowLabel={daily.monthly ? 'Mês' : 'Dia'} />
          : <Vazio>Nenhum horário agendado neste período.</Vazio>}
      </Bloco>

      {totals.scheduledMinutes > 0 && (
        <div className="report-pair">
          <Bloco title="Horários mais procurados" note="Total de horas agendadas em cada faixa." exportar={exportar} exportSection="schedule.hourly">
            <GraficoColunas label="Horas agendadas por horário" rows={busyHours(schedule.hourly)} series={scheduled} size={hours}
              format={formatMinutes} formatTick={hourTick} rowLabel="Horário" />
          </Bloco>
          <Bloco title="Dias da semana" exportar={exportar} exportSection="schedule.weekdays">
            <Barras items={schedule.weekdays.filter(row => row.days > 0).map(row => ({
              key: row.weekDay,
              label: weekDays[row.weekDay],
              note: row.days > 1 ? `${row.days} no período` : null,
              value: formatMinutes(row.scheduledMinutes),
              size: row.scheduledMinutes,
            }))} />
          </Bloco>
        </div>
      )}

      <Bloco title="Por quadra" exportar={exportar} exportSection={schedule.byCourt.length ? 'schedule.byCourt' : null} exportName="uso por quadra">
        <Tabela
          label="Uso por quadra"
          rows={schedule.byCourt}
          rowKey={row => row.courtId}
          empty="Nenhuma quadra cadastrada."
          columns={[
            { label: 'Quadra', render: row => <>{row.name}{!row.active && <small> (inativa)</small>}</> },
            { label: 'Agendado', numeric: true, render: row => formatMinutes(row.scheduledMinutes) },
            { label: 'Reservas', numeric: true, render: row => row.reservations.activeCount.toLocaleString('pt-BR') },
            { label: 'Canceladas', numeric: true, render: row => row.reservations.canceledCount.toLocaleString('pt-BR') },
            billing && { label: 'Aluguel cobrado', numeric: true, render: row => formatCurrency(billed.get(row.courtId)?.billedAmount ?? '0.00') },
            receipts && { label: 'Aluguel recebido', numeric: true, render: row => formatCurrency(received.get(row.courtId)?.netAmount ?? '0.00') },
          ].filter(Boolean)}
        />
      </Bloco>

      <div className="report-pair">
        <Bloco title="Quem ocupa as quadras">
          <Barras items={[
            ['Reservas avulsas', totals.reservationMinutes],
            ['Associações', totals.associationMinutes],
            ['Aulas', totals.lessonMinutes],
          ].map(([label, minutes], index) => ({
            key: label,
            label,
            // Zero aqui seria lido como "não houve"; a API só não consegue contar.
            note: index && warning ? (coverage.recurringFrom ? 'Contado só de hoje em diante' : null) : null,
            value: index && !coverage.recurringFrom ? 'Não disponível' : formatMinutes(minutes),
            size: minutes,
          }))} />
        </Bloco>

        {(billing || receipts) && (
          <Bloco title="Aluguel de quadras">
            <Indicadores items={[
              billing && {
                label: 'Cobrado', value: formatCurrency(billing.billedAmount),
                detail: `${count(billing.chargeCount, 'cobrança', 'cobranças')} de reservas com data no período`,
              },
              billing && {
                label: 'Falta receber', value: formatCurrency(billing.outstandingAmount),
                detail: 'Dessas cobranças, na posição de hoje',
              },
              receipts && {
                label: 'Recebido', value: formatCurrency(receipts.netAmount),
                detail: `Pagamentos feitos no período, de reservas de qualquer data${isZero(receipts.reversedAmount) ? '' : `. ${formatCurrency(receipts.reversedAmount)} em estornos`}`,
              },
            ]} />
          </Bloco>
        )}
      </div>
    </>
  );
}
