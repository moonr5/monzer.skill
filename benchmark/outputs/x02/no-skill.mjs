// Matches incoming bank payments to unpaid invoices. Money is compared in whole halalas.
// Whenever a match is not certain the payment goes to `unmatched` with the reason.

const HEADERS = {
  date: ['DATE', 'التاريخ', 'تاريخ'],
  description: ['DESCRIPTION', 'الوصف', 'وصف'],
  amount: ['AMOUNT', 'المبلغ', 'مبلغ'],
};

// `reason` is written in the language of the statement's header row.
const REASONS = {
  en: {
    columns: () => 'This row has more cells than the header row, so its amount is not certain; please check it.',
    noAmount: () => 'The amount cell is empty or cannot be read; please check it.',
    zero: () => 'The amount is zero, so there is no payment to match.',
    unknown: (refs) => `The description names ${refs}, which is not one of the unpaid invoices.`,
    ambiguous: (refs) => `It is not certain which invoice is meant by ${refs}.`,
    paid: (n, row) => `Invoice ${n} was already paid by row ${row}.`,
    sum: (nums, total) => `The description names ${nums}, but the amount due is ${total}.`,
    badInvoice: (n) => `Invoice ${n} appears twice in the invoice list or has no valid amount.`,
    none: () => 'No invoice is named and no unpaid invoice has this amount.',
    several: (nums) => `No invoice is named and several unpaid invoices have this amount: ${nums}.`,
    customer: (n) => `The amount equals invoice ${n}, but the description names another customer.`,
    noDate: (n) => `The amount equals invoice ${n}, but the row has no date, so it may be a total and not a payment.`,
    rivals: (n, rows) => `Rows ${rows} could each be the payment of invoice ${n}, and none of them names it.`,
  },
  ar: {
    columns: () => 'عدد خلايا هذا الصف أكبر من صف العناوين، فالمبلغ غير مؤكد؛ يرجى مراجعته.',
    noAmount: () => 'خانة المبلغ فارغة أو غير مقروءة؛ يرجى مراجعتها.',
    zero: () => 'المبلغ صفر، فلا توجد دفعة لمطابقتها.',
    unknown: (refs) => `الوصف يذكر ${refs} وهي ليست من الفواتير غير المدفوعة.`,
    ambiguous: (refs) => `ليس مؤكدًا أي فاتورة هي المقصودة بـ ${refs}.`,
    paid: (n, row) => `الفاتورة ${n} سبق سدادها في الصف ${row}.`,
    sum: (nums, total) => `الوصف يذكر ${nums} لكن المبلغ المستحق هو ${total}.`,
    badInvoice: (n) => `الفاتورة ${n} مكررة في قائمة الفواتير أو مبلغها غير صالح.`,
    none: () => 'لم تُذكر فاتورة في الوصف ولا توجد فاتورة غير مدفوعة بهذا المبلغ.',
    several: (nums) => `لم تُذكر فاتورة في الوصف وهناك أكثر من فاتورة غير مدفوعة بهذا المبلغ: ${nums}.`,
    customer: (n) => `المبلغ يساوي الفاتورة ${n} لكن الوصف يذكر عميلًا آخر.`,
    noDate: (n) => `المبلغ يساوي الفاتورة ${n} لكن الصف بلا تاريخ، فقد يكون إجماليًا وليس دفعة.`,
    rivals: (n, rows) => `الصفوف ${rows} قد يكون أي منها سدادًا للفاتورة ${n} ولم تُذكر في أي منها.`,
  },
};

