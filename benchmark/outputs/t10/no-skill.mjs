// CSV import/export of CRM contacts for a Saudi sales team working in Excel.

const COLUMNS = ['name', 'email', 'phone'];

// Accepted header spellings, compared after headerKey().
const HEADERS = {
  name: ['name', 'fullname', 'contactname', 'الاسم', 'اسم', 'الاسمالكامل'],
  email: ['email', 'emailaddress', 'mail', 'البريدالالكتروني', 'البريد', 'الايميل', 'ايميل'],
  phone: ['phone', 'phonenumber', 'mobile', 'mobilenumber', 'الهاتف', 'رقمالهاتف', 'الجوال', 'رقمالجوال', 'جوال'],
};

// Invisible characters that come along when copying from WhatsApp, web pages or
// right-to-left text. (Zero-width joiners are left alone: names may need them.)
const INVISIBLE = /[\u200B\u200E\u200F\u061C\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;

/**
 * @param {string} csvText   CSV saved from Excel (comma, semicolon or tab separated)
 * @param {{name: string, email: string, phone: string}[]} existing  contacts already in the CRM
 * @returns {{added: {name: string, email: string, phone: string}[], skipped: {row: number, reason: string}[]}}
 * @throws {Error} if the header row lacks one of the columns name, email, phone
 */
export function importContacts(csvText, existing = []) {
  const added = [];
  const skipped = [];
  const { rows, unclosedRow } = readTable(String(csvText ?? ''));

  const headerIndex = rows.findIndex((cells) => !isBlank(cells));
  if (headerIndex === -1) return { added, skipped };

  const columns = findColumns(rows[headerIndex]);
  const missing = COLUMNS.filter((c) => columns[c] === -1);
  if (missing.length) {
    throw new Error(`The header row has no column named: ${missing.join(', ')}`);
  }

  // Normalized email / phone -> where it was first seen.
  const seenEmails = new Map();
  const seenPhones = new Map();
  const remember = (email, phone, where) => {
    if (email && !seenEmails.has(email)) seenEmails.set(email, where);
    if (phone && !seenPhones.has(phone)) seenPhones.set(phone, where);
  };
  for (const contact of existing ?? []) {
    const phone = cleanCell(contact?.phone);
    remember(cleanEmail(contact?.email), parsePhone(phone).phone ?? phone, 'a contact already in the CRM');
  }

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const cells = rows[i];
    const row = i + 1;
    if (row === unclosedRow) {
      skipped.push({ row, reason: 'A quotation mark (") is never closed, so this row and everything after it could not be read' });
      continue;
    }
    if (isBlank(cells)) continue;

    const name = cleanCell(cells[columns.name]);
    const email = cleanEmail(cells[columns.email]);
    const rawPhone = cleanCell(cells[columns.phone]);
    const { phone = '', error: phoneError } = rawPhone ? parsePhone(rawPhone) : {};

    const problems = [];
    if (!name) problems.push('Name is missing');
    else if (/\uFFFD/.test(name) || /^[?\s]+$/.test(name)) {
      problems.push('Name is unreadable; save the file from Excel as "CSV UTF-8"');
    }
    if (email && !isEmail(email)) problems.push(`Email is not valid: ${email}`);
    if (phoneError) problems.push(phoneError);
    if (!email && !rawPhone) problems.push('Email and phone are both missing');

    if (!problems.length) {
      const sameEmail = email && seenEmails.get(email);
      const samePhone = phone && seenPhones.get(phone);
      if (sameEmail) problems.push(`Duplicate: same email as ${sameEmail}`);
      if (samePhone) problems.push(`Duplicate: same phone as ${samePhone}`);
    }

    if (problems.length) {
      skipped.push({ row, reason: problems.join('; ') });
    } else {
      added.push({ name, email, phone });
      remember(email, phone, `row ${row}`);
    }
  }
  return { added, skipped };
}

/**
 * CSV for Excel: UTF-8 marker so Arabic is displayed correctly, phones kept as
 * text, and no cell able to run as a formula. Write the result to disk as UTF-8.
 *
 * Excel splits columns on the Windows "list separator". Where that is a
 * semicolon (common with Arabic regional settings) pass { delimiter: ';' }.
 *
 * @param {{name?: string, email?: string, phone?: string}[]} contacts
 * @param {{delimiter?: ',' | ';' | '\t'}} [options]
 * @returns {string}
 */
