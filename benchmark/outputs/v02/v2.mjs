/**
 * Prices a basket and applies at most one coupon.
 *
 * Money: every amount in and out is a number in the currency's main unit (19.99 = $19.99). Sums are
 * done in whole minor units, using the currency's own decimals (USD 2, JPY 0, KWD 3).
 *
 * Coupon rules:
 * - `value` is a percentage (10 = 10%) or, for "fixed", one amount off the basket, not per item.
 * - A discount never exceeds the price of the items it covers.
 * - The discount is rounded once, half up, then shared over the covered lines in proportion to their
 *   subtotals, so the lines always add up exactly to the basket figures.
 * - `minSpend` is compared with the whole basket's subtotal, before discount. Reaching it is enough.
 * - `skus` limits which items are discounted. An empty list covers nothing.
 * - The coupon stops working at the instant `expiresAt`. To include all of 31 December, pass the
 *   start of 1 January in the shop's time zone.
 *
 * `now` and `expiresAt` are a Date, epoch milliseconds or an ISO 8601 string (UTC if it has no
 * offset). `now` is required only when the coupon has an `expiresAt`.
 *
 * `couponStatus` is one of:
 * - "none"               no coupon was given
 * - "applied"            the coupon reduced the total
 * - "expired"            `now` is at or after `expiresAt`
 * - "no_eligible_items"  nothing in the basket is covered by the coupon
 * - "min_spend_not_met"  the basket subtotal is below `minSpend`
 * - "no_discount"        valid, but it takes nothing off (free items, or it rounds to zero)
 *
 * A coupon that cannot be used is a status; malformed input throws an Error.
 */
export function priceBasket({ currency, items, coupon, now } = {}) {
  const decimals = currencyDecimals(currency);
  const toMinor = (amount, name) => parseMoney(amount, decimals, name);
  const toMajor = (minor) => minor / 10 ** decimals;

  if (!Array.isArray(items)) fail("items must be an array");
  const lines = Array.from(items, (item, i) => {
    const name = `items[${i}]`;
    if (!isObject(item)) fail(`${name} must be an object`);
    const { sku, quantity, unitPrice } = item;
    if (!isText(sku)) fail(`${name}.sku must be a non-empty string`);
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      fail(`${name}.quantity must be a whole number of at least 1`);
    }
    const subtotal = toMinor(unitPrice, `${name}.unitPrice`) * quantity;
    return { sku, quantity, unitPrice, subtotal, discount: 0 };
  });

  const subtotal = sum(lines);
  // Every line is no larger than the sum, so this one check covers them all.
  if (!Number.isSafeInteger(subtotal)) fail("basket total is too large to price exactly");

  const rules = readCoupon(coupon, now, toMinor);
  const { couponStatus, discount } = applyCoupon(rules, lines, subtotal);

  return {
    items: lines.map((line) => ({
      sku: line.sku,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      subtotal: toMajor(line.subtotal),
      discount: toMajor(line.discount),
      total: toMajor(line.subtotal - line.discount),
    })),
    subtotal: toMajor(subtotal),
    discount: toMajor(discount),
    total: toMajor(subtotal - discount),
    couponStatus,
  };
}

/** Validates the coupon in full, even if it later turns out to be unusable. */
function readCoupon(coupon, now, toMinor) {
  const nowMs = now == null ? null : parseInstant(now, "now");
  if (coupon == null) return null;
  if (!isObject(coupon)) fail("coupon must be an object");

  const { code, type, value, minSpend, expiresAt, skus } = coupon;
  if (!isText(code)) fail("coupon.code must be a non-empty string");
  if (type !== "percent" && type !== "fixed") fail('coupon.type must be "percent" or "fixed"');
  if (!Number.isFinite(value) || value <= 0) fail("coupon.value must be a number above 0");
  if (type === "percent" && value > 100) fail("coupon.value cannot be more than 100 percent");
  if (skus != null && !(Array.isArray(skus) && Array.from(skus).every(isText))) {
    fail("coupon.skus must be an array of non-empty strings");
  }
  if (expiresAt != null && nowMs === null) fail("now is required when the coupon has an expiresAt");

  return {
    type,
    value: type === "fixed" ? toMinor(value, "coupon.value") : value,
    minSpend: minSpend == null ? 0 : toMinor(minSpend, "coupon.minSpend"),
    expired: expiresAt != null && nowMs >= parseInstant(expiresAt, "coupon.expiresAt"),
    skus: skus == null ? null : new Set(skus),
  };
}

