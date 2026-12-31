import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";

export function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(":").map((part) => Buffer.from(part, "hex"));
  return timingSafeEqual(scryptSync(String(password), salt, 64), hash);
}

// npm run password -- "the new password"   prints the line for .env
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if ((process.argv[2] ?? "").length < 12) {
    process.stderr.write("Give a password of at least 12 characters.\n");
    process.exit(1);
  }
  process.stdout.write(`ADMIN_PASSWORD_HASH=${hashPassword(process.argv[2])}\n`);
}
