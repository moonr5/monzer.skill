/**
 * Contact import/export for CSV files prepared in, and opened with, Excel.
 *
 * Import rules
 * - A contact needs a name and at least one of email or phone. A missing email
 *   or phone comes back as ''. A value that is present but wrong skips the row,
 *   so nothing the user typed is dropped silently.
 * - The same email (ignoring case) or the same phone is a duplicate, whether it
 *   is already in the CRM or earlier in the file.
 * - Fully blank rows are ignored, but still counted in row numbers.
 * - A file-level problem (no header, missing column) is reported on row 1.
 */

const COLUMNS = ['name', 'email', 'phone'];
const BOM = '\uFEFF';

// Invisible direction marks that come along when copying from Arabic text.
// ZWJ/ZWNJ are left alone: they affect how letters join.
const INVISIBLE = /[\u200B\u200E\u200F\u061C\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;

// Text that a spreadsheet would run as a formula (also in full-width form).
const FORMULA_START = /^\s*'*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/;

export function importContacts(csvText, existing = []) {
  const added = [];
  const skipped = [];

  const { rows, unclosedRow } = readTable(String(csvText ?? ''));
  const header = (rows[0] ?? []).map((cell) => cleanText(cell).toLowerCase());
  const missing = COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) {
    const reason = rows.every(isBlankRow)
      ? 'The file is empty'
      : `The header row is missing: ${missing.join(', ')}`;
    return { added, skipped: [{ row: 1, reason }] };
  }
  const [nameAt, emailAt, phoneAt] = COLUMNS.map((column) => header.indexOf(column));

  // key -> where that email or phone was first seen
  const seenEmails = new Map();
  const seenPhones = new Map();
  const remember = ({ email, phone }, place) => {
    if (email && !seenEmails.has(emailKey(email))) seenEmails.set(emailKey(email), place);
    if (phone && !seenPhones.has(phone)) seenPhones.set(phone, place);
  };
  for (const contact of existing ?? []) {
    const phone = cleanText(contact?.phone);
    remember({ email: cleanText(contact?.email), phone: parsePhone(phone).phone ?? phone }, 'in the CRM');
  }

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
    const row = i + 1;
    if (isBlankRow(cells)) continue;

    if (row === unclosedRow) {
      skipped.push({ row, reason: 'A quotation mark (") is opened but never closed, so this row and everything after it could not be read' });
      continue;
    }
    if (!isBlankRow(cells.slice(header.length))) {
      skipped.push({ row, reason: 'More values than columns; check for an extra separator in the row' });
      continue;
    }

    const name = cleanText(cells[nameAt]);
    const email = blankIfDash(cleanText(cells[emailAt]));
    const phoneText = blankIfDash(cleanText(cells[phoneAt]));
    const problems = [];

    if (!name) problems.push('Name is missing');
    else if (isDamagedText(name)) problems.push('Name is unreadable; save the file in Excel as "CSV UTF-8" and import it again');

    if (!email && !phoneText) problems.push('Email and phone are both missing');
    if (email && !isEmail(email)) problems.push(`Email is not valid: ${email}`);

    const { phone = '', problem } = phoneText ? parsePhone(phoneText) : {};
    if (problem) problems.push(`${problem}: ${phoneText}`);

    if (problems.length === 0) {
      const emailPlace = email && seenEmails.get(emailKey(email));
      const phonePlace = phone && seenPhones.get(phone);
      if (emailPlace) problems.push(`Duplicate: email is already ${emailPlace}`);
      if (phonePlace) problems.push(`Duplicate: phone is already ${phonePlace}`);
    }

    if (problems.length > 0) {
      skipped.push({ row, reason: problems.join('; ') });
      continue;
    }
    const contact = { name, email, phone };
    added.push(contact);
    remember(contact, `in row ${row}`);
  }

  return { added, skipped };
}

export function exportContacts(contacts) {
  const lines = [COLUMNS.join(',')];
  for (const contact of contacts ?? []) {
    lines.push([textCell(contact?.name), textCell(contact?.email), phoneCell(contact?.phone)].join(','));
  }
  // The BOM makes Excel read the file as UTF-8; without it Arabic is garbled.
  return `${BOM}${lines.join('\r\n')}\r\n`;
}

// ---------------------------------------------------------------- reading CSV

/** Splits the file into rows. rows[n] is what Excel shows as row n + 1. */
function readTable(input) {
  let text = input.startsWith(BOM) ? input.slice(1) : input;

  // Excel obeys a leading "sep=;" line and does not show it as a row.
  const hint = /^"?sep=([^\r\n"])"?(?:\r\n|\r|\n|$)/i.exec(text);
  if (hint) return parseCsv(text.slice(hint[0].length), hint[1]);

  // Excel separates with ";" instead of "," under many regional settings, and
  // with tabs in "Unicode Text". Use the one that splits the header best.
  let best = ',';
  let bestFound = -1;
  for (const separator of [',', ';', '\t']) {
    const cells = (parseCsv(text, separator, 1).rows[0] ?? []).map((cell) => cleanText(cell).toLowerCase());
    const found = COLUMNS.filter((column) => cells.includes(column)).length;
    if (found > bestFound) [best, bestFound] = [separator, found];
  }
  return parseCsv(text, best);
}

/**
 * RFC 4180 parser. A line break inside quotes stays in its cell, so a row here
 * is a row in Excel even when it covers several lines of the file.
 */
