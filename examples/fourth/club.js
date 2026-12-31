const view = document.getElementById("view"), rail = document.getElementById("rail"), sheet = document.getElementById("sheet");
const PAGES = [["tonight", "Tonight", "calendar-blank"], ["players", "Players", "users-three"], ["money", "Money", "coins"]];
const page = () => (PAGES.some(([p]) => p === location.hash.slice(1)) ? location.hash.slice(1) : "tonight");
const KIND = { open: "Open match", private: "Private", lesson: "Lesson" };
let chosen = "a2", query = "", sort = { by: "name", down: false };

const col = (m) => (m - OPEN) / 30 + 2;
const playing = (b) => b.start <= NOW && end(b) > NOW;
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const hit = (b) => !query || b.players.some((p) => p && PEOPLE[p].name.toLowerCase().includes(query.toLowerCase()));
const stage = (b) => (end(b) <= NOW ? "Finished" : playing(b) ? `Playing until ${time(end(b))}` : `Starts in ${b.start - NOW < 60 ? `${b.start - NOW} min` : `${Math.floor((b.start - NOW) / 60)} h ${(b.start - NOW) % 60} min`}`);

function kpis() {
  const inUse = bookings.filter(playing).length, later = bookings.filter((b) => b.start > NOW && missing(b));
  const due = sum(bookings, (b) => owing(b).length * pricePer(b)), owers = sum(bookings, (b) => owing(b).length);
  const share = Math.round((bookings.length * LENGTH) / (COURTS.length * (CLOSE - OPEN)) * 100);
  const cell = (name, big, small) => `<div><dt>${name}</dt><dd><b class="num">${big}</b><span>${small}</span></dd></div>`;
  return `<dl class="kpis">${cell("On court now", inUse, `of ${COURTS.length} courts`)}${cell("Places to fill", sum(later, missing), `in ${later.length} ${later.length === 1 ? "match" : "matches"}`)}${cell("Still to pay", money(due), `${owers} ${owers === 1 ? "payment" : "payments"}`)}${cell("Court time sold", `${share}%`, "16:00 to 24:00")}</dl>`;
}

function slot(b) {
  const n = missing(b), due = owing(b).length;
  const title = b.kind === "lesson" ? `Lesson for ${b.players.filter(Boolean).length}` : b.kind === "open" ? (n ? `Needs ${n}` : "Match is full") : `${first(b.players.find(Boolean))}’s group`;
  return `<button type="button" class="slot ${b.kind} ${hit(b) ? "" : "dim"} ${b.id === chosen ? "on" : ""}" style="grid-column:${col(b.start)} / span ${LENGTH / 30}" data-pick="${b.id}" data-k="b-${b.id}" aria-pressed="${b.id === chosen}">
    <span><b>${esc(title)}</b><small class="num">${time(b.start)}–${time(end(b))}</small></span>
    <span class="foot">${faces(b)}${due ? `<span class="owe" title="${due} still to pay">${icon("coins")}</span>` : ""}</span><span class="sr">${court(b.court).name}, ${KIND[b.kind]}${due ? `, ${due} still to pay` : ""}</span></button>`;
}
function lane(c) {
  const mine = bookings.filter((b) => b.court === c.id), cells = [];
  for (let s = OPEN; s < CLOSE; s += 30) {
    if (mine.some((b) => b.start <= s && s < end(b))) continue;
    const start = [0, 30, 60].map((d) => s - d).find((x) => x > NOW && isFree(c.id, x)), cls = `gap ${s % 60 ? "" : "hour"}`, st = `style="grid-column:${col(s)}"`;
    cells.push(start && s === start ? `<button type="button" class="${cls}" ${st} data-new="${c.id},${start}" data-k="g-${c.id}-${s}" aria-label="Add booking, ${c.name}, ${time(start)}">${icon("plus")}</button>` : `<span class="${cls}" ${st}></span>`);
  }
  return `<div class="lane"><div class="name"><img src="assets/${c.art}.webp" alt="" width="960" height="480"><strong>${c.name}<small>${c.note}</small></strong></div>${cells.join("")}${mine.sort((a, b) => a.start - b.start).map(slot).join("")}</div>`;
}

