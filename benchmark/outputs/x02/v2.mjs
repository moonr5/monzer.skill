/**
 * Matches the incoming payments of a bank statement to unpaid invoices.
 * Anything that is not certain is left unmatched, with a reason.
 *
 * @param {string} statementCsv CSV text with the columns date, description, amount
 *   (or التاريخ، الوصف، المبلغ), separated by comma, semicolon or tab
 * @param {{ number: string, customer: string, amount: number }[]} invoices the unpaid invoices
 * @returns {{
 *   matched: { row: number, invoiceNumbers: string[], amount: number }[],
 *   unmatched: { row: number, amount: number | null, reason: string }[],
 *   unpaid: string[]
 * }} `amount` is null only when the amount in the file cannot be read
 */
export function reconcile(statementCsv, invoices) {
  const book = indexInvoices(invoices);
  const rows = readStatement(statementCsv);

  const matched = [];
  const unmatched = [];
  const paidBy = new Map(); // invoice -> row that paid it
  const reject = (row, halalas, reason) =>
    unmatched.push({ row, amount: halalas === null ? null : halalas / 100, reason });
  const accept = (row, halalas, paid) => {
    for (const invoice of paid) paidBy.set(invoice, row);
    matched.push({ row, invoiceNumbers: paid.map((i) => i.number), amount: halalas / 100 });
  };

  // Payments that name their invoices go first, wherever they are in the file,
  // so that a payment without a name cannot take an invoice named further down.
  const unnamed = [];
  for (const { row, date, description, amount, broken } of rows) {
    if (broken) {
      reject(row, null, 'This row has more cells than the header, so its amount is not certain.');
      continue;
    }
    const halalas = parseAmount(amount);
    if (halalas === null) {
      reject(row, null, amount.trim() ? `The amount "${amount.trim()}" cannot be read.` : 'The amount is empty.');
      continue;
    }
    if (halalas < 0) continue; // money going out
    if (halalas === 0) {
      reject(row, 0, 'The amount is zero.');
      continue;
    }

    const { named, unclear } = findInvoices(description, halalas, book);
    if (unclear) {
      reject(row, halalas, unclear);
    } else if (named.length === 0) {
      unnamed.push({ row, date, description, halalas });
    } else {
      const names = named.map((i) => i.number).join(', ');
      const alreadyPaid = named.find((i) => paidBy.has(i));
      const total = named.reduce((sum, i) => sum + i.halalas, 0);
      if (alreadyPaid) {
        reject(row, halalas, `It names ${alreadyPaid.number}, which was already paid in row ${paidBy.get(alreadyPaid)}.`);
      } else if (total !== halalas) {
        const difference = `${money(Math.abs(halalas - total))} ${halalas < total ? 'less' : 'more'}`;
        reject(row, halalas, `It names ${names}, but the payment is ${difference} than the ${money(total)} due.`);
      } else {
        accept(row, halalas, named);
      }
    }
  }

  const open = groupBy(book.list.filter((i) => !paidBy.has(i)), (i) => i.halalas);
  const candidates = [];
  for (const payment of unnamed) {
    const { row, date, description, halalas } = payment;
    const sameAmount = open.get(halalas) ?? [];
    const otherCustomer = sameAmount.length === 1 && findOtherCustomer(description, sameAmount[0], book);
    if (sameAmount.length === 0) {
      reject(row, halalas, `It names no invoice, and no unpaid invoice is for ${money(halalas)}.`);
    } else if (sameAmount.length > 1) {
      reject(row, halalas, `It names no invoice, and ${sameAmount.length} unpaid invoices are for ${money(halalas)}.`);
    } else if (!date.trim()) {
      reject(row, halalas, 'It has no date and names no invoice, so it may be a total or a balance.');
    } else if (otherCustomer) {
      reject(row, halalas, `The amount fits ${sameAmount[0].number}, but the description names another customer, ${otherCustomer}.`);
    } else {
      candidates.push({ ...payment, invoice: sameAmount[0] });
    }
  }
  for (const [invoice, payments] of groupBy(candidates, (c) => c.invoice)) {
    if (payments.length === 1) {
      accept(payments[0].row, payments[0].halalas, [invoice]);
      continue;
    }
    for (const { row, halalas } of payments) {
      const others = payments.filter((p) => p.row !== row).map((p) => p.row);
      reject(row, halalas, `The amount fits only ${invoice.number}, but so does row ${others.join(', ')}, and neither names an invoice.`);
    }
  }

  const byRow = (a, b) => a.row - b.row;
  return {
    matched: matched.sort(byRow),
    unmatched: unmatched.sort(byRow),
    unpaid: book.list.filter((i) => !paidBy.has(i)).map((i) => i.number),
  };
}