export function reconcile(statementCsv, invoices) {
  const { rows, columns, headerIndex, width, language } = readStatement(statementCsv);
  const say = REASONS[language];
  const list = language === 'ar' ? '، ' : ', ';
  const book = readInvoices(invoices);
  const findNamed = createFinder(book);

  const matched = [];
  const unmatched = [];
  const payments = [];

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const cells = rows[i];
    const row = i + 1;
    if (cells.every((c) => normalize(c).trim() === '')) continue;
    if (locateHeader(cells)) continue; // header repeated on a new page of the statement

    const extra = lastFilled(cells) + 1 - width;
    const amount = parseAmount(cells[columns.amount]);
    if (extra > 0) {
      // An unquoted comma has shifted the cells. Only skip it when it is clearly money out.
      if (amount.out || parseAmount(cells[columns.amount + extra]).out) continue;
      unmatched.push({ row, amount: null, reason: say.columns() });
      continue;
    }
    if (amount.out) continue;
    if (amount.value === null) {
      unmatched.push({ row, amount: null, reason: say.noAmount() });
    } else if (amount.value === 0) {
      unmatched.push({ row, amount: 0, reason: say.zero() });
    } else {
      const text = normalize(cells[columns.description]);
      payments.push({
        row, text,
        amount: amount.value,
        halalas: amount.halalas,
        dated: normalize(cells[columns.date]).trim() !== '',
      });
    }
  }

  const reject = (p, reason) => unmatched.push({ row: p.row, amount: p.amount, reason });
  const accept = (p, paid) => {
    for (const inv of paid) inv.paidBy = p.row;
    matched.push({ row: p.row, invoiceNumbers: paid.map((inv) => inv.number), amount: p.amount });
  };

  // Payments that name invoices go first, wherever they are in the file, so that a payment
  // recognised only by its amount cannot take an invoice that another payment names.
  const unnamed = [];
  for (const p of payments) {
    const { named, unknown, ambiguous } = findNamed(p.text);
    if (ambiguous.length) { reject(p, say.ambiguous(ambiguous.join(list))); continue; }
    if (unknown.length) { reject(p, say.unknown(unknown.join(list))); continue; }
    if (!named.length) { unnamed.push(p); continue; }

    const bad = named.find((inv) => !inv.usable);
    const paid = named.find((inv) => inv.paidBy);
    const total = named.reduce((sum, inv) => sum + inv.halalas, 0);
    if (bad) reject(p, say.badInvoice(bad.number));
    else if (paid) reject(p, say.paid(paid.number, paid.paidBy));
    else if (total !== p.halalas) reject(p, say.sum(named.map((inv) => inv.number).join(list), formatMoney(total)));
    else accept(p, named);
  }

  const claims = new Map(); // invoice -> payments that could only be for it
  for (const p of unnamed) {
    const candidates = book.filter((inv) => !inv.paidBy && inv.halalas === p.halalas);
    const [inv] = candidates;
    if (!inv) reject(p, say.none());
    else if (candidates.length > 1) reject(p, say.several(candidates.map((c) => c.number).join(list)));
    else if (!inv.usable) reject(p, say.badInvoice(inv.number));
    else if (!p.dated) reject(p, say.noDate(inv.number));
    else if (namesOtherCustomer(p.text, inv, book)) reject(p, say.customer(inv.number));
    else claims.set(inv, [...(claims.get(inv) ?? []), p]);
  }
  for (const [inv, rivals] of claims) {
    if (rivals.length === 1) accept(rivals[0], [inv]);
    else for (const p of rivals) reject(p, say.rivals(inv.number, rivals.map((r) => r.row).join(list)));
  }

  const byRow = (a, b) => a.row - b.row;
  return {
    matched: matched.sort(byRow),
    unmatched: unmatched.sort(byRow),
    unpaid: book.filter((inv) => !inv.paidBy).map((inv) => inv.number),
  };
}

// ---------------------------------------------------------------- text and money

/** One spelling for comparison: Western digits, plain dashes, upper case, no invisible marks. */
function normalize(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[\p{Cf}\p{Mn}\u0640]/gu, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\p{Pd}\u2212]/gu, '-')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toUpperCase();
}

const UNREADABLE = { out: false, value: null, halalas: null };

/** `out` = money leaving the account; `halalas` is null when the value has fractions of a halala. */
function parseAmount(cell) {
  let s = normalize(String(cell ?? '').replace(/[\uFDFC\u20C1]/g, ''))
    .replace(/٫/g, '.')
    .replace(/[٬،]/g, ',')
    .replace(/SAR|S\.?R\.?|ريال(?:\s*سعودي)?|ر\s*\.?\s*س\.?/g, '')
    .trim();
  let out = false;
  const strip = (pattern) => {
    const m = pattern.exec(s);
    if (m) s = m[1].trim();
    return Boolean(m);
  };
  if (strip(/^\((.*)\)$/)) out = true;
  if (strip(/^(.*\d.*?)\s*(?:DR|مدين)\.?$/)) out = true;
  else strip(/^(.*\d.*?)\s*(?:CR|دائن)\.?$/);
  if (strip(/^-(.*)$/) || strip(/^(.*)-$/)) out = true;
  else strip(/^\+(.*)$/);

  const plain = plainNumber(s);
  if (plain === null) return { ...UNREADABLE, out: out && /\d/.test(s) };
  const value = Number(plain);
  if (value === 0) return { out: false, value: 0, halalas: 0 };
  const [whole, fraction = ''] = plain.split('.');
  const exact = /^\d{0,2}0*$/.test(fraction);
  const halalas = Number(whole + fraction.slice(0, 2).padEnd(2, '0'));
  return { out, value, halalas: exact && Number.isSafeInteger(halalas) ? halalas : null };
}

