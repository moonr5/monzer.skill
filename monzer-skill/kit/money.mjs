// Exact money. Amounts are whole minor units (halalas, fils, cents) inside, decimals only at the edges.
export function decimals(currency) {
  if (typeof currency !== 'string' || !/^[A-Za-z]{3}$/.test(currency)) throw new Error(`Not a currency code: ${currency}`);
  const code = currency.toUpperCase();
  if (!Intl.supportedValuesOf('currency').includes(code)) throw new Error(`Unknown currency: ${currency}`);
  return DECIMALS[code] ?? 2;
}
// From ISO 4217, for money that is stored. Intl gives the digits people usually show, which is none for IQD, PKR, HUF and others.
const DECIMALS = Object.fromEntries([[0, 'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF'], [3, 'BHD IQD JOD KWD LYD OMR TND']]
  .flatMap(([n, codes]) => codes.split(' ').map((c) => [c, n])));

// A finite number as [integer, power of ten], after removing float noise: 0.1 + 0.2 is read as 0.3.
function exact(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${name} must be a number`);
  const [mantissa, exponent] = value.toExponential(13).split('e');
  return [BigInt(mantissa.replace('.', '')), Number(exponent) - 13];
}

// Division rounded half away from zero, the usual rule on invoices.
function divide(a, b) {
  const negative = a < 0n !== b < 0n, n = a < 0n ? -a : a, d = b < 0n ? -b : b;
  const q = (2n * n + d) / (2n * d);
  return negative ? -q : q;
}
const ten = (n) => 10n ** BigInt(n);
const scale = (n, power) => (power >= 0 ? n * ten(power) : divide(n, ten(-power)));
function safe(n) {
  const x = Number(n);
  if (!Number.isSafeInteger(x)) throw new Error('Amount is too large');
  return x;
}

export function toMinor(value, currency) {
  const [n, e] = exact(value, 'Amount');
  return safe(scale(n, e + decimals(currency)));
}
export const fromMinor = (minor, currency) => Number((minor / 10 ** decimals(currency)).toFixed(decimals(currency)));

// minor × percent ÷ 100
export function percentOf(minor, percent) {
  const [n, e] = exact(percent, 'Percent');
  return safe(scale(BigInt(minor) * n, e - 2));
}

// Split a total by weights so that the parts always add up to it.
export function allocate(total, weights) {
  if (!weights.length || weights.some((w) => !Number.isSafeInteger(w) || w < 0)) throw new Error('Weights must be whole numbers, 0 or more');
  const sum = weights.reduce((a, w) => a + BigInt(w), 0n);
  if (sum === 0n) throw new Error('At least one weight must be above 0');
  const sign = total < 0 ? -1 : 1, whole = BigInt(Math.abs(total));
  const parts = weights.map((w, i) => ({ i, share: (whole * BigInt(w)) / sum, rest: (whole * BigInt(w)) % sum }));
  let left = whole - parts.reduce((a, p) => a + p.share, 0n);
  for (const p of [...parts].sort((a, b) => (a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1))) {
    if (left === 0n) break;
    p.share += 1n; left -= 1n;
  }
  return parts.map((p) => sign * Number(p.share) || 0);
}

// Invoice with VAT rounded on each line; net + vat = gross on every line and in the totals.
export function invoice({ currency, pricesIncludeVat, lines }) {
  if (typeof pricesIncludeVat !== 'boolean') throw new Error('pricesIncludeVat must be true or false');
  if (!Array.isArray(lines) || !lines.length) throw new Error('An invoice needs at least one line');
  const places = decimals(currency);
  const out = lines.map((line, i) => {
    const { quantity, unitPrice, vatRate, discountPercent = 0 } = line, at = `Line ${i + 1}: `;
    if (!(quantity > 0)) throw new Error(at + 'quantity must be above 0');
    if (!(unitPrice >= 0)) throw new Error(at + 'unit price must be 0 or more');
    if (!(discountPercent >= 0 && discountPercent <= 100)) throw new Error(at + 'discount must be 0 to 100');
    if (!(vatRate >= 0 && vatRate <= 100)) throw new Error(at + 'VAT rate must be 0 to 100');
    if (vatRate > 0 && vatRate < 1) throw new Error(at + `VAT rate ${vatRate} looks like a fraction; write 15 for 15%`);
    const [q, qe] = exact(quantity, 'Quantity'), [p, pe] = exact(unitPrice, 'Unit price'), [d, de] = exact(100 - discountPercent, 'Discount');
    const amount = safe(scale(q * p * d, qe + pe + de - 2 + places)); // rounded once
    if (!pricesIncludeVat) { const vat = percentOf(amount, vatRate); return { net: amount, vat, gross: amount + vat }; }
    const [r, re] = exact(100 + vatRate, 'VAT rate');
    const top = BigInt(amount) * 100n, net = safe(re >= 0 ? divide(top, r * ten(re)) : divide(top * ten(-re), r));
    return { net, vat: amount - net, gross: amount };
  });
  const money = (x) => ({ net: fromMinor(x.net, currency), vat: fromMinor(x.vat, currency), gross: fromMinor(x.gross, currency) });
  const total = out.reduce((a, x) => ({ net: a.net + x.net, vat: a.vat + x.vat, gross: a.gross + x.gross }), { net: 0, vat: 0, gross: 0 });
  return { lines: out.map(money), ...money(total) };
}