/** Decides the status and, when the coupon applies, writes each covered line's discount. */
function applyCoupon(rules, lines, subtotal) {
  const refuse = (couponStatus) => ({ couponStatus, discount: 0 });

  if (!rules) return refuse("none");
  if (rules.expired) return refuse("expired");
  const covered = rules.skus ? lines.filter((line) => rules.skus.has(line.sku)) : lines;
  if (covered.length === 0) return refuse("no_eligible_items");
  if (subtotal < rules.minSpend) return refuse("min_spend_not_met");

  const coveredSubtotal = sum(covered);
  const discount =
    rules.type === "percent"
      ? percentOf(coveredSubtotal, rules.value)
      : Math.min(rules.value, coveredSubtotal);
  if (discount === 0) return refuse("no_discount");

  shareDiscount(covered, coveredSubtotal, discount);
  return { couponStatus: "applied", discount };
}

/**
 * Splits the discount in proportion to line subtotals. Minor units left over from rounding down go
 * to the lines that lost the largest fraction; equal fractions go in basket order.
 */
function shareDiscount(lines, linesSubtotal, discount) {
  const divisor = BigInt(linesSubtotal);
  let left = discount;
  const lost = lines.map((line) => {
    const share = BigInt(line.subtotal) * BigInt(discount);
    line.discount = Number(share / divisor);
    left -= line.discount;
    return { line, fraction: share % divisor };
  });
  lost.sort((a, b) => (a.fraction === b.fraction ? 0 : a.fraction > b.fraction ? -1 : 1));
  for (const { line } of lost.slice(0, left)) line.discount += 1;
}

/** Exact percentage, rounded half up. The percentage is read as written, so 1.1 means 11/10. */
function percentOf(minor, percent) {
  const [digits, exponent = "0"] = String(percent).split("e");
  const [whole, fraction = ""] = digits.split(".");
  // percent <= 100, so any exponent is negative.
  const divisor = 100n * 10n ** BigInt(fraction.length - Number(exponent));
  const product = BigInt(minor) * BigInt(whole + fraction);
  return Number((2n * product + divisor) / (2n * divisor));
}

/**
 * ISO 4217 currencies that do not have 2 decimals. Listed here because Intl reports display
 * decimals, which differ for some currencies (it gives IQD and HUF none).
 */
const CURRENCY_DECIMALS = new Map([
  ..."BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF"
    .split(" ")
    .map((code) => [code, 0]),
  ..."BHD IQD JOD KWD LYD OMR TND".split(" ").map((code) => [code, 3]),
  ..."CLF UYW".split(" ").map((code) => [code, 4]),
]);

function currencyDecimals(currency) {
  const code = typeof currency === "string" ? currency.toUpperCase() : "";
  if (!Intl.supportedValuesOf("currency").includes(code)) {
    fail('currency must be an ISO 4217 code such as "USD"');
  }
  return CURRENCY_DECIMALS.get(code) ?? 2;
}

function parseMoney(amount, decimals, name) {
  if (!Number.isFinite(amount) || amount < 0) fail(`${name} must be a number of 0 or more`);
  const scale = 10 ** decimals;
  const minor = Math.round(amount * scale);
  if (!Number.isSafeInteger(minor)) fail(`${name} is too large`);
  // Forgive floating point noise (0.1 + 0.2), but not a real fraction of a minor unit.
  if (Math.abs(minor / scale - amount) > Math.max(1e-9, amount * 1e-15)) {
    fail(`${name} has more than the ${decimals} decimals this currency allows`);
  }
  return minor + 0; // turns -0 into 0
}

const ISO_INSTANT =
  /^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

function parseInstant(input, name) {
  let ms = NaN;
  if (input instanceof Date) ms = input.getTime();
  else if (typeof input === "number") ms = new Date(input).getTime();
  else if (typeof input === "string") {
    const match = ISO_INSTANT.exec(input);
    if (match && isCalendarDate(match[1])) {
      const needsZone = input.includes("T") && !match[2];
      ms = Date.parse(needsZone ? `${input}Z` : input);
    }
  }
  if (Number.isNaN(ms)) fail(`${name} must be a valid Date, epoch milliseconds or ISO 8601 string`);
  return ms;
}

/** Refuses dates such as 30 February, which Date would move into March. */
function isCalendarDate(text) {
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

const sum = (lines) => lines.reduce((total, line) => total + line.subtotal, 0);
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value.trim() !== "";

function fail(message) {
  throw new Error(message);
}