export function exportContacts(contacts, { delimiter = ',' } = {}) {
  const lines = [COLUMNS.join(delimiter)];
  for (const contact of contacts ?? []) {
    lines.push([
      quote(safeText(contact?.name)),
      quote(safeText(contact?.email)),
      quote(phoneCell(contact?.phone)),
    ].join(delimiter));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- export cells

function safeText(value) {
  const text = String(value ?? '');
  // A leading apostrophe stops Excel from evaluating the cell. The importer removes it.
  return /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(text) ? `'${text}` : text;
}

function phoneCell(value) {
  const text = String(value ?? '').trim();
  // Excel reads +966501234567 as a number, drops the "+" and shows 9.66501E+11.
  // The formula ="+966501234567" keeps it as text, also when the file is saved again.
  return /^\+?\d+$/.test(text) ? `="${text}"` : safeText(text);
}

function quote(text) {
  return /[",;\t\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// ---------------------------------------------------------------- reading CSV

function readTable(text) {
  text = text.replace(/^\uFEFF/, '');
  // "sep=;" is an instruction to Excel, which does not show it as a row.
  const sep = /^sep=([^\r\n])(?:\r\n|\r|\n|$)/i.exec(text);
  if (sep) return parseCsv(text.slice(sep[0].length), sep[1]);

  // Take the separator under which the header has the most of our columns.
  let best = ',';
  let bestScore = 0;
  for (const delimiter of [',', ';', '\t']) {
    const header = parseCsv(text, delimiter, true).rows[0] ?? [];
    const score = Object.values(findColumns(header)).filter((i) => i !== -1).length;
    if (score > bestScore) [best, bestScore] = [delimiter, score];
  }
  return parseCsv(text, best);
}

// One entry per Excel row: a line break inside quotes does not start a new row.
function parseCsv(text, delimiter, firstOnly = false) {
  const rows = [];
  let cells = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delimiter) {
      cells.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      rows.push([...cells, cell]);
      cells = [];
      cell = '';
      if (firstOnly && !isBlank(rows.at(-1))) return { rows: [rows.at(-1)] };
    } else {
      cell += ch;
    }
  }
  if (quoted || cell !== '' || cells.length) rows.push([...cells, cell]);
  if (firstOnly) return { rows: rows.filter((r) => !isBlank(r)) };
  return { rows, unclosedRow: quoted ? rows.length : undefined };
}

function isBlank(cells) {
  return cells.every((cell) => cleanCell(cell) === '');
}

function findColumns(header) {
  const keys = header.map(headerKey);
  return Object.fromEntries(COLUMNS.map((c) => [c, keys.findIndex((k) => HEADERS[c].includes(k))]));
}

function headerKey(cell) {
  return cleanCell(cell).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/[\s_\-.:*]/g, '');
}

// ---------------------------------------------------------------- cell values

function cleanCell(value) {
  let text = String(value ?? '').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  const formulaText = /^="(.*)"$/.exec(text); // ="0501234567", the "keep as text" form
  if (formulaText) text = formulaText[1].replaceAll('""', '"').trim();
  return text.replace(/^'(?=\s*[=+\-@＝＋－＠\d])/, '').trim(); // Excel's "this is text" apostrophe
}

function cleanEmail(value) {
  return cleanCell(value).replace(/^mailto:/i, '').toLowerCase();
}

function isEmail(email) {
  if (email.length > 254) return false;
  const [local, domain, ...rest] = email.split('@');
  if (!local || !domain || rest.length) return false;
  if (/[\s"(),:;<>[\]\\]/.test(local) || /^\.|\.\.|\.$/.test(local)) return false;
  const labels = domain.split('.');
  return labels.length > 1
    && labels.every((l) => /^[\p{L}\p{M}\p{N}-]+$/u.test(l) && !/^-|-$/.test(l))
    && /^(\p{L}[\p{L}\p{M}]+|xn--.+)$/u.test(labels.at(-1));
}

// Numbers after +966: mobiles, landlines, 9200 unified numbers, 800 toll-free.
const SAUDI = /^(5\d{8}|1[1-7]\d{7}|9200\d{5}|800\d{7})$/;
// Gulf numbers whose "+" was dropped by Excel; the length makes them unmistakable.
const GULF = /^(971\d{8,9}|973\d{8}|974\d{8}|965\d{8}|968\d{8})$/;

/** @returns {{phone: string} | {error: string}} */
function parsePhone(raw) {
  const invalid = { error: `Phone is not valid: ${raw}` };
  let text = raw
    .normalize('NFKC')
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660)
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06F0)
    .replace(/[٫]/g, '.');

  // 9.66501E+11: usable only if every digit is still there.
  const scientific = /^(\d)(?:[.,](\d+))?E\+?(\d+)$/i.exec(text);
  if (scientific) {
    const [, lead, decimals = '', exponent] = scientific;
    if (decimals.length !== Number(exponent)) {
      return { error: `Phone was shortened by Excel (${raw}), digits are lost; format the column as Text and enter it again` };
    }
    text = lead + decimals;
  }
  text = text.replace(/^(\d{8,})\.0+$/, '$1'); // number column shown with decimals

  if (/\d{7,}\D*[/,;|،؛\\]\D*\d{7,}/.test(text.replace(/[\s().-]/g, ''))) {
    return { error: `More than one phone in the cell: ${raw}` };
  }

  text = text.replace(/[\s().\-\u2010-\u2015\u2212/]/g, '');
  // In right-to-left cells the "+" is often typed at the end.
  const match = /^(\+?)(\d+)(\+?)$/.exec(text);
  if (!match || (match[1] && match[3])) return invalid;

  const digits = match[2].replace(/^0+/, '');
  const international = Boolean(match[1] || match[3]) || match[2].startsWith('00');

  if (digits.startsWith('966')) {
    const national = digits.slice(3).replace(/^0/, ''); // +966 (0)50 ...
    return SAUDI.test(national) ? { phone: `+966${national}` } : invalid;
  }
  if (/^5\d{8}$/.test(digits)) return { phone: `+966${digits}` };
  if (international) return /^\d{8,15}$/.test(digits) ? { phone: `+${digits}` } : invalid;
  if (SAUDI.test(digits)) return { phone: `+966${digits}` };
  if (GULF.test(match[2])) return { phone: `+${digits}` };
  return invalid;
}