// ---------------------------------------------------------------- statement

const COLUMNS = {
  date: ['DATE', 'التاريخ'],
  description: ['DESCRIPTION', 'الوصف'],
  amount: ['AMOUNT', 'المبلغ'],
};

function readStatement(csv) {
  if (typeof csv !== 'string') throw new TypeError('The bank statement must be given as text.');
  let text = csv.replace(/^\uFEFF/, '');
  if (!text.trim()) throw new Error('The bank statement is empty.');

  // Excel obeys a first line such as "sep=;" and does not show it as a row.
  const sep = /^"?sep=([^\r\n])"?[^\r\n]*(?:\r\n|\r|\n|$)/i.exec(text);
  if (sep) text = text.slice(sep[0].length);

  for (const delimiter of sep ? [sep[1]] : [',', ';', '\t']) {
    const { rows, unclosedQuoteRow } = parseCsv(text, delimiter);
    const headerIndex = rows.findIndex((cells) => {
      const labels = cells.map(fold);
      return Object.values(COLUMNS).every((names) => labels.some((l) => names.includes(l)));
    });
    if (headerIndex === -1) continue;
    if (unclosedQuoteRow) {
      throw new Error(`The bank statement is damaged: a quotation mark opened in row ${unclosedQuoteRow} is never closed.`);
    }

    const header = rows[headerIndex].map(fold);
    const at = {};
    for (const [column, names] of Object.entries(COLUMNS)) {
      const found = header.flatMap((label, i) => (names.includes(label) ? [i] : []));
      if (found.length > 1) throw new Error(`The bank statement has more than one "${column}" column.`);
      at[column] = found[0];
    }

    const result = [];
    for (let i = headerIndex + 1; i < rows.length; i++) {
      const cells = rows[i];
      if (cells.every((c) => !c.trim())) continue;
      result.push({
        row: i + 1,
        date: cells[at.date] ?? '',
        description: cells[at.description] ?? '',
        amount: cells[at.amount] ?? '',
        // An unquoted comma, as in 1,150.00, moves the cells: the amount would read as 1.
        broken: cells.slice(header.length).some((c) => c.trim()),
      });
    }
    return result;
  }
  throw new Error(
    'The bank statement has no header row with date, description and amount (or التاريخ، الوصف، المبلغ). ' +
      'If Arabic text looks wrong in the file, save it as "CSV UTF-8".',
  );
}

/** One entry per Excel row: blank lines count, line breaks inside quotes do not. */
function parseCsv(text, delimiter) {
  const rows = [];
  let cells = [];
  let cell = '';
  let quoted = false;
  let quoteRow = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && cell === '') {
      quoted = true;
      quoteRow = rows.length + 1;
    } else if (c === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      rows.push([...cells, cell]);
      cells = [];
      cell = '';
    } else {
      cell += c;
    }
  }
  if (cell !== '' || cells.length) rows.push([...cells, cell]);
  return { rows, unclosedQuoteRow: quoted ? quoteRow : 0 };
}

// ------------------------------------------------------------------- amounts

