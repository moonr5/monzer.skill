// Matches the customers' payments in a bank statement (CSV, SAR) to unpaid invoices.
// Amounts are whole halalas inside. A doubtful payment is never matched; it is returned with the reason.

const COLUMNS = { date: ['date', 'التاريخ'], description: ['description', 'الوصف'], amount: ['amount', 'المبلغ'] };

export function reconcile(statementCsv, invoices) {
  const list = readInvoices(invoices);
  const { rows, column, width } = readStatement(statementCsv);
  const findReferences = referenceFinder(list);

  const matched = [], unmatched = [], unnamed = [];
  const paidBy = new Map(); // invoice -> row that paid it
  const refuse = (p, reason) => unmatched.push({ row: p.row, amount: p.halalas === null ? null : p.halalas / 100, reason });
  const accept = (p, paid) => {
    for (const inv of paid) paidBy.set(inv, p.row);
    matched.push({ row: p.row, invoiceNumbers: paid.map((i) => i.number), amount: p.halalas / 100 });
  };

  // First the payments that name invoices, so that a payment without a name cannot take their invoice.
  for (const { row, cells } of rows) {
    const cell = (name) => cells[column[name]] ?? '';
    const p = { row, halalas: null, text: key(cell('description')), dated: cell('date') !== '' };
    if (COLUMNS.amount.map(key).includes(key(cell('amount')))) continue; // the header, repeated on a new page
    const { out, halalas } = readAmount(cell('amount'));
    if (out) continue;
    if (cells.slice(width).some((c) => c !== '')) {
      refuse(p, 'This row has more cells than the header, so its amount is not certain.');
      continue;
    }
    if (!/[^\s-]/.test(cell('amount'))) {
      if (p.dated) refuse(p, 'This row has no amount.');
      continue; // without date and amount it is a note, not a transaction
    }
    p.halalas = halalas;
    if (halalas === null) { refuse(p, `The amount "${cell('amount')}" cannot be read with certainty.`); continue; }
    if (halalas === 0) { refuse(p, 'The amount is zero.'); continue; }

    const { named, unclear } = findReferences(p);
    if (unclear) { refuse(p, unclear); continue; }
    if (!named.length) { unnamed.push(p); continue; }
    const paid = named.find((i) => paidBy.has(i));
    if (paid) { refuse(p, `${paid.number} is already paid by row ${paidBy.get(paid)}.`); continue; }
    const sum = named.reduce((total, i) => total + i.halalas, 0);
    if (sum === halalas) accept(p, named);
    else {
      const gap = `the payment is ${money(Math.abs(halalas - sum))} ${halalas < sum ? 'less' : 'more'}`;
      refuse(p, `${join(named.map((i) => i.number))} ${named.length > 1 ? 'add up to' : 'is for'} ${money(sum)}; ${gap}.`);
    }
  }

  // Then the others, by amount alone.
  const open = list.filter((i) => !paidBy.has(i));
  const claims = new Map(); // invoice -> payments that could be for it
  for (const p of unnamed) {
    const fits = open.filter((i) => i.halalas === p.halalas), [only] = fits;
    if (!fits.length) {
      const earlier = list.find((i) => i.halalas === p.halalas);
      refuse(p, earlier ? `No invoice is named, and ${earlier.number} for this amount is already paid by row ${paidBy.get(earlier)}.`
        : `No invoice is named, and no unpaid invoice is for ${money(p.halalas)}.`);
    } else if (fits.length > 1) {
      refuse(p, `No invoice is named, and ${fits.length} unpaid invoices are for ${money(p.halalas)}: ${join(fits.map((i) => i.number))}.`);
    } else {
      const doubt = whyNot(p, only, list);
      if (doubt) refuse(p, doubt);
      else claims.set(only, [...(claims.get(only) ?? []), p]);
    }
  }
  for (const [inv, payments] of claims) {
    if (payments.length === 1) accept(payments[0], [inv]);
    else for (const p of payments) {
      refuse(p, `No invoice is named, and rows ${join(payments.map((x) => x.row))} could each be the payment of ${inv.number}.`);
    }
  }

  const byRow = (a, b) => a.row - b.row;
  return {
    matched: matched.sort(byRow),
    unmatched: unmatched.sort(byRow),
    unpaid: list.filter((i) => !paidBy.has(i)).map((i) => i.number),
  };
}

