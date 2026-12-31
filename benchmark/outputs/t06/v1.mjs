/**
 * End-of-service award (مكافأة نهاية الخدمة), Saudi Labor Law.
 *
 * Article 84: half a month's wage for each of the first five years, one month's
 *   wage for each year after that, on the last wage; part years count pro rata.
 * Article 85, on resignation: nothing under 2 years; one third from 2 up to and
 *   including 5 years; two thirds over 5 and under 10 years; all of it from 10 years.
 *
 * What the caller must know:
 * - `monthlyWage` is the last ACTUAL wage (basic plus regular allowances such as
 *   housing and transport), not the basic wage alone.
 * - Two reasons cannot express every legal case. Handle these before calling:
 *   dismissal for cause under Article 80 (no award), and resignation that keeps the
 *   full award under Articles 81 and 87 (employer breach, force majeure, a woman
 *   leaving within 6 months of marriage or 3 months of childbirth). For the
 *   full-award cases, pass "termination".
 * - Unpaid absence that the law excludes from service is not deducted here.
 * - Service is measured in Gregorian years. The law does not say how to turn days
 *   into a part year; here it is days since the last work anniversary divided by the
 *   length of that work year, so whole years are exact despite leap days.
 *   A 29 February start has its anniversary on 28 February in ordinary years.
 */

const RULES = {
  firstBandYears: 5,
  resignationMinYears: 2, // from exactly 2 years: one third
  resignationMidYears: 5, // strictly more than 5 years: two thirds
  resignationFullYears: 10, // from exactly 10 years: full award
};

const LEGAL_BASIS = "Saudi Labor Law, Articles 84 and 85";
const REASONS = ["termination", "resignation"];
const DAY_MS = 86_400_000;
const EARLIEST_YEAR = 1900;
const MAX_SERVICE_YEARS = 100;
const MAX_WAGE = 1_000_000_000;
const WAGE_SCALE = 1_000_000; // wage is held in whole millionths of a riyal
const UNITS_PER_HALALA = 10_000n;

/**
 * @param {object} input
 * @param {string} input.startDate First day of employment, YYYY-MM-DD.
 * @param {string} input.endDate First day no longer employed, YYYY-MM-DD.
 * @param {number} input.monthlyWage Last actual monthly wage in riyals.
 * @param {"termination"|"resignation"} input.reason
 * @returns {{ amount: number, years: number, breakdown: object }}
 *   `amount` is rounded once, at the end, to the halala. `years` is not rounded.
 *   In `breakdown`, the `lines` always add up exactly to `amount`.
 * @throws {Error} When the input makes no sense.
 */
export function endOfService(input) {
  if (input === null || typeof input !== "object") {
    throw new Error("Expected an object with startDate, endDate, monthlyWage and reason.");
  }
  const { startDate, endDate, monthlyWage, reason } = input;

  const start = parseDate(startDate, "startDate");
  const end = parseDate(endDate, "endDate");
  if (end.time <= start.time) {
    throw new Error(`endDate (${endDate}) must be after startDate (${startDate}).`);
  }
  if (typeof monthlyWage !== "number" || !(monthlyWage >= 0.01 && monthlyWage <= MAX_WAGE)) {
    throw new Error(`monthlyWage must be a number of riyals from 0.01 to ${MAX_WAGE}.`);
  }
  if (!REASONS.includes(reason)) {
    throw new Error(`reason must be "termination" or "resignation".`);
  }

  const service = measureService(start, end);
  if (service.fullYears >= MAX_SERVICE_YEARS) {
    throw new Error(`Service of ${service.fullYears} years is not plausible. Check the dates.`);
  }

  // Exact integer arithmetic: service is `served / yearDays` years, both whole numbers.
  const { fullYears, extraDays, yearDays } = service;
  const served = fullYears * yearDays + extraDays;
  const firstBand = Math.min(served, RULES.firstBandYears * yearDays);
  const secondBand = served - firstBand;
  const wage = BigInt(Math.round(monthlyWage * WAGE_SCALE));
  const share = awardShare(reason, served, yearDays);

  // Full award = wage × (firstBand / 2 + secondBand) / yearDays.
  const fullTop = wage * BigInt(firstBand + 2 * secondBand);
  const fullBottom = 2n * BigInt(yearDays) * UNITS_PER_HALALA;
  const fullAward = divideRounded(fullTop, fullBottom);
  const award = divideRounded(fullTop * share.top, fullBottom * share.bottom);

  // The later lines are differences, so the lines add up despite rounding.
  const firstBandAward = divideRounded(wage * BigInt(firstBand), fullBottom);
  const lines = [
    {
      code: "first_five_years",
      label: "First 5 years: half a month's wage per year",
      labelAr: "السنوات الخمس الأولى: أجر نصف شهر عن كل سنة",
      years: firstBand / yearDays,
      monthsPerYear: 0.5,
      amount: toRiyals(firstBandAward),
    },
  ];
  if (secondBand > 0) {
    lines.push({
      code: "after_five_years",
      label: "After 5 years: one month's wage per year",
      labelAr: "ما بعد السنوات الخمس: أجر شهر عن كل سنة",
      years: secondBand / yearDays,
      monthsPerYear: 1,
      amount: toRiyals(fullAward - firstBandAward),
    });
  }
  if (award !== fullAward) {
    lines.push({
      code: "resignation_reduction",
      label: `Resignation: ${share.why}`,
      labelAr: `الاستقالة: ${share.whyAr}`,
      amount: toRiyals(award - fullAward),
    });
  }

  return {
    amount: toRiyals(award),
    years: served / yearDays,
    breakdown: {
      currency: "SAR",
      legalBasis: LEGAL_BASIS,
      startDate,
      endDate,
      reason,
      monthlyWage,
      service: { fullYears, extraDays, daysInCurrentYear: yearDays, totalDays: service.totalDays },
      fullAward: toRiyals(fullAward),
      share: { fraction: share.text, explanation: share.why, explanationAr: share.whyAr },
      lines,
    },
  };
}

