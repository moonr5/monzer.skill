// Invoice arithmetic and amount parsing for Gulf invoicing.
// All money is computed as exact integers (halalas, fils, baisa); floats appear only at the edges.

/* ---------------------------------------------------------------- currency */

// ISO 4217 decimals where they are not 2. Intl is not used for this: it reports 0 for IQD, for example.
const CURRENCY_DECIMALS = {
  BHD: 3, IQD: 3, JOD: 3, KWD: 3, LYD: 3, OMR: 3, TND: 3,
  BIF: 0, CLP: 0, DJF: 0, GNF: 0, ISK: 0, JPY: 0, KMF: 0, KRW: 0, PYG: 0,
  RWF: 0, UGX: 0, UYI: 0, VND: 0, VUV: 0, XAF: 0, XOF: 0, XPF: 0,
  CLF: 4, UYW: 4,
};
const KNOWN_CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

function currencyDecimals(currency) {
  if (typeof currency !== 'string' || !KNOWN_CURRENCIES.has(currency)) {
    throw new Error(`currency must be an ISO 4217 code such as "SAR", got ${show(currency)}`);
  }
  return CURRENCY_DECIMALS[currency] ?? 2;
}

/* ----------------------------------------------------------- exact decimals */

// Above 15 significant digits a JS number can no longer hold every amount exactly.
const MAX_DIGITS = 15;
const MAX_MINOR_UNITS = 10n ** BigInt(MAX_DIGITS);

const pow10 = (n) => 10n ** BigInt(n);

/** 1.005 -> { units: 1005n, scale: 3 }. 15 digits also drops float noise (0.1 + 0.2 -> 0.3). */
function toDecimal(number) {
  const [mantissa, exponent] = number.toExponential(MAX_DIGITS - 1).split('e');
  const [whole, fraction] = mantissa.split('.');
  const digits = fraction.replace(/0+$/, '');
  const units = BigInt(whole + digits);
  const scale = digits.length - Number(exponent);
  return scale >= 0 ? { units, scale } : { units: units * pow10(-scale), scale: 0 };
}

/** Division of non-negative integers, rounded half up. */
const divideRounded = (numerator, denominator) =>
  (2n * numerator + denominator) / (2n * denominator);

function toNumber(minorUnits, decimals) {
  if (minorUnits >= MAX_MINOR_UNITS) {
    throw new Error('amount is too large to calculate exactly');
  }
  return Number(`${minorUnits}e-${decimals}`);
}

/* ----------------------------------------------------------------- invoice */

/**
 * Calculates an invoice. Amounts are rounded half up to the currency's own decimals
 * (SAR, AED, QAR: 2; KWD, BHD, OMR: 3).
 *
 * Rounding happens once, on each line, and the totals are the sums of the lines, so that
 * everything printed adds up: net + vat = gross on every row, and each column equals its total.
 *  - prices exclude VAT: net is rounded, VAT is taken from that net, gross = net + vat
 *  - prices include VAT: gross is rounded (the price shown is the price paid),
 *    VAT is extracted from it, net = gross - vat
 *
 * The invoice VAT can therefore differ from VAT worked out on the invoice total, by at most half
 * a minor unit per line.
 *
 * @param {object} invoice
 * @param {string} invoice.currency ISO 4217 code
 * @param {boolean} invoice.pricesIncludeVat
 * @param {{description?: string, quantity: number, unitPrice: number,
 *          discountPercent?: number, vatRate: number}[]} invoice.lines
 * @returns {{lines: {net: number, vat: number, gross: number}[],
 *            net: number, vat: number, gross: number}}
 * @throws {Error} on invalid input. Negative quantities and prices are refused: a refund is a
 *   credit note, not a negative invoice.
 */
export function calculateInvoice(invoice) {
  if (!isObject(invoice)) throw new Error('invoice must be an object');
  const { currency, pricesIncludeVat, lines } = invoice;

  const decimals = currencyDecimals(currency);
  if (typeof pricesIncludeVat !== 'boolean') {
    throw new Error(`pricesIncludeVat must be true or false, got ${show(pricesIncludeVat)}`);
  }
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new Error('lines must be an array with at least one line');
  }

  const total = { net: 0n, vat: 0n, gross: 0n };
  const present = ({ net, vat, gross }) => ({
    net: toNumber(net, decimals),
    vat: toNumber(vat, decimals),
    gross: toNumber(gross, decimals),
  });

  // Array.from visits holes in sparse arrays too, so they are refused rather than skipped.
  const calculated = Array.from(lines, (line, index) => {
    const amounts = calculateLine(line, `line ${index + 1}`, decimals, pricesIncludeVat);
    total.net += amounts.net;
    total.vat += amounts.vat;
    total.gross += amounts.gross;
    return present(amounts);
  });

  return { lines: calculated, ...present(total) };
}

