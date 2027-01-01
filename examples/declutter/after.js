let open = 0, selecting = false, order = ["revenue", "bookings", "clients", "reviews"];
const deck = $("#deck"), list = $("#list"), menu = $("#menu"), sheet = $("#sheet"), bulk = $("#bulk");
const choice = (group, value, text, lead, type = "radio") => `<label><input type="${type}" name="${group}" value="${value}">${icon("check", 20)}${lead}<span>${text}</span></label>`;
menu.innerHTML = `<fieldset><legend class="sr">Show</legend>${choice("who", "", "Everyone", icon("people"))}${Object.entries(TEAM).map(([n, f]) => choice("who", n, n, face(f, n, "xs"))).join("")}${choice("waiting", "1", "Unconfirmed", icon("all", 22), "checkbox")}</fieldset><fieldset><legend class="sr">Sort by</legend>${choice("sort", "time", "Time", icon("clock", 22))}${choice("sort", "price", "Price", icon("price", 22))}${choice("sort", "name", "Name", icon("name", 22))}</fieldset>`;
bulk.innerHTML = [["all", "all", "Select all"], ["ok", "check", "Confirm"], ["msg", "message", "Message"], ["del", "trash", "Delete"]].map(([id, i, t]) => `<button type="button" id="${id}">${icon(i)}<span>${t}</span></button>`).join("");
$("#add").innerHTML = icon("plus", 28);
sheet.innerHTML = `<div class="grab"><button type="button" id="close" aria-label="Close">${icon("close", 22)}</button><h2 id="sheet-title">New booking</h2></div><form>
  <div class="group"><label class="wide"><span class="sr">Client name</span><input name="name" required maxlength="60" placeholder="Client name" autocomplete="off"></label><label class="wide"><span class="sr">Phone</span><input name="phone" type="tel" required placeholder="Phone" autocomplete="off"></label></div>
  <div class="group"><label>Service<select name="service">${options(Object.keys(SERVICES))}</select>${icon("updown", 18)}</label><label>Stylist<select name="who">${options(Object.keys(TEAM))}</select>${icon("updown", 18)}</label><label>Time<input name="time" type="time" required></label><label>Price, $<input name="price" type="number" inputmode="decimal" min="0" step="any" required></label></div>
  <button class="solid">Add booking</button></form>`;
const form = $("form", sheet), editor = bookingForm(form, () => sheet.close());

