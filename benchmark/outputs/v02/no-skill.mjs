/**
 * Basket pricing.
 *
 * Money: `unitPrice`, `minSpend` and fixed coupon `value`s are numbers in the
 * currency's major unit (19.99 = EUR 19.99, 500 = JPY 500), as are all returned
 * amounts. Sums are done in whole minor units, so results carry no float drift.
 *
 * Coupon rules:
 * - The discount is worked out once on the combined eligible items (percentages
 *   round half up), then split over the lines in proportion to their subtotals,
 *   so line discounts always add up to the basket discount.
 * - A fixed coupon is taken off once per basket, never per unit, and is capped
 *   at the value of the eligible items.
 * - `minSpend` is compared with the whole basket's subtotal, also when `skus`
 *   is set. Reaching it exactly is enough.
 * - The coupon is no longer valid from the instant `expiresAt` onwards.
 * - `skus: []` matches nothing; leave `skus` out for an unrestricted coupon.
 *
 * Dates (`now`, `expiresAt`): a Date, epoch milliseconds, or an ISO 8601 string.
 * Strings without an offset are read as UTC, so "2026-12-31" is the start of
 * that day. `now` is only required when the coupon has an `expiresAt`.
 *
 * couponStatus: `{ applied, code, reason }`
 * - applied: true  -> reason is null
 * - applied: false -> reason is one of
 *     "no_coupon"          no coupon was given (code is null)
 *     "expired"
 *     "no_eligible_items"  nothing in the basket matches the coupon
 *     "min_spend_not_met"  also has `minSpend` and `missing` (still to spend)
 *     "no_discount"        the discount comes to zero, e.g. on free items
 *
 * A coupon that merely does not apply is reported there; malformed input throws.
 */

// ISO 4217 minor-unit digits that differ from 2. Intl is not used for this: its
// digits follow display customs, which differ from ISO for some currencies.
const MINOR_DIGITS = new Map([
  ...['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX',
    'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'].map((c) => [c, 0]),
  ...['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'].map((c) => [c, 3]),
  ...['CLF', 'UYW'].map((c) => [c, 4]),
]);

// Recent codes are listed explicitly in case the runtime's data predates them.
const CURRENCIES = new Set([...Intl.supportedValuesOf('currency'), 'XCG', 'ZWG']);

const PERCENT_SCALE = 1_000_000; // percentages are precise to 6 decimals

export function priceBasket(input) {
  requireObject(input, 'input');
  const { currency, items, coupon, now } = input;

  const digits = minorDigits(currency);
  const factor = 10 ** digits;
  const toMinor = (value, name) => parseMoney(value, name, digits);
  const toMajor = (minor) => minor / factor;

  if (!Array.isArray(items)) throw new Error('items must be an array');
  const lines = Array.from(items, (item, i) => parseItem(item, `items[${i}]`, toMinor));
  const subtotal = safe(sum(lines.map((l) => l.subtotal)), 'basket subtotal');

  const nowMs = now == null ? null : parseInstant(now, 'now');
  const parsedCoupon = coupon == null ? null : parseCoupon(coupon, toMinor);

  const { discounts, couponStatus } = applyCoupon(parsedCoupon, lines, subtotal, nowMs, toMajor);
  const discount = sum(discounts);

  return {
    items: lines.map((line, i) => ({
      sku: line.sku,
      quantity: line.quantity,
      unitPrice: toMajor(line.unitPrice),
      subtotal: toMajor(line.subtotal),
      discount: toMajor(discounts[i]),
      total: toMajor(line.subtotal - discounts[i]),
    })),
    subtotal: toMajor(subtotal),
    discount: toMajor(discount),
    total: toMajor(subtotal - discount),
    couponStatus,
  };
}

function applyCoupon(coupon, lines, subtotal, nowMs, toMajor) {
  const rejected = (reason, extra) => ({
    discounts: lines.map(() => 0),
    couponStatus: { applied: false, code: coupon?.code ?? null, reason, ...extra },
  });

  if (!coupon) return rejected('no_coupon');

  if (coupon.expiresAt !== null) {
    if (nowMs === null) throw new Error('now is required when the coupon has an expiresAt');
    if (nowMs >= coupon.expiresAt) return rejected('expired');
  }

  const isEligible = (line) => coupon.skus === null || coupon.skus.has(line.sku);
  if (!lines.some(isEligible)) return rejected('no_eligible_items');

  if (subtotal < coupon.minSpend) {
    return rejected('min_spend_not_met', {
      minSpend: toMajor(coupon.minSpend),
      missing: toMajor(coupon.minSpend - subtotal),
    });
  }

  const weights = lines.map((line) => (isEligible(line) ? line.subtotal : 0));
  const eligible = sum(weights);
  const discount = coupon.type === 'percent'
    ? percentOf(eligible, coupon.value)
    : Math.min(coupon.value, eligible);
  if (discount === 0) return rejected('no_discount');

  return {
    discounts: allocate(discount, weights, eligible),
    couponStatus: { applied: true, code: coupon.code, reason: null },
  };
}