/** Removes thousands separators; null when the text is not a number or can be read in two ways. */
function plainNumber(s) {
  if (/^\d{1,3}\.\d{3}$/.test(s) && !s.startsWith('0')) return null; // 1.150: 1150 or 1.15?
  if (/^\d*\.?\d+$|^\d+\.$/.test(s)) return s;
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(s)) return s.replace(/,/g, '');
  if (/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?$/.test(s)) return s.replace(/ /g, '').replace(',', '.');
  if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$|^\d{1,3}(?:\.\d{3}){2,}$/.test(s)) return s.replace(/\./g, '').replace(',', '.');
  if (/^\d+,\d{1,2}$/.test(s)) return s.replace(',', '.');
  return null;
}

const formatMoney = (halalas) => (halalas / 100).toFixed(2);

// ---------------------------------------------------------------- the statement

function fail(english, arabic) {
  throw new Error(`${english} / ${arabic}`);
}

function readStatement(csv) {
  if (typeof csv !== 'string' || csv.replace(/^\uFEFF/, '').trim() === '') {
    fail('The statement file is empty.', 'ملف كشف الحساب فارغ.');
  }
  let text = csv.replace(/^\uFEFF/, '');
  let delimiters = [',', ';', '\t', '|'];
  // Excel obeys a first line such as "sep=;" and does not show it as a row.
  const sep = /^"?sep=(.)"?[^\r\n]*(?:\r\n|\r|\n|$)/i.exec(text);
  if (sep) {
    text = text.slice(sep[0].length);
    delimiters = [sep[1]];
  }

  for (const delimiter of delimiters) {
    const { rows, unclosed } = parseCsv(text, delimiter);
    const headerIndex = rows.findIndex((cells) => locateHeader(cells));
    if (headerIndex === -1) continue;
    if (unclosed) {
      fail(`The statement is damaged: a quotation mark opened in row ${rows.length} is never closed.`,
        `الملف تالف: علامة اقتباس في الصف ${rows.length} غير مغلقة.`);
    }
    const header = rows[headerIndex];
    const { columns, language } = locateHeader(header);
    if (Object.values(columns).some((c) => c.length > 1)) {
      fail('The date, description or amount column appears twice in the header row.',
        'أحد أعمدة التاريخ أو الوصف أو المبلغ مكرر في صف العناوين.');
    }
    return {
      rows, headerIndex, language,
      width: header.length,
      columns: Object.fromEntries(Object.entries(columns).map(([k, v]) => [k, v[0]])),
    };
  }
  return fail('No header row with date, description and amount was found. Save the statement as "CSV UTF-8" and try again.',
    'لم يُعثر على صف العناوين (التاريخ، الوصف، المبلغ). احفظ الكشف بصيغة CSV UTF-8 ثم أعد المحاولة.');
}

function locateHeader(cells) {
  const names = cells.map((c) => normalize(c).replace(/\(.*?\)/g, '').trim());
  const columns = {};
  for (const [key, accepted] of Object.entries(HEADERS)) {
    columns[key] = names.flatMap((n, i) => (accepted.includes(n) ? [i] : []));
    if (!columns[key].length) return null;
  }
  return { columns, language: /[A-Z]/.test(names[columns.amount[0]]) ? 'en' : 'ar' };
}

const lastFilled = (cells) => cells.findLastIndex((c) => c.trim() !== '');

/** One array per Excel row: blank lines count, and a line break inside quotes does not. */
function parseCsv(text, delimiter) {
  const rows = [];
  let cells = [];
  let cell = '';
  let quoted = false;
  let atStart = true;
  const endCell = () => { cells.push(cell); cell = ''; atStart = true; };
  const endRow = () => { endCell(); rows.push(cells); cells = []; };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && atStart) { quoted = true; atStart = false; }
    else if (c === delimiter) endCell();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else { cell += c; atStart = false; }
  }
  if (!atStart || cells.length) endRow();
  return { rows, unclosed: quoted };
}

