import { createApp } from "./lib/app.js";
import { dailyBackup, openDatabase } from "./lib/db.js";
import { log, reportError } from "./lib/log.js";

const { DB_FILE = "clinic.db", PORT = "3000", ADMIN_PASSWORD_HASH, INSECURE_COOKIES, BACKUP_DIR = "backups" } = process.env;
if (!ADMIN_PASSWORD_HASH) {
  process.stderr.write('ADMIN_PASSWORD_HASH is missing. Make one with: npm run password -- "your password", then put it in .env\n');
  process.exit(1);
}

const db = openDatabase(DB_FILE);
const app = createApp(db, { passwordHash: ADMIN_PASSWORD_HASH, secureCookies: INSECURE_COOKIES !== "1" });
const server = app.listen(Number(PORT), () => log("info", "started", { port: Number(PORT) }));

function backUp() {
  try {
    if (dailyBackup(db, BACKUP_DIR)) log("info", "backup_made");
  } catch (error) {
    reportError(new Error("The daily backup failed", { cause: error }));
  }
}
backUp();
setInterval(backUp, 3_600_000).unref();

process.on("unhandledRejection", (reason) => reportError(reason instanceof Error ? reason : new Error(String(reason))));
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => server.close(() => { db.close(); process.exit(0); }));
