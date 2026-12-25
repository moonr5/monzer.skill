/**
 * Monthly subscription invoices, billed in advance.
 *
 * Behaviour worth knowing:
 * - Billing day 29-31 falls back to the last day of shorter months, and returns to the
 *   original day afterwards (Jan 31, Feb 28, Mar 31, ...).
 * - A price change on the first day of a period simply sets that period's price.
 * - Each mid-period change gets its own line, rounded to the currency's smallest unit
 *   (halves away from zero). `total` is the exact sum of the lines, and is negative
 *   when the credit exceeds the new period's price.
 * - A period starting on `cancelDate` itself is still billed; later ones are not. A change
 *   during the last period has no next invoice, so it is neither charged nor credited.
 */
export function billingSchedule(options) {
  if (options === null || typeof options !== 'object') throw new Error('An options object is required');
  const { currency, startDate, price, changes = [], cancelDate, until } = options;

  const digits = minorDigits(currency);
  const start = parseDate(startDate, 'startDate');
  const last = parseDate(until, 'until');
  const cancel = cancelDate == null ? Infinity : parseDate(cancelDate, 'cancelDate');
  if (cancel < start) throw new Error('cancelDate is before startDate');

  let current = toMinor(price, digits, 'price');
  const pending = parseChanges(changes, digits, start);

  const invoices = [];
  let next = 0; // first change not yet applied
  let adjustments = []; // lines carried over from the previous period

  for (let month = 0; ; month++) {
    const from = addMonths(start, month);
    if (from > last || from > cancel) return invoices;
    const to = addMonths(start, month + 1);

    // Any earlier change was applied in the previous period, so this one is on `from`.
    if (next < pending.length && pending[next].day === from) current = pending[next++].price;

    const lines = [
      { description: `Subscription ${formatDate(from)} to ${formatDate(to)} (end date excluded)`, minor: current },
      ...adjustments,
    ];
    invoices.push({
      date: formatDate(from),
      periodStart: formatDate(from),
      periodEnd: formatDate(to),
      lines: lines.map(({ description, minor }) => ({ description, amount: toAmount(minor, digits) })),
      total: toAmount(lines.reduce((sum, line) => sum + line.minor, 0), digits),
    });

    adjustments = [];
    for (; next < pending.length && pending[next].day < to; next++) {
      const change = pending[next];
      const minor = prorate(change.price - current, to - change.day, to - from);
      if (minor !== 0) {
        const prices = `${toAmount(current, digits).toFixed(digits)} to ${toAmount(change.price, digits).toFixed(digits)}`;
        adjustments.push({
          description: `Price change on ${formatDate(change.day)}, ${prices} (${to - change.day} of ${to - from} days)`,
          minor,
        });
      }
      current = change.price;
    }
  }
}

function parseChanges(changes, digits, start) {
  if (!Array.isArray(changes)) throw new Error('changes must be an array');
  const parsed = changes.map((change, i) => {
    if (change === null || typeof change !== 'object') throw new Error(`changes[${i}] must be an object`);
    const day = parseDate(change.date, `changes[${i}].date`);
    if (day < start) throw new Error(`changes[${i}].date is before startDate`);
    return { day, price: toMinor(change.price, digits, `changes[${i}].price`) };
  });
  parsed.sort((a, b) => a.day - b.day);
  for (let i = 1; i < parsed.length; i++) {
    if (parsed[i].day === parsed[i - 1].day) {
      throw new Error(`More than one price change on ${formatDate(parsed[i].day)}`);
    }
  }
  return parsed;
}

// --- Money: integers in the currency's smallest unit ---

function minorDigits(currency) {
  if (typeof currency !== 'string' || !Intl.supportedValuesOf('currency').includes(currency.toUpperCase())) {
    throw new Error(`Unknown currency: ${String(currency)}`);
  }
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
}

function toMinor(value, digits, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a number of zero or more`);
  }
  const scaled = value * 10 ** digits;
  const minor = Math.round(scaled);
  if (minor > 1e13) throw new Error(`${name} is too large`);
  // The tolerance only absorbs floating-point noise such as 19.99 * 100.
  if (Math.abs(scaled - minor) > 1e-6 + minor * 1e-15) {
    throw new Error(`${name} has more than ${digits} decimals`);
  }
  return minor + 0; // -0 becomes 0
}

const toAmount = (minor, digits) => minor / 10 ** digits;

/** difference * days / periodDays, rounded half away from zero in exact arithmetic. */
function prorate(difference, days, periodDays) {
  const numerator = BigInt(Math.abs(difference)) * BigInt(days);
  const divisor = BigInt(periodDays);
  const rounded = Number((2n * numerator + divisor) / (2n * divisor));
  return difference < 0 && rounded !== 0 ? -rounded : rounded;
}

// --- Dates: whole days since 1970-01-01, so time zones and DST play no part ---

const DAY_MS = 86_400_000;

function parseDate(text, name) {
  if (typeof text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [year, month, day] = text.split('-').map(Number);
    const result = toDay(year, month - 1, day);
    if (formatDate(result) === text) return result; // rejects e.g. 2025-02-30
  }
  throw new Error(`${name} must be a real date in YYYY-MM-DD format`);
}

// setUTCFullYear, because Date.UTC reads years 0-99 as 1900-1999.
const toDay = (year, month, day) => new Date(0).setUTCFullYear(year, month, day) / DAY_MS;

function formatDate(day) {
  const date = new Date(day * DAY_MS);
  const pad = (n, width) => String(n).padStart(width, '0');
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`;
}

function addMonths(start, count) {
  const date = new Date(start * DAY_MS);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + count;
  const lastOfMonth = new Date(toDay(year, month + 1, 0) * DAY_MS).getUTCDate();
  return toDay(year, month, Math.min(date.getUTCDate(), lastOfMonth));
}
