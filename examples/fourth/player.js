const view = document.getElementById("view"), tabs = document.getElementById("tabs"), sheet = document.getElementById("sheet");
const me = PEOPLE[YOU];
const TABS = [["play", "Play", "tennis-ball"], ["book", "Book a court", "calendar-plus"], ["mine", "My games", "ticket"]];
let mineOnly = true, justJoined = false;
let pick = { start: null, court: null, kind: "open" };
const tab = () => (TABS.some(([t]) => t === location.hash.slice(1)) ? location.hash.slice(1) : "play");

const near = (b) => { const l = level(b); return !l || (me.level >= l[0] - 0.5 && me.level <= l[1] + 0.5); };
const upcoming = () => bookings.filter((b) => b.start > NOW).sort((a, b) => a.start - b.start || a.court - b.court);
const openMatches = () => upcoming().filter((b) => missing(b) && !b.players.includes(YOU));
const needText = (n) => (n === 1 ? "Needs 1" : `Needs ${n}`);
const inTime = (start) => { const m = start - NOW; return m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };

function matchRow(b) {
  const inIt = b.players.includes(YOU), n = missing(b);
  return `<li><button class="match" type="button" data-open="${b.id}" data-k="m-${b.id}">
    <span class="when num">${time(b.start)}</span>
    <span><strong>${court(b.court).name}, ${court(b.court).note.toLowerCase()}</strong><small>${levelText(b)}</small></span>
    <span class="price num">${money(pricePer(b))}</span>
    ${faces(b)}
    ${inIt ? `<span class="need in">You are in</span>` : `<span class="need">${needText(n)}</span>`}
  </button></li>`;
}

function play() {
  const all = openMatches(), list = mineOnly ? all.filter(near) : all, top = list[0];
  const one = list.filter((b) => missing(b) === 1).length;
  return `<header class="hero">
      <h1>${one ? `${one} ${one === 1 ? "match needs" : "matches need"} a fourth tonight` : list.length ? "Matches looking for players tonight" : "No open matches right now"}</h1>
      ${top ? `<div class="next"><span><strong>${time(top.start)} at ${court(top.court).name}</strong><small>Starts ${inTime(top.start)}</small></span><button class="btn main" type="button" data-open="${top.id}" data-k="top">See match</button></div>` : ""}
    </header>
    <div class="filter" role="group" aria-label="Which matches">
      <button class="chip" type="button" data-level="1" data-k="near" aria-pressed="${mineOnly}">Near my level, ${me.level.toFixed(1)}</button>
      <button class="chip" type="button" data-level="" data-k="all" aria-pressed="${!mineOnly}">All levels</button>
    </div>
    ${list.length ? `<ul class="matches">${list.map(matchRow).join("")}</ul>` : `<div class="empty"><p>${all.length ? "Nothing near your level tonight. Other levels still have places." : "Every match is full. Start one and let others join you."}</p><button class="btn dark" type="button" ${all.length ? 'data-level=""' : 'data-tab="book"'}>${all.length ? "Show all levels" : "Book a court"}</button></div>`}`;
}

function bookView() {
  const starts = [];
  for (let s = Math.ceil(NOW / 30) * 30; s + LENGTH <= CLOSE; s += 30) starts.push(s);
  const free = (s) => COURTS.filter((c) => isFree(c.id, s));
  if (!pick.start || !free(pick.start).length) pick.start = starts.find((s) => free(s).length);
  if (!pick.start) return `<h1 class="title">Book a court</h1><div class="empty"><p>No court is free for 90 minutes tonight. Some matches may still need a player.</p><button class="btn dark" type="button" data-tab="play">See open matches</button></div>`;
  if (!pick.court || !isFree(pick.court, pick.start)) pick.court = free(pick.start)[0].id;
  const each = evening(pick.start) ? 60 : 45;
  const price = pick.kind === "open" ? each : each * 4;
  return `<h1 class="title">Book a court tonight</h1><div class="art"></div>
    <form>
      <fieldset><legend>Start, for 90 minutes</legend><div class="times">${starts.map((s) => `<label class="pick num"><input type="radio" name="start" value="${s}" data-k="s${s}" ${s === pick.start ? "checked" : ""} ${free(s).length ? "" : "disabled"}>${time(s)}</label>`).join("")}</div></fieldset>
      <fieldset><legend>Court</legend><div class="courts">${COURTS.map((c) => { const ok = isFree(c.id, pick.start); return `<label class="pick court"><input type="radio" name="court" value="${c.id}" data-k="c${c.id}" ${c.id === pick.court ? "checked" : ""} ${ok ? "" : "disabled"}><img src="assets/${c.art}.webp" alt="" width="960" height="480"><span>${c.name}<small>${ok ? c.note : "Taken"}</small></span></label>`; }).join("")}</div></fieldset>
      <fieldset><legend>Who plays?</legend><div class="kinds">
        <label class="pick kind"><input type="radio" name="kind" value="open" data-k="ko" ${pick.kind === "open" ? "checked" : ""}><span>Let others join<small>You pay only your place</small></span><span class="num">${money(each)}</span></label>
        <label class="pick kind"><input type="radio" name="kind" value="private" data-k="kp" ${pick.kind === "private" ? "checked" : ""}><span>My own group<small>You pay for the whole court</small></span><span class="num">${money(each * 4)}</span></label>
      </div></fieldset>
      <div class="pay"><span><strong class="num">${money(price)}</strong><small class="soft">Paid at the club</small></span><button class="btn main" type="submit" data-k="go">Book ${time(pick.start)}, ${court(pick.court).name}</button></div>
    </form>`;
}