/** `scaledPercent` % of `amount`, rounded half up. BigInt keeps the product exact. */
function percentOf(amount, scaledPercent) {
  const divisor = 100n * BigInt(PERCENT_SCALE);
  return Number((BigInt(amount) * BigInt(scaledPercent) + divisor / 2n) / divisor);
}

/**
 * Splits `amount` in proportion to `weights` (which add up to `totalWeight`).
 * Units left after rounding down go to the largest remainders, earlier lines
 * first. As amount <= totalWeight, no line gets more than its own weight.
 */
function allocate(amount, weights, totalWeight) {
  const parts = weights.map((weight, index) => {
    const product = BigInt(amount) * BigInt(weight);
    const divisor = BigInt(totalWeight);
    return { index, share: Number(product / divisor), remainder: product % divisor };
  });
  const shares = parts.map((p) => p.share);
  const leftover = amount - sum(shares);
  parts
    .sort((a, b) => (a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1))
    .slice(0, leftover)
    .forEach(({ index }) => { shares[index] += 1; });
  return shares;
}

function parseItem(item, name, toMinor) {
  requireObject(item, name);
  const { sku, quantity } = item;
  requireText(sku, `${name}.sku`);
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new Error(`${name}.quantity must be a whole number of at least 1`);
  }
  const unitPrice = toMinor(item.unitPrice, `${name}.unitPrice`);
  return { sku, quantity, unitPrice, subtotal: safe(unitPrice * quantity, `${name} subtotal`) };
}

function parseCoupon(coupon, toMinor) {
  requireObject(coupon, 'coupon');
  const { code, type, value, minSpend, expiresAt, skus } = coupon;
  requireText(code, 'coupon.code');

  let parsedValue;
  if (type === 'percent') {
    if (!Number.isFinite(value) || value <= 0 || value > 100) {
      throw new Error('coupon.value must be above 0 and at most 100 for a percent coupon');
    }
    parsedValue = Math.round(value * PERCENT_SCALE);
  } else if (type === 'fixed') {
    parsedValue = toMinor(value, 'coupon.value');
    if (parsedValue === 0) throw new Error('coupon.value must be above 0');
  } else {
    throw new Error('coupon.type must be "percent" or "fixed"');
  }

  if (skus != null) {
    if (!Array.isArray(skus)) throw new Error('coupon.skus must be an array');
    Array.from(skus, (sku, i) => requireText(sku, `coupon.skus[${i}]`));
  }

  return {
    code,
    type,
    value: parsedValue,
    minSpend: minSpend == null ? 0 : toMinor(minSpend, 'coupon.minSpend'),
    expiresAt: expiresAt == null ? null : parseInstant(expiresAt, 'coupon.expiresAt'),
    skus: skus == null ? null : new Set(skus),
  };
}

function minorDigits(currency) {
  if (typeof currency !== 'string' || !CURRENCIES.has(currency)) {
    throw new Error('currency must be an uppercase ISO 4217 code such as "EUR"');
  }
  return MINOR_DIGITS.get(currency) ?? 2;
}

/** Major-unit number -> whole minor units. Refuses amounts the currency cannot express. */
function parseMoney(value, name, digits) {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a number of at least 0`);
  }
  const scaled = value * 10 ** digits;
  const minor = safe(Math.round(scaled), name);
  // Forgive float noise (0.1 + 0.2), not real extra decimals (9.995).
  if (Math.abs(scaled - minor) > Math.max(1e-6, scaled * 4 * Number.EPSILON)) {
    throw new Error(`${name} has more than the ${digits} decimals the currency allows`);
  }
  return minor + 0; // turns -0 into 0
}

const ISO_DATE = /^(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/** Date, epoch milliseconds or ISO 8601 string -> epoch milliseconds. */
function parseInstant(value, name) {
  let ms = NaN;
  if (value instanceof Date) {
    ms = value.getTime();
  } else if (typeof value === 'number') {
    ms = new Date(value).getTime();
  } else if (typeof value === 'string') {
    const [, day, time, offset] = ISO_DATE.exec(value) ?? [];
    // Date.parse would roll 30 February over into March.
    if (day && isRealDay(day)) ms = Date.parse(time && !offset ? `${value}Z` : value);
  }
  if (Number.isNaN(ms)) {
    throw new Error(`${name} must be a valid Date, epoch milliseconds or ISO 8601 string`);
  }
  return ms;
}

function isRealDay(day) {
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day);
}

function requireObject(value, name) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${name} must be an object`);
  }
}

function requireText(value, name) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${name} must be a non-empty string`);
  }
}

function safe(minor, name) {
  if (!Number.isSafeInteger(minor)) throw new Error(`${name} is too large`);
  return minor;
}

function sum(numbers) {
  return numbers.reduce((a, b) => a + b, 0);
}