/** Whole halalas, negative for money going out, or null when it cannot be read with certainty. */
function parseAmount(text) {
  let s = fold(text)
    .replace(/\s/g, '')
    .replace(/٫/g, '.')
    .replace(/[٬،]/g, ',')
    .replace(/SAR|SR|ر\.?س\.?|ر[يی]ال(?:سعودي)?|\u20C1/g, '');
  if (s === '-') return 0; // how Excel's accounting format shows zero

  let negative = false;
  s = s.replace(/^\((.*)\)$/, (_, inner) => ((negative = true), inner));
  s = s.replace(/(?:DR|مدين)$/, () => ((negative = true), '')).replace(/(?:CR|دائن)$/, '');
  s = s.replace(/^-|-$/, () => ((negative = true), '')).replace(/^\+/, '');

  const point = /^(\d*|\d{1,3}(?:,\d{3})+)(?:\.(\d*))?$/.exec(s); // 1150.00  1,150.00  1,150
  const comma = /^(\d+|\d{1,3}(?:\.\d{3})+),(\d{1,2})$/.exec(s); // 1150,00  1.150,00
  const [, whole, fraction = ''] = point ?? comma ?? [];
  if (whole === undefined || !(whole + fraction)) return null;
  if (/^[1-9]\d{0,2}\.\d{3}$/.test(s)) return null; // 1.150 is 1150 in some files and 1.15 in others
  if (/[1-9]/.test(fraction.slice(2))) return null; // smaller than a halala

  const halalas = Number(whole.replace(/[.,]/g, '') + fraction.slice(0, 2).padEnd(2, '0'));
  if (!Number.isSafeInteger(halalas)) return null;
  return negative && halalas ? -halalas : halalas;
}

const money = (halalas) =>
  `${(halalas / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SAR`;

// ------------------------------------------------------- names in descriptions
//
// Text is cut into runs of digits, Arabic letters and other letters. An invoice
// number is a sequence of runs, so INV-1042, inv 1042 and INV1042 are the same
// name, and INV-104 is never found inside INV-1042.

const RUNS = /\d+|[\p{L}&&\p{Script=Arabic}]+|[\p{L}--\p{Script=Arabic}]+/gv;
const INSIDE_NUMBER = /^[\s\-_\/\\.#:]{0,3}$/;
const INVOICE_WORD = /^(?:INVOICES?|INVS?|(?:و|ب|ل|ال)*(?:فاتوره|فواتير))$/;
const NUMBER_WORD = /^(?:NO|NOS|NR|NUM|NUMBERS?|رقم|ارقام)$/;
const isDigits = (run) => run !== undefined && /^\d/.test(run);
const isLatin = (run) => run !== undefined && !/^[\d\p{Script=Arabic}]/u.test(run);
const keyOf = (runs) => runs.join(' ');

/** One spelling for comparing: Latin digits, capitals, plain dashes, no invisible marks, unified Arabic letters. */
function fold(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/[\p{Cf}\p{Mn}\u0640]/gu, '')
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660)
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0)
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toUpperCase()
    .trim();
}

function indexInvoices(invoices) {
  if (!Array.isArray(invoices)) throw new TypeError('The unpaid invoices must be given as a list.');
  const list = invoices.map((invoice) => {
    const { number, customer, amount } = invoice ?? {};
    if (!String(number ?? '').trim()) throw new TypeError('An invoice has no number.');
    if (typeof amount !== 'number' || !Number.isFinite(amount)) {
      throw new TypeError(`Invoice ${number} has no valid amount.`);
    }
    // toPrecision removes floating point noise, so 1.005 and 0.1 + 0.2 round as written.
    const halalas = Math.round(Number((amount * 100).toPrecision(15)));
    return { number, halalas, customer: fold(customer).replace(/\s+/g, ' '), customerName: customer, runs: fold(number).match(RUNS) ?? [] };
  });

  const byDigits = []; // [ending digits, invoice]: INV-2026-001 is found by "001" and "2026 001"
  const prefixes = new Map(); // "INV" -> lengths of the digits that follow it
  for (const invoice of list) {
    const { runs } = invoice;
    for (let i = runs.length - 1; i >= 0 && isDigits(runs[i]); i--) byDigits.push([keyOf(runs.slice(i)), invoice]);
    const firstDigits = runs.findIndex(isDigits);
    if (firstDigits > 0) {
      const prefix = keyOf(runs.slice(0, firstDigits));
      prefixes.set(prefix, (prefixes.get(prefix) ?? new Set()).add(runs[firstDigits].length));
    }
  }
  const endings = groupBy(byDigits, ([digits]) => digits);
  return {
    list,
    byKey: groupBy(list.filter((i) => i.runs.length), (i) => keyOf(i.runs)),
    byEnding: new Map([...endings].map(([digits, pairs]) => [digits, pairs.map(([, invoice]) => invoice)])),
    prefixes,
    maxRuns: list.reduce((max, i) => Math.max(max, i.runs.length), 0),
    customers: [...new Map(list.filter((i) => i.customer.length > 2).map((i) => [i.customer, i.customerName]))].sort(
      (a, b) => b[0].length - a[0].length,
    ),
  };
}