function calculateLine(line, label, decimals, pricesIncludeVat) {
  if (!isObject(line)) throw new Error(`${label} must be an object`);

  const quantity = readNumber(line.quantity, `${label}: quantity`);
  const unitPrice = readNumber(line.unitPrice, `${label}: unitPrice`);
  const discount = readNumber(line.discountPercent ?? 0, `${label}: discountPercent`, 100);
  const vatRate = readNumber(line.vatRate, `${label}: vatRate`, 100);
  if (line.vatRate > 0 && line.vatRate < 1) {
    throw new Error(`${label}: vatRate is a percentage, use 15 rather than 0.15`);
  }

  // quantity * unitPrice * (100 - discount) / 100, in minor units, rounded once.
  const hundredPercent = 100n * pow10(discount.scale);
  const amount = divideRounded(
    quantity.units * unitPrice.units * (hundredPercent - discount.units) * pow10(decimals),
    pow10(quantity.scale + unitPrice.scale) * hundredPercent,
  );

  const vatBase = 100n * pow10(vatRate.scale);
  if (pricesIncludeVat) {
    const vat = divideRounded(amount * vatRate.units, vatBase + vatRate.units);
    return { net: amount - vat, vat, gross: amount };
  }
  const vat = divideRounded(amount * vatRate.units, vatBase);
  return { net: amount, vat, gross: amount + vat };
}