// The amount fits one invoice, but something else in the row speaks against it.
function whyNot(p, inv, list) {
  if (!p.dated) return `This row has no date, so it may be a total and not a payment of ${inv.number}.`;
  if (list.some((i) => i !== inv && i.id === inv.id)) return `${inv.number} is in the unpaid list more than once.`;

  const others = [...p.text.replace(DATES, ' ').matchAll(/(?<![a-z\d.,:])\d{3,}(?![a-z\d]|[.,:]\d)/g)]
    .filter(([digits]) => Number(digits) * 100 !== p.halalas)
    .flatMap(([digits]) => list.filter((i) => i.runs.length === 1 && i.runs[0] === digits));
  if (others.length && !others.includes(inv)) {
    return `The amount fits ${inv.number}, but the description has the number of ${others[0].number}.`;
  }

  const said = [...new Set(list.map((i) => i.customer))]
    .filter((name) => name.length > 2 && p.text.includes(name) && new RegExp(`(?<![\\p{L}\\d])[ولب]?${escape(name)}(?![\\p{L}\\d])`, 'u').test(p.text));
  const clear = said.filter((name) => !said.some((longer) => longer !== name && longer.includes(name)));
  if (clear.length && !clear.includes(inv.customer)) {
    const other = list.find((i) => i.customer === clear[0]);
    return `The amount fits ${inv.number}, but the description names another customer, ${other.shownCustomer}.`;
  }
  return null;
}

// ---- Invoice numbers inside a description ----

const DATE = String.raw`(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})(?!\d)`;
const DATES = new RegExp(`(?<!\\d)${DATE}`, 'g');
const GAP = String.raw`[\s\-_/.#:]{0,3}`; // banks drop or change the separators: INV-1042, INV 1042, INV1042
const NUMBER_WORD = String.raw`(?:(?:no|nos|num|number|numbers|nr|رقم|ارقام)(?![a-z\u0621-\u064a])${GAP})?`;
const INVOICE_WORDS = ['invoices', 'invoice', 'inv', 'فاتوره', 'فواتير'];

function referenceFinder(list) {
  const prefixes = [...new Set(list.map((i) => i.tokens[0]).filter((t) => !/\d/.test(t)))];
  // INV-9999 with a prefix we use, but not in the list: it names an invoice, so the amount alone must not decide.
  const stranger = prefixes.length && new RegExp(prefixes.sort((a, b) => b.length - a.length).map((t) => {
    const start = t.length > 2 ? '' : '(?<![\\p{L}\\d])';
    return `${start}${escape(t)}${t.length > 1 ? GAP : '[-/_]'}\\d[\\da-z]*(?:[-/]\\d[\\da-z]*)*`;
  }).join('|'), 'gu');
  // "invoice 1042" or "فاتورة رقم 1042", unless the word is itself a prefix that we use
  const words = INVOICE_WORDS.filter((w) => !prefixes.includes(w)).join('|');
  const worded = words && new RegExp(`(?<![a-z])(?:${words})${GAP}${NUMBER_WORD}(?!${DATE})(\\d+(?:[-/]\\d+)*)(?![a-z\\d]|[.,:]\\d(?!\\d{3}))`, 'g');
  const next = new RegExp(`(\\s*)(?:[,،;&+/\\-]|and(?![a-z])|و)(\\s*)${NUMBER_WORD}(?!${DATE})(\\d+)(?![a-z\\d]|[.:]\\d)`, 'y');
  const suffix = new RegExp(`[-/_.](?!${DATE})(?:\\d+(?![.:]?\\d)|[a-z](?![a-z\\d]))`, 'y');

  return ({ text, halalas }) => {
    const squeezed = text.replace(/[^\p{L}\d]/gu, '');
    const spans = [];
    for (const inv of list) {
      if (!squeezed.includes(inv.id)) continue;
      for (const m of text.matchAll(inv.pattern)) spans.push({ from: m.index, to: m.index + m[0].length, inv });
    }
    spans.sort((a, b) => (b.to - b.from) - (a.to - a.from)); // INV-1042-2 before INV-1042

    const found = [];
    let rest = text;
    const result = (unclear) => ({ named: [...new Set(found.sort((a, b) => a.from - b.from).map((f) => f.inv))], unclear });
    const notListed = (ref) => result(`The description names ${ref}, which is not in the unpaid list.`);
    const several = (ref) => result(`"${ref.toUpperCase()}" in the description fits more than one unpaid invoice.`);
    const take = (from, to, inv) => {
      found.push({ from, to, inv });
      rest = rest.slice(0, from) + '\u0001'.repeat(to - from) + rest.slice(to);
    };

    for (const { from, to, inv } of spans) {
      if (found.some((f) => f.from < to && from < f.to)) {
        if (found.some((f) => f.from === from && f.to === to && f.inv !== inv)) return several(text.slice(from, to));
        continue;
      }
      take(from, to, inv);
    }
    const unknown = stranger && rest.match(stranger);
    if (unknown) return notListed(unknown[0].toUpperCase());
    if (worded) for (const m of rest.matchAll(worded)) {
      const from = m.index + m[0].length - m[1].length, first = m[1].match(/^\d+/)[0];
      let digits = m[1], fits = list.filter((i) => i.runs.join('-') === digits.replaceAll('/', '-'));
      if (!fits.length) { digits = first; fits = list.filter((i) => i.runs.length === 1 && i.runs[0] === digits); }
      if (!fits.length) return notListed(`invoice ${m[1]}`);
      if (fits.length > 1) return several(m[0]);
      take(from, from + digits.length, fits[0]);
    }
    // The short way to write a list: "INV-1042, 1043" or "INV-1042/1043"
    for (const start of [...found]) {
      let at = start.to;
      const { head, last } = start.inv;
      for (;;) {
        next.lastIndex = suffix.lastIndex = at;
        const m = next.exec(rest);
        const fits = m ? list.filter((i) => i.head === head && i.last === m[3]) : [];
        if (fits.length > 1) return several(m[3]);
        if (fits.length) { at = next.lastIndex; take(at - m[3].length, at, fits[0]); continue; }
        const extra = suffix.exec(rest);
        if (extra) return result(`It is not clear which invoice "${text.slice(start.from, suffix.lastIndex).toUpperCase()}" means.`);
        if (m && m[3].length === last.length && Number(m[3]) * 100 !== halalas) return notListed(m[3]);
        break;
      }
    }
    return result(null);
  };
}

