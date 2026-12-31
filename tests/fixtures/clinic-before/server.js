import express from "express";
import { DatabaseSync } from "node:sqlite";

const app = express();
app.use(express.json());
app.use(express.static("public"));
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  next();
});

const db = new DatabaseSync(process.env.DB_FILE || "clinic.db");
db.exec(`
  CREATE TABLE IF NOT EXISTS patients (id INTEGER, name TEXT, phone TEXT, notes TEXT);
  CREATE TABLE IF NOT EXISTS services (id INTEGER PRIMARY KEY, name TEXT, price REAL);
`);
if (!db.prepare("SELECT count(*) n FROM patients").get().n) {
  db.exec("INSERT INTO patients VALUES (1,'Sara Ali','0501112233','Allergic to penicillin'),(2,'Omar Hassan','0504445566','Diabetic')");
  db.exec("INSERT INTO services VALUES (1,'Cleaning',150),(2,'Checkup',100),(3,'Whitening',600)");
}

// TODO: connect to a real database
const bookings = [];

app.get("/api/patients/search", (req, res) => {
  const { q } = req.query;
  const rows = db.prepare(`SELECT * FROM patients WHERE name LIKE '%${q}%'`).all();
  res.json(rows);
});

app.get("/api/patients/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM patients WHERE id = ?").get(req.params.id);
  res.json(row);
});

app.get("/api/services", (req, res) => {
  res.json(db.prepare("SELECT * FROM services").all());
});

app.post("/api/bookings", (req, res) => {
  const { name, phone, service, day, time, price } = req.body;
  bookings.push({ id: bookings.length + 1, name, phone, service, day, time, price });
  res.json({ success: true });
});

app.get("/api/bookings", (req, res) => {
  res.json(bookings);
});

app.delete("/api/bookings/:id", (req, res) => {
  const i = bookings.findIndex((b) => b.id == req.params.id);
  bookings.splice(i, 1);
  res.json({ success: true });
});

app.get("/api/stats", (req, res) => {
  res.json({ revenue: Math.floor(Math.random() * 9000) + 1000, visits: Math.floor(Math.random() * 300) });
});

app.listen(3000, () => console.log("running"));
