import { cellText, numericTypes } from './relatorioDocumento.js';

// Planilha .xlsx com uma aba por seção, montada no navegador. Valores são
// números de verdade, com o formato em cada célula, para somar e filtrar.

const encoder = new TextEncoder();
const TYPES = 'http://schemas.openxmlformats.org';
const MAIN = `${TYPES}/spreadsheetml/2006/main`;
const REL = `${TYPES}/officeDocument/2006/relationships`;
const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const escape = value => String(value)
  // Caracteres de controle não são aceitos no XML.
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Posição de cada estilo em cellXfs, na ordem em que styles() os escreve.
const style = { text: 0, title: 1, muted: 2, head: 3, headNumber: 4, money: 5, number: 6, quantity: 7, minutes: 8, date: 9, textRight: 10 };

function styles() {
  const formats = [
    [164, '[$R$-416] #,##0.00;[Red]-[$R$-416] #,##0.00'],
    [165, '[h]:mm'],
    [166, 'dd/mm/yyyy'],
  ];
  const xf = (format, font = 0, fill = 0, align = '') => (
    `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"${
      align ? ` applyAlignment="1"><alignment horizontal="${align}"/></xf>` : '/>'}`
  );
  const xfs = [
    xf(0), xf(0, 1), xf(0, 2), xf(0, 3, 2), xf(0, 3, 2, 'right'),
    xf(164), xf(3), xf(0), xf(165), xf(166, 0, 0, 'right'), xf(0, 0, 0, 'right'),
  ];
  const font = (size, color, bold) => `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="FF${color}"/><name val="Calibri"/><family val="2"/></font>`;
  return `${HEADER}<styleSheet xmlns="${MAIN}">`
    + `<numFmts count="${formats.length}">${formats.map(([id, code]) => `<numFmt numFmtId="${id}" formatCode="${escape(code)}"/>`).join('')}</numFmts>`
    + `<fonts count="4">${font(11, '172336')}${font(14, '14243B', true)}${font(10, '56657A')}${font(11, 'FFFFFF', true)}</fonts>`
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
    + '<fill><patternFill patternType="solid"><fgColor rgb="FF14243B"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}

const columnName = index => String.fromCharCode(65 + index);

const textCell = (reference, value, styleId = style.text) => (
  `<c r="${reference}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`
);

function dataCell(reference, { type, value }, isNumeric) {
  if (value === null || value === undefined || value === '') return '';
  if (!numericTypes.has(type)) return textCell(reference, value, isNumeric ? style.textRight : style.text);
  let number = value;
  if (type === 'minutes') number = value / 1440;
  // Dias desde 30/12/1899, como o Excel conta.
  if (type === 'date') number = Date.parse(`${value}T00:00:00Z`) / 86400000 + 25569;
  return `<c r="${reference}" s="${style[type]}"><v>${number}</v></c>`;
}

function sheet(document, section) {
  const lines = [
    [document.arena, style.muted],
    [`${document.title}. ${section.title}`, style.title],
    [document.period, style.muted],
    ...[section.note, ...document.notes].filter(Boolean).map(note => [note, style.muted]),
  ];
  const headRow = lines.length + 2;
  const last = columnName(section.columns.length - 1);
  const numeric = section.columns.map((_, index) => section.rows.some(row => numericTypes.has(row[index].type)));
  const widths = section.columns.map((column, index) => Math.min(50, Math.max(
    12, column.length + 4, ...section.rows.map(row => cellText(row[index]).length + 3)
  )));

  const rows = [
    ...lines.map(([value, id], index) => (value ? `<row r="${index + 1}">${textCell(`A${index + 1}`, value, id)}</row>` : '')),
    `<row r="${headRow}">${section.columns.map((column, index) => (
      textCell(`${columnName(index)}${headRow}`, column, numeric[index] ? style.headNumber : style.head)
    )).join('')}</row>`,
    ...section.rows.map((row, position) => {
      const line = headRow + 1 + position;
      return `<row r="${line}">${row.map((item, index) => dataCell(`${columnName(index)}${line}`, item, numeric[index])).join('')}</row>`;
    }),
  ];

  return `${HEADER}<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0">`
    + `<pane ySplit="${headRow}" topLeftCell="A${headRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData>${rows.join('')}</sheetData>`
    + (section.rows.length ? `<autoFilter ref="A${headRow}:${last}${headRow + section.rows.length}"/>` : '')
    // Na impressão, todas as colunas cabem na largura da folha.
    + '<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
    + '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'
    + '</worksheet>';
}

export function buildExcel(document) {
  const { sections } = document;
  // O Excel aceita até 31 letras no nome da aba, sem : \ / ? * [ ].
  const names = sections.map(section => section.title.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31));
  const sheetType = `${REL}/worksheet`;

  return zip([
    ['[Content_Types].xml', `${HEADER}<Types xmlns="${TYPES}/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + sections.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '</Types>'],
    ['_rels/.rels', `${HEADER}<Relationships xmlns="${TYPES}/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEADER}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${
      names.map((name, index) => `<sheet name="${escape(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEADER}<Relationships xmlns="${TYPES}/package/2006/relationships">${
      sections.map((_, index) => `<Relationship Id="rId${index + 1}" Type="${sheetType}" Target="worksheets/sheet${index + 1}.xml"/>`).join('')
    }<Relationship Id="rId${sections.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', styles()],
    ...sections.map((section, index) => [`xl/worksheets/sheet${index + 1}.xml`, sheet(document, section)]),
  ]);
}

// O .xlsx é um zip. Aqui sem compressão, que o formato permite.

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// fields: [tamanho em bytes, valor], em little-endian.
function record(fields) {
  const bytes = new Uint8Array(fields.reduce((sum, [size]) => sum + size, 0));
  const view = new DataView(bytes.buffer);
  let offset = 0;
  for (const [size, value] of fields) {
    if (size === 4) view.setUint32(offset, value, true);
    else view.setUint16(offset, value, true);
    offset += size;
  }
  return bytes;
}

function zip(files) {
  const body = [];
  const directory = [];
  let offset = 0;

  for (const [path, content] of files) {
    const name = encoder.encode(path);
    const data = encoder.encode(content);
    // Versão, sinalizador UTF-8, sem compressão, data fixa de 01/01/1980.
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 33], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
    const local = record([[4, 0x04034b50], ...common]);
    body.push(local, name, data);
    directory.push(record([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
    offset += local.length + name.length + data.length;
  }

  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]]);
  const parts = [...body, ...directory, end];
  const file = new Uint8Array(offset + size + end.length);
  let position = 0;
  for (const part of parts) {
    file.set(part, position);
    position += part.length;
  }
  return file;
}
