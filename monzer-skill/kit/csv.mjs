// CSV that people open in Excel.
export function parseCsv(input) {
  let s = input.replace(/^\uFEFF/, ''), line = 1, delimiter;
  const sep = /^"?sep=(.)"?\r?\n/i.exec(s);
  if (sep) { delimiter = sep[1]; s = s.slice(sep[0].length); } // Excel hides this line, so the next one is row 1
  if (!delimiter) { // the commonest separator outside quotes in the first line
    const head = s.replace(/"(?:[^"]|"")*"/g, '').split(/\r?\n|\r/).find((l) => l.trim()) ?? '';
    delimiter = [',', ';', '\t'].map((d) => [d, head.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  }
  const rows = [];
  let cells = [], cell = '', quoted = false, wasQuoted = false;
  const endCell = () => { cells.push(wasQuoted ? cell : cell.trim()); cell = ''; wasQuoted = false; };
  const endRow = () => { endCell(); rows.push({ row: line++, cells }); cells = []; }; // row = the number Excel shows
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell.trim() && !wasQuoted) { cell = ''; quoted = wasQuoted = true; }
    else if (c === delimiter) endCell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; endRow(); }
    else if (!wasQuoted || c.trim()) cell += c;
  }
  if (quoted) throw new Error(`A quote opened in row ${line} is never closed`);
  if (cell || cells.length || wasQuoted) endRow();
  return rows.filter((r) => r.cells.some((x) => x !== '')); // blank rows go, but keep their numbers
}

export function toCsv(header, rows, { delimiter = ',' } = {}) {
  const write = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // otherwise Excel runs it as a formula
    return s.includes(delimiter) || /["\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + [header, ...rows].map((r) => r.map(write).join(delimiter)).join('\r\n') + '\r\n'; // the mark makes Excel read Arabic
}
export const fromSafeCell = (s) => (/^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s); // undo the guard when reading back