function awardShare(reason, served, yearDays) {
  if (reason === "termination") {
    return {
      top: 1n, bottom: 1n, text: "1",
      why: "the full award is due when the employer ends the contract",
      whyAr: "تستحق المكافأة كاملة عند إنهاء صاحب العمل للعقد",
    };
  }
  if (served < RULES.resignationMinYears * yearDays) {
    return {
      top: 0n, bottom: 1n, text: "0",
      why: "no award is due for less than 2 years of service",
      whyAr: "لا تستحق مكافأة عن خدمة تقل عن سنتين",
    };
  }
  if (served <= RULES.resignationMidYears * yearDays) {
    return {
      top: 1n, bottom: 3n, text: "1/3",
      why: "one third is due for 2 to 5 years of service",
      whyAr: "يستحق ثلث المكافأة عن خدمة من سنتين إلى خمس سنوات",
    };
  }
  if (served < RULES.resignationFullYears * yearDays) {
    return {
      top: 2n, bottom: 3n, text: "2/3",
      why: "two thirds are due for more than 5 and less than 10 years of service",
      whyAr: "يستحق ثلثا المكافأة عن خدمة تزيد على خمس سنوات وتقل عن عشر",
    };
  }
  return {
    top: 1n, bottom: 1n, text: "1",
    why: "the full award is due from 10 years of service",
    whyAr: "تستحق المكافأة كاملة عن خدمة عشر سنوات فأكثر",
  };
}

function parseDate(value, name) {
  const match = typeof value === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error(`${name} must be a date string in the form YYYY-MM-DD.`);
  const [year, month, day] = match.slice(1).map(Number);
  if (year < EARLIEST_YEAR) {
    throw new Error(`${name} (${value}) is before ${EARLIEST_YEAR}. Use a Gregorian date, not Hijri.`);
  }
  const time = Date.UTC(year, month - 1, day);
  // Date.UTC rolls 30 February over to March; a real date survives the round trip.
  if (new Date(time).toISOString().slice(0, 10) !== value) {
    throw new Error(`${name} (${value}) is not a real calendar date.`);
  }
  return { year, month, day, time };
}

function measureService(start, end) {
  let fullYears = end.year - start.year;
  if (anniversary(start, fullYears) > end.time) fullYears -= 1;
  const last = anniversary(start, fullYears);
  return {
    fullYears,
    extraDays: (end.time - last) / DAY_MS,
    yearDays: (anniversary(start, fullYears + 1) - last) / DAY_MS,
    totalDays: (end.time - start.time) / DAY_MS,
  };
}

function anniversary(start, years) {
  const year = start.year + years;
  const lastDayOfMonth = new Date(Date.UTC(year, start.month, 0)).getUTCDate();
  return Date.UTC(year, start.month - 1, Math.min(start.day, lastDayOfMonth));
}

/** Divides non-negative BigInts, rounding half up. */
function divideRounded(top, bottom) {
  return (2n * top + bottom) / (2n * bottom);
}

function toRiyals(halalas) {
  return Number(halalas) / 100;
}
