#!/usr/bin/env node
/* Opens an application in a real browser and writes down what happened.

   node browser_check.mjs http://localhost:3000 --out result.json --shots folder
     --pages /,/orders      pages to open; otherwise it follows links from the first page
     --max 12               most pages to open
     --widths 320,390,768,1440
     --storage state.json   Playwright sign-in state, for pages behind a login
     --production           the address serves a production build, so speed may be recorded
     --clicks 20            most buttons to try per page; 0 turns it off
     --allow-remote         needed for an address that is not on this computer
     --allow-writes         lets the page send POST, PUT, PATCH, DELETE and WebSocket messages; use only on test data

   By default POST, PUT, PATCH, DELETE and messages a page sends over a WebSocket are stopped before they leave the browser.
   Not stopped: a GET that changes data, and a WebSocket opened inside a web worker. Use test data if the app has either.
   Then: python3 quality.py record PROJECT --browser result.json */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = n => args.includes('--' + n);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const stop = m => { console.error('browser_check: ' + m); process.exit(2); };
if (!args[0] || args[0].startsWith('--')) stop('give the address first, for example http://localhost:3000');

let base;
try { base = new URL(args[0]); } catch { stop(`not an address: ${args[0]}`); }
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|.*\.localhost)$/;
if (!LOCAL.test(base.hostname) && !flag('allow-remote')) stop(`${base.hostname} is not this computer. If the owner agreed to it being opened, add --allow-remote.`);
if (!LOCAL.test(base.hostname) && flag('allow-writes')) stop('writes are never allowed on a remote address');