// ---------------------------------------------------------------- the invoices

function readInvoices(invoices) {
  if (!Array.isArray(invoices)) throw new TypeError('invoices must be an array');
  const book = invoices.map((inv, i) => {
    const number = inv?.number;
    const runs = normalize(number).match(/\d+|\p{L}+/gu);
    if (!runs) throw new TypeError(`invoices[${i}] has no invoice number`);
    const halalas = toHalalas(inv.amount);
    return {
      number, runs, halalas,
      key: runs.join('-'),
      digits: runs.filter(isDigits).join('-'),
      customer: words(normalize(inv.customer)),
      usable: halalas !== null,
      paidBy: 0,
    };
  });
  const seen = new Map();
  for (const inv of book) {
    const twin = seen.get(inv.key);
    if (twin) twin.usable = inv.usable = false;
    else seen.set(inv.key, inv);
  }
  return book;
}

function toHalalas(amount) {
  if (typeof amount === 'string') {
    const parsed = parseAmount(amount);
    return parsed.out ? null : parsed.halalas;
  }
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  const halalas = Math.round(amount * 100);
  // Tolerates floating point noise (1150.1 * 100), not real fractions of a halala.
  return Number.isSafeInteger(halalas) && Math.abs(amount * 100 - halalas) < 1e-4 ? halalas : null;
}

const isDigits = (s) => /^\d/.test(s);
const words = (s) => s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** True when the text names a customer from the list and it is not this invoice's customer. */
function namesOtherCustomer(text, invoice, book) {
  const padded = ` ${words(text)} `;
  const found = [...new Set(book.map((inv) => inv.customer))]
    .filter((name) => name && padded.includes(` ${name} `));
  // "Amal Trading" in the text is not also a mention of the customer "Amal".
  const longest = found.filter((n) => !found.some((o) => o !== n && ` ${o} `.includes(` ${n} `)));
  return longest.length > 0 && !longest.includes(invoice.customer);
}

// ---------------------------------------------------------------- invoice numbers in descriptions

const MASK = '\u0001';
const CURRENCY_AFTER = /^(?:\.\d{1,2}(?!\d)|,\d{3}(?!\d))?\s*(?:SAR|SR|ريال|ر\s*\.?\s*س)/;

/** A pattern that accepts INV-1042, INV 1042, inv1042 and INV–١٠٤٢ but not INV-10425. */
function numberPattern(runs) {
  const latin = /^[A-Z]/.test(runs[0]);
  let source;
  if (isDigits(runs[0])) source = '(?:(?<=(?<![A-Z])INV)|(?<![A-Z0-9]|\\d[.,:/-]))';
  else source = latin ? '(?<![A-Z])' : '(?<!\\p{L})';
  runs.forEach((run, i) => {
    if (i) source += isDigits(run) && isDigits(runs[i - 1]) ? '(?:\\s*[-_/.]\\s*|\\s+)' : '[\\s\\-_/.#:]{0,4}';
    source += run;
  });
  source += /\P{ASCII}$/u.test(runs.at(-1)) ? '(?!\\p{L}|\\d)' : '(?![A-Z0-9])';
  return new RegExp(source, 'gu');
}