function side() {
  const b = byId(chosen);
  if (!b) return `<aside class="panel side"><p class="nothing">Choose a booking to see who plays and who has paid.</p></aside>`;
  const c = court(b.court), n = missing(b), l = level(b), over = end(b) <= NOW;
  const busy = new Set(bookings.filter((x) => x.start < end(b) && b.start < end(x)).flatMap((x) => x.players));
  const mid = l ? (l[0] + l[1]) / 2 : 3;
  const ideas = n && !over ? Object.keys(PEOPLE).filter((p) => !busy.has(p)).sort((x, y) => Math.abs(PEOPLE[x].level - mid) - Math.abs(PEOPLE[y].level - mid)).slice(0, 2) : [];
  return `<aside class="panel side" aria-label="Chosen booking">
    <div class="stage"><h2>${KIND[b.kind]}, ${c.name}</h2><p>${time(b.start)}–${time(end(b))}. ${stage(b)}. ${levelText(b)}</p>
      <ul class="plan" style="--art: url(assets/${c.art}.webp)" aria-hidden="true">${b.players.map((p) => (p || b.kind === "open" ? `<li>${face(p)}<span class="tag">${p ? esc(first(p)) : "Free"}</span></li>` : "<li></li>")).join("")}</ul></div>
    ${ideas.length ? `<div class="offer"><h3>${n === 1 ? "Who could be the fourth?" : `Who could fill the ${n} places?`}</h3><ul class="people">${ideas.map((p) => `<li>${face(p)}<span class="who"><strong>${esc(PEOPLE[p].name)}</strong><small>Level ${PEOPLE[p].level.toFixed(1)}, free at ${time(b.start)}</small></span><button type="button" class="tap fill" data-add="${p}" data-k="add-${p}" aria-label="Add ${esc(PEOPLE[p].name)}">Add</button></li>`).join("")}</ul></div>` : ""}
    <ul class="people">${b.players.filter(Boolean).map((p) => { const paid = b.paid.includes(p); return `<li>${face(p)}<span class="who"><strong>${esc(PEOPLE[p].name)}</strong><small class="num">${money(pricePer(b))}</small></span><button type="button" class="tap ${paid ? "paid" : "due"}" data-pay="${p}" data-k="pay-${p}" title="${paid ? "Change to not paid" : "Mark as paid"}">${paid ? `${icon("check")}Paid` : "Mark paid"}<span class="sr"> ${esc(PEOPLE[p].name)}</span></button></li>`; }).join("")}</ul>
    ${b.start > NOW ? `<div class="foot-actions"><button type="button" class="btn line" data-cancel="${b.id}">Cancel booking</button></div>` : ""}
  </aside>`;
}

function tonight() {
  const hours = [];
  for (let h = OPEN; h < CLOSE; h += 60) hours.push(`<span class="num">${time(h)}</span>`);
  const found = query ? bookings.filter(hit).length : 0;
  return `<div class="top"><h1>Tonight<small>Thursday 7 January</small></h1>
      <label class="find">${icon("magnifying-glass")}<span class="sr">Find a player tonight</span><input type="search" id="q" data-k="q" placeholder="Find a player" value="${esc(query)}"></label>
      <button type="button" class="btn main" data-new="" data-k="new">${icon("plus")}New booking</button></div>
    ${kpis()}
    <p class="sr" role="status">${query ? `${found} bookings found` : ""}</p>
    <div class="day"><section class="panel" aria-label="Schedule"><div class="board" tabindex="0" role="group" aria-label="Courts by time"><div class="grid"><div class="hours"><span></span>${hours.join("")}</div>${COURTS.map(lane).join("")}
      <div class="now num" data-t="${time(NOW)}" style="left: calc(124px + (100% - 140px) * ${(NOW - OPEN) / (CLOSE - OPEN)})"></div></div></div>
      <div class="legend"><span><i style="background:var(--coral-tint);box-shadow:inset 0 0 0 1px var(--coral)"></i>Open match</span><span><i style="background:var(--pine)"></i>Private</span><span><i style="background:var(--sky)"></i>Lesson</span><span><span class="face none" style="--f:16px"></span>Free place</span><span><span class="owe">${icon("coins")}</span>Still to pay</span></div></section>${side()}</div>`;
}

