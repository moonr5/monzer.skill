// node --test kit.test.mjs
import test from 'node:test'; import a from 'node:assert/strict';
import * as M from './money.mjs'; import * as D from './dates.mjs'; import * as A from './arabic.mjs'; import * as G from './gulf.mjs'; import * as C from './csv.mjs'; import * as F from './flow.mjs';
const line = (o) => ({ quantity: 1, unitPrice: 100, vatRate: 15, ...o });
test('money', () => {
  a.equal(M.toMinor(1.005, 'SAR'), 101); a.equal(M.toMinor(0.1 + 0.2, 'SAR'), 30); a.equal(M.toMinor(-1.005, 'SAR'), -101);
  a.equal(M.toMinor(1.2345, 'KWD'), 1235); a.equal(M.toMinor(1000, 'JPY'), 1000); a.equal(M.toMinor(1, 'IQD'), 1000); a.equal(M.toMinor(9.95, 'PKR'), 995); a.equal(M.toMinor(9.95, 'HUF'), 995); a.equal(M.toMinor(0, 'sar'), 0); a.equal(M.toMinor(1e9, 'SAR'), 1e11);
  for (const x of [NaN, Infinity, '5', null, 1e20]) a.throws(() => M.toMinor(x, 'SAR')); a.throws(() => M.toMinor(1, 'XYZ'));
  a.deepEqual(M.allocate(100, [1, 1, 1]), [34, 33, 33]); a.deepEqual(M.allocate(-100, [1, 1, 1]), [-34, -33, -33]); a.deepEqual(M.allocate(5, [0, 1]), [0, 5]);
  a.equal(M.percentOf(1000, 33.33), 333); a.equal(M.percentOf(429, 15), 64);
  a.throws(() => M.allocate(5, [0]));
});
test('invoice', () => {
  a.deepEqual(M.invoice({ currency: 'SAR', pricesIncludeVat: true, lines: [line({ unitPrice: 115 })] }), { lines: [{ net: 100, vat: 15, gross: 115 }], net: 100, vat: 15, gross: 115 });
  a.equal(M.invoice({ currency: 'SAR', pricesIncludeVat: false, lines: [line({ unitPrice: 953.5 * (1 - 55 / 100) })] }).net, 429.08);
  a.equal(M.invoice({ currency: 'KWD', pricesIncludeVat: false, lines: [line({ unitPrice: 1.234, vatRate: 0 })] }).net, 1.234);
  a.throws(() => M.invoice({ currency: 'SAR', pricesIncludeVat: false, lines: [line({ vatRate: 0.15 })] }), /fraction/);
  for (const o of [{ quantity: 0 }, { quantity: NaN }, { unitPrice: -1 }, { discountPercent: 101 }, { vatRate: undefined }, { unitPrice: '5' }]) a.throws(() => M.invoice({ currency: 'SAR', pricesIncludeVat: false, lines: [line(o)] }));
  for (let i = 0; i < 20000; i++) {
    const currency = ['SAR', 'KWD', 'JPY'][i % 3], k = 10 ** M.decimals(currency);
    const r = M.invoice({ currency, pricesIncludeVat: i % 2 === 0, lines: Array.from({ length: 1 + i % 7 }, () => line({ quantity: 1 + Math.floor(Math.random() * 9), unitPrice: Math.random() * 500, discountPercent: Math.random() * 100, vatRate: [0, 5, 15][i % 3] })) });
    const n = (x) => Math.round(x * k);
    for (const x of [...r.lines, r]) a.equal(n(x.net) + n(x.vat), n(x.gross));
    for (const f of ['net', 'vat', 'gross']) a.equal(r.lines.reduce((s, x) => s + n(x[f]), 0), n(r[f]));
  }
});
test('dates', () => {
  a.equal(D.addMonths('2026-01-31', 1), '2026-02-28'); a.equal(D.addMonths('2024-02-29', 12), '2025-02-28'); a.equal(D.addMonths('2026-03-31', -1), '2026-02-28'); a.equal(D.addMonths('2026-11-30', 3), '2027-02-28');
  for (const x of ['2026-02-30', '2026-2-3', '1448-07-15', null, '2026-13-01']) a.throws(() => D.checkDate(x));
  a.equal(D.workingDays('2026-09-20', '2026-09-24', { holidays: ['2026-09-23'] }), 4); a.throws(() => D.workingDays('2026-09-20', '2026-09-19'));
  a.equal(D.overlaps(1, 2, 2, 3), false); a.equal(D.overlaps(1, 3, 2, 4), true);
  a.equal(D.dateIn('Asia/Riyadh', new Date('2026-12-24T21:30:00Z')), '2026-12-25');
  a.equal(D.instantOf('2026-12-25', '00:30', 'Asia/Riyadh').toISOString(), '2026-12-24T21:30:00.000Z');
  a.equal(D.instantOf('2026-07-01', '09:00', 'America/New_York').toISOString(), '2026-07-01T13:00:00.000Z');
  a.throws(() => D.instantOf('2026-03-08', '02:30', 'America/New_York'), /clocks/); a.equal(D.instantOf('2026-11-01', '01:30', 'America/New_York').toISOString(), '2026-11-01T05:30:00.000Z');
});
test('arabic', () => {
  for (const [s, n] of [['1,234.50', 1234.5], ['١٬٢٣٤٫٥٠', 1234.5], ['۱۲۳', 123], ['SAR 1,234.50', 1234.5], ['1234.50 ر.س', 1234.5], ['ر.س.50', 50], ['-50', -50], ['50-', -50], ['(50)', -50], ['SAR (50)', -50], ['SAR -50', -50], ['1 234.50', 1234.5], ['100 ريال', 100], ['\u200f1,000\u200f', 1000], ['0', 0], ['-0', 0],
    ['', null], ['abc', null], ['1.2.3', null], ['12,34', null], ['1.234,50', null], ['KD.500', null], ['.500', null], ['12abc34', null], ['--5', null], ['(-5)', null], ['1.5٫2', null]]) a.equal(A.parseAmount(s), n, s);
  a.equal(A.parseAmount(null), null);
  a.ok(A.matches('أحمد القحطاني', 'احمد')); a.ok(A.matches('فاطمة', 'فاطمه')); a.ok(A.matches('مُحَمَّد', 'محمد')); a.ok(A.matches('هدى', 'هدي')); a.ok(A.matches('ملف ١٢٣', '123')); a.ok(A.matches('José', 'jose')); a.ok(!A.matches('سارة', 'منى'));
});
test('gulf', () => {
  for (const p of ['0501234567', '501234567', '966501234567', '00966501234567', '+966 50 123 4567', '050-123-4567', '٠٥٠١٢٣٤٥٦٧', '+9660501234567', '(+966) 50 123 4567', '\u202a+966501234567\u202c']) a.equal(G.phone(p), '+966501234567', p);
  a.equal(G.phone('+44 (0)20 7123 4567'), '+442071234567'); a.equal(G.phone('0501234567', 'AE'), '+971501234567'); a.equal(G.phone('+971501234567'), '+971501234567'); a.equal(G.phone('0112345678'), '+966112345678');
  for (const p of ['12', '', '9.66501E+11', '050123456', 'abc', null]) a.equal(G.phone(p), null, String(p));
  a.equal(G.iban('SA03 8000 0000 6080 1016 7519'), 'SA0380000000608010167519'); a.equal(G.iban('AE07 0331 2345 6789 0123 456'), 'AE070331234567890123456'); a.equal(G.iban('SA0480000000608010167519'), null); a.equal(G.iban('SA038000000060801016751'), null);
  a.equal(G.saudiId('1000000008')?.kind, 'citizen'); a.equal(G.saudiId('1000000009'), null); a.equal(G.saudiId('3000000006'), null);
  a.equal(G.saudiVatNumber('300000000000003'), '300000000000003'); a.equal(G.saudiVatNumber('100000000000003'), null);
  const e = (startDate, endDate, monthlyWage, reason) => G.endOfService({ startDate, endDate, monthlyWage, reason }).amount;
  a.equal(e('2017-03-01', '2024-03-01', 10000, 'termination'), 45000); a.equal(e('2017-03-01', '2024-03-01', 10000, 'resignation'), 30000); a.equal(e('2018-06-15', '2023-06-15', 10000, 'resignation'), 8333.33); a.equal(e('2012-01-10', '2022-01-10', 10000, 'resignation'), 75000); a.equal(e('2021-01-01', '2022-12-31', 9000, 'resignation'), 0); a.equal(e('2021-01-01', '2023-01-01', 9000, 'resignation'), 3000);
  a.throws(() => e('1440-01-01', '1446-01-01', 9000, 'termination'), /Hijri/); a.throws(() => e('2024-01-01', '2023-01-01', 9000, 'termination')); a.throws(() => e('2020-01-01', '2023-01-01', 9000, 'x'));
  const b = Uint8Array.from(atob(G.zatcaQr({ seller: 'شركة', vatNumber: '300000000000003', timestamp: '2026-12-24T10:00:00Z', total: 115, vat: 15 })), (c) => c.charCodeAt(0));
  const f = []; for (let i = 0; i < b.length; i += 2 + b[i + 1]) f.push([b[i], new TextDecoder().decode(b.slice(i + 2, i + 2 + b[i + 1]))]);
  a.deepEqual(f, [[1, 'شركة'], [2, '300000000000003'], [3, '2026-12-24T10:00:00Z'], [4, '115.00'], [5, '15.00']]);
});
test('csv', () => {
  a.deepEqual(C.parseCsv('\uFEFFname;phone\r\n"Ali; ""Abu""\nx";1\r\n\r\nB;2'), [{ row: 1, cells: ['name', 'phone'] }, { row: 2, cells: ['Ali; "Abu"\nx', '1'] }, { row: 4, cells: ['B', '2'] }]);
  a.deepEqual(C.parseCsv('sep=;\na;b')[0], { row: 1, cells: ['a', 'b'] }); a.deepEqual(C.parseCsv(''), []); a.deepEqual(C.parseCsv('a,b\n , "x" ,').at(-1).cells, ['', 'x', '']); a.throws(() => C.parseCsv('a\n"b'), /row 2/);
  const out = C.toCsv(['name', 'n'], [['=HYPERLINK("x")', -5], ['سارة, أ', null]]);
  a.equal(out.charCodeAt(0), 0xFEFF); a.ok(!/(^|[\n,])"?=/.test(out)); a.ok(out.includes(',-5\r\n'));
  a.deepEqual(C.parseCsv(out).slice(1).map((r) => r.cells.map(C.fromSafeCell)), [['=HYPERLINK("x")', '-5'], ['سارة, أ', '']]);
});
test('flow', async () => {
  const s = F.states({ draft: { send: 'sent' }, sent: { pay: 'paid' }, paid: {} });
  a.equal(s.move('draft', 'send'), 'sent'); a.deepEqual(s.actions('sent'), ['pay']); a.throws(() => s.move('paid', 'pay'), { code: 'invalid_transition' }); a.throws(() => s.move('draft', 'constructor')); a.throws(() => F.states({ a: { x: 'b' } }));
  const b = new F.Balance(10); b.reserve('r1', 10); b.confirm('r1'); a.deepEqual(b.view, { total: 10, used: 10, pending: 0, available: 0 });
  a.throws(() => b.reserve('r2', 1), { code: 'insufficient', short: 1 }); b.refund('r1'); b.reserve('r2', 4); b.release('r2'); a.equal(b.view.available, 10); a.throws(() => b.release('r2')); a.throws(() => b.reserve('x', 0.5));
  const i = new F.Idempotency(); let n = 0; const work = async () => { await null; return ++n; };
  a.deepEqual(await Promise.all([i.run('u', 'k', { a: 1, b: 2 }, work), i.run('u', 'k', { b: 2, a: 1 }, work)]), [1, 1]); a.equal(await i.run('v', 'k', {}, work), 2);
  await a.rejects(i.run('u', 'k', { a: 2 }, work), { code: 'key_reused' });
  await a.rejects(i.run('u', 'f', {}, () => { throw new Error('down'); })); a.equal(await i.run('u', 'f', {}, work), 3);
});