// ---- the deck
const CARDS = {
  revenue: (f) => { const all = [...PAST, f.revenue], top = Math.max(...all); return [`background-image:url(assets/chair.webp)`, `<small>Today's revenue</small><b class="fig">${money(f.revenue)}</b><span class="up"><span aria-hidden="true">${f.change < 0 ? "↓" : "↑"}</span>${Math.abs(f.change)}%<span class="sr">${f.change < 0 ? "less" : "more"} than last Thursday</span></span>`, `<div class="bars" role="img" aria-label="The last six Thursdays: ${all.map(money).join(", ")}">${all.map((v, i) => `<i style="--h:${Math.max(4, (v / top) * 100)}%;--i:${i}"></i>`).join("")}</div>`]; },
  bookings: (f) => [`background-image:url(assets/clock.webp)`, `<small>Today's bookings</small><b class="fig">${f.count}</b>${f.waiting ? `<button type="button" data-waiting>${f.waiting} unconfirmed</button>` : "<small>All confirmed</small>"}`, ""],
  clients: (f) => ["", `<small>New clients</small><b class="fig">${f.fresh}</b><small>${f.month} this month</small>`, `<span class="tiles"><img src="assets/new-1.webp" alt=""><img src="assets/new-2.webp" alt=""></span>`, "new"],
  reviews: (f) => [`background-image:url(assets/shelf.webp)`, `<small>Reviews</small><b class="fig">${f.rating}</b><span class="stars" aria-hidden="true">${icon("star", 22).repeat(5)}</span><small>${f.reviews} in total</small>`, ""],
};
for (const k of order) { const c = document.createElement("article"); c.className = "card"; c.dataset.card = k; deck.append(c); }
const cardOf = (k) => $(`[data-card=${k}]`, deck);
function place() { order.forEach((k, i) => { const c = cardOf(k); c.style.setProperty("--at", i); c.style.transform = ""; c.inert = i > 0; }); }
function drawDeck() { const f = figures(); for (const k of order) { const [style, body, extra, cls = ""] = CARDS[k](f), c = cardOf(k), html = `<div>${body}</div>${extra}`; c.className = `card ${cls}`; c.style.cssText = style; if (c.last !== html) { c.last = html; c.innerHTML = html; } } place(); }
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function turn(by, flown = 0) {
  const c = cardOf(by > 0 ? order[0] : order.at(-1)), off = (by > 0 ? flown || -1 : flown || 1) * 125, done = () => { order = by > 0 ? [...order.slice(1), order[0]] : [order.at(-1), ...order.slice(0, -1)]; };
  if (by > 0) { // the front card leaves, then slips in at the back
    c.style.transform = `translateX(${off}%) rotate(${off / 14}deg)`; const k = order[0]; order.slice(1).forEach((x, i) => cardOf(x).style.setProperty("--at", i));
    setTimeout(() => { done(); c.classList.add("drag"); place(); c.style.transform = ""; c.offsetWidth; c.classList.remove("drag"); tell(); }, calm.matches ? 0 : 260);
  } else { c.classList.add("drag"); c.style.setProperty("--at", 0); c.style.transform = "translateX(-125%) rotate(-9deg)"; c.offsetWidth; c.classList.remove("drag"); done(); place(); tell(); }
}
function tell() { const c = cardOf(order[0]); $("[role=status]", deck).textContent = $("div", c).innerText.replace(/\s+/g, " "); }
let drag = null;
deck.addEventListener("pointerdown", (e) => { const c = e.target.closest(".card"); if (!c || c.dataset.card !== order[0] || e.button) return; drag = { c, x: e.clientX, at: e.timeStamp, dx: 0 }; });
addEventListener("pointermove", (e) => {
  if (!drag) return; drag.dx = e.clientX - drag.x; if (Math.abs(drag.dx) < 6 && !drag.on) return;
  if (!drag.on) { drag.on = true; drag.c.classList.add("drag"); drag.c.setPointerCapture?.(e.pointerId); }
  drag.c.style.transform = `translateX(${drag.dx}px) rotate(${drag.dx / 26}deg)`;
});
function drop(e) {
  if (!drag) return; const { c, dx, at, on } = drag; drag = null; if (!on) return; c.classList.remove("drag"); c.offsetWidth;
  const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; c.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => c.removeEventListener("click", stop, true), 50);
  if (e.type === "pointerup" && (Math.abs(dx) > 90 || Math.abs(dx) / (e.timeStamp - at) > 0.45)) turn(1, Math.sign(dx)); else c.style.transform = "";
}
addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
deck.onclick = (e) => { const s = e.target.closest("[data-step]"); if (s) turn(Number(s.dataset.step)); if (e.target.closest("[data-waiting]")) setView({ who: "", waiting: true }); };