function mine() {
  const list = upcoming().filter((b) => b.players.includes(YOU));
  return `<h1 class="title">My games</h1>${list.length ? `<ul class="matches">${list.map(matchRow).join("")}</ul>` : `<div class="empty"><p>You have no games tonight.</p><button class="btn dark" type="button" data-tab="play">Find a match</button></div>`}`;
}

function show() {
  const now = tab();
  draw(view, now === "play" ? play() : now === "book" ? bookView() : mine());
  draw(tabs, TABS.map(([id, name, ic]) => `<button type="button" data-tab="${id}" data-k="t-${id}" ${id === now ? 'aria-current="page"' : ""}>${icon(id === now ? `${ic}-fill` : ic)}${name}</button>`).join(""));
}

function openMatch(id) {
  const b = byId(id);
  if (!b) { show(); return toast("This match is no longer there."); }
  const inIt = b.players.includes(YOU), n = missing(b), c = court(b.court);
  const place = b.players.indexOf(null);
  const group = b.kind === "private";
  sheet.innerHTML = `<div class="in">
    <div class="head"><div><h2 id="sheet-title" tabindex="-1">${inIt ? "You are playing" : n ? (n === 1 ? "They need one more" : `They need ${n} more`) : "This match is full"}</h2><p class="soft">Tonight, ${time(b.start)}–${time(end(b))}, ${c.name}</p></div><button class="shut" type="button" data-shut aria-label="Close">${icon("x")}</button></div>
    <ul class="plan" style="--art: url(assets/${c.art}.webp)">${b.players.map((p, i) => (p || !group ? `<li>${face(p, p === YOU ? `you ${justJoined ? "new" : ""}` : "")}<span class="tag">${p === YOU ? "You" : p ? `${esc(first(p))} ${PEOPLE[p].level.toFixed(1)}` : i === place && !inIt ? "Your place" : "Free"}</span></li>` : "<li></li>")).join("")}</ul>
    <dl class="facts"><div><dt>Level</dt><dd>${levelText(b).replace("Level ", "")}</dd></div><div><dt>Court</dt><dd>${c.note}</dd></div><div><dt>${group ? "Whole court" : "Your part"}</dt><dd class="num">${money(pricePer(b) * (group ? 4 : 1))}</dd></div></dl>
    ${inIt ? `<button class="btn line wide" type="button" data-leave="${b.id}">${b.players.filter(Boolean).length === 1 ? "Cancel booking" : "Leave match"}</button><p class="small soft">Pay at the club before you play.</p>`
    : `<button class="btn main wide" type="button" data-join="${b.id}" ${n ? "" : "disabled"}>${n ? "Take the place" : "No places left"}</button><p class="small soft">You pay ${money(pricePer(b))} at the club.</p>`}
  </div>`;
  justJoined = false;
  if (!sheet.open) sheet.showModal();
  sheet.querySelector("h2").focus();
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return e.target === sheet && sheet.close();
  const d = t.dataset;
  if (d.tab) { location.hash = d.tab; }
  else if ("level" in d) { mineOnly = Boolean(d.level); show(); }
  else if (d.open) openMatch(d.open);
  else if ("shut" in d) sheet.close();
  else if (d.join) {
    if (join(d.join, YOU)) justJoined = true;
    else toast("Someone has just taken this place.");
    show();
    openMatch(d.join);
  } else if (d.leave) {
    const before = structuredClone(byId(d.leave));
    leave(d.leave, YOU);
    sheet.close();
    show();
    toast("You left. The place is free again.", () => {
      load();
      const now = byId(before.id);
      if (now) join(now.id, YOU);
      else if (isFree(before.court, before.start)) { bookings.push(before); save(); }
      else return toast("The court has been taken meanwhile.");
      show();
    });
  }
});
view.addEventListener("change", (e) => {
  const { name, value } = e.target;
  pick[name] = name === "kind" ? value : Number(value);
  show();
});
view.addEventListener("submit", (e) => {
  e.preventDefault();
  const b = book({ ...pick, person: YOU });
  if (!b) { show(); return toast("That court has just been taken. Choose another."); }
  pick = { start: null, court: null, kind: "open" };
  location.hash = "mine";
  show();
  openMatch(b.id);
});
addEventListener("hashchange", () => { show(); scrollTo(0, 0); });
addEventListener("storage", () => { load(); show(); });
show();
