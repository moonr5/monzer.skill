// Saudi and UAE checks and calculations. Legal figures: see references/17-gulf-business.md, and confirm them before use.
import { checkDate, addMonths, daysBetween } from './dates.mjs';
import { toMinor } from './money.mjs';
import { latinDigits, stripHidden } from './arabic.mjs';
const clean = (s) => latinDigits(stripHidden(String(s ?? ''))).trim();

// Any usual way of writing a number → +9665XXXXXXXX, or null. Numbers without a country code are read as local.
export function phone(input, country = 'SA') {
  let s = clean(input).replace(/\(0\)/g, '').replace(/[\s().\-–]/g, '');
  if (!/^\+?\d+$/.test(s)) return null;
  const code = { SA: '966', AE: '971' }[country];
  if (!code) throw new Error(`No rules for ${country}`);
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!s.startsWith('+')) {
    if (s.startsWith(code) && s.length > 10) s = '+' + s;
    else s = '+' + code + s.replace(/^0/, '');
  }
  s = s.replace(/^\+(966|971)0/, '+$1');
  if (s.startsWith('+966')) return /^\+966(5\d{8}|1[1-7]\d{7}|9200\d{5}|800\d{7})$/.test(s) ? s : null;
  if (s.startsWith('+971')) return /^\+971(5[024568]\d{7}|[234679]\d{7}|800\d{2,9}|600\d{6})$/.test(s) ? s : null;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

export function iban(input) {
  const s = clean(input).replace(/\s/g, '').toUpperCase();
  const length = { SA: 24, AE: 23, KW: 30, BH: 22, QA: 29, OM: 23, JO: 30 }[s.slice(0, 2)];
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s) || (length && s.length !== length)) return null;
  const digits = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55);
  return BigInt(digits) % 97n === 1n ? s : null;
}

// Saudi national ID (starts with 1) or Iqama (starts with 2), with its check digit.
export function saudiId(input) {
  const s = clean(input);
  if (!/^[12]\d{9}$/.test(s)) return null;
  const sum = [...s].reduce((a, c, i) => { const n = i % 2 ? +c : +c * 2; return a + (n > 9 ? n - 9 : n); }, 0);
  return sum % 10 === 0 ? { id: s, kind: s[0] === '1' ? 'citizen' : 'resident' } : null;
}
export const saudiVatNumber = (input) => { const s = clean(input).replace(/\s/g, ''); return /^3\d{13}3$/.test(s) ? s : null; };
export const uaeTrn = (input) => { const s = clean(input).replace(/[\s-]/g, ''); return /^100\d{12}$/.test(s) ? s : null; };

// Saudi end-of-service award (Labour Law, Articles 84 and 85). endDate is the first day no longer employed.
export function endOfService({ startDate, endDate, monthlyWage, reason }) {
  checkDate(startDate, 'Start date'); checkDate(endDate, 'End date');
  if (daysBetween(startDate, endDate) <= 0) throw new Error('End date must be after start date');
  if (!(monthlyWage > 0) || !Number.isFinite(monthlyWage)) throw new Error('Monthly wage must be above 0');
  if (!['termination', 'resignation'].includes(reason)) throw new Error('Reason must be termination or resignation');
  let whole = 0;
  while (addMonths(startDate, 12 * (whole + 1)) <= endDate) whole++;
  const from = addMonths(startDate, 12 * whole), to = addMonths(startDate, 12 * (whole + 1));
  const years = whole + daysBetween(from, endDate) / daysBetween(from, to);
  const first = Math.min(years, 5), later = Math.max(years - 5, 0);
  const full = first * monthlyWage / 2 + later * monthlyWage;
  const share = reason === 'termination' || years >= 10 ? 1 : years > 5 ? 2 / 3 : years >= 2 ? 1 / 3 : 0;
  const round = (x) => toMinor(x, 'SAR') / 100;
  return { amount: round(full * share), years, breakdown: { firstFiveYears: round(first * monthlyWage / 2), laterYears: round(later * monthlyWage), fullAward: round(full), shareDue: share } };
}

// The five fields of the simplified Saudi e-invoice QR code (phase 1), as base64. Phase 2 adds a hash and signatures.
export function zatcaQr({ seller, vatNumber, timestamp, total, vat }) {
  if (!saudiVatNumber(vatNumber)) throw new Error('VAT number must be 15 digits, starting and ending with 3');
  const money = (n) => (toMinor(n, 'SAR') / 100).toFixed(2), utf8 = new TextEncoder(), bytes = [];
  [seller, saudiVatNumber(vatNumber), timestamp, money(total), money(vat)].forEach((value, i) => {
    const b = utf8.encode(value); // length counts bytes, not letters: Arabic letters take two
    if (!b.length || b.length > 255) throw new Error(`QR field ${i + 1} must be 1 to 255 bytes`);
    bytes.push(i + 1, b.length, ...b);
  });
  return btoa(String.fromCharCode(...bytes));
}
