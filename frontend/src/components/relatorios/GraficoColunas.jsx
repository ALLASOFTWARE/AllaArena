import React, { useState } from 'react';

import { axisTicks } from '../../utils/relatorios.js';
import { Tabela } from './Partes.jsx';

// Gráfico de colunas. O valor do dia aparece na legenda ao passar o mouse,
// tocar ou usar as setas, e todos os valores ficam na tabela logo abaixo.
//
// series: { key, label, color }; color é 1 ou 2.
// extra: campos só de texto, como o resultado do dia.
// size: converte o valor em número para a altura da coluna.
export default function GraficoColunas({
  label,
  rows,
  series,
  extra = [],
  size = Number,
  format,
  formatTick = format,
  integer = false,
  rowLabel = 'Dia',
  tableLabel,
}) {
  const [active, setActive] = useState(null);

  const ticks = axisTicks(rows.flatMap(row => series.map(item => size(row[item.key]))), integer);
  const min = ticks[0];
  const range = ticks.at(-1) - min;
  const position = value => ((value - min) / range) * 100;
  const zero = position(0);
  const every = Math.ceil(rows.length / 8);
  const axisWidth = `${Math.max(...ticks.map(tick => formatTick(tick).length))}ch`;
  const current = active === null ? null : rows[active];
  const fields = [...series, ...extra];

  function point(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * rows.length);
    setActive(Math.min(rows.length - 1, Math.max(0, index)));
  }

  function move(event) {
    const last = rows.length - 1;
    const next = {
      ArrowRight: Math.min(last, (active ?? -1) + 1),
      ArrowLeft: Math.max(0, (active ?? rows.length) - 1),
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  }

  const reading = row => `${row.label}: ${fields.map(item => `${item.label} ${format(row[item.key])}`).join(', ')}`;

  return (
    <div className="report-chart">
      <div className="report-legend">
        <span className="report-legend-title">{current ? current.label : 'Toque ou passe o mouse em uma coluna'}</span>
        {fields.map(item => (
          (series.length > 1 || current) && (item.color || current) && (
            <span key={item.key}>
              {item.color && <i className={`report-color-${item.color}`} aria-hidden="true" />}
              {item.label}
              {current && <strong>{format(current[item.key])}</strong>}
            </span>
          )
        ))}
      </div>

      <div className="report-plot">
        <div className="report-axis" style={{ width: axisWidth }} aria-hidden="true">
          {ticks.map(tick => <span key={tick} style={{ bottom: `${position(tick)}%` }}>{formatTick(tick)}</span>)}
        </div>
        <div
          className="report-columns"
          role="slider"
          tabIndex={0}
          aria-label={`${label}. Use as setas para ler cada coluna`}
          aria-valuemin={1}
          aria-valuemax={rows.length}
          aria-valuenow={(active ?? 0) + 1}
          aria-valuetext={reading(rows[active ?? 0])}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={event => { if (event.pointerType === 'mouse') setActive(null); }}
          onKeyDown={move}
          onBlur={() => setActive(null)}
        >
          {ticks.map(tick => <hr key={tick} className={tick === 0 ? 'zero' : undefined} style={{ bottom: `${position(tick)}%` }} />)}
          {rows.map((row, index) => (
            <div key={row.key} className={index === active ? 'report-column active' : 'report-column'}>
              {series.map(item => {
                const value = size(row[item.key]);
                const height = Math.abs(position(value) - zero);
                return (
                  <span key={item.key}>
                    {value !== 0 && (
                      <b
                        className={`report-color-${item.color} ${value < 0 ? 'negative' : ''}`}
                        style={{ height: `${height}%`, bottom: `${value < 0 ? zero - height : zero}%` }}
                      />
                    )}
                  </span>
                );
              })}
              {index % every === 0 && <small className={rows.length > 10 && (index / every) % 2 ? 'wide-only' : undefined}>{row.tick}</small>}
            </div>
          ))}
        </div>
      </div>

      <details className="report-values">
        <summary>Ver valores em tabela</summary>
        <Tabela
          label={tableLabel ?? label}
          rows={rows}
          rowKey={row => row.key}
          limit={rows.length}
          columns={[
            { label: rowLabel, render: row => row.label },
            ...fields.map(item => ({ label: item.label, numeric: true, render: row => format(row[item.key]) })),
          ]}
        />
      </details>
    </div>
  );
}