function find(name) {
  const from = [process.cwd() + '/x.js', import.meta.url];
  try { from.push(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/x.js'); } catch { /* npm may be absent */ }
  for (const f of from) { try { const r = createRequire(f); return { mod: r, path: r.resolve(name) }; } catch { /* try the next place */ } }
  return null;
}
const pw = find('playwright') ?? find('playwright-core') ?? find('@playwright/test');
if (!pw) stop('Playwright is not installed. Install it as a development dependency, or check the pages by hand and say that is what you did.');
const { chromium } = pw.mod(pw.path);
const axeFile = opt('axe') ?? find('axe-core/axe.min.js')?.path;
const axe = axeFile && fs.existsSync(axeFile) ? fs.readFileSync(axeFile, 'utf8') : null;

const widths = opt('widths', '320,390,768,1440').split(',').map(Number);
const max = Number(opt('max', 12)), clicks = Number(opt('clicks', 20));
const shots = opt('shots');
if (shots) fs.mkdirSync(shots, { recursive: true });
const RISKY = /log\s*-?out|sign\s*-?out|delete|remove|unsubscribe|deactivate|cancel (?:my )?(?:account|subscription)/i;
const seen = new Set(), queue = [], results = [], blocked = new Set(), stoppedMessages = new Map();
const add = u => {
  let x; try { x = new URL(u, base); } catch { return; }
  if (x.origin !== base.origin || RISKY.test(x.pathname) || /\.(pdf|zip|png|jpe?g|svg|csv|xlsx?|ics|webp)$/i.test(x.pathname)) return;
  const k = x.pathname + x.search;
  if (!seen.has(k)) { seen.add(k); queue.push(k); }
};
(opt('pages')?.split(',') ?? [base.pathname + base.search]).forEach(add);
const follow = !opt('pages');

const browser = await chromium.launch().catch(e => stop('the browser did not start: ' + e.message.split('\n')[0]));
async function context(width) {
  const c = await browser.newContext({ viewport: { width, height: width < 700 ? 800 : 900 }, storageState: opt('storage') });
  if (flag('allow-writes')) return c;
  if (!c.routeWebSocket) stop('this Playwright cannot stop WebSocket messages. Use version 1.48 or newer, or --allow-writes on test data.');
  // The page still connects and receives, so live screens and development servers work; what it sends goes nowhere.
  await c.routeWebSocket(/.*/, ws => {
    ws.connectToServer();
    ws.onMessage(() => { stoppedMessages.set(c, (stoppedMessages.get(c) ?? 0) + 1); blocked.add(`WebSocket message ${new URL(ws.url()).pathname}`); });
  });
  await c.route('**/*', r => {
    const q = r.request();
    if (['GET', 'HEAD', 'OPTIONS'].includes(q.method())) return r.fallback();
    blocked.add(`${q.method()} ${new URL(q.url()).pathname}`);
    return r.abort('blockedbyclient');
  });
  return c;
}
const settle = async p => { await p.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {}); await p.waitForTimeout(150); };

async function visit(route) {
  const out = { path: route, status: 0, title: '', errors: [], failed: [], thirdParty: [], overflow: null, images: [], axe: [], focusHidden: [], small: 0, dead: [], lcp: null, cls: null, bytes: 0, h1: 0 };
  const url = new URL(route, base).href;
  const wide = await context(1440), page = await wide.newPage();
  page.on('pageerror', e => out.errors.push(String(e.message).slice(0, 200)));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_BLOCKED_BY_CLIENT|Failed to load resource/.test(m.text())) out.errors.push(m.text().slice(0, 200)); });
  page.on('response', r => { if (r.status() >= 400 && r.url() !== url) (new URL(r.url()).origin === base.origin ? out.failed : out.thirdParty).push(`${r.status()} ${r.request().method()} ${r.url().replace(base.origin, '').slice(0, 120)}`); });
  page.on('requestfailed', r => { const e = r.failure()?.errorText ?? ''; if (!/ABORTED|BLOCKED_BY_CLIENT/.test(e)) (r.url().startsWith(base.origin) ? out.failed : out.thirdParty).push(`${e} ${r.url().slice(0, 120)}`); });
  try {
    out.status = (await page.goto(url, { waitUntil: 'load', timeout: 20000 }))?.status() ?? 0;
    await settle(page);
    out.title = await page.title();
    Object.assign(out, await page.evaluate(() => ({
      h1: document.querySelectorAll('h1').length,
      images: [...document.images].filter(i => i.complete && !i.naturalWidth && i.src).map(i => i.src.slice(0, 120)),
      bytes: performance.getEntriesByType('resource').reduce((s, r) => s + (r.transferSize || 0), 0),
    })));
    if (follow) for (const h of await page.$$eval('a[href]', as => as.filter(a => !a.target).map(a => a.href))) add(h);
    if (axe) {
      await page.evaluate(axe);
      out.axe = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length, first: v.nodes[0].target.join(' ').slice(0, 120) })));
    }
    // Tab through the page: does anything change where the focus is?
    out.focusHidden = await page.evaluate(() => {
      const look = e => { const s = getComputedStyle(e); return [s.outlineStyle === 'none' ? '' : s.outlineWidth + s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor, s.textDecorationLine].join('|'); };
      const els = [...document.querySelectorAll('a[href],button:not([disabled]),input:not([type=hidden]):not([disabled]),select,textarea')].filter(e => e.offsetParent).slice(0, 60), bad = [];
      document.documentElement.style.setProperty('scroll-behavior', 'auto');
      for (const e of els) { e.style.transition = 'none'; const a = look(e); e.focus({ focusVisible: true, preventScroll: true }); if (document.activeElement === e && look(e) === a) bad.push((e.textContent || e.name || e.id || e.tagName).trim().slice(0, 40)); e.blur(); }
      return bad;
    });
    if (clicks) out.dead = await deadButtons(wide, url);
  } catch (e) { out.errors.push('could not be opened: ' + e.message.split('\n')[0]); }
  await wide.close();

  const wideAt = [];
  await Promise.all(widths.map(async w => {
    const c = await context(w), p = await c.newPage();
    try {
      await p.goto(url, { waitUntil: 'load', timeout: 20000 }); await settle(p);
      const o = await p.evaluate(() => {
        const d = document.documentElement, extra = Math.max(d.scrollWidth, document.body.scrollWidth) - d.clientWidth;
        if (extra <= 1 || ['hidden', 'clip'].includes(getComputedStyle(d).overflowX)) return null;
        const who = [...document.body.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > d.clientWidth + 1).slice(-1)[0];
        return { extra, element: who ? who.tagName.toLowerCase() + (who.id ? '#' + who.id : who.className && typeof who.className === 'string' ? '.' + who.className.trim().split(/\s+/)[0] : '') : '' };
      });
      if (o) wideAt.push({ width: w, ...o });
      if (w === 390) out.small = await p.evaluate(() => [...document.querySelectorAll('button,input:not([type=hidden]),select,[role=button]')].filter(e => { const r = (e.closest('label') ?? e.labels?.[0] ?? e).getBoundingClientRect(); return r.width && (r.width < 24 || r.height < 24); }).length);
      if (shots) await p.screenshot({ path: path.join(shots, `${route.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'home'}-${w}.png`), fullPage: true });
    } catch (e) { out.errors.push(`at ${w} px: ${e.message.split('\n')[0]}`); }
    await c.close();
  }));
  if (wideAt.length) out.overflow = wideAt.sort((a, b) => a.width - b.width);
  return out;
}

// A phone-like visit, one page at a time so that measurements do not disturb each other.
async function speed(route) {
  const c = await context(390), p = await c.newPage();
  await p.addInitScript(() => {
    window.__q = { lcp: 0, cls: 0 };
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__q.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__q.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  const cdp = await c.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 94_000 });
  await p.goto(new URL(route, base).href, { waitUntil: 'load', timeout: 40000 }).catch(() => {});
  await p.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  const q = await p.evaluate(() => window.__q).catch(() => null);
  await c.close();
  return q && { lcp: Math.round(q.lcp), cls: Math.round(q.cls * 1000) / 1000 };
}