function readInvoices(invoices) {
  if (!Array.isArray(invoices)) throw new Error('The unpaid invoices must be a list.');
  return invoices.map((invoice, index) => {
    const number = invoice?.number, tokens = key(number ?? '').match(/\d+|\p{L}+/gu);
    if (!tokens) throw new Error(`Unpaid invoice ${index + 1} has no number.`);
    const halalas = typeof invoice.amount === 'number' ? Math.round(Number((invoice.amount * 100).toPrecision(15))) : NaN;
    if (!Number.isSafeInteger(halalas)) throw new Error(`Invoice ${number} has no valid amount.`);

    const runs = tokens.filter((t) => /\d/.test(t)), id = tokens.join('');
    const latin = '(?<![a-z\\d])', arabic = '(?<=(?:^|[^\\u0621-\\u064a])[ولب]?)'; // "وINV-1043" is "and INV-1043"
    let start = /^[a-z\d]/.test(id) ? latin : arabic, end = /[a-z\d]$/.test(id) ? '(?![a-z\\d])' : '(?!\\p{L})';
    if (/^\d/.test(id)) { // not a piece of a date, an amount or another reference
      start += '(?<!\\d[-/.:])(?<!(?<!\\d)\\d{1,3},)(?<![a-z][-/_])';
      if (tokens.length === 1) end += '(?![-/.:]\\d)(?!,\\d{3}(?!\\d))';
    }
    return {
      number, halalas, tokens, runs, id,
      head: tokens.slice(0, -1).join(' '), last: tokens.at(-1),
      pattern: new RegExp(start + tokens.map(escape).join(GAP) + end, 'gu'),
      customer: key(invoice.customer ?? ''), shownCustomer: invoice.customer,
    };
  });
}

// ---- The statement ----

