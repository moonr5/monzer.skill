import { createHash, randomBytes, randomUUID } from "node:crypto";
import express from "express";
import { limit } from "./limit.js";
import { log, reportError } from "./log.js";
import { passwordMatches } from "./password.js";

export const TIMES = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"];
const DAYS_AHEAD = 60;
const SESSION_HOURS = 12;
const PAGE = 100;

/** Today in the clinic, whatever clock the server uses. */
export const today = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(now);
const clock = (now = new Date()) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit" }).format(now);
const addDays = (day, n) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max + 1) : "");
const digest = (token) => createHash("sha256").update(token).digest("hex");

/** 0501112233, +966 50 111 2233 and Arabic digits all become 966501112233. */
export function phoneNumber(value) {
  const digits = text(value, 30).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/\D/g, "").replace(/^00/, "");
  const local = digits.replace(/^966/, "").replace(/^0/, "");
  return /^5\d{8}$/.test(local) ? `966${local}` : null;
}

function bookable(day) {
  const first = today();
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) && addDays(day, 0) === day && day >= first && day <= addDays(first, DAYS_AHEAD) && new Date(day).getUTCDay() !== 5;
}

export function createApp(db, { passwordHash, secureCookies = true }) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({
      "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      ...(secureCookies && { "Strict-Transport-Security": "max-age=31536000" }),
    });
    next();
  });
  app.use(express.json({ limit: "20kb" }));

  const token = (req) => /(?:^|;\s*)session=([\w-]+)/.exec(req.headers.cookie ?? "")?.[1];
  const signedIn = (req) => Boolean(token(req) && db.prepare("SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?").get(digest(token(req)), Date.now()));
  const requireStaff = (req, res, next) => (signedIn(req) ? next() : res.status(401).json({ error: "Sign in to continue." }));

  app.get("/api/health", (req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ ok: true });
  });

  app.get("/api/services", (req, res) => {
    res.json(db.prepare("SELECT id, name, price_halalas AS priceHalalas FROM services ORDER BY id LIMIT 100").all());
  });

  app.get("/api/slots", (req, res) => {
    const day = text(req.query.day, 10);
    if (!bookable(day)) return res.status(422).json({ error: `Choose a day within the next ${DAYS_AHEAD} days. The clinic is closed on Fridays.` });
    const taken = new Set(db.prepare("SELECT time FROM bookings WHERE day = ? AND status = 'booked'").all(day).map((b) => b.time));
    const now = day === today() ? clock() : "";
    res.json(TIMES.filter((t) => !taken.has(t) && t > now));
  });

  app.post("/api/bookings", limit(10, 60_000), (req, res) => {
    const body = req.body ?? {};
    const name = text(body.name, 80);
    const phone = phoneNumber(body.phone);
    const day = text(body.day, 10);
    const service = db.prepare("SELECT id, name, price_halalas FROM services WHERE id = ?").get(Number(body.serviceId) || 0);
    const fields = {};
    if (name.length < 2 || name.length > 80) fields.name = "Enter your name.";
    if (!phone) fields.phone = "Enter a Saudi mobile number, for example 050 111 2233.";
    if (!service) fields.serviceId = "Choose a service.";
    if (!bookable(day)) fields.day = "Choose another day. The clinic is closed on Fridays.";
    if (!TIMES.includes(body.time) || (day === today() && body.time <= clock())) fields.time = "Choose a time.";
    if (Object.keys(fields).length) return res.status(422).json({ error: "Check the marked fields.", fields });

    const reference = randomBytes(4).toString("hex").toUpperCase();
    try {
      db.prepare("INSERT INTO bookings (reference, name, phone, service_id, price_halalas, day, time) VALUES (?, ?, ?, ?, ?, ?, ?)").run(reference, name, phone, service.id, service.price_halalas, day, body.time);
    } catch (error) {
      if (!/UNIQUE/.test(error.message)) throw error;
      return res.status(409).json({ error: "Someone has just taken this time. Choose another one.", fields: { time: "This time is taken." } });
    }
    log("info", "booking_created", { reference });
    res.status(201).json({ reference, service: service.name, day, time: body.time, priceHalalas: service.price_halalas });
  });

  app.post("/api/messages", limit(5, 60_000), (req, res) => {
    const email = text(req.body?.email, 200);
    const body = text(req.body?.body, 2000);
    const fields = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "Enter an email address we can answer.";
    if (!body || body.length > 2000) fields.body = "Write a message of up to 2,000 characters.";
    if (Object.keys(fields).length) return res.status(422).json({ error: "Check the marked fields.", fields });
    db.prepare("INSERT INTO messages (email, body) VALUES (?, ?)").run(email, body);
    res.status(201).json({ ok: true });
  });

  app.post("/api/login", limit(5, 60_000), (req, res) => {
    if (!passwordMatches(text(req.body?.password, 200), passwordHash)) return res.status(401).json({ error: "The password is not right." });
    const value = randomBytes(32).toString("base64url");
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
    db.prepare("INSERT INTO sessions VALUES (?, ?)").run(digest(value), Date.now() + SESSION_HOURS * 3_600_000);
    res.cookie("session", value, { httpOnly: true, secure: secureCookies, sameSite: "strict", maxAge: SESSION_HOURS * 3_600_000 });
    res.json({ ok: true });
  });

  app.get("/api/session", (req, res) => res.json({ signedIn: signedIn(req) }));

  app.post("/api/logout", (req, res) => {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(digest(token(req) ?? ""));
    res.clearCookie("session").json({ ok: true });
  });

  // Everything below needs a signed-in member of staff.
  app.get("/api/bookings", requireStaff, (req, res) => {
    res.json(db.prepare(`SELECT b.id, b.reference, b.name, b.phone, s.name AS service, b.day, b.time, b.price_halalas AS priceHalalas
      FROM bookings b JOIN services s ON s.id = b.service_id WHERE b.status = 'booked' AND b.day >= ? ORDER BY b.day, b.time LIMIT ?`).all(today(), PAGE));
  });

  app.delete("/api/bookings/:id", requireStaff, (req, res) => {
    const { changes } = db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = 'booked'").run(Number(req.params.id) || 0);
    if (!changes) return res.status(404).json({ error: "This booking is already cancelled." });
    log("info", "booking_cancelled", { id: Number(req.params.id) });
    res.json({ ok: true });
  });

  app.get("/api/stats", requireStaff, (req, res) => {
    res.json(db.prepare("SELECT count(*) AS visits, coalesce(sum(price_halalas), 0) AS expectedHalalas FROM bookings WHERE status = 'booked' AND day = ?").get(today()));
  });

  app.get("/api/messages", requireStaff, (req, res) => {
    res.json(db.prepare("SELECT id, email, body, created_at AS createdAt FROM messages ORDER BY id DESC LIMIT ?").all(PAGE));
  });

  app.get("/api/patients/search", requireStaff, (req, res) => {
    const q = text(req.query.q, 80).replace(/[\\%_]/g, "\\$&");
    res.json(db.prepare("SELECT id, name, phone, notes FROM patients WHERE name LIKE ? ESCAPE '\\' ORDER BY name LIMIT ?").all(`%${q}%`, PAGE));
  });

  app.get("/api/patients/:id", requireStaff, (req, res) => {
    const patient = db.prepare("SELECT id, name, phone, notes FROM patients WHERE id = ?").get(Number(req.params.id) || 0);
    return patient ? res.json(patient) : res.status(404).json({ error: "No patient has this number." });
  });

  app.use("/api", (req, res) => res.status(404).json({ error: "There is nothing at this address." }));
  app.use(express.static(new URL("../public", import.meta.url).pathname, { extensions: ["html"] }));
  app.use((req, res) => res.status(404).sendFile(new URL("../public/404.html", import.meta.url).pathname));

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status && error.status < 500) return res.status(error.status).json({ error: "The request could not be read." });
    const reference = randomUUID().slice(0, 8);
    reportError(error, { reference, path: req.path });
    res.status(500).json({ error: `This did not work, and we have been told. Reference ${reference}.` });
  });
  return app;
}