async function deadButtons(ctx, url) {
  const p = await ctx.newPage(), dead = [];
  let requests = 0, dialogs = 0;
  p.on('request', () => requests++);
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  p.on('popup', x => { dialogs++; x.close().catch(() => {}); });
  const open = async () => { await p.goto(url, { waitUntil: 'load', timeout: 20000 }); await settle(p); };
  await open();
  const list = 'button:visible:not([disabled]), [role=button]:visible, a[href="#"]:visible, a[href=""]:visible';
  const n = Math.min(await p.locator(list).count(), clicks);
  for (let i = 0; i < n; i++) {
    const b = p.locator(list).nth(i);
    const name = ((await b.getAttribute('aria-label').catch(() => '')) || (await b.innerText({ timeout: 800 }).catch(() => ''))).trim().replace(/\s+/g, ' ').slice(0, 50);
    if (RISKY.test(name)) continue;
    await p.evaluate(() => {
      window.__n = 0;
      window.__o?.disconnect();
      window.__o = new MutationObserver(m => { window.__n += m.length; });
      window.__o.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
      for (const t of ['invalid', 'scroll', 'input', 'change']) document.addEventListener(t, () => { window.__n++; }, { capture: true, once: true });
    });
    const before = [requests, dialogs, p.url()], sent = stoppedMessages.get(ctx); await p.evaluate(() => { window.__c = 0; const w = navigator.clipboard?.writeText; if (w) navigator.clipboard.writeText = async () => { window.__c++; }; });
    if (!(await b.click({ timeout: 1500 }).then(() => true, () => false))) continue;
    await p.waitForTimeout(250);
    const moved = p.url().replace(/#$/, '') !== before[2].replace(/#$/, '');
    const did = await p.evaluate(() => window.__n + window.__c + (document.activeElement?.matches?.('input,select,textarea') ? 1 : 0)).catch(() => 1);
    if (!did && !moved && requests === before[0] && dialogs === before[1] && stoppedMessages.get(ctx) === sent) dead.push(name || '(no name)');
    if (did || moved || dialogs !== before[1]) await open();
  }
  await p.close();
  return dead;
}

const t0 = Date.now();
while (queue.length && results.length < max) results.push(...await Promise.all(queue.splice(0, Math.min(3, max - results.length)).map(visit)));
if (flag('production')) for (const r of results) Object.assign(r, await speed(r.path));
await browser.close();

const out = { url: base.origin, when: new Date().toISOString(), widths, production: flag('production'), axe: axe ? (axe.match(/axe v([\d.]+)/)?.[1] ?? 'found') : null, stoppedRequests: [...blocked], notOpened: queue, pages: results };
if (opt('out')) fs.writeFileSync(opt('out'), JSON.stringify(out, null, 1));
for (const p of results) {
  const bad = [];
  if (p.status >= 400) bad.push(`status ${p.status}`);
  if (p.errors.length) bad.push(`${p.errors.length} errors: ${p.errors[0]}`);
  if (p.failed.length) bad.push(`failed: ${p.failed.slice(0, 2).join(', ')}`);
  if (p.overflow) bad.push(`scrolls sideways at ${p.overflow.map(o => `${o.width} (${o.extra} px, ${o.element})`).join(', ')}`);
  const s = p.axe.filter(v => ['serious', 'critical'].includes(v.impact));
  if (s.length) bad.push(`axe: ${s.map(v => `${v.id} x${v.count}`).join(', ')}`);
  if (p.dead.length) bad.push(`nothing happens on: ${p.dead.join(', ')}`);
  if (p.focusHidden.length) bad.push(`focus not visible on: ${p.focusHidden.slice(0, 4).join(', ')}`);
  if (p.images.length) bad.push(`${p.images.length} broken images`);
  if (p.small) bad.push(`${p.small} controls under 24 px on a phone`);
  if (p.h1 !== 1) bad.push(`${p.h1} main headings`);
  if (p.lcp) bad.push(`LCP ${p.lcp} ms, CLS ${p.cls}`);
  console.log(`${p.path}  "${p.title}"\n  ${bad.join('\n  ') || 'nothing found'}`);
}
console.log(`\n${results.length} pages in ${Math.round((Date.now() - t0) / 1000)} s.${axe ? '' : ' axe-core was not found, so accessibility was not tested.'}${blocked.size ? ` Stopped before sending: ${[...blocked].join(', ')}.` : ''}${queue.length ? ` Not opened: ${queue.length} more pages.` : ''}`);