const HEAD = [["name", "Player"], ["level", "Level"], ["games", "Tonight"], ["due", "Owes", 1]];
function players() {
  const rows = Object.entries(PEOPLE).map(([id, p]) => { const g = bookings.filter((b) => b.players.includes(id)); return { id, ...p, games: g.length, when: g.sort((a, b) => a.start - b.start), due: sum(g, (b) => (b.paid.includes(id) ? 0 : pricePer(b))) }; })
    .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (typeof a[sort.by] === "number" ? a[sort.by] - b[sort.by] : a[sort.by].localeCompare(b[sort.by])) * (sort.down ? -1 : 1) || a.name.localeCompare(b.name));
  return `<div class="top"><h1>Players</h1><label class="find">${icon("magnifying-glass")}<span class="sr">Find a player</span><input type="search" id="q" data-k="q" placeholder="Find a player" value="${esc(query)}"></label></div>
    <div class="panel scroll" tabindex="0" role="group" aria-label="Players table">${rows.length ? `<table class="table"><thead><tr>${HEAD.map(([k, name, end]) => `<th scope="col" class="${end ? "end" : ""}" aria-sort="${sort.by === k ? (sort.down ? "descending" : "ascending") : "none"}"><button type="button" data-sort="${k}" data-k="s-${k}">${name}${sort.by === k ? icon(sort.down ? "arrow-down" : "arrow-up") : ""}</button></th>`).join("")}<th scope="col" class="end">Phone</th></tr></thead>
    <tbody>${rows.map((p) => `<tr><td><span class="person">${face(p.id)}${esc(p.name)}</span></td><td class="num"><span class="bar" style="--w:${(p.level / 5) * 100}%"></span>${p.level.toFixed(1)}</td><td class="num">${p.when.length ? p.when.map((b) => `${time(b.start)} ${court(b.court).name}`).join(", ") : "—"}</td><td class="end num">${p.due ? money(p.due) : "—"}</td><td class="end num">${p.phone}</td></tr>`).join("")}</tbody></table>` : `<p class="nothing">No player is called “${esc(query)}”.</p>`}</div>`;
}

function moneyPage() {
  const per = COURTS.map((c) => { const l = bookings.filter((b) => b.court === c.id); return { c, got: sum(l, (b) => b.paid.length * pricePer(b)), due: sum(l, (b) => owing(b).length * pricePer(b)) }; });
  const most = Math.max(...per.map((p) => p.got + p.due), 1), got = sum(per, (p) => p.got), due = sum(per, (p) => p.due);
  const debts = bookings.slice().sort((a, b) => a.start - b.start).flatMap((b) => owing(b).map((p) => ({ b, p })));
  return `<div class="top"><h1>Money<small>Thursday 7 January</small></h1></div><div class="money">
    <section class="panel"><h2>${money(got)} received, ${money(due)} still to come</h2><p>Every booking tonight, by court</p>
      <div class="bars">${per.map(({ c, got, due }) => `<strong>${c.name}</strong><div class="track">${got ? `<span class="got num" style="flex:0 1 ${(got / most) * 100}%">${got}</span>` : ""}${due ? `<span class="due num" style="flex:0 1 ${(due / most) * 100}%">${due}</span>` : ""}</div><span class="end num">${money(got + due)}</span>`).join("")}</div>
      <p class="key"><span><i style="background:var(--pine)"></i>Received</span><span><i style="background:var(--coral-tint);box-shadow:inset 0 0 0 1px var(--coral)"></i>Still to pay</span></p></section>
    <section class="panel"><h2>${debts.length ? "Ask them to pay" : "Everyone has paid"}</h2><p>${debts.length ? "In order of start time" : "Nothing is owed tonight."}</p>
      <ul class="people debts">${debts.map(({ b, p }) => `<li>${face(p)}<span class="who"><strong>${esc(PEOPLE[p].name)}</strong><small class="num">${time(b.start)}, ${court(b.court).name}</small></span><span class="num">${money(pricePer(b))}</span><button type="button" class="tap due" data-pay="${p}" data-in="${b.id}" data-k="d-${b.id}-${p}">Mark paid<span class="sr"> ${esc(PEOPLE[p].name)}</span></button></li>`).join("")}</ul></section></div>`;
}

function show() {
  const now = page();
  document.title = `Fourth Club · ${PAGES.find(([p]) => p === now)[1]}`;
  draw(rail, `<div class="brand"><img src="assets/icon.svg" alt="" width="32" height="32"><span>Fourth Club</span></div>${PAGES.map(([p, name, ic]) => `<a href="#${p}" data-k="n-${p}" ${p === now ? 'aria-current="page"' : ""}>${icon(p === now ? `${ic}-fill` : ic)}${name}</a>`).join("")}<div class="art"></div><p class="who">Sample club, kept in this browser</p>`);
  const x = view.querySelector(".board")?.scrollLeft, caret = document.activeElement?.selectionStart;
  draw(view, now === "tonight" ? tonight() : now === "players" ? players() : moneyPage());
  const board = view.querySelector(".board");
  if (board) board.scrollLeft = x ?? 0;
  if (document.activeElement?.id === "q") document.activeElement.setSelectionRange(caret, caret);
}

