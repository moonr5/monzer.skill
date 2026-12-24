/**
 * Shop basket pricing.
 *
 * Money
 * - Every amount, in and out, is a number in the currency's main unit: 19.99 means $19.99.
 *   Calculation is done in whole minor units (cents), so results have no floating-point drift.
 * - An amount finer than the currency allows (9.999 USD, 10.5 JPY) is an error, not silently rounded.
 *
 * Coupon
 * - A percent discount is rounded once, on the total of the eligible items, half up.
 * - The discount is shared over the eligible lines in proportion to their subtotals, so the
 *   line discounts always add up exactly to the basket discount.
 * - A fixed discount is taken once per basket and never exceeds the eligible items' subtotal.
 * - `minSpend` is compared with the whole basket before discount; reaching it exactly is enough.
 * - `expiresAt` is the first moment the coupon no longer works.
 * - `skus: []` means no item is eligible. Leave `skus` out for a coupon on everything.
 */

// ISO 4217 minor units. Not read from Intl, which reports display digits (e.g. 0 for IQD).
const DEFAULT_DECIMALS = 2;
const DECIMALS = new Map([
  ...["BIF", "CLP", "DJF", "GNF", "ISK", "JPY", "KMF", "KRW", "PYG", "RWF", "UGX", "UYI",
    "VND", "VUV", "XAF", "XOF", "XPF"].map((code) => [code, 0]),
  ...["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"].map((code) => [code, 3]),
  ...["CLF", "UYW"].map((code) => [code, 4]),
]);
const CURRENCIES = new Set([...Intl.supportedValuesOf("currency"), ...DECIMALS.keys()]);

const PERCENT_DECIMALS = 6;
const FULL_PERCENT = 100n * 10n ** BigInt(PERCENT_DECIMALS);

/**
 * @typedef {"no_coupon" | "expired" | "no_eligible_items" | "min_spend_not_met" | "no_discount"} CouponReason
 *   `no_discount`: the coupon is valid but takes nothing off (free items, or it rounds to zero).
 *
 * @typedef {object} CouponStatus
 * @property {boolean} applied
 * @property {CouponReason | null} reason  Why it was not applied; null when it was.
 * @property {number | null} amountNeeded  For `min_spend_not_met`: how much more to spend. Otherwise null.
 */

/**
 * @param {object} input
 * @param {string} input.currency  ISO 4217 code, such as "USD".
 * @param {{ sku: string, quantity: number, unitPrice: number }[]} input.items  May be empty.
 * @param {{ code: string, type: "percent" | "fixed", value: number, minSpend?: number,
 *   expiresAt?: Date | string | number, skus?: string[] } | null} [input.coupon]
 *   A percent `value` of 10 means 10%.
 * @param {Date | string | number} [input.now]  Defaults to the current time. Times are a Date,
 *   epoch milliseconds, or an ISO string with "Z" or an offset. A plain date is midnight UTC
 *   at the start of that day.
 * @returns {{
 *   items: { sku: string, quantity: number, unitPrice: number, subtotal: number, discount: number, total: number }[],
 *   subtotal: number, discount: number, total: number, couponStatus: CouponStatus }}
 * @throws {Error} When the input makes no sense. A coupon that merely does not apply never throws.
 */
export function priceBasket(input) {
  requireObject(input, "input");
  const { currency, items, coupon, now } = input;

  if (typeof currency !== "string" || !CURRENCIES.has(currency)) {
    fail("currency", "must be an ISO 4217 code such as \"USD\"", currency);
  }
  const decimals = DECIMALS.get(currency) ?? DEFAULT_DECIMALS;
  const lines = readItems(items, decimals);
  const rule = coupon == null ? null : readCoupon(coupon, decimals);
  const time = now === undefined ? Date.now() : readTime(now, "now");

  const subtotal = sum(lines.map((line) => line.subtotal));
  const { discounts, reason, missing } = applyCoupon(rule, lines, subtotal, time);
  const discount = sum(discounts);
  const money = (minor) => toMajor(minor, decimals);

  return {
    items: lines.map((line, i) => ({
      sku: line.sku,
      quantity: line.quantity,
      unitPrice: money(line.unitPrice),
      subtotal: money(line.subtotal),
      discount: money(discounts[i]),
      total: money(line.subtotal - discounts[i]),
    })),
    subtotal: money(subtotal),
    discount: money(discount),
    total: money(subtotal - discount),
    couponStatus: {
      applied: reason === null,
      reason,
      amountNeeded: missing === null ? null : money(missing),
    },
  };
}

// --- Rules (amounts are BigInt minor units) ---

