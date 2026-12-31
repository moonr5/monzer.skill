/** At most `max` requests per address in each period. Kept in memory: enough for one server. */
export function limit(max, period) {
  const seen = new Map();
  return function rateLimit(req, res, next) {
    const now = Date.now();
    if (seen.size > 10_000) for (const [key, entry] of seen) if (entry.until <= now) seen.delete(key);
    let entry = seen.get(req.ip);
    if (!entry || entry.until <= now) seen.set(req.ip, (entry = { count: 0, until: now + period }));
    entry.count += 1;
    if (entry.count <= max) return next();
    res.set("Retry-After", String(Math.ceil((entry.until - now) / 1000))).status(429).json({ error: "Too many tries. Wait a minute, then try again." });
  };
}