function newBooking(c, start) {
  const starts = [];
  for (let s = Math.ceil((NOW + 1) / 30) * 30; s + LENGTH <= CLOSE; s += 30) if (COURTS.some((k) => isFree(k.id, s))) starts.push(s);
  if (!starts.length) return toast("No court is free for 90 minutes tonight.");
  const s = start || starts[0];
  const courts = (at, keep) => COURTS.filter((k) => isFree(k.id, at)).map((k) => `<option value="${k.id}" ${k.id === keep ? "selected" : ""}>${k.name}, ${k.note.toLowerCase()}</option>`).join("");
  sheet.innerHTML = `<form><h2 id="sheet-title">New booking tonight</h2>
    <div class="two"><label>Start<select name="start">${starts.map((v) => `<option value="${v}" ${v === s ? "selected" : ""}>${time(v)}–${time(v + LENGTH)}</option>`).join("")}</select></label>
    <label>Free court<select name="court">${courts(s, c)}</select></label></div>
    <label>Booked by<select name="person"></select></label>
    <label>Kind<select name="kind"><option value="private">Private, one group</option><option value="open">Open match, others may join</option></select></label>
    <div class="go"><button type="button" class="btn line" data-shut>Close</button><button class="btn main">Add booking</button></div></form>`;
  const f = sheet.querySelector("form");
  const who = () => { const st = Number(f.start.value), keep = f.person.value, busy = new Set(bookings.filter((b) => b.start < st + LENGTH && st < end(b)).flatMap((b) => b.players)); f.person.innerHTML = Object.keys(PEOPLE).filter((p) => !busy.has(p)).map((p) => `<option value="${p}" ${p === keep ? "selected" : ""}>${esc(PEOPLE[p].name)}</option>`).join(""); };
  who();
  f.start.onchange = () => { f.court.innerHTML = courts(Number(f.start.value), Number(f.court.value)); who(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const b = book({ court: Number(f.court.value), start: Number(f.start.value), kind: f.kind.value, person: f.person.value });
    sheet.close();
    if (b) chosen = b.id;
    show();
    toast(b ? `${first(b.players[0])} has ${court(b.court).name} at ${time(b.start)}.` : "That court has just been taken.");
  };
  sheet.showModal();
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  const d = t.dataset;
  if (d.pick) { chosen = d.pick; show(); if (innerWidth <= 1180) view.querySelector(".side").scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  else if ("new" in d) newBooking(...d.new.split(",").map(Number));
  else if ("shut" in d) sheet.close();
  else if (d.sort) { sort = { by: d.sort, down: sort.by === d.sort && !sort.down }; show(); }
  else if (d.add) {
    const id = chosen, ok = join(id, d.add);
    show();
    toast(ok ? `${first(d.add)} is in. Call to confirm: ${PEOPLE[d.add].phone}` : "That place has just been taken.", ok && (() => { leave(id, d.add); show(); }));
  } else if (d.pay) {
    load();
    const b = byId(d.in || chosen);
    if (!b) return show();
    const had = b.paid.includes(d.pay), set = (paid) => { load(); const x = byId(b.id); if (!x) return; x.paid = x.paid.filter((p) => p !== d.pay).concat(paid ? d.pay : []); save(); show(); };
    set(!had);
    toast(had ? `${first(d.pay)} is marked as not paid.` : `${first(d.pay)} paid ${money(pricePer(b))}.`, () => set(had));
  } else if (d.cancel) {
    load();
    const b = byId(d.cancel);
    bookings = bookings.filter((x) => x !== b);
    save();
    show();
    toast(`${court(b.court).name} at ${time(b.start)} is free again.`, () => { load(); if (!isFree(b.court, b.start)) return toast("The court has been taken meanwhile."); bookings.push(b); save(); chosen = b.id; show(); });
  }
});
view.addEventListener("input", (e) => { if (e.target.id === "q") { query = e.target.value; show(); } });
addEventListener("hashchange", () => { query = ""; show(); scrollTo(0, 0); });
addEventListener("storage", () => { load(); show(); });
show();
