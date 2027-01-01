// The same data and the same actions for both pages. Only the screen differs.
const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n) => "$" + n.toLocaleString("en-US");
const WORK = { "Full service": 95, "Brake pads": 40, "Gear tune": 35, "Wheel true": 30, "New chain": 55, "Puncture": 18, "E-bike check": 120 };
const CREW = ["Ana", "Tomas", "Wei"];
const LAST_WEEK = 540; // booked on the same weekday a week ago
let jobs = [
  ["Priya Raman", "Full service", "09:00", "Ana", "555-0142", true], ["Jonas Lindqvist", "Brake pads", "09:45", "Tomas", "555-0117", true],
  ["Maryam Al-Sayed", "E-bike check", "10:30", "Wei", "555-0163", false], ["Bo Chen", "Puncture", "11:15", "Ana", "555-0129", true],
  ["Alexandra Papadopoulos", "Gear tune", "12:30", "Tomas", "555-0186", true], ["Kwame Mensah", "New chain", "13:30", "Wei", "555-0104", true],
  ["Lucía Ortega", "Wheel true", "14:15", "Ana", "555-0175", false], ["Sam Whitlock", "Full service", "15:00", "Tomas", "555-0138", true],
  ["Noor Haddad", "E-bike check", "16:00", "Wei", "555-0151", true],
].map(([name, work, time, who, phone, ok], i) => ({ id: i + 1, name, work, time, who, phone, ok, price: WORK[work] }));
const view = { who: "", waiting: false, sort: "time" };
const picked = new Set();
let nextId = 10;

const filtersOn = () => Number(Boolean(view.who)) + Number(view.waiting);
const shown = () => jobs.filter((j) => (!view.who || j.who === view.who) && (!view.waiting || !j.ok))
  .sort((a, b) => (view.sort === "price" ? b.price - a.price : view.sort === "name" ? a.name.localeCompare(b.name) : 0) || a.time.localeCompare(b.time) || a.id - b.id);
function figures() {
  const sum = jobs.reduce((a, j) => a + j.price, 0), waiting = jobs.filter((j) => !j.ok).length, change = Math.round((sum / LAST_WEEK - 1) * 100);
  return [
    { name: "Booked today", value: money(sum), note: `${change < 0 ? "" : "+"}${change}% on last Thursday` },
    { name: "Jobs today", value: jobs.length, note: CREW.map((c) => `${c} ${jobs.filter((j) => j.who === c).length}`).join(", ") },
    { name: "Not confirmed", value: waiting, note: waiting ? "Call before they are due" : "Everyone has confirmed", waiting: waiting > 0 },
    { name: "Average job", value: money(jobs.length ? Math.round(sum / jobs.length) : 0), note: "Booked today, all work" },
  ];
}
function setView(change) { Object.assign(view, change); picked.clear(); draw(); }
function save(data, id) {
  const j = { ...data, price: Number(data.price) };
  if (id) jobs = jobs.map((x) => (x.id === id ? { ...x, ...j } : x)); else jobs.push({ id: nextId++, ok: false, ...j });
  draw(); say(id ? `${j.name} saved` : `${j.name} added at ${j.time}`);
}
function remove(ids) {
  const gone = jobs.filter((j) => ids.includes(j.id));
  jobs = jobs.filter((j) => !ids.includes(j.id)); ids.forEach((i) => picked.delete(i)); draw();
  say(gone.length === 1 ? `${gone[0].name} deleted` : `${gone.length} jobs deleted`, () => { jobs.push(...gone); draw(); });
}
function confirmJobs(ids) { jobs = jobs.map((j) => (ids.includes(j.id) ? { ...j, ok: true } : j)); picked.clear(); draw(); say(ids.length === 1 ? "1 job confirmed" : `${ids.length} jobs confirmed`); }
function freeTime() { const [h, m] = (jobs.map((j) => j.time).sort().at(-1) ?? "08:15").split(":").map(Number), t = Math.min(h * 60 + m + 45, 1425); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; }

let timer;
function say(text, undo) {
  const t = $("#toast"); clearTimeout(timer);
  t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">Undo</button>' : ""}`; t.hidden = false;
  if (undo) $("button", t).onclick = () => { undo(); say("Put back"); };
  timer = setTimeout(() => { t.hidden = true; }, undo ? 8000 : 4000);
}
const FIELDS = `
  <label>Customer<input name="name" required maxlength="60" autocomplete="off"></label>
  <label>Phone<input name="phone" type="tel" required autocomplete="off"></label>
  <label>Work<select name="work">${Object.keys(WORK).map((w) => `<option>${w}</option>`).join("")}</select></label>
  <label>Mechanic<select name="who">${CREW.map((c) => `<option>${c}</option>`).join("")}</select></label>
  <label>Time<input name="time" type="time" required></label>
  <label>Price, $<input name="price" type="number" inputmode="decimal" min="0" step="any" required></label>`;
// One form for adding and editing. What was typed for a new job is kept until it is added.
function jobForm(form, done) {
  let id = 0, draft = null;
  const read = () => Object.fromEntries(new FormData(form)), fill = (j) => { for (const k of ["name", "phone", "work", "who", "time", "price"]) form.elements[k].value = j[k]; };
  const fresh = () => ({ name: "", phone: "", work: "Full service", who: CREW[0], time: freeTime(), price: WORK["Full service"] });
  form.elements.work.addEventListener("change", (e) => { form.elements.price.value = WORK[e.target.value]; });
  form.addEventListener("input", () => { if (!id) draft = read(); });
  form.addEventListener("submit", (e) => { e.preventDefault(); const data = read(); data.name = data.name.trim(); if (!data.name) { form.elements.name.value = ""; form.reportValidity(); return; } const was = id; if (!was) draft = null; id = 0; save(data, was); done(); });
  return { open(job) { id = job?.id ?? 0; fill(job ?? draft ?? fresh()); } };
}
