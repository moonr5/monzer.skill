import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, test } from "node:test";
import { createApp, phoneNumber, today } from "../lib/app.js";
import { backup, dailyBackup, openDatabase } from "../lib/db.js";
import { hashPassword } from "../lib/password.js";

let base, server, db, cookie;
const send = (path, { method = "GET", body, as } = {}) => fetch(base + path, { method, headers: { ...(body && { "Content-Type": "application/json" }), ...(as && { cookie: as }) }, body: body && JSON.stringify(body) });
const nextDay = (skip = 1) => {
  const d = new Date(Date.parse(today()) + skip * 86_400_000);
  if (d.getUTCDay() === 5) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const visit = (more = {}) => ({ name: "Sara Ali", phone: "050 111 2233", serviceId: 1, day: nextDay(), time: "09:00", ...more });

before(async () => {
  db = openDatabase(":memory:");
  db.exec("INSERT INTO services VALUES (1, 'Cleaning', 15000); INSERT INTO patients VALUES (1, 'Omar 100%', '966504445566', 'Diabetic'), (2, 'Lina', '966504445567', '')");
  server = createApp(db, { passwordHash: hashPassword("a long password"), secureCookies: false }).listen(0);
  base = `http://localhost:${server.address().port}`;
  const login = await send("/api/login", { method: "POST", body: { password: "a long password" } });
  cookie = login.headers.get("set-cookie").split(";")[0];
  assert.match(login.headers.get("set-cookie"), /HttpOnly.*SameSite=Strict/i);
});
after(() => server.close());

test("nobody reads or changes private records without signing in", async () => {
  for (const [method, path] of [["GET", "/api/bookings"], ["GET", "/api/stats"], ["GET", "/api/messages"], ["GET", "/api/patients/1"], ["GET", "/api/patients/search?q="], ["DELETE", "/api/bookings/1"]]) {
    assert.equal((await send(path, { method })).status, 401, `${method} ${path}`);
    assert.equal((await send(path, { method, as: "session=invented" })).status, 401);
  }
});

test("ten people pressing Book for one time make one booking", async () => {
  const answers = await Promise.all(Array.from({ length: 10 }, () => send("/api/bookings", { method: "POST", body: visit() })));
  const codes = answers.map((a) => a.status).sort();
  assert.deepEqual(codes, [201, ...Array(9).fill(409)]);
  assert.equal(db.prepare("SELECT count(*) n FROM bookings").get().n, 1);
  assert.ok(!(await (await send(`/api/slots?day=${nextDay()}`)).json()).includes("09:00"));
  assert.equal((await send("/api/bookings", { method: "POST", body: visit() })).status, 429, "and an eleventh try is slowed down");
});

test("the price comes from the clinic, not from the browser", () => {
  assert.equal(db.prepare("SELECT price_halalas p FROM bookings").get().p, 15000);
});

test("cancelling frees the time, once", async () => {
  const [b] = await (await send("/api/bookings", { as: cookie })).json();
  assert.equal(b.name, "Sara Ali");
  assert.equal((await send(`/api/bookings/${b.id}`, { method: "DELETE", as: cookie })).status, 200);
  assert.equal((await send(`/api/bookings/${b.id}`, { method: "DELETE", as: cookie })).status, 404);
  assert.ok((await (await send(`/api/slots?day=${nextDay()}`)).json()).includes("09:00"));
});

test("search treats what is typed as text", async () => {
  const find = async (q) => (await (await send(`/api/patients/search?q=${encodeURIComponent(q)}`, { as: cookie })).json()).length;
  assert.equal(await find("' OR '1'='1"), 0);
  assert.equal(await find("100%"), 1);
  assert.equal(await find("%"), 1);
});

test("bad input is refused with a message beside the field", async () => {
  const answer = await send("/api/messages", { method: "POST", body: { email: "x", body: "" } });
  assert.equal(answer.status, 422);
  assert.deepEqual(Object.keys((await answer.json()).fields), ["email", "body"]);
  assert.equal((await send("/api/messages", { method: "POST", body: { email: { $gt: "" } } })).status, 422);
  const broken = await fetch(`${base}/api/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
  assert.equal(broken.status, 400);
  assert.ok(!(await broken.text()).includes("SyntaxError"));
});

test("guessing the password is slowed down", async () => {
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await send("/api/login", { method: "POST", body: { password: "guess" } })).status);
  assert.ok(codes.includes(401) && codes.at(-1) === 429);
});

test("mobile numbers", () => {
  for (const n of ["0501112233", "+966 50 111 2233", "00966501112233", "٠٥٠١١١٢٢٣٣"]) assert.equal(phoneNumber(n), "966501112233");
  for (const n of ["", "123", "0401112233", null, "05011122334"]) assert.equal(phoneNumber(n), null);
});

test("an old database keeps its records, and its backup can be restored", () => {
  const folder = mkdtempSync(join(tmpdir(), "clinic-"));
  const file = join(folder, "clinic.db");
  const first = new DatabaseSync(file);
  first.exec("CREATE TABLE patients (id INTEGER, name TEXT, phone TEXT, notes TEXT); CREATE TABLE services (id INTEGER PRIMARY KEY, name TEXT, price REAL); INSERT INTO patients VALUES (1,'Sara','0501112233','Penicillin'); INSERT INTO services VALUES (1,'Cleaning',150.35)");
  first.close();
  const db2 = openDatabase(file);
  assert.equal(db2.prepare("SELECT notes FROM patients WHERE id = 1").get().notes, "Penicillin");
  assert.equal(db2.prepare("SELECT price_halalas p FROM services").get().p, 15035);
  assert.equal(readdirSync(folder).filter((n) => n.includes("before-001")).length, 1);
  db2.prepare("INSERT INTO messages (email, body) VALUES ('a@example.com', 'hello')").run();
  const copy = backup(db2, join(folder, "copy.db"));
  db2.close();
  assert.equal(openDatabase(copy).prepare("SELECT body FROM messages").get().body, "hello");
});

test("one backup a day, the oldest removed, and it opens", () => {
  const folder = mkdtempSync(join(tmpdir(), "clinic-"));
  assert.ok(dailyBackup(db, folder, 2, "2027-01-01"));
  assert.equal(dailyBackup(db, folder, 2, "2027-01-01"), null);
  dailyBackup(db, folder, 2, "2027-01-02");
  const last = dailyBackup(db, folder, 2, "2027-01-03");
  assert.deepEqual(readdirSync(folder).sort(), ["clinic-2027-01-02.db", "clinic-2027-01-03.db"]);
  assert.equal(new DatabaseSync(last).prepare("SELECT name FROM patients WHERE id = 2").get().name, "Lina");
});