function applyCoupon(rule, lines, subtotal, time) {
  const refuse = (reason, missing = null) => ({ discounts: lines.map(() => 0n), reason, missing });

  // Ordered so the shopper is never told to spend more on a coupon that still would not work.
  if (!rule) return refuse("no_coupon");
  if (rule.expiresAt !== null && time >= rule.expiresAt) return refuse("expired");
  const isEligible = (line) => rule.skus === null || rule.skus.has(line.sku);
  if (!lines.some(isEligible)) return refuse("no_eligible_items");
  if (subtotal < rule.minSpend) return refuse("min_spend_not_met", rule.minSpend - subtotal);

  const weights = lines.map((line) => (isEligible(line) ? line.subtotal : 0n));
  const base = sum(weights);
  const discount = rule.type === "percent"
    ? (base * rule.value * 2n + FULL_PERCENT) / (FULL_PERCENT * 2n) // round half up
    : rule.value < base ? rule.value : base;
  if (discount === 0n) return refuse("no_discount");

  return { discounts: allocate(discount, weights, base), reason: null, missing: null };
}

/** Splits `amount` by weight; leftover units go to the largest remainders, earlier lines first. */
function allocate(amount, weights, totalWeight) {
  const shares = weights.map((weight) => (amount * weight) / totalWeight);
  const leftover = Number(amount - sum(shares));
  weights
    .map((weight, index) => ({ index, remainder: (amount * weight) % totalWeight }))
    .sort((a, b) => (a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1))
    .slice(0, leftover)
    .forEach(({ index }) => { shares[index] += 1n; });
  return shares;
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0n);
}

// --- Reading and checking input ---

function readItems(items, decimals) {
  if (!Array.isArray(items)) fail("items", "must be an array", items);
  return Array.from(items, (item, i) => {
    const path = `items[${i}]`;
    requireObject(item, path);
    const { sku, quantity } = item;
    requireText(sku, `${path}.sku`);
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      fail(`${path}.quantity`, "must be a whole number of 1 or more", quantity);
    }
    const unitPrice = readDecimal(item.unitPrice, decimals, `${path}.unitPrice`);
    return { sku, quantity, unitPrice, subtotal: unitPrice * BigInt(quantity) };
  });
}

function readCoupon(coupon, decimals) {
  requireObject(coupon, "coupon");
  const { code, type, value, minSpend, expiresAt, skus } = coupon;
  requireText(code, "coupon.code");
  if (type !== "percent" && type !== "fixed") {
    fail("coupon.type", "must be \"percent\" or \"fixed\"", type);
  }
  const amount = readDecimal(value, type === "percent" ? PERCENT_DECIMALS : decimals, "coupon.value");
  if (amount === 0n) fail("coupon.value", "must be more than 0", value);
  if (type === "percent" && amount > FULL_PERCENT) fail("coupon.value", "must be at most 100 percent", value);

  if (skus != null) {
    if (!Array.isArray(skus)) fail("coupon.skus", "must be an array", skus);
    Array.from(skus, (sku, i) => requireText(sku, `coupon.skus[${i}]`));
  }
  return {
    type,
    value: amount,
    minSpend: minSpend == null ? 0n : readDecimal(minSpend, decimals, "coupon.minSpend"),
    expiresAt: expiresAt == null ? null : readTime(expiresAt, "coupon.expiresAt"),
    skus: skus == null ? null : new Set(skus),
  };
}

/** Converts 19.99 to 1999n, refusing anything that has no exact form at that precision. */
function readDecimal(value, decimals, path) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    fail(path, "must be a number of 0 or more", value);
  }
  const scale = 10 ** decimals;
  const scaled = Math.round(value * scale);
  if (!Number.isSafeInteger(scaled)) fail(path, "is too large", value);
  if (scaled / scale !== value) fail(path, `must have at most ${decimals} decimal places`, value);
  return BigInt(scaled);
}

function toMajor(minor, decimals) {
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("The basket amount is too large to calculate exactly");
  }
  return Number(minor) / 10 ** decimals;
}

const ISO_TIME = /^(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;

function readTime(value, path) {
  let time = NaN;
  if (value instanceof Date) time = value.getTime();
  else if (typeof value === "number") time = new Date(value).getTime();
  else if (typeof value === "string") {
    // Without an offset the answer would depend on the server's time zone. JavaScript also
    // turns 30 February into 2 March, so the calendar date is checked separately.
    const date = ISO_TIME.exec(value)?.[1];
    const day = new Date(`${date}T00:00:00Z`);
    if (!Number.isNaN(day.getTime()) && day.toISOString().startsWith(date)) time = Date.parse(value);
  }
  if (Number.isNaN(time)) {
    fail(path, "must be a valid Date, epoch milliseconds, or ISO time with \"Z\" or an offset", value);
  }
  return time;
}

function requireObject(value, path) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) fail(path, "must be an object", value);
}

function requireText(value, path) {
  if (typeof value !== "string" || value.trim() === "") fail(path, "must be a non-empty string", value);
}

function fail(path, problem, value) {
  const shown = typeof value === "string" ? JSON.stringify(value)
    : value !== null && typeof value === "object" ? (Array.isArray(value) ? "an array" : "an object")
    : String(value);
  throw new Error(`${path} ${problem} (got ${shown})`);
}