/** The invoices a description names, or why that is unclear. */
function findInvoices(description, halalas, book) {
  const text = fold(description);
  const found = [...text.matchAll(RUNS)];
  const runs = found.map((m) => m[0]);
  const end = (i) => found[i].index + runs[i].length;
  const gap = (i) => (i + 1 < runs.length ? text.slice(end(i), found[i + 1].index) : null); // after run i
  const textOf = (from, to) => text.slice(found[from].index, end(to));
  const isThisAmount = (from, to) => parseAmount(textOf(from, to)) === halalas;

  const named = new Set();
  let unclear = null;
  const unknown = (from, to) => {
    unclear ??= `It mentions ${textOf(from, to)}, which is not one of the unpaid invoices.`;
  };
  /** Adds the invoice when there is exactly one; returns it. */
  const add = (options, from, to) => {
    if (options.length > 1) unclear ??= `It mentions ${textOf(from, to)}, which fits ${options.length} unpaid invoices.`;
    named.add(options[0]);
    return options[0];
  };
  /** Last of the digit runs joined to run i, as in 24/12/2026. */
  const joinedDigits = (i, joiner = /^[-\/._]$/) => {
    while (isDigits(runs[i + 1]) && joiner.test(gap(i))) i++;
    return i;
  };
  /** Digits that take the place of the ending of a named invoice: "INV-1042, 1043". */
  const sibling = (invoice, digits) => {
    if (digits.length > invoice.runs.length) return undefined;
    return book.byKey.get(keyOf([...invoice.runs.slice(0, -digits.length), ...digits]));
  };

  /** Reads on after a named invoice ending at run `last`; returns the next run to look at. */
  const readList = (invoice, last) => {
    for (;;) {
      let next = last + 1;
      const and = /^(?:و|AND)$/.test(runs[next] ?? '');
      if (and) next++;
      if (!isDigits(runs[next])) return last + 1;
      const between = gap(next - 1);
      const glued = !and && /^[-\/._]$/.test(between);
      if (!/^[\s,،;&+\/\-._]*$/.test(between)) return last + 1;
      const sameLength = runs[next].length === invoice.runs.at(-1).length;
      const listed = and || /[,،;&+\/]/.test(between);
      const to = joinedDigits(next);
      const pieces = runs.slice(next, to + 1);

      if (glued || listed || sameLength) {
        const whole = sibling(invoice, pieces);
        const each = whole ? [whole] : pieces.map((p) => sibling(invoice, [p]));
        if (each.every(Boolean)) {
          for (const options of each) add(options, next, to);
          last = to;
          continue;
        }
      }
      if (glued) unknown(Math.max(0, last - invoice.runs.length + 1), to); // INV-1042-7 is another number
      else if (listed && sameLength && to === next && !isThisAmount(next, to)) unknown(next, to);
      return to + 1;
    }
  };

  const startsKnownNumber = (i) => {
    for (let n = Math.min(book.maxRuns, runs.length - i); n > 0; n--) {
      const options = book.byKey.get(keyOf(runs.slice(i, i + n)));
      if (!options) continue;
      let insideNumber = true;
      for (let k = i; k < i + n - 1; k++) insideNumber &&= INSIDE_NUMBER.test(gap(k));
      if (insideNumber) return { options, last: i + n - 1 };
    }
    return null;
  };

  /** Digits after a known prefix, as in INV-9999; returns the index of the digits. */
  const startsUnknownNumber = (i) => {
    for (const [prefix, lengths] of book.prefixes) {
      const parts = prefix.split(' ');
      const digits = i + parts.length;
      if (!isDigits(runs[digits]) || !INSIDE_NUMBER.test(gap(digits - 1))) continue;
      const start = keyOf(runs.slice(i, digits));
      // A short prefix is also part of ordinary bank codes (SA of an IBAN), so there the length must fit too.
      if (prefix.length > 2 ? start.endsWith(prefix) : start === prefix && lengths.has(runs[digits].length)) return digits;
    }
    return -1;
  };

  let i = 0;
  while (i < runs.length) {
    const known = startsKnownNumber(i);
    if (known) {
      const { options, last } = known;
      if (runs.slice(i, last + 1).every(isDigits)) {
        // A number of digits only must stand alone: not part of a date, a time or an amount.
        const to = joinedDigits(last, /^[-\/._:,]$/);
        const pieces = runs.slice(last + 1, to + 1);
        const isPart = pieces.length > 0 && !pieces.every((p) => sibling(options[0], [p]));
        if (isPart || (gap(last) === '' && isLatin(runs[last + 1]))) {
          if (pieces.length && !textOf(i, to).includes(':') && pieces.every((p) => p.length === runs[last].length)) unknown(i, to);
          i = to + 1;
          continue;
        }
      } else if (
        (gap(last) === '' && isLatin(runs[last + 1])) ||
        (gap(last) === '' && isDigits(runs[last + 1])) ||
        (gap(last) === '-' && isLatin(runs[last + 1]) && runs[last + 1].length === 1)
      ) {
        unknown(i, last + 1); // INV-1042B is another number
        i = last + 2;
        continue;
      }
      i = readList(add(options, i, last), last);
      continue;
    }

    if (isDigits(runs[i])) {
      i = joinedDigits(i, /^[-\/._:,]$/) + 1;
      continue;
    }

    const unknownDigits = startsUnknownNumber(i);
    if (unknownDigits !== -1) {
      const to = joinedDigits(unknownDigits);
      unknown(i, to);
      i = to + 1;
      continue;
    }

    if (INVOICE_WORD.test(runs[i])) {
      // "invoice no. 1042", "فاتورة رقم 1042"
      const digits = NUMBER_WORD.test(runs[i + 1] ?? '') ? i + 2 : i + 1;
      if (isDigits(runs[digits]) && INSIDE_NUMBER.test(gap(digits - 1))) {
        const to = joinedDigits(digits);
        const pieces = runs.slice(digits, to + 1);
        const whole = book.byEnding.get(keyOf(pieces));
        const each = whole ? [whole] : pieces.map((p) => book.byEnding.get(p));
        if (each.every(Boolean)) {
          const invoicesHere = each.map((options) => add(options, digits, to));
          i = readList(invoicesHere.at(-1), to);
        } else {
          if (!isThisAmount(digits, to)) unknown(digits, to);
          i = to + 1;
        }
        continue;
      }
    }
    i++;
  }
  return { named: [...named], unclear };
}

/** The name of another customer in the description, when it is not the one on the invoice. */
function findOtherCustomer(description, invoice, book) {
  const text = fold(description).replace(/\s+/g, ' ');
  const isWordPart = (char) => char !== undefined && /[\p{L}\d]/u.test(char);
  for (const [customer, name] of book.customers) {
    for (let at = text.indexOf(customer); at !== -1; at = text.indexOf(customer, at + 1)) {
      if (isWordPart(text[at - 1]) || isWordPart(text[at + customer.length])) continue;
      return customer === invoice.customer ? null : name;
    }
  }
  return null;
}

function groupBy(items, keyFor) {
  const groups = new Map();
  for (const item of items) {
    const key = keyFor(item);
    if (groups.has(key)) groups.get(key).push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
