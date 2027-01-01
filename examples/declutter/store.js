// The salon's data and every action, shared by both pages. Only the screen differs.
const $ = (s, root = document) => root.querySelector(s), $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n) => "$" + n.toLocaleString("en-US");
const clock = (t) => { const [h, m] = t.split(":"); return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };
const SERVICES = { "Cut & blowout": 90, "Copper gloss & blowout": 165, "Curly cut": 65, "Curl cut & steam": 170, "Pixie cut": 85, "Blunt bob": 110, "Balayage & tone": 320, "Beard & fade": 55, "Root touch-up": 140, "Skin fade": 45 };
const TEAM = { Ines: "s1", Callum: "s2", Hana: "s3" };
const PAST = [610, 745, 820, 770, 1030]; // takings on the last five Thursdays
let bookings = [
  ["Orla Keane", "Copper gloss & blowout", "09:00", "Ines", "(503) 555-0142", true], ["Mateo Ruiz", "Curly cut", "09:45", "Callum", "(503) 555-0117", true],
  ["Imani Cole", "Curl cut & steam", "10:30", "Hana", "(971) 555-0163", true], ["Margit Olsen", "Pixie cut", "11:15", "Ines", "(503) 555-0129", false],
  ["Yuna Seo", "Blunt bob", "12:30", "Hana", "(971) 555-0186", true], ["Carla Mendes", "Balayage & tone", "13:30", "Ines", "(503) 555-0104", true],
  ["Yusuf Amin", "Beard & fade", "15:00", "Callum", "(971) 555-0175", true], ["Freya Holt", "Root touch-up", "15:45", "Hana", "(503) 555-0138", false],
  ["Kofi Asante", "Skin fade", "16:30", "Callum", "(503) 555-0151", true],
].map(([name, service, time, who, phone, ok], i) => ({ id: i + 1, name, service, time, who, phone, ok, price: SERVICES[service], face: `c${i + 1}` }));
const view = { tab: "bookings", who: "", waiting: false, sort: "time" }, picked = new Set();
let nextId = 10;

const filtersOn = () => Number(Boolean(view.who)) + Number(view.waiting);
const shown = () => bookings.filter((b) => (!view.who || b.who === view.who) && (!view.waiting || !b.ok))
  .sort((a, b) => (view.sort === "price" ? b.price - a.price : view.sort === "name" ? a.name.localeCompare(b.name) : 0) || a.time.localeCompare(b.time) || a.id - b.id);
function figures() {
  const revenue = bookings.reduce((a, b) => a + b.price, 0), last = PAST.at(-1);
  return { revenue, change: Math.round((revenue / last - 1) * 100), count: bookings.length, waiting: bookings.filter((b) => !b.ok).length, fresh: 2, month: 18, rating: 4.9, reviews: 212 };
}
function setView(change) { Object.assign(view, change); picked.clear(); draw(); }
function save(data, id) {
  const b = { ...data, name: data.name.trim(), price: Number(data.price) };
  if (id) bookings = bookings.map((x) => (x.id === id ? { ...x, ...b } : x)); else bookings.push({ id: nextId++, ok: false, face: "", ...b });
  draw(); say(id ? `${b.name} saved` : `${b.name} booked for ${clock(b.time)}`);
}
function remove(ids) {
  const gone = bookings.filter((b) => ids.includes(b.id)); bookings = bookings.filter((b) => !ids.includes(b.id)); picked.clear(); draw();
  say(gone.length === 1 ? `${gone[0].name} deleted` : `${gone.length} bookings deleted`, () => { bookings.push(...gone); draw(); });
}
function confirmAll(ids) { bookings = bookings.map((b) => (ids.includes(b.id) ? { ...b, ok: true } : b)); picked.clear(); draw(); say(ids.length === 1 ? "1 booking confirmed" : `${ids.length} bookings confirmed`); }
function message(ids) { location.href = `sms:${bookings.filter((b) => ids.includes(b.id)).map((b) => b.phone.replace(/\D/g, "")).join(",")}`; }
function freeTime() { const [h, m] = (bookings.map((b) => b.time).sort().at(-1) ?? "08:15").split(":").map(Number), t = Math.min(h * 60 + m + 45, 1425); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; }
let timer;
function say(text, undo) {
  const t = $("#toast"); clearTimeout(timer); t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">Undo</button>' : ""}`; t.hidden = false;
  if (undo) $("button", t).onclick = () => { undo(); say("Put back"); };
  timer = setTimeout(() => { t.hidden = true; }, undo ? 8000 : 3500);
}