function parseCsv(text, separator, maxRows = Infinity) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let atStart = true; // a quote only opens a quoted cell as its first character
  let i = 0;

  const endCell = () => {
    row.push(cell);
    cell = '';
    atStart = true;
  };

  while (i < text.length && rows.length < maxRows) {
    const char = text[i++];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (char === '"' && atStart) {
      quoted = true;
      atStart = false;
    } else if (char === separator) {
      endCell();
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i] === '\n') i++;
      endCell();
      rows.push(row);
      row = [];
    } else {
      cell += char;
      atStart = false;
    }
  }
  if (rows.length < maxRows && (row.length > 0 || !atStart)) {
    endCell();
    rows.push(row);
  }
  return { rows, unclosedRow: quoted ? rows.length : null };
}

function isBlankRow(cells) {
  return cells.every((cell) => cleanText(cell) === '');
}

// ------------------------------------------------------------ cleaning values

function cleanText(value) {
  let text = tidy(value);
  // ="0501234567" is the usual way to keep a value as text in Excel.
  const asText = /^="((?:[^"]|"")*)"$/.exec(text);
  if (asText) text = tidy(asText[1].replaceAll('""', '"'));
  // So is a leading apostrophe, which exportContacts also uses.
  return /^'+[=+\-@\d\u0660-\u0669\u06F0-\u06F9\uFF1D\uFF0B\uFF0D\uFF20]/.test(text) ? text.slice(1) : text;
}

function tidy(value) {
  return String(value ?? '').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}

function blankIfDash(text) {
  return /^[-\u2013\u2014]+$/.test(text) ? '' : text;
}

/** Arabic saved with the wrong encoding arrives as "????" or U+FFFD. */
function isDamagedText(text) {
  return text.includes('\uFFFD') || /^[?\s]+$/.test(text);
}

function emailKey(email) {
  return email.toLowerCase();
}

function isEmail(email) {
  if (email.length > 254) return false;
  const match = /^([^\s@,;:<>()[\]\\"\u060C\u061B]{1,64})@([^\s@]+)$/.exec(email);
  if (!match) return false;
  const [, local, domain] = match;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  const labels = domain.split('.');
  return (
    labels.length >= 2 &&
    labels.every((label) => /^[\p{L}\p{M}\p{N}](?:[\p{L}\p{M}\p{N}-]{0,61}[\p{L}\p{M}\p{N}])?$/u.test(label)) &&
    /^(?:xn--.+|[\p{L}\p{M}]{2,})$/iu.test(labels.at(-1))
  );
}

// --------------------------------------------------------------------- phones

// Saudi numbers without the leading 0: mobiles, landlines by area code,
// 9200 unified business numbers and 800 toll-free numbers.
const SAUDI = /^(?:5\d{8}|1[1-467]\d{7}|9200\d{5}|800\d{7})$/;

// Excel turns a typed +971501234567 into 971501234567. For the Gulf neighbours
// the length makes that unmistakable; other countries need a + or 00.
const GULF_WITHOUT_PLUS = /^(?:971(?:5\d{8}|[2-9]\d{7})|(?:965|968|973|974)\d{8})$/;

/** Returns { phone } in international form, or { problem }. */
function parsePhone(input) {
  const invalid = { problem: 'Phone is not valid' };
  let text = toLatinDigits(input.normalize('NFKC')).replace(/[\u2010-\u2015\u2212]/g, '-');

  // A long number in a narrow column is saved as 9.66501E+11. Unless every
  // digit is there, the rest of the number is gone and must not be guessed.
  const scientific = /^(\d)(?:[.,\u066B](\d+))?E\+?(\d+)$/i.exec(text);
  if (scientific) {
    const [, whole, decimals = '', exponent] = scientific;
    if (decimals.length !== Number(exponent)) {
      return { problem: 'Excel shortened the phone and digits are lost; format the column as Text and enter it again' };
    }
    text = whole + decimals;
  }
  if (/^\d{1,3}(?:,\d{3})+$/.test(text)) text = text.replaceAll(',', ''); // 501,234,567
  text = text.replace(/^(\d+)\.0{1,2}$/, '$1'); // 501234567.00

  text = text.replace('(0)', ''); // +966 (0)50 ...
  if (!/^\+?[\d\s().\-/]+\+?$/.test(text)) return invalid;
  // Right-to-left typing can leave the plus at the end: 966501234567+
  const hasPlus = text.includes('+');
  if (/^\+.*\+$/.test(text)) return invalid;
  let digits = text.replace(/\D/g, '');

  const saudi = /^0{0,2}966(\d+)$/.exec(digits);
  if (saudi) {
    const national = saudi[1].replace(/^0/, '');
    return SAUDI.test(national) ? { phone: `+966${national}` } : invalid;
  }

  if (hasPlus || digits.startsWith('00')) {
    digits = digits.replace(/^00/, '');
    // +501234567 is a Saudi mobile without its country code, not a full number.
    return /^[1-9]\d{7,14}$/.test(digits) && !/^5\d{8}$/.test(digits) ? { phone: `+${digits}` } : invalid;
  }

  const national = digits.replace(/^0/, ''); // Excel drops this 0 from numbers
  if (SAUDI.test(national)) return { phone: `+966${national}` };
  return GULF_WITHOUT_PLUS.test(digits) ? { phone: `+${digits}` } : invalid;
}

function toLatinDigits(text) {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

// ---------------------------------------------------------------- writing CSV

function textCell(value) {
  const text = String(value ?? '');
  // Names come from outside. The apostrophe stops Excel running one as a
  // formula; importContacts removes it again.
  return quote(FORMULA_START.test(text) ? `'${text}` : text);
}

function phoneCell(value) {
  const text = String(value ?? '').trim();
  // As a plain value Excel would make this a number: the + disappears and it
  // shows as 9.66501E+11. ="..." keeps it as text. Digits only, so it is safe.
  return /^\+?\d+$/.test(text) ? quote(`="${text}"`) : textCell(text);
}

function quote(text) {
  return /[",;\t\r\n]|^\s|\s$/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
