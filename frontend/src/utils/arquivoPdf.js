import { cellText, numericTypes } from './relatorioDocumento.js';

// PDF de texto e tabelas, montado no navegador com as fontes padrão do formato.
// Recebe o documento de relatorioDocumento.js e devolve os bytes do arquivo.

const PAGE = { width: 595.28, height: 841.89, margin: 40, bottom: 48 };
const INNER = PAGE.width - PAGE.margin * 2;
const PADDING = 5;
const LINE = 11;

const NAVY = '0.078 0.141 0.231';
const ORANGE = '0.961 0.510 0.125';
const MUTED = '0.337 0.396 0.478';
const BORDER = '0.875 0.898 0.925';
const HEAD = '0.929 0.945 0.965';
const TEXT = '0.090 0.137 0.212';

// Larguras dos caracteres 32 a 255, em milésimos do tamanho da fonte.
const regular = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 350,
  556, 350, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
  350, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 350, 500, 667,
  278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
];
const bold = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 350,
  556, 350, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
  350, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 350, 500, 667,
  278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278,
  611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556,
];

// Caracteres que a codificação WinAnsi guarda fora da posição do Unicode.
const special = {
  '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '−': 0x2d,
};

function encode(text) {
  return [...String(text).normalize('NFC')].map(char => {
    const code = char.codePointAt(0);
    if (special[char]) return special[char];
    if ((code >= 32 && code < 127) || (code >= 160 && code < 256)) return code;
    return /\s/.test(char) ? 32 : 63;
  });
}

function textWidth(text, size, isBold) {
  const table = isBold ? bold : regular;
  return encode(text).reduce((sum, code) => sum + table[code - 32], 0) * size / 1000;
}

function wrap(text, width, size, isBold) {
  const lines = [];
  let line = '';
  const push = () => { lines.push(line); line = ''; };

  for (const word of String(text).split(/[ \n]+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (textWidth(candidate, size, isBold) <= width) {
      line = candidate;
      continue;
    }
    if (line) push();
    // Palavra maior que a coluna: quebra no meio, sem cortar o texto.
    for (const char of word) {
      if (line && textWidth(line + char, size, isBold) > width) push();
      line += char;
    }
  }
  push();
  return lines;
}

const point = value => value.toFixed(2);
const hex = text => encode(text).map(code => code.toString(16).padStart(2, '0')).join('');

function columnWidths(section) {
  const numeric = section.columns.map((column, index) => index > 0 && isNumeric(section, index));
  const natural = section.columns.map((column, index) => PADDING * 2 + 0.01 + Math.max( // folga para o arredondamento não quebrar a linha
    textWidth(column, 8, true),
    ...section.rows.map(row => textWidth(cellText(row[index]), 9, false))
  ));
  const total = natural.reduce((sum, value) => sum + value, 0);
  if (total <= INNER) {
    // A sobra vai para a primeira coluna, e os números ficam alinhados à direita.
    natural[0] += INNER - total;
    return { widths: natural, numeric };
  }

  // Números não quebram: só as colunas de texto encolhem.
  const fixed = natural.reduce((sum, value, index) => sum + (numeric[index] ? value : 0), 0);
  const flexible = total - fixed;
  const scale = (INNER - fixed) / flexible;
  return { widths: natural.map((value, index) => (numeric[index] ? value : value * scale)), numeric };
}

const isNumeric = (section, index) => section.rows.some(row => numericTypes.has(row[index].type));

export function buildPdf(document) {
  const pages = [];
  let content;
  let y;

  const text = (value, x, baseline, size, { isBold = false, color = TEXT } = {}) => {
    content.push(`BT /${isBold ? 'F2' : 'F1'} ${size} Tf ${color} rg ${point(x)} ${point(baseline)} Td <${hex(value)}> Tj ET`);
  };
  const box = (x, bottom, width, height, color) => {
    content.push(`${color} rg ${point(x)} ${point(bottom)} ${point(width)} ${point(height)} re f`);
  };
  const newPage = () => {
    content = [];
    pages.push(content);
    y = PAGE.height - PAGE.margin;
  };
  const room = height => {
    if (y - height >= PAGE.bottom) return false;
    newPage();
    return true;
  };
  const paragraph = (value, size, options) => {
    for (const line of wrap(value, INNER, size, options?.isBold)) {
      room(size + 4);
      y -= size;
      text(line, PAGE.margin, y, size, options);
      y -= 4;
    }
  };

  newPage();
  paragraph(document.arena, 10, { color: MUTED });
  y -= 2;
  paragraph(document.title, 18, { isBold: true, color: NAVY });
  paragraph(document.period, 10);
  y -= 4;
  box(PAGE.margin, y, INNER, 2, ORANGE);
  y -= 10;
  for (const note of document.notes) paragraph(note, 9, { color: MUTED });

  for (const section of document.sections) {
    const { widths, numeric } = columnWidths(section);
    const cells = (values, size, isBold) => values.map((value, index) => wrap(value, widths[index] - PADDING * 2, size, isBold));
    const drawLine = (lines, size, options) => {
      const height = Math.max(...lines.map(item => item.length)) * LINE + 7;
      if (options.fill) box(PAGE.margin, y - height, INNER, height, options.fill);
      let x = PAGE.margin;
      lines.forEach((item, index) => {
        item.forEach((line, row) => {
          const offset = numeric[index] ? widths[index] - PADDING - textWidth(line, size, options.isBold) : PADDING;
          text(line, x + offset, y - LINE - row * LINE, size, options);
        });
        x += widths[index];
      });
      y -= height;
      box(PAGE.margin, y, INNER, 0.5, BORDER);
    };
    const heading = cells(section.columns, 8, true);
    const drawHeading = () => drawLine(heading, 8, { isBold: true, color: MUTED, fill: HEAD });

    // O título não fica sozinho no fim da página.
    y -= 14;
    room(90);
    paragraph(section.title, 12, { isBold: true, color: NAVY });
    if (section.note) paragraph(section.note, 8.5, { color: MUTED });
    y -= 3;

    if (!section.rows.length) {
      paragraph('Nada neste período.', 9, { color: MUTED });
      continue;
    }

    drawHeading();
    for (const row of section.rows) {
      const lines = cells(row.map(cellText), 9, false);
      if (room(Math.max(...lines.map(item => item.length)) * LINE + 7)) drawHeading();
      drawLine(lines, 9, {});
    }
  }

  pages.forEach((page, index) => {
    content = page;
    text(document.generated, PAGE.margin, 28, 8, { color: MUTED });
    const number = `Página ${index + 1} de ${pages.length}`;
    text(number, PAGE.width - PAGE.margin - textWidth(number, 8), 28, 8, { color: MUTED });
  });

  return assemble(pages.map(page => page.join('\n')), document.title);
}

function assemble(streams, title) {
  const font = name => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) /ViewerPreferences << /DisplayDocTitle true >> >>',
    `<< /Type /Pages /Count ${streams.length} /Kids [${streams.map((_, index) => `${6 + index * 2} 0 R`).join(' ')}] >>`,
    font('Helvetica'),
    font('Helvetica-Bold'),
    `<< /Title <${hex(title)}> /Producer (Alla Arena) >>`,
  ];
  streams.forEach((stream, index) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + index * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
    );
  });

  // Todo o conteúdo é ASCII: cada caractere ocupa um byte.
  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const start = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return new TextEncoder().encode(file);
}