function readStatement(csv) {
  if (typeof csv !== 'string' || !csv.replace(/^\uFEFF/, '').trim()) throw new Error('The bank statement is empty.');
  const text = csv.replace(/^\uFEFF/, '');
  const sep = /^"?sep=(.)"?\r?\n/i.exec(text); // a line for Excel that names the separator
  let broken;
  for (const delimiter of sep ? [sep[1]] : [',', ';', '\t']) {
    let rows;
    try { rows = sep ? parseCsv(text.slice(sep[0].length), delimiter, 2) : parseCsv(text, delimiter, 1); }
    catch (error) { broken ??= error; continue; }
    // Some banks put the account name above the header.
    for (const [index, { cells }] of rows.entries()) {
      const names = cells.map(key), column = {};
      for (const [name, titles] of Object.entries(COLUMNS)) {
        const keys = titles.map(key), places = names.flatMap((n, i) => (keys.includes(n) ? [i] : []));
        if (places.length) column[name] = places;
      }
      if (Object.keys(column).length < 3) continue;
      for (const [name, places] of Object.entries(column)) {
        if (places.length > 1) throw new Error(`The bank statement has more than one ${name} column.`);
        column[name] = places[0];
      }
      return { rows: rows.slice(index + 1), column, width: cells.length };
    }
  }
  throw broken ?? new Error('The bank statement needs a header row with the columns date, description and amount '
    + '(التاريخ، الوصف، المبلغ). If it was saved from Excel, choose "CSV UTF-8".');
}

// row = the number Excel shows: blank rows count, and a cell with line breaks is still one row
function parseCsv(s, delimiter, firstRow) {
  const rows = [];
  let row = firstRow, cells = [], cell = '', quoted = false, wasQuoted = false;
  const endCell = () => { cells.push(cell.trim()); cell = ''; wasQuoted = false; };
  const endRow = () => { endCell(); if (cells.some((c) => c !== '')) rows.push({ row, cells }); row++; cells = []; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim() && !wasQuoted) { cell = ''; quoted = wasQuoted = true; }
    else if (c === delimiter) endCell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; endRow(); }
    else cell += c;
  }
  if (quoted) throw new Error(`The bank statement is damaged: a quotation mark opened in row ${row} is never closed.`);
  if (cell || cells.length || wasQuoted) endRow();
  return rows;
}

// { out: true } for money leaving the account, else halalas, or null when the figure has two readings or none
function readAmount(input) {
  let s = key(input).replace(/^'/, '').replace(/[٬،]/g, ',').replace(/٫/g, '.');
  const debit = /(?<![a-z])(?:dr|debit)(?![a-z])|مدين/.test(s);
  if (/\d/.test(s) && (debit || /(?<!\d\s*)-\D*\d|\d\D*-\D*$|^\(.*\)/.test(s))) return { out: true };
  s = s.replace(/(?<![a-z])(?:cr|credit)(?![a-z])\.?|دائن|داين/, '')
    .replace(/(?<![a-z])(?:sar|s\.r\.?|sr)(?![a-z])|ر\.\s?س\.?|(?:ريال|ریال)(?: سعودي)?|\u20C1/, '')
    .trim().replace(/^\+\s*/, '');
  if (/^\d{1,3}( \d{3})+([.,]\d+)?$/.test(s)) s = s.replaceAll(' ', '');
  if (/^(\d+|\d{1,3}(\.\d{3})+),\d{1,2}$/.test(s)) s = s.replaceAll('.', '').replace(',', '.'); // 1.150,00
  const m = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/.exec(s);
  if (!m) return { halalas: null };
  const fraction = m[2] ?? '';
  // 1.150 may be 1,150; and nobody pays a part of a halala
  if (/[^0]/.test(fraction.slice(2)) || (fraction.length === 3 && /^[1-9]\d{0,2}$/.test(m[1]))) return { halalas: null };
  const halalas = Number(m[1].replaceAll(',', '') + fraction.slice(0, 2).padEnd(2, '0'));
  return { halalas: Number.isSafeInteger(halalas) ? halalas : null };
}

// ---- Text ----

// For comparing only: Latin digits, plain dashes, no invisible marks, Arabic spelling variants made equal
function key(value) {
  return String(value).normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u061C]/g, '')
    .replace(/[\u0660-\u0669]/g, (c) => c.charCodeAt(0) - 0x660)
    .replace(/[\u06F0-\u06F9]/g, (c) => c.charCodeAt(0) - 0x6F0)
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}
const escape = (s) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const money = (halalas) => (halalas / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' SAR';
const join = (items) => {
  const shown = items.length > 4 ? [...items.slice(0, 3), `${items.length - 3} more`] : items;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : String(shown[0]);
};
