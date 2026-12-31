import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const folder = new URL("../migrations/", import.meta.url);

/** Opens the database and applies the migrations it has not had yet, after taking a backup. */
export function openDatabase(file) {
  const old = file !== ":memory:" && existsSync(file);
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  db.exec("CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
  const done = new Set(db.prepare("SELECT name FROM migrations").all().map((m) => m.name));
  const todo = readdirSync(folder).filter((n) => n.endsWith(".sql") && !done.has(n)).sort();
  if (old && todo.length) backup(db, `${file}.before-${todo[0].slice(0, 3)}-${Date.now()}`);
  for (const name of todo) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(readFileSync(new URL(name, folder), "utf8"));
      db.prepare("INSERT INTO migrations (name) VALUES (?)").run(name);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw new Error(`Migration ${name} failed and was undone. No data was changed.`, { cause: error });
    }
  }
  return db;
}

export function backup(db, target) {
  db.prepare("VACUUM INTO ?").run(target);
  return target;
}

/** One copy for each day, and the newest `keep` copies stay. Returns the file made, or null if today's exists. */
export function dailyBackup(db, folder, keep = 14, day = new Date().toISOString().slice(0, 10)) {
  mkdirSync(folder, { recursive: true });
  const target = join(folder, `clinic-${day}.db`);
  if (existsSync(target)) return null;
  backup(db, target);
  const copies = readdirSync(folder).filter((n) => /^clinic-\d{4}-\d{2}-\d{2}\.db$/.test(n)).sort();
  for (const name of copies.slice(0, -keep)) rmSync(join(folder, name));
  return target;
}
