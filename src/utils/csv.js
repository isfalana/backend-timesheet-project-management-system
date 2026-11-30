/**
 * Escapes a single CSV field and guards against CSV formula injection (=, +, -, @, tab, CR).
 */
const escapeCsvCell = (value) => {
  if (value === null || value === undefined) {
    return '""';
  }
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
};

const toCsv = (headers, rows) => {
  const headerLine = headers.map((h) => escapeCsvCell(h.label)).join(',');
  const dataLines = rows.map((row) =>
    headers.map((h) => escapeCsvCell(typeof h.accessor === 'function' ? h.accessor(row) : row[h.key])).join(',')
  );
  // Prepend UTF-8 BOM so Indonesian characters open cleanly in Microsoft Excel
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
};

module.exports = {
  escapeCsvCell,
  toCsv,
};