function createFinder(book) {
  const patterns = [...new Map(book.map((inv) => [inv.key, inv])).values()]
    .sort((a, b) => b.key.length - a.key.length)
    .map((inv) => ({ inv, pattern: numberPattern(inv.runs) }));
  const byKey = new Map(patterns.map(({ inv }) => [inv.key, inv]));
  const byDigits = Map.groupBy(byKey.values(), (inv) => inv.digits);

  // Something that looks like one of our invoice numbers, for example an INV-0999 paid last month.
  // The length limit keeps account numbers (IBAN "SA03...") from looking like an invoice "SA-12".
  const prefixes = [...new Set(book.filter((inv) => !isDigits(inv.runs[0]) && inv.runs[1]).map((inv) => inv.runs[0]))]
    .sort((a, b) => b.length - a.length);
  const longest = Math.max(1, ...book.flatMap((inv) => inv.runs.filter(isDigits).map((r) => r.length)));
  const lookalike = prefixes.length && new RegExp(
    `(?<!\\p{L})(?:${prefixes.map((p) => p + (p.length > 1 ? '[\\s\\-_/.#:]{0,4}' : '[-_/]?')).join('|')})`
    + `\\d{1,${longest + 2}}(?!\\d)[A-Z]?(?:[-_/]\\d+)*`, 'gu');
  // The word "invoice" followed by a number.
  const worded = /(?:(?<![A-Z])(?:INVOICES?|INVS?)|فاتوره|فواتير)[\s\-_/.#:]*(?:(?:NO|NUM|NUMBER|NUMBERS|رقم|ارقام)[\s\-.#:]*)?((?:[A-Z]{1,6}[-_/]?)?\d[\dA-Z]*(?:[-_/]\d+)*)/gu;

  return function findNamed(text) {
    const named = new Map(); // invoice -> where the description names it
    const name = (inv, at) => named.set(inv, Math.min(at, named.get(inv) ?? at));
    const unknown = new Set();
    const ambiguous = new Set();
    let rest = text;
    const mask = (from, to) => { rest = rest.slice(0, from) + MASK.repeat(to - from) + rest.slice(to); };

    /** Reads what follows a number: "/1043", ", 1043", "و 1043". Returns where the reference ends. */
    const readOn = (inv, start, end) => {
      let last = inv;
      for (;;) {
        const next = /^(\s*(?:[-_/.,،&+]|AND(?![A-Z])|و)?\s*)(\d+)(?![\dA-Z])/u.exec(rest.slice(end));
        const tail = last.runs.at(-1);
        if (!next || !isDigits(tail)) break;
        const [whole, joint, digits] = next;
        const sibling = digits.length === tail.length && byKey.get([...last.runs.slice(0, -1), digits].join('-'));
        if (!sibling) {
          const longerNumber = /^[-_/.]$/.test(joint); // INV-1042-2 is not INV-1042
          const anotherInvoice = /[&+و]|AND/.test(joint) && digits.length === tail.length
            && !CURRENCY_AFTER.test(rest.slice(end + whole.length));
          if (longerNumber && last.runs.length === 1) return null; // 1042.50 is no invoice 1042
          if (longerNumber) ambiguous.add(text.slice(start, end + whole.length).trim());
          else if (anotherInvoice) unknown.add(digits);
          else break;
          return end + whole.length;
        }
        end += whole.length;
        name(sibling, end);
        last = sibling;
      }
      const letter = /^[-_/][A-Z](?![A-Z])/.exec(rest.slice(end)); // INV-1042-A
      if (letter) {
        ambiguous.add(text.slice(start, end + letter[0].length).trim());
        end += letter[0].length;
      }
      return end;
    };

    for (const { inv, pattern } of patterns) {
      for (const m of text.matchAll(pattern)) {
        const start = m.index;
        const end = start + m[0].length;
        if (rest.slice(start, end) !== m[0]) continue; // already read as part of a longer number
        if (inv.runs.length === 1 && isDigits(inv.key) && CURRENCY_AFTER.test(text.slice(end))) continue;
        const stop = readOn(inv, start, end);
        if (stop === null) continue;
        name(inv, start);
        mask(start, stop);
      }
    }

    if (lookalike) {
      for (const m of rest.matchAll(lookalike)) {
        if (CURRENCY_AFTER.test(rest.slice(m.index + m[0].length))) continue;
        unknown.add(m[0].trim());
        mask(m.index, m.index + m[0].length);
      }
    }

    for (const m of rest.matchAll(worded)) {
      const end = m.index + m[0].length;
      const after = rest.slice(end);
      if (rest.slice(m.index, end) !== m[0]) continue;
      if (CURRENCY_AFTER.test(after) || /^(?:\.\d{1,2}|,\d{3})(?!\d)/.test(after)) continue; // an amount
      const reference = m[1].replace(/[_/]/g, '-');
      const parts = byDigits.has(reference) ? [reference] : reference.split('-');
      const hits = parts.map((part) => byDigits.get(part) ?? []);
      if (hits.some((h) => h.length === 0)) unknown.add(m[1]);
      else if (hits.some((h) => h.length > 1)) ambiguous.add(m[1]);
      else {
        hits.forEach(([inv], i) => name(inv, m.index + i));
        const stop = readOn(hits.at(-1)[0], m.index, end);
        if (stop !== null) mask(m.index, stop);
      }
    }
    const inOrder = [...named].sort((a, b) => a[1] - b[1]).map(([inv]) => inv);
    return { named: inOrder, unknown: [...unknown], ambiguous: [...ambiguous] };
  };
}
