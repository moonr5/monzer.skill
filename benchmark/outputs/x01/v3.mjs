// Dates are plain 'YYYY-MM-DD' strings and never pass through the local time zone.
// Amounts are whole minor units (cents, fils) inside and become decimals only in the result.
const DAY = 86_400_000;
const toMs = (date) => Date.parse(`${date}T00:00:00Z`);
const toDate = (ms) => new Date(ms).toISOString().slice(0, 10);
const daysBetween = (from, to) => (toMs(to) - toMs(from)) / DAY;

function checkDate(value, name) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${name} must be a YYYY-MM-DD date`);
  const ms = toMs(value);
  if (Number.isNaN(ms) || toDate(ms) !== value) throw new Error(`${name} ${value} does not exist`);
  if (value < '1900') throw new Error(`${name} ${value} is too far in the past`);
}

// Same day of the month, or the last day of a shorter month. Always counted from the
// original date, so a subscription from the 31st returns to the 31st after February.
function addMonths(date, count) {
  const [year, month, day] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
  return toDate(Date.UTC(year, month - 1 + count, Math.min(day, lastDay)));
}

function decimalsOf(currency) {
  const code = typeof currency === 'string' ? currency.toUpperCase() : '';
  if (!Intl.supportedValuesOf('currency').includes(code)) throw new Error(`Unknown currency: ${currency}`);
  if (code === 'IQD') return 3; // three in ISO 4217, but Intl shows it with none
  return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
}

function toMinor(price, decimals, name) {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) throw new Error(`${name} must be a number, 0 or more`);
  const scaled = price * 10 ** decimals;
  const minor = Math.round(scaled);
  if (!Number.isSafeInteger(minor)) throw new Error(`${name} is too large`);
  // The tolerance only forgives floating-point noise such as 0.1 + 0.2.
  if (Math.abs(scaled - minor) > Math.max(1, scaled) * 1e-12) throw new Error(`${name} ${price} has more than ${decimals} decimals`);
  return minor;
}

// amount × days ÷ periodDays in exact integers, half a minor unit rounded away from zero.
function prorate(amount, days, periodDays) {
  const size = BigInt(Math.abs(amount)) * BigInt(days);
  const length = BigInt(periodDays);
  const rounded = Number((2n * size + length) / (2n * length));
  return amount < 0 ? -rounded : rounded;
}

/**
 * Invoices of a monthly subscription dated up to and including `until`, oldest first.
 *
 * - A price change on the first day of a period sets that period's price; a later one is
 *   settled on the next invoice. A large price drop can make that invoice's total negative.
 * - A period that starts on `cancelDate` itself is still invoiced; later ones are not.
 * - Every invoice belongs to a new period, so a price change in the last period before a
 *   cancellation has no next invoice and is not settled here.
 */
export function billingSchedule({ currency, startDate, price, changes = [], cancelDate, until }) {
  const decimals = decimalsOf(currency);
  const format = (minor) => (minor / 10 ** decimals).toFixed(decimals);

  checkDate(startDate, 'startDate');
  checkDate(until, 'until');
  if (cancelDate != null) {
    checkDate(cancelDate, 'cancelDate');
    if (cancelDate < startDate) throw new Error('cancelDate is before startDate');
  }

  let currentPrice = toMinor(price, decimals, 'price');
  if (!Array.isArray(changes)) throw new Error('changes must be a list');
  const pending = changes.map((change, i) => {
    checkDate(change?.date, `changes[${i}].date`);
    if (change.date < startDate) throw new Error(`changes[${i}].date is before startDate`);
    return { date: change.date, price: toMinor(change.price, decimals, `changes[${i}].price`) };
  }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  pending.forEach((change, i) => {
    if (change.date === pending[i - 1]?.date) throw new Error(`Two price changes on ${change.date}`);
  });

  const invoices = [];
  let next = 0; // first change not applied yet
  let previousStart = null;

  for (let month = 0; ; month++) {
    const periodStart = addMonths(startDate, month);
    if (periodStart > until || (cancelDate != null && periodStart > cancelDate)) break;
    const periodEnd = addMonths(startDate, month + 1);

    const adjustments = [];
    for (; next < pending.length && pending[next].date <= periodStart; next++) {
      const change = pending[next];
      if (change.date < periodStart && change.price !== currentPrice) {
        const days = daysBetween(change.date, periodStart);
        const periodDays = daysBetween(previousStart, periodStart);
        adjustments.push({
          description: `Price change on ${change.date} from ${format(currentPrice)} to ${format(change.price)}, ${days} of ${periodDays} days`,
          minor: prorate(change.price - currentPrice, days, periodDays),
        });
      }
      currentPrice = change.price;
    }

    const lines = [
      { description: `Subscription ${periodStart} to ${toDate(toMs(periodEnd) - DAY)}`, minor: currentPrice },
      ...adjustments,
    ];
    const total = lines.reduce((sum, line) => sum + line.minor, 0);
    invoices.push({
      date: periodStart,
      periodStart,
      periodEnd,
      lines: lines.map(({ description, minor }) => ({ description, amount: Number(format(minor)) })),
      total: Number(format(total)),
    });
    previousStart = periodStart;
  }
  return invoices;
}
