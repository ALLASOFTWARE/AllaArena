export class ReportExportError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function validateExportSection(section = 'summary') {
  if (
    typeof section !== 'string' ||
    section.length > 120 ||
    !/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)*$/.test(section)
  ) {
    throw new ReportExportError(
      400, 'Seção de exportação inválida'
    );
  }

  if (section.split('.').some(part =>
    ['constructor', 'prototype', '__proto__'].includes(part)
  )) {
    throw new ReportExportError(
      400, 'Seção de exportação inválida'
    );
  }

  return section;
}

function csvCell(value) {
  let text;

  if (value == null) {
    text = '';
  } else if (value instanceof Date) {
    text = value.toISOString();
  } else if (typeof value === 'object') {
    text = JSON.stringify(value);
  } else {
    text = String(value);
  }

  // Impede que textos controlados pelo usuário sejam
  // interpretados como fórmulas por planilhas.
  const numeric = /^-?\d+(?:\.\d+)?$/.test(text);

  if (
    !numeric &&
    /^[\s\u0000-\u001f\u007f]*[=+\-@＝＋－＠]/u.test(text)
  ) {
    text = "'" + text;
  }

  if (/^[\t\r\n]/.test(text)) {
    text = "'" + text;
  }

  return '"' + text.replaceAll('"', '""') + '"';
}

function csv(headers, rows) {
  const lines = [
    headers.map(csvCell).join(';'),

    ...rows.map(row =>
      headers.map(key => csvCell(row[key])).join(';')
    ),
  ];

  // BOM UTF-8 para compatibilidade com planilhas.
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function isRecord(value) {
  return value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof Date);
}

function flatten(value, prefix = '', includeArrays = false) {
  const result = Object.create(null);

  for (const [key, item] of Object.entries(value)) {
    const path = prefix ? prefix + '.' + key : key;

    if (Array.isArray(item)) {
      if (includeArrays) {
        result[path] = item;
      }
    } else if (isRecord(item)) {
      Object.assign(
        result,
        flatten(item, path, includeArrays)
      );
    } else {
      result[path] = item;
    }
  }

  return result;
}

function resolveSection(report, section) {
  let value = report;

  for (const key of section.split('.')) {
    if (
      !isRecord(value) ||
      !Object.hasOwn(value, key)
    ) {
      throw new ReportExportError(
        404, 'Seção indisponível para exportação'
      );
    }

    value = value[key];
  }

  return value;
}

function summaryCsv(value) {
  const fields = flatten(value);

  return csv(
    ['indicador', 'valor'],
    Object.entries(fields).map(([key, amount]) => ({
      indicador: key,
      valor: amount,
    }))
  );
}

export function buildReportCsv(report, inputSection) {
  const section = validateExportSection(inputSection);

  if (section === 'summary') {
    return summaryCsv(report);
  }

  const value = resolveSection(report, section);

  if (Array.isArray(value)) {
    const rows = value.map(item =>
      isRecord(item)
        ? flatten(item, '', true)
        : { valor: item }
    );

    const headers = [
      ...new Set(rows.flatMap(row => Object.keys(row))),
    ];

    return csv(
      headers.length ? headers : ['registro'],
      rows
    );
  }

  if (isRecord(value)) {
    return summaryCsv(value);
  }

  return csv(
    ['indicador', 'valor'],
    [{ indicador: section, valor: value }]
  );
}

export async function exportReport(
  database,
  actor,
  getReport,
  input = {}
) {
  const {
    section: rawSection,
    ...filters
  } = input;

  const section = validateExportSection(rawSection);

  // Todas as permissões, filtros e regras de cálculo
  // são aplicadas novamente pelo relatório de origem.
  const report = await getReport(
    database, actor, filters
  );

  return {
    section,
    period: report.period,
    content: buildReportCsv(report, section),
  };
}
