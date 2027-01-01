// Uses both pages of examples/declutter in a real browser and prints what it saw as JSON.
const { chromium } = require("playwright"), path = require("node:path"), { pathToFileURL } = require("node:url");
const at = (f) => pathToFileURL(path.join(__dirname, "..", "examples", "declutter", f)).href;
// What a person can see and use without scrolling: controls, and whole records.
const count = () => {
  const seen = (e, whole) => { const r = e.getBoundingClientRect(); if (!r.width || r.left < 0 || r.right > innerWidth + 1 || (whole && (r.top < 0 || r.bottom > innerHeight))) return false;
    const y = whole ? r.bottom - 4 : r.top + r.height / 2, hit = document.elementFromPoint(r.left + r.width / 2, y); return Boolean(hit && (e.contains(hit) || hit.contains(e))); };
  return { controls: [...document.querySelectorAll("button, input, select, a[href]")].filter((e) => seen(e)).length, records: [...document.querySelectorAll("#list > li[data-id]")].filter((e) => seen(e, true)).length };
};
(async () => {
  const browser = await chromium.launch(), out = { errors: [] };
  const open = async (f, width = 390) => { const c = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true }), p = await c.newPage(); p.setDefaultTimeout(5000); p.on("pageerror", (e) => out.errors.push(`${f}: ${e.message}`)); await p.goto(at(f)); return p; };
  const names = (p) => p.$$eval("#list li[data-id] b", (x) => x.map((e) => e.textContent)), toast = (p) => p.textContent("#toast");
  const fill = async (p, name) => { await p.fill("[name=name]", name); await p.fill("[name=phone]", "(503) 555-0199"); await p.selectOption("[name=service]", "Skin fade"); };
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  const b = await open("before.html"), B = (out.before = await b.evaluate(count));
  await b.click("[data-who=Ines]"); B.ines = await names(b); await b.click('[data-who=""]');
  await b.click("[data-sort=price]"); B.price = await names(b); await b.click("[data-sort=time]");
  await fill(b, "Test Client"); await b.click("form .solid"); B.added = (await names(b)).at(-1);
  await b.click('[aria-label="Edit Mateo Ruiz"]'); await b.fill("[name=name]", "Mateo Cruz"); await b.click("form .solid"); B.edited = (await names(b))[1];
  await b.click('[aria-label="Delete Mateo Cruz"]'); B.deleted = !(await names(b)).includes("Mateo Cruz"); await b.click("#toast button"); B.undone = (await names(b))[1];
  await b.click("#all"); await b.click("#ok"); B.confirmed = await toast(b);
  B.tabs = []; for (const t of ["clients", "reports"]) { await b.click(`[data-tab=${t}]`); B.tabs.push(await b.textContent("#other")); }

  const a = await open("after.html"), A = (out.after = await a.evaluate(count));
  await a.click("#filter"); await a.click('#menu label:has-text("Ines")'); A.ines = await names(a); await a.keyboard.press("Escape");
  A.filter = [await a.getAttribute("#filter", "aria-label"), await a.textContent("#state")]; await a.click("#state button");
  await a.click("#filter"); await a.click('#menu label:has-text("Price")'); A.price = await names(a); await a.keyboard.press("Escape"); await a.click("#state button");
  await a.click("#add"); await a.fill("[name=name]", "Half typed"); await a.keyboard.press("Escape"); await a.click("#add"); A.draft = await a.inputValue("[name=name]");
  await fill(a, "Test Client"); await a.click("form .solid"); A.added = (await names(a)).at(-1); A.exceptions = await a.$$eval("#list .wait", (x) => x.length);
  // Without swiping, by keyboard: open the row, edit, delete, undo.
  await a.focus('li[data-id="2"] .row'); await a.keyboard.press("Enter"); await a.keyboard.press("Tab"); A.phone = await a.evaluate(() => document.activeElement.textContent);
  await a.keyboard.press("Tab"); await a.keyboard.press("Enter"); await a.fill("[name=name]", "Mateo Cruz"); await a.keyboard.press("Enter"); A.edited = (await names(a))[1];
  await a.click(".more [data-del]"); A.deleted = !(await names(a)).includes("Mateo Cruz"); await a.click("#toast button"); A.undone = (await names(a))[1];
  // A real finger.
  const touch = await a.context().newCDPSession(a), top = () => a.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  const swipe = async (where) => { const r = await a.locator(where).boundingBox(), y = r.y + r.height / 2, send = (type, x) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y }] : [] });
    await send("touchStart", 300); for (let x = 286; x >= 146; x -= 14) { await send("touchMove", x); await a.waitForTimeout(16); } await send("touchEnd"); await a.waitForTimeout(700); };
  const left = (id) => a.$eval(`li[data-id="${id}"] .swipe`, (e) => Math.round(e.scrollLeft)), front = () => a.$eval(".card:not([inert])", (e) => e.dataset.card);
  await top(); await swipe('li[data-id="2"] .row'); A.swiped = await left(2); await swipe('li[data-id="3"] .row'); A.swipedNext = [await left(2), await left(3)];
  // One row still sliding shut while the next is open: the closing one must not shut the other.
  A.overlap = await a.evaluate(async () => {
    const wait = (t) => new Promise((r) => setTimeout(r, t)), row = (id) => document.querySelector(`li[data-id="${id}"] .swipe`), pull = (id) => { row(id).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); row(id).scrollTo({ left: 152, behavior: "instant" }); };
    pull(2); await wait(400); pull(3); await wait(900); return [2, 3].map((id) => row(id).scrollLeft > 100);
  });
  await a.click('li[data-id="3"] .acts [data-edit]'); A.swipeEdit = await a.inputValue("[name=name]"); await a.click("#close");
  await top(); A.cards = [await front()]; await swipe(".card:not([inert])"); A.cards.push(await front());
  for (const k of ["1", "1", "1", "-1"]) { await a.focus(`[data-step="${k}"]`); await a.keyboard.press("Enter"); await a.waitForTimeout(400); A.cards.push(await front()); }
  A.cardSaid = await a.textContent("#deck [role=status]");
  A.boxesBefore = await a.$$eval("[role=checkbox]", (x) => x.length); await a.click("#select"); A.fabHidden = (await a.isHidden("#add")) && (await a.isHidden("#tabs")); await a.click("#all"); await a.click("#ok"); A.confirmed = await toast(a); A.boxesAfter = await a.$$eval("[role=checkbox]", (x) => x.length);
  await a.evaluate(() => { scrollTo({ top: document.body.scrollHeight, behavior: "instant" }); }); A.lastRowClear = await a.evaluate(() => document.querySelector("#list > li:last-child").getBoundingClientRect().bottom <= document.querySelector("#add").getBoundingClientRect().top);
  A.tabs = []; for (const t of ["clients", "reports"]) { await a.click(`[data-tab=${t}]`); A.tabs.push(await a.textContent("#other")); }

  out.sideways = []; for (const f of ["before.html", "after.html"]) for (const w of [320, 390, 1280]) { const p = await open(f, w), x = await wide(p); if (x > 0) out.sideways.push([f, w, x]); await p.context().close(); }
  const r = await open("after.html"); await r.evaluate(() => { document.documentElement.dir = "rtl"; }); out.rtl = await r.evaluate(() => ({ addOnLeft: document.querySelector("#add").getBoundingClientRect().left < 40, sideways: document.documentElement.scrollWidth - innerWidth }));
  await browser.close(); console.log(JSON.stringify(out));
})().catch((e) => { console.error(e); process.exit(1); });