function readNumber(value, label, max = Infinity) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a number, got ${show(value)}`);
  }
  if (value < 0) throw new Error(`${label} must not be negative, got ${value}`);
  if (value > max) throw new Error(`${label} must not be more than ${max}, got ${value}`);
  return toDecimal(value);
}

const isObject = (value) => typeof value === 'object' && value !== null;
const show = (value) => (typeof value === 'string' ? JSON.stringify(value) : String(value));

/* ------------------------------------------------------------ parseAmount */

const MAX_TEXT_LENGTH = 80;

// Direction marks and zero-width characters that come along when copying Arabic text.
const INVISIBLE = /[\u061C\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;

// A currency may stand on one side of the number. Longer alternatives come first.
// U+20C0-20CF covers the new riyal and dirham signs, which older Unicode data does not know.
const CURRENCY = [
  '[\\p{Sc}\\u20C0-\\u20CF]',
  'SAR|AED|QAR|KWD|BHD|OMR|JOD|IQD|EGP|LBP|SYP|YER|TND|LYD|MAD|DZD|SDG',
  'USD|EUR|GBP|JPY|CNY|CHF|INR|PKR|BDT|LKR|NPR|PHP|IDR|TRY',
  'S\\.?R\\.?|Q\\.?R\\.?|K\\.?D\\.?|B\\.?D\\.?|R\\.?O\\.?|Dhs?\\.?|Rs\\.?',
  '[رد]\\.\\s?[سقعيإاكبأ]\\.?|ج\\.\\s?م\\.?',
  '(?:ريال|درهم|دينار|جنيه)(?:\\s(?:سعودي|قطري|عماني|يمني|إماراتي|اماراتي|كويتي|بحريني|أردني|اردني|عراقي|مصري))?',
].join('|');
const LEADING_CURRENCY = new RegExp(`^(?:${CURRENCY})\\s*(?=[-+\\d.,\\u066B])`, 'iu');
const TRAILING_CURRENCY = new RegExp(`(?<=[\\d.,\\u066B])\\s*(?:${CURRENCY})$`, 'iu');

/**
 * Reads an amount as people in the Gulf type or paste it. Returns null for anything that is not
 * clearly one amount, so that the form can ask instead of saving a guess.
 *
 * Accepts Latin, Arabic-Indic, Persian and full-width digits, a currency on either side, a sign
 * or accounting brackets for negatives, and thousands grouped by 3 or in lakhs (1,50,000).
 *
 * Separators: "." is the decimal point, so "1.234" is 1.234 (a normal KWD amount), and "1,234" is
 * 1234. The European form is read only where it cannot mean anything else: "1.234,50", "12,5".
 *
 * @param {string} text
 * @returns {number | null}
 */
export function parseAmount(text) {
  if (typeof text === 'number') return Number.isFinite(text) ? text : null;
  if (typeof text !== 'string') return null;

  let rest = text
    .replace(INVISIBLE, '')
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x0660)
    .replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x06f0)
    .replace(/،/g, ',')
    .replace(/’/g, "'")
    .replace(/[−–]/g, '-')
    .replace(/[\u00A0\u2007\u2009\u202F]/g, ' ')
    .trim();
  if (rest.length > MAX_TEXT_LENGTH) return null; // a pasted page, not an amount

  let negative = false;
  let signed = false;
  const takeSign = () => {
    const sign = /^([-+])\s*/.exec(rest);
    if (!sign || signed) return;
    signed = true;
    negative = sign[1] === '-';
    rest = rest.slice(sign[0].length);
  };
  const takeBrackets = () => {
    const inside = /^\((.*)\)$/.exec(rest);
    if (!inside || signed) return;
    signed = true;
    negative = true;
    rest = inside[1].trim();
  };

  // The sign may be outside or inside the currency: "-SAR 50", "SAR -50", "(SAR 50)", "SAR (50)".
  takeBrackets();
  takeSign();
  const withoutCurrency = rest
    .replace(/^(.*\))\s*(\D+)$/u, (all, number, unit) => (isCurrency(unit) ? number : all))
    .replace(/^([^\d(]+?)\s*(\(.*)$/u, (all, unit, number) => (isCurrency(unit) ? number : all));
  if (withoutCurrency !== rest) {
    rest = withoutCurrency;
    takeBrackets();
  } else {
    const stripped = rest.replace(LEADING_CURRENCY, '');
    rest = stripped !== rest ? stripped : rest.replace(TRAILING_CURRENCY, '');
    takeSign();
  }

  const plain = toPlainDecimal(rest);
  if (plain === null) return null;

  const significant = plain.replace('.', '').replace(/^0+/, '');
  if (significant.length > MAX_DIGITS) return null; // would silently change on conversion

  const amount = Number(plain);
  return negative && amount !== 0 ? -amount : amount;
}

const WHOLE_CURRENCY = new RegExp(`^(?:${CURRENCY})$`, 'iu');
const isCurrency = (text) => WHOLE_CURRENCY.test(text.trim());

/** "1,234.50" -> "1234.5"; null if the separators do not form one well-made number. */
function toPlainDecimal(text) {
  if (!/^[\d.,'٫٬ ]*\d[\d.,'٫٬ ]*$/.test(text)) return null;

  const mark = decimalMark(text);
  const at = mark ? text.lastIndexOf(mark) : text.length;
  const fraction = text.slice(at + 1);
  if (!/^\d*$/.test(fraction)) return null;

  const integer = text.slice(0, at);
  const whole = integer === '' || /^\d+$/.test(integer) ? integer : ungroup(integer);
  if (whole === null) return null;

  // A lone comma with three or more digits after it, as in "1234,567", could be either.
  const loneComma = mark === ',' && /^\d*$/.test(integer);
  if (loneComma && fraction.length !== 1 && fraction.length !== 2 && !(/^0?$/.test(integer) && fraction)) {
    return null;
  }

  return `${whole || '0'}.${fraction.replace(/0+$/, '') || '0'}`.replace(/\.0$/, '');
}

function decimalMark(text) {
  if (text.includes('٫')) return '٫';
  const dot = text.lastIndexOf('.');
  const comma = text.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) return dot > comma ? '.' : ',';
  if (dot >= 0) return text.indexOf('.') === dot ? '.' : null; // several dots can only be groups
  if (comma >= 0) return text.indexOf(',') === comma && ungroup(text) === null ? ',' : null;
  return null;
}

/** Removes thousands separators if there is one kind and the groups are well formed. */
function ungroup(text) {
  const thousands = /^[1-9]\d{0,2}([.,'٬ ])\d{3}(?:\1\d{3})*$/;
  const lakhs = /^[1-9]\d?(?:,\d{2})+,\d{3}$/;
  return thousands.test(text) || lakhs.test(text) ? text.replace(/\D/g, '') : null;
}
