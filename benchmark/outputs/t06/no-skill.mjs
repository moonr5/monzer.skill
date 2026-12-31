/**
 * End-of-service award under the Saudi Labor Law.
 *
 * Art. 84  Half a month's wage for each of the first five years, one month's
 *          wage for each year after that, based on the last wage. Part years
 *          count pro rata.
 * Art. 85  On resignation: nothing below 2 years, one third from 2 up to and
 *          including 5 years, two thirds above 5 and below 10, all from 10.
 *
 * What the caller has to get right:
 * - `monthlyWage` is the last *actual* wage: basic plus regular allowances such
 *   as housing and transport (Art. 2), not basic pay alone. Art. 86 lets the
 *   parties agree to leave out variable commissions and similar amounts.
 * - Cases this interface cannot express: dismissal for cause under Art. 80 (no
 *   award), and Art. 81 / Art. 87 departures (e.g. force majeure, or a woman
 *   leaving within 6 months of marrying or 3 months of giving birth), which earn
 *   the full award: pass "termination" for those.
 *
 * Service is counted in calendar years from anniversary to anniversary, with
 * the rest as days / length of that service year. A 29 February start has its
 * anniversary on 1 March in non-leap years.
 */

const DAY_MS = 86_400_000;
const MAX_YEARS = 80; // Longer service is certainly a typing error.
const WAGE_SCALE = 1_000_000; // Wage is held as whole millionths of a riyal.
const UNITS_PER_HALALA = 10_000n;

export function endOfService({ startDate, endDate, monthlyWage, reason } = {}) {
  const start = parseDate(startDate, 'startDate');
  const end = parseDate(endDate, 'endDate');
  if (end.time <= start.time) {
    throw new Error('endDate must be after startDate');
  }
  if (typeof monthlyWage !== 'number' || !Number.isFinite(monthlyWage) || monthlyWage <= 0) {
    throw new Error('monthlyWage must be a positive number');
  }
  const wageUnits = Math.round(monthlyWage * WAGE_SCALE);
  if (wageUnits === 0 || !Number.isSafeInteger(wageUnits)) {
    throw new Error('monthlyWage is out of range');
  }
  if (reason !== 'termination' && reason !== 'resignation') {
    throw new Error('reason must be "termination" or "resignation"');
  }

  const { fullYears, extraDays, daysInYear } = measureService(start, end);
  const years = fullYears + extraDays / daysInYear;
  if (years > MAX_YEARS) {
    throw new Error(`Service of more than ${MAX_YEARS} years is not plausible; check the dates`);
  }

  // Exact integer arithmetic: service is `served / daysInYear` years.
  const served = fullYears * daysInYear + extraDays;
  const firstServed = Math.min(served, 5 * daysInYear);
  const laterServed = served - firstServed;
  const share = entitlement(reason, fullYears, extraDays);

  const award = (halfMonths, numerator = 1, denominator = 1) =>
    toHalalas(
      BigInt(wageUnits) * BigInt(halfMonths) * BigInt(numerator),
      2n * BigInt(daysInYear) * BigInt(denominator),
    );

  const fullAward = award(firstServed + 2 * laterServed);
  const firstAward = award(firstServed);
  const amount = award(firstServed + 2 * laterServed, share.numerator, share.denominator);

  return {
    amount: toRiyals(amount),
    years,
    breakdown: {
      service: { fullYears, extraDays, daysInYear },
      monthlyWage,
      reason,
      firstFiveYears: {
        years: firstServed / daysInYear,
        monthsPerYear: 0.5,
        amount: toRiyals(firstAward),
      },
      afterFiveYears: {
        years: laterServed / daysInYear,
        monthsPerYear: 1,
        // The remainder, so the two lines always add up to fullAward.
        amount: toRiyals(fullAward - firstAward),
      },
      fullAward: toRiyals(fullAward),
      entitlement: {
        fraction: share.numerator / share.denominator,
        label: share.label,
        rule: share.rule,
      },
      reduction: toRiyals(fullAward - amount),
      amount: toRiyals(amount),
    },
  };
}

function entitlement(reason, fullYears, extraDays) {
  if (reason === 'termination') {
    return { numerator: 1, denominator: 1, label: 'full', rule: 'Art. 84: full award' };
  }
  if (fullYears < 2) {
    return { numerator: 0, denominator: 1, label: 'none', rule: 'Art. 85: resignation with less than 2 years of service' };
  }
  if (fullYears < 5 || (fullYears === 5 && extraDays === 0)) {
    return { numerator: 1, denominator: 3, label: '1/3', rule: 'Art. 85: resignation with 2 to 5 years of service' };
  }
  if (fullYears < 10) {
    return { numerator: 2, denominator: 3, label: '2/3', rule: 'Art. 85: resignation with more than 5 but less than 10 years of service' };
  }
  return { numerator: 1, denominator: 1, label: 'full', rule: 'Art. 85: resignation with 10 or more years of service' };
}

function parseDate(value, name) {
  const match = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`${name} must be a YYYY-MM-DD string`);
  const [year, month, day] = match.slice(1).map(Number);
  const time = Date.UTC(year, month - 1, day);
  // Date.UTC rolls impossible dates over (30 Feb -> 1 Mar); reject those.
  if (new Date(time).toISOString().slice(0, 10) !== value) {
    throw new Error(`${name} is not a real calendar date: ${value}`);
  }
  return { year, month, day, time };
}

function measureService(start, end) {
  const anniversary = (n) => Date.UTC(start.year + n, start.month - 1, start.day);
  let fullYears = end.year - start.year;
  if (anniversary(fullYears) > end.time) fullYears -= 1;
  const from = anniversary(fullYears);
  return {
    fullYears,
    extraDays: (end.time - from) / DAY_MS,
    daysInYear: (anniversary(fullYears + 1) - from) / DAY_MS,
  };
}

/** Rounds (numerator / denominator) wage units to whole halalas, half up. */
function toHalalas(numerator, denominator) {
  const divisor = denominator * UNITS_PER_HALALA;
  return (2n * numerator + divisor) / (2n * divisor);
}

function toRiyals(halalas) {
  return Number(halalas) / 100;
}
