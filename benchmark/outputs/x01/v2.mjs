// Monthly subscription billing. Money is calculated in whole minor units (cents, fils)
// and dates as whole UTC days, so neither floating point nor time zones affect the result.

// ISO 4217 currencies that do not have two decimals. (Intl differs from ISO for some, e.g. IQD.)
const DECIMALS = new Map([
  ...['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'].map((c) => [c, 0]),
  ...['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'].map((c) => [c, 3]),
  ['CLF', 4],
]);
const CURRENCIES = new Set([...Intl.supportedValuesOf('currency'), ...DECIMALS.keys()]);
const DAY_MS = 86_400_000;

/**
 * Invoices of a monthly subscription, dated up to and including `until`, oldest first.
 *
 * Where the rules leave room:
 * - A start on the 29th-31st bills on the last day of shorter months, then returns to its own day.
 * - A change on the first day of a period sets that period's price; there is nothing to adjust.
 * - Each adjustment line is rounded to the minor unit, halves away from zero. `total` is the sum
 *   of the lines, and is negative when a credit is larger than the new period's price.
 * - A period starting on `cancelDate` itself is still billed; later ones are not.
 * - Price changes after `cancelDate` have no effect.
 * - Cancelling does not erase a price difference from the last period. It is settled on a final
 *   invoice, dated when the next one would have been, that carries the last period's dates.
 */
export function billingSchedule({ currency, startDate, price, changes = [], cancelDate, until }) {
  const code = typeof currency === 'string' ? currency.toUpperCase() : '';
  if (!CURRENCIES.has(code)) throw new Error(`Unknown currency: ${currency}`);
  const decimals = DECIMALS.get(code) ?? 2;

  const start = parseDate(startDate, 'startDate');
  const end = parseDate(until, 'until');
  const cancel = cancelDate == null ? Infinity : parseDate(cancelDate, 'cancelDate');
  if (cancel < start) throw new Error('cancelDate is before startDate');

  let current = toMinor(price, decimals, 'price');
  const pending = parseChanges(changes, start, decimals).filter((change) => change.day <= cancel);

  const invoices = [];
  let adjustments = []; // price differences from the previous period

  for (let n = 0; ; n++) {
    const periodStart = addMonths(start, n);
    if (periodStart > end) break;
    if (periodStart > cancel) {
      if (adjustments.length > 0) {
        invoices.push(invoice(periodStart, addMonths(start, n - 1), periodStart, adjustments, decimals));
      }
      break;
    }
    const periodEnd = addMonths(start, n + 1);

    while (pending[0]?.day === periodStart) current = pending.shift().price;

    const lines = [
      { description: `Monthly subscription, ${formatDate(periodStart)} to ${formatDate(periodEnd - 1)}`, minor: current },
      ...adjustments,
    ];
    invoices.push(invoice(periodStart, periodStart, periodEnd, lines, decimals));

    adjustments = [];
    while (pending[0]?.day < periodEnd) {
      const change = pending.shift();
      const remaining = periodEnd - change.day;
      const days = periodEnd - periodStart;
      const minor = roundedShare(change.price - current, remaining, days);
      if (minor !== 0) {
        const from = toAmount(current, decimals).toFixed(decimals);
        const to = toAmount(change.price, decimals).toFixed(decimals);
        adjustments.push({
          description: `Price change on ${formatDate(change.day)} from ${from} to ${to} ${code}, ${remaining} of ${days} days`,
          minor,
        });
      }
      current = change.price;
    }
  }
  return invoices;
}

function invoice(date, periodStart, periodEnd, lines, decimals) {
  return {
    date: formatDate(date),
    periodStart: formatDate(periodStart),
    periodEnd: formatDate(periodEnd),
    lines: lines.map(({ description, minor }) => ({ description, amount: toAmount(minor, decimals) })),
    total: toAmount(lines.reduce((sum, line) => sum + line.minor, 0), decimals),
  };
}

function parseChanges(changes, start, decimals) {
  if (!Array.isArray(changes)) throw new Error('changes must be a list of { date, price }');
  const parsed = changes
    .map((change, i) => ({
      day: parseDate(change?.date, `changes[${i}].date`),
      price: toMinor(change.price, decimals, `changes[${i}].price`),
    }))
    .sort((a, b) => a.day - b.day);
  parsed.forEach(({ day }, i) => {
    if (day < start) throw new Error(`Price change on ${formatDate(day)} is before startDate`);
    if (day === parsed[i - 1]?.day) throw new Error(`More than one price change on ${formatDate(day)}`);
  });
  return parsed;
}

// --- Money ---

function toMinor(price, decimals, name) {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    throw new Error(`${name} must be a number of zero or more, got ${price}`);
  }
  const minor = Math.round(price * 10 ** decimals);
  if (!Number.isSafeInteger(minor * 31)) throw new Error(`${name} is too large: ${price}`);
  // The tolerance lets through calculated prices such as 0.1 + 0.2.
  if (Math.abs(toAmount(minor, decimals) - price) > 1e-9) {
    throw new Error(`${name} has more than the ${decimals} decimals its currency allows: ${price}`);
  }
  return minor;
}

function toAmount(minor, decimals) {
  return minor / 10 ** decimals;
}

/** minor × part / whole, rounded half away from zero so that a charge and its reversal cancel out. */
function roundedShare(minor, part, whole) {
  return Math.sign(minor) * Math.round((Math.abs(minor) * part) / whole);
}

// --- Dates, as whole days since 1970-01-01 ---

function parseDate(value, name) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const day = Date.parse(`${value}T00:00:00Z`) / DAY_MS;
    if (!Number.isNaN(day) && formatDate(day) === value) return day; // refuses 2026-02-30
  }
  throw new Error(`${name} must be a real date as YYYY-MM-DD, got ${value}`);
}

function formatDate(day) {
  const date = new Date(day * DAY_MS);
  const pad = (number, length) => String(number).padStart(length, '0');
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`;
}

/** Same day of the month, `months` later, or the last day if that month is shorter. */
function addMonths(day, months) {
  const date = new Date(day * DAY_MS);
  const dayOfMonth = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0); // last day of the target month
  date.setUTCDate(Math.min(dayOfMonth, date.getUTCDate()));
  return date.getTime() / DAY_MS;
}