// ---- the list
function row(b) {
  const text = `${face(b.face, b.name)}<span class="text"><span><b>${esc(b.name)}</b><span class="num">${clock(b.time)}</span></span><span><small>${esc(b.service)}</small><small class="num">${b.ok ? "" : '<span class="wait">Unconfirmed</span>&ensp;'}${money(b.price)}</small></span></span>`;
  if (selecting) return `<li data-id="${b.id}"><div class="swipe"><button type="button" class="row" role="checkbox" aria-checked="${picked.has(b.id)}"><span class="tick">${icon("check", 15)}</span>${text}</button></div></li>`;
  const on = open === b.id;
  return `<li data-id="${b.id}" class="${on ? "opened" : ""}"><div><div class="swipe"><button type="button" class="row" aria-expanded="${on}">${text}</button><div class="acts" aria-hidden="true"><button type="button" tabindex="-1" data-edit>${icon("edit", 20)}Edit</button><button type="button" tabindex="-1" data-del>${icon("trash", 20)}Delete</button></div></div>
    ${on ? `<div class="more"><p><span>With ${esc(b.who)}</span>${b.ok ? `<span class="ok">${icon("check", 16)}Confirmed</span>` : ""}</p><div><a href="tel:${esc(b.phone.replace(/\D/g, ""))}">${icon("phone", 18)}<span class="num">${esc(b.phone)}</span></a>${b.ok ? "" : '<button type="button" class="go" data-ok>Confirm</button>'}</div><div><button type="button" data-edit aria-label="Edit ${esc(b.name)}">Edit</button><button type="button" class="bad" data-del aria-label="Delete ${esc(b.name)}">Delete</button></div></div>` : ""}</div></li>`;
}
function draw() {
  const home = view.tab === "bookings", rows = shown(), on = filtersOn(), focus = document.activeElement?.closest?.("#list li")?.dataset.id; if (!home) selecting = false;
  $("#home").hidden = !home; $("#other").hidden = home; $("#filter").hidden = !home; $("#tabs").hidden = selecting; $("#tabs").innerHTML = tabs(); $("#add").hidden = selecting || !home; bulk.hidden = !selecting; $("#tabs").style.insetInlineEnd = home ? "" : "var(--side)";
  if (!home) { $("#other").innerHTML = otherTab(); return; }
  drawDeck(); const filter = $("#filter"); filter.classList.toggle("on", on > 0); filter.innerHTML = icon("filter", 25) + (on ? `<b aria-hidden="true">${on}</b>` : ""); filter.ariaLabel = on ? `Filter, ${on} on` : "Filter";
  for (const i of $$("input", menu)) i.checked = i.name === "waiting" ? view.waiting : view[i.name] === i.value;
  const state = $("#state"); state.hidden = !on && view.sort === "time"; state.innerHTML = `<span>${esc([view.who, view.waiting && "unconfirmed", view.sort !== "time" && `by ${view.sort}`].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase()))}. ${rows.length} of ${bookings.length}</span><button type="button">Clear</button>`;
  document.body.classList.toggle("selecting", selecting); $("#select").textContent = selecting ? "Done" : "Select"; $("#select").hidden = !rows.length && !selecting; for (const i of ["ok", "msg", "del"]) $(`#${i}`).disabled = !picked.size;
  list.innerHTML = rows.map(row).join("") || (bookings.length ? '<li class="empty">No bookings match.<br><button type="button" data-clear>Clear filters</button></li>' : '<li class="empty">Nothing booked today. Add a booking with the + button.</li>');
  if (focus) $(`li[data-id="${focus}"] .row`, list)?.focus({ preventScroll: true });
}
const clear = () => setView({ who: "", waiting: false, sort: "time" });
const edit = (b) => { editor.open(b); $("#sheet-title").textContent = b ? "Edit booking" : "New booking"; $(".solid", form).textContent = b ? "Save" : "Add booking"; sheet.style.removeProperty("--pull"); sheet.showModal(); if (!b && !matchMedia("(pointer: coarse)").matches) form.elements.name.focus(); };
menu.onchange = (e) => { open = 0; setView({ [e.target.name]: e.target.type === "checkbox" ? e.target.checked : e.target.value }); };
$("#state").onclick = (e) => { if (e.target.matches("button")) { clear(); $("#filter").focus(); } };
$("#tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { open = 0; setView({ tab: b.dataset.tab }); scrollTo(0, 0); } };
$("#select").onclick = () => { selecting = !selecting; open = 0; picked.clear(); draw(); };
const then = (act) => () => { const ids = [...picked]; selecting = false; act(ids); }; $("#ok").onclick = then(confirmAll); $("#del").onclick = then(remove); $("#msg").onclick = () => message([...picked]);
$("#all").onclick = () => { const all = shown(); if (picked.size === all.length) picked.clear(); else all.forEach((b) => picked.add(b.id)); draw(); };
list.onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return; if ("clear" in b.dataset) return clear();
  const id = Number(b.closest("li").dataset.id), it = bookings.find((x) => x.id === id), d = b.dataset;
  if ("edit" in d) return edit(it); if ("del" in d) { open = 0; return remove([id]); } if ("ok" in d) return confirmAll([id]);
  if (selecting) { if (picked.has(id)) picked.delete(id); else picked.add(id); b.ariaChecked = picked.has(id); for (const i of ["ok", "msg", "del"]) $(`#${i}`).disabled = !picked.size; return; }
  open = open === id ? 0 : id; draw(); $(".opened")?.scrollIntoView({ block: "nearest", behavior: calm.matches ? "instant" : "smooth" });
};
// Opening one row by swipe closes the others. Only the row under the finger may do it: a row that is sliding shut also scrolls.
let held = null;
for (const type of ["pointerdown", "wheel"]) list.addEventListener(type, (e) => { held = e.target.closest(".swipe"); }, { passive: true });
list.addEventListener("scroll", (e) => { const s = e.target, far = Math.abs(s.scrollLeft); s.classList.toggle("swiped", far > 4); if (s === held && far > 24) for (const x of $$(".swipe", list)) if (x !== s && x.scrollLeft) x.scrollTo({ left: 0, behavior: "smooth" }); }, true);

// ---- the sheet: also closes by pulling it down
$("#add").onclick = () => edit(); $("#close").onclick = () => sheet.close(); sheet.onclick = (e) => { if (e.target === sheet) sheet.close(); };
const grab = $(".grab"); let from = null;
grab.onpointerdown = (e) => { if (!e.target.closest("button")) { from = e.clientY; grab.setPointerCapture(e.pointerId); } };
grab.onpointermove = (e) => { if (from !== null) { sheet.style.transition = "none"; sheet.style.setProperty("--pull", `${Math.max(0, e.clientY - from)}px`); } };
grab.onpointerup = grab.onpointercancel = (e) => { if (from === null) return; const far = e.clientY - from; from = null; sheet.style.transition = ""; if (far > 90 && e.type === "pointerup") sheet.close(); else sheet.style.setProperty("--pull", "0px"); };
draw();
