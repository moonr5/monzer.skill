// Invoice arithmetic and amount parsing for Gulf currencies.
//
// Rounding policy: every line is rounded to the currency's minor unit (half up)
// and the totals are the sums of the rounded lines, so a printed invoice always
// adds up: net + vat === gross on each line and in the totals.
// Arithmetic is done on integers (BigInt), never on binary floating point.

// ISO 4217 minor units that are not 2. Kept explicit because Intl follows CLDR,
// which disagrees with ISO for some currencies (e.g. IQD).
const MINOR_UNITS = new Map([
  ...['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'].map((c) => [c, 3]),
  ...['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']
    .map((c) => [c, 0]),
]);
const KNOWN_CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

function minorUnits(currency) {
  if (typeof currency !== 'string' || !KNOWN_CURRENCIES.has(currency.toUpperCase())) {
    throw new Error(`currency must be an ISO 4217 code such as "SAR", got ${show(currency)}`);
  }
  return MINOR_UNITS.get(currency.toUpperCase()) ?? 2;
}

function show(value) {
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
}

function checkNumber(value, name, max = Infinity) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number, got ${show(value)}`);
  }
  if (value < 0 || value > max) {
    throw new Error(`${name} must be ${max === Infinity ? '0 or more' : `between 0 and ${max}`}, got ${value}`);
  }
  return value;
}

// A non-negative number as an exact fraction { n, d } of its decimal notation: 1.005 -> 1005/1000.
function toFraction(value) {
  const [mantissa, exponent = '0'] = String(value).split('e');
  const [whole, decimals = ''] = mantissa.split('.');
  const scale = decimals.length - Number(exponent);
  const digits = BigInt(whole + decimals);
  return scale >= 0 ? { n: digits, d: 10n ** BigInt(scale) } : { n: digits * 10n ** BigInt(-scale), d: 1n };
}

// n / d rounded half up, for non-negative n.
const divideRounded = (n, d) => (2n * n + d) / (2n * d);

/**
 * @param {{ currency: string, pricesIncludeVat: boolean, lines: Array<{ description?: string,
 *   quantity: number, unitPrice: number, discountPercent?: number, vatRate: number }> }} invoice
 * @returns {{ lines: Array<{ net: number, vat: number, gross: number }>, net: number, vat: number, gross: number }}
 * @throws {Error} on an unknown currency, no lines, or missing, non-numeric, negative or out-of-range values
 */
export function calculateInvoice(invoice) {
  if (invoice === null || typeof invoice !== 'object') throw new Error('invoice must be an object');
  const { currency, pricesIncludeVat, lines } = invoice;
  const unitsPerCurrency = 10 ** minorUnits(currency);
  // No default: guessing wrong would silently change what the customer pays.
  if (typeof pricesIncludeVat !== 'boolean') throw new Error('pricesIncludeVat must be true or false');
  if (!Array.isArray(lines) || lines.length === 0) throw new Error('lines must be a non-empty array');

  const toCurrency = ({ net, vat, gross }) => {
    if (gross > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('invoice amount is too large to represent exactly');
    return {
      net: Number(net) / unitsPerCurrency,
      vat: Number(vat) / unitsPerCurrency,
      gross: Number(gross) / unitsPerCurrency,
    };
  };

  const total = { net: 0n, vat: 0n, gross: 0n };
  const resultLines = [];
  for (let i = 0; i < lines.length; i++) {
    const amounts = calculateLine(lines[i], `lines[${i}]`, BigInt(unitsPerCurrency), pricesIncludeVat);
    total.net += amounts.net;
    total.vat += amounts.vat;
    total.gross += amounts.gross;
    resultLines.push(toCurrency(amounts));
  }
  return { lines: resultLines, ...toCurrency(total) };
}

// Amounts of one line in minor units (halalas, fils, baisa).
function calculateLine(line, name, unitsPerCurrency, pricesIncludeVat) {
  if (line === null || typeof line !== 'object') throw new Error(`${name} must be an object`);
  const quantity = toFraction(checkNumber(line.quantity, `${name}.quantity`));
  const price = toFraction(checkNumber(line.unitPrice, `${name}.unitPrice`));
  const discount = toFraction(checkNumber(line.discountPercent ?? 0, `${name}.discountPercent`, 100));
  const rate = toFraction(checkNumber(line.vatRate, `${name}.vatRate`, 100));

  // The unit price is not rounded on its own; only the discounted line amount is.
  const amount = divideRounded(
    quantity.n * price.n * (100n * discount.d - discount.n) * unitsPerCurrency,
    quantity.d * price.d * 100n * discount.d,
  );

  if (pricesIncludeVat) {
    const vat = divideRounded(amount * rate.n, 100n * rate.d + rate.n);
    return { net: amount - vat, vat, gross: amount };
  }
  const vat = divideRounded(amount * rate.n, 100n * rate.d);
  return { net: amount, vat, gross: amount + vat };
}

// Currency names accepted next to an amount. Anything else ("100 kg", "5%") is not an amount.
const CURRENCY = [
  'SAR', 'AED', 'KWD', 'BHD', 'OMR', 'QAR', 'JOD', 'EGP', 'IQD', 'USD', 'EUR', 'GBP', 'INR', 'PKR',
  'US\\$', 'SR', 'KD', 'BD', 'QR', 'RO', 'Dhs', 'Dh', 'Rs', '[$€£₹﷼\u20C0\u20C1\u20C3]',
  'ر\\.?\\s?س', 'د\\.?\\s?إ', 'د\\.?\\s?ك', 'د\\.?\\s?ب', 'ر\\.?\\s?ع', 'ر\\.?\\s?ق',
  '(?:ريال|دينار|درهم)(?:\\s(?:سعودي|قطري|عماني|كويتي|بحريني|إماراتي|اماراتي))?',
].join('|');

// [sign] [currency] [sign] number [-] [currency] [-]
const AMOUNT = new RegExp(
  `^([+-]?) ?((?:Rs|Dhs?)\\.|(?:${CURRENCY})(?:\\.(?!\\d))?)? ?([+-]?) ?` +
  `([\\d.,٫٬'][\\d.,٫٬' ]*?) ?(-?) ?(?:(?:${CURRENCY})\\.?)? ?(-?)$`,
  'i',
);

/**
 * Accepts Western, Arabic-Indic and Persian digits, their separators, currency names and symbols,
 * and negatives written as -5, 5- or (5).
 *
 * A lone separator is read the way it is used in the Gulf: "1,234" is 1234, while "1.234" is
 * 1.234 (three decimals are normal for KWD, BHD and OMR). "12,50" can only be a decimal comma.
 * Text whose value would be a guess, such as "1234,567", gives null.
 *
 * @param {string} text
 * @returns {number | null}
 */
export function parseAmount(text) {
  if (typeof text !== 'string' || text.length > 200) return null;
  let s = text
    .replace(/[\u061C\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, '') // invisible direction marks
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06F0))
    .replace(/[\u2212\u2010-\u2013\uFE63\uFF0D]/g, '-')
    .replace(/[،]/g, ',')
    .replace(/[’‘]/g, "'")
    .trim()
    .replace(/[\u00A0\u2007\u2009\u202F]/g, ' ') // the spaces used inside formatted numbers
    .replace(/ ?\/-$/, ''); // "1,500/-"

  const inParentheses = /^\((.*)\)$/.exec(s);
  if (inParentheses) s = inParentheses[1].trim();

  const match = AMOUNT.exec(s);
  if (!match) return null;
  const [, sign1, prefix = '', sign2, number, sign3, sign4] = match;
  // "KD.500" may mean 500 or 0.500.
  if (/\p{L}$/u.test(prefix) && s.includes(`${prefix}.`) && number.startsWith('.')) return null;

  const signs = sign1 + sign2 + sign3 + sign4 + (inParentheses ? '-' : '');
  if (signs.length > 1) return null;

  const plain = toPlainDecimal(number);
  // Beyond 15 significant digits a Number would silently change the amount.
  if (plain === null || plain.replace('.', '').replace(/^0+/, '').length > 15) return null;
  const value = Number(plain);
  return signs === '-' && value !== 0 ? -value : value;
}

const isGrouped = (s, separator) => {
  const groups = s.split(separator);
  if (!/^[1-9]\d{0,2}$/.test(groups[0]) || !/^\d{3}$/.test(groups.at(-1))) return false;
  const middle = groups.slice(1, -1);
  return middle.every((g) => /^\d{3}$/.test(g)) ||
    // Indian grouping: 12,34,567
    (separator === ',' && groups[0].length <= 2 && middle.every((g) => /^\d{2}$/.test(g)));
};

// Resolves the separators: "1,234.5", "1.234,5" and "1 234,5" -> "1234.5"; null if they make no sense.
function toPlainDecimal(s) {
  const used = [...new Set(s.replace(/\d/g, ''))];
  if (!/\d/.test(s) || used.length > 2) return null;
  if (used.length === 0) return s;

  const last = used.at(-1);
  const appearsOnce = s.indexOf(last) === s.lastIndexOf(last);

  if (used.length === 1) {
    if (last === '.' || last === '٫') {
      if (appearsOnce) return s.replace(last, '.');
      if (last === '٫') return null;
    }
    // "12,5", "12,50" and "0,500" cannot be thousands.
    if (last === ',' && /^(\d+,\d{1,2}|0,\d{3})$/.test(s)) return s.replace(',', '.');
    return isGrouped(s, last) ? s.replaceAll(last, '') : null;
  }

  const [group] = used;
  if (!appearsOnce || !'.,٫'.includes(last) || group === '٫') return null;
  const [whole, decimals] = s.split(last);
  if (!/^\d*$/.test(decimals) || !isGrouped(whole, group)) return null;
  return `${whole.replaceAll(group, '')}.${decimals}`;
}