const ICON = {
  filter: '<path d="M4 7.5h16M6.5 12h11M9 16.5h6"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>', all: '<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.8 2.8L16 9.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>', price: '<path d="M16 8c-.6-1.700-2-2.500-4-2.500-2.300 0-4 1.100-4 3 0 4.200 8 2.300 8 6.700 0 2-1.800 3.300-4 3.300-2.400 0-3.900-1-4.400-2.900M12 3.500v17"/>', name: '<path d="M3 17l4-10.500L11 17M4.400 13.500h5.200M20 11v6m0-3a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"/>',
  people: '<circle cx="9" cy="8.500" r="3.200"/><path d="M3 18.500c.3-3.300 2.700-5 6-5s5.700 1.700 6 5M15.500 5.600a3.200 3.200 0 0 1 0 5.800M17.500 13.900c2 .7 3.300 2.200 3.500 4.600"/>', message: '<path d="M12 4.500c-4.700 0-8.500 3-8.500 6.900 0 2.300 1.300 4.200 3.300 5.500-.1 1-.6 2-1.400 2.800 1.700-.1 3.200-.7 4.300-1.600.7.1 1.500.2 2.300.2 4.700 0 8.500-3 8.500-6.900s-3.800-6.900-8.500-6.900z"/>',
  edit: '<path d="M4.500 19.500l1-4L16.500 4.500l3 3L8.500 18.500z"/>', trash: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10 10.500v5.500M14 10.500v5.500"/>', phone: '<path d="M6 4h3l1.500 4-2 1.500c1 2.500 3.500 5 6 6l1.500-2 4 1.500v3c0 1-1 2-2 2C10.500 20 4 13.500 4 6c0-1 1-2 2-2z"/>', star: '<path d="M12 3l2.700 5.800 6.300.8-4.600 4.400 1.200 6.300L12 17.200l-5.600 3.100 1.200-6.300L3 9.600l6.300-.8z"/>', updown: '<path d="M8 9.500l4-4 4 4M8 14.500l4 4 4-4"/>',
  tabBookings: '<rect x="3.500" y="4.500" width="17" height="16" rx="3.500"/><path d="M4 8.500h16" stroke-width="3"/><path d="M8 13h.01M12 13h.01M16 13h.01M8 16.500h.01M12 16.500h.01" stroke-width="2.200"/>', tabClients: '<g fill="currentColor" stroke="none"><circle cx="8" cy="8" r="3.600"/><circle cx="16.700" cy="8.600" r="3"/><path d="M1.500 18.500c0-3.700 2.700-5.700 6.500-5.700s6.500 2 6.500 5.700c0 .6-.4 1-1 1h-11c-.6 0-1-.4-1-1zM16 19.500h5.500c.6 0 1-.4 1-1 0-3.200-2.300-5.200-5.800-5.200-.9 0-1.700.1-2.400.4 1.300 1.200 2 2.900 2 4.800 0 .4-.1.700-.3 1z"/></g>', tabReports: '<g fill="currentColor" stroke="none"><rect x="2.500" y="12" width="5.400" height="8" rx="1.600"/><rect x="9.300" y="8" width="5.400" height="12" rx="1.600"/><rect x="16.100" y="4" width="5.400" height="16" rx="1.600"/></g>',
};
const icon = (n, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const face = (f, name, cls = "") => (f ? `<img class="face ${cls}" src="assets/${f}.webp" alt="">` : `<span class="face ${cls}" aria-hidden="true">${esc(name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase())}</span>`);
const TABS = { bookings: "tabBookings", clients: "tabClients", reports: "tabReports" };
const tabs = () => Object.entries(TABS).map(([t, i]) => `<button type="button" data-tab="${t}" ${view.tab === t ? 'aria-current="page"' : ""}>${icon(i, 26)}<span>${t[0].toUpperCase() + t.slice(1)}</span></button>`).join("");
// The two smaller tabs are the same on both pages.
function otherTab() {
  if (view.tab === "clients") return `<h2>Clients today</h2><ul class="plain">${[...bookings].sort((a, b) => a.name.localeCompare(b.name)).map((b) => `<li>${face(b.face, b.name)}<span><b>${esc(b.name)}</b><small>${esc(b.phone)}</small></span><a href="tel:${esc(b.phone.replace(/\D/g, ""))}" aria-label="Call ${esc(b.name)}">${icon("phone", 22)}</a></li>`).join("")}</ul>`;
  const by = Object.keys(TEAM).map((n) => [n, bookings.filter((b) => b.who === n).reduce((a, b) => a + b.price, 0)]), top = Math.max(1, ...by.map((x) => x[1]));
  return `<h2>Booked today, by stylist</h2><ul class="plain">${by.map(([n, v]) => `<li>${face(TEAM[n], n)}<span><b>${n}</b><i class="meter" style="--w:${(v / top) * 100}%"></i></span><b class="num">${money(v)}</b></li>`).join("")}</ul>`;
}
const options = (list, text = (x) => x) => list.map((x) => `<option value="${esc(x)}">${esc(text(x))}</option>`).join("");
// One form for adding and editing. What was typed for a new booking is kept until it is added.
function bookingForm(form, done) {
  let id = 0, draft = null; const keys = ["name", "phone", "service", "who", "time", "price"], read = () => Object.fromEntries(new FormData(form));
  const fresh = () => ({ name: "", phone: "", service: "Cut & blowout", who: "Ines", time: freeTime(), price: 90 });
  form.elements.service.addEventListener("change", (e) => { form.elements.price.value = SERVICES[e.target.value]; });
  form.addEventListener("input", () => { if (!id) draft = read(); });
  form.addEventListener("submit", (e) => { e.preventDefault(); const data = read(); if (!data.name.trim()) { form.elements.name.value = ""; form.reportValidity(); return; } const was = id; if (!was) draft = null; id = 0; save(data, was); done(); });
  return { open(b) { id = b?.id ?? 0; const from = b ?? draft ?? fresh(); for (const k of keys) form.elements[k].value = from[k]; } };
}
if (new URLSearchParams(location.search).has("phone")) document.documentElement.classList.add("in-phone");
