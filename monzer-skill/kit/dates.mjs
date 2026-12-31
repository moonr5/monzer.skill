// Plain dates are 'YYYY-MM-DD' strings and never pass through the local time zone. Instants are Date objects.
const DAY = 86400000;
const ms = (d) => Date.parse(d + 'T00:00:00Z');
const text = (t) => new Date(t).toISOString().slice(0, 10);

export function checkDate(value, name = 'Date') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${name} must be YYYY-MM-DD`);
  if (+value.slice(0, 4) >= 1300 && +value.slice(0, 4) < 1500) throw new Error(`${name} ${value} looks like a Hijri date; convert it first`);
  const t = ms(value);
  if (Number.isNaN(t) || text(t) !== value) throw new Error(`${name} ${value} does not exist`);
  return value;
}
export const addDays = (d, n) => text(ms(checkDate(d)) + n * DAY);
export const daysBetween = (a, b) => (ms(checkDate(b)) - ms(checkDate(a))) / DAY;
export const weekday = (d) => new Date(ms(checkDate(d))).getUTCDay(); // 0 = Sunday

// 31 January + 1 month = the last day of February. Always count from the original date, not from the last result.
export function addMonths(d, n) {
  checkDate(d);
  const [y, m, day] = d.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return text(Date.UTC(y, m - 1 + n, Math.min(day, last)));
}

export function workingDays(start, end, { weekend = [5, 6], holidays = [] } = {}) {
  if (daysBetween(start, end) < 0) throw new Error('End is before start');
  const off = new Set(holidays.map((h) => checkDate(h, 'Holiday')));
  let n = 0;
  for (let t = ms(start); t <= ms(end); t += DAY) if (!weekend.includes(new Date(t).getUTCDay()) && !off.has(text(t))) n++;
  return n;
}

// Ranges that include the start and exclude the end: back-to-back bookings do not clash.
export const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;

const formats = new Map();
function parts(instant, zone) {
  if (!formats.has(zone)) formats.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  return Object.fromEntries(formats.get(zone).formatToParts(instant).map((p) => [p.type, p.value]));
}
export function dateIn(zone, instant = new Date()) { const p = parts(instant, zone); return `${p.year}-${p.month}-${p.day}`; }
export function timeIn(zone, instant = new Date()) { const p = parts(instant, zone); return `${p.hour}:${p.minute}`; }

// The instant of a wall-clock time in a zone. A time skipped by a clock change throws; a repeated one gives the first.
export function instantOf(date, time, zone) {
  checkDate(date);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Time must be HH:MM');
  const wall = Date.parse(`${date}T${time}:00Z`);
  const offset = (t) => { const p = parts(new Date(t), zone); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t; };
  const found = [...new Set([wall - offset(wall - DAY), wall - offset(wall + DAY)])]
    .filter((t) => dateIn(zone, new Date(t)) === date && timeIn(zone, new Date(t)) === time).sort((a, b) => a - b);
  if (!found.length) throw new Error(`${date} ${time} does not exist in ${zone}: the clocks change then`);
  return new Date(found[0]);
}
