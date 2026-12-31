/* Sample club data, shared by the player app and the club app. It is kept in this browser only.
   The sample day stands still at 17:40, so both apps always show the same evening. */
const NOW = 17 * 60 + 40;
const TODAY = "2027-01-07";
const OPEN = 16 * 60, CLOSE = 24 * 60, LENGTH = 90;
const YOU = "sara";
const KEY = "fourth-sample-1";

const PEOPLE = {
  sara: { name: "Sara Al-Harbi", level: 3.5, face: 2, phone: "050 555 0101" },
  omar: { name: "Omar Nasser", level: 3.5, face: 1, phone: "050 555 0102" },
  lina: { name: "Lina Haddad", level: 3.0, face: 5, phone: "050 555 0103" },
  yusuf: { name: "Yusuf Karim", level: 4.0, face: 3, phone: "050 555 0104" },
  dan: { name: "Dan Whitlock", level: 2.5, face: 4, phone: "050 555 0105" },
  faris: { name: "Faris Zaid", level: 3.5, face: 6, phone: "050 555 0106" },
  amara: { name: "Amara Obi", level: 4.0, face: 7, phone: "050 555 0107" },
  nadia: { name: "Nadia Rahal", level: 3.0, face: 8, phone: "050 555 0108" },
  hadi: { name: "Hadi Mansour", level: 3.5, phone: "050 555 0109" },
  reem: { name: "Reem Saleh", level: 2.5, phone: "050 555 0110" },
  tomas: { name: "Tomás Vega", level: 4.5, phone: "050 555 0111" },
  khalid: { name: "Khalid Amin", level: 3.0, phone: "050 555 0112" },
};
const COURTS = [
  { id: 1, name: "Court 1", art: "coral", note: "Indoor" },
  { id: 2, name: "Court 2", art: "blue", note: "Indoor" },
  { id: 3, name: "Court 3", art: "green", note: "Rooftop" },
  { id: 4, name: "Court 4", art: "coral", note: "Rooftop" },
];

const at = (h, m = 0) => h * 60 + m;
/* kind: open = anyone may join, private = one group, lesson = with a coach. players has four places. */
const SAMPLE = [
  { id: "a1", court: 1, start: at(16, 30), kind: "private", players: ["yusuf", "amara", "tomas", "hadi"], paid: ["yusuf", "amara", "tomas", "hadi"] },
  { id: "a2", court: 1, start: at(18, 30), kind: "open", players: ["omar", "lina", "faris", null], paid: ["omar", "faris"] },
  { id: "a3", court: 1, start: at(20, 30), kind: "private", players: ["reem", "dan", "omar", "lina"], paid: ["reem", "dan", "omar", "lina"] },
  { id: "b1", court: 2, start: at(17), kind: "lesson", players: ["reem", "dan", null, null], paid: ["reem", "dan"] },
  { id: "b2", court: 2, start: at(19, 30), kind: "open", players: ["yusuf", "amara", null, "tomas"], paid: ["yusuf", "amara", "tomas"] },
  { id: "b3", court: 2, start: at(21), kind: "private", players: ["yusuf", "faris", "amara", "tomas"], paid: ["yusuf"] },
  { id: "c1", court: 3, start: at(16), kind: "private", players: ["khalid", "nadia", "lina", "omar"], paid: ["khalid", "nadia", "lina"] },
  { id: "c2", court: 3, start: at(20), kind: "open", players: ["nadia", null, "khalid", "hadi"], paid: ["nadia", "khalid", "hadi"] },
  { id: "d1", court: 4, start: at(18), kind: "private", players: ["tomas", "amara", "yusuf", "hadi"], paid: ["tomas", "amara", "yusuf"] },
  { id: "d2", court: 4, start: at(21, 30), kind: "open", players: ["nadia", "khalid", null, null], paid: ["khalid"] },
];

let bookings;
function load() {
  try { bookings = JSON.parse(localStorage.getItem(KEY)); } catch { bookings = null; }
  if (!Array.isArray(bookings)) bookings = structuredClone(SAMPLE);
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(bookings)); } catch { /* private window: the change lasts until the page closes */ }
}
if (new URLSearchParams(location.search).has("reset")) { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } }
load();

const byId = (id) => bookings.find((b) => b.id === id);
const court = (id) => COURTS.find((c) => c.id === id);
const end = (b) => b.start + LENGTH;
const evening = (start) => start >= at(18) && start < at(22);
const pricePer = (b) => (b.kind === "lesson" ? 110 : evening(b.start) ? 60 : 45);
const missing = (b) => (b.kind === "open" ? b.players.filter((p) => !p).length : 0);
const owing = (b) => b.players.filter((p) => p && !b.paid.includes(p));
const level = (b) => { const l = b.players.filter(Boolean).map((p) => PEOPLE[p].level); return l.length ? [Math.min(...l), Math.max(...l)] : null; };
const levelText = (b) => { const l = level(b); return !l ? "Any level" : l[0] === l[1] ? `Level ${l[0].toFixed(1)}` : `Level ${l[0].toFixed(1)}–${l[1].toFixed(1)}`; };
const isFree = (c, start, except) => start >= OPEN && start + LENGTH <= CLOSE && !bookings.some((b) => b.court === c && b.id !== except && b.start < start + LENGTH && start < end(b));
const time = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const money = (n) => `SAR ${n.toLocaleString("en-GB")}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const first = (id) => PEOPLE[id].name.split(" ")[0];

function join(id, person, place) {
  load();
  const b = byId(id);
  if (!b || b.players.includes(person)) return false;
  const i = place ?? b.players.indexOf(null);
  if (i < 0 || b.players[i]) return false;
  b.players[i] = person;
  save();
  return true;
}
function leave(id, person) {
  load();
  const b = byId(id);
  if (!b) return;
  b.players = b.players.map((p) => (p === person ? null : p));
  b.paid = b.paid.filter((p) => p !== person);
  if (b.players.every((p) => !p)) bookings = bookings.filter((x) => x !== b);
  save();
}
function book({ court: c, start, kind, person }) {
  load();
  if (!isFree(c, start)) return null;
  const b = { id: `n${Date.now().toString(36)}`, court: c, start, kind, players: [person, null, null, null], paid: [] };
  bookings.push(b);
  save();
  return b;
}

function face(id, cls = "") {
  if (!id) return `<span class="face none ${cls}">${icon("plus")}</span>`;
  const p = PEOPLE[id];
  return p.face
    ? `<img class="face ${cls}" src="assets/p${p.face}.webp" alt="" width="96" height="96">`
    : `<span class="face text ${cls}" aria-hidden="true">${esc(p.name.split(" ").map((w) => w[0]).slice(0, 2).join(""))}</span>`;
}
const faces = (b) => `<span class="faces">${b.players.filter((p) => p || b.kind === "open").map((p) => face(p)).join("")}</span>`;

/* Draws a view, and puts the keyboard back where it was. */
function draw(root, html) {
  const was = document.activeElement?.closest?.("[data-k]")?.dataset.k;
  root.innerHTML = html;
  if (was && document.activeElement === document.body) root.querySelector(`[data-k="${CSS.escape(was)}"]`)?.focus({ preventScroll: true });
}
let toastTimer;
function toast(text, undo) {
  const t = document.getElementById("toast");
  t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">Undo</button>' : ""}`;
  t.classList.add("on");
  if (undo) t.querySelector("button").onclick = () => { undo(); t.classList.remove("on"); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), 7000);
}
