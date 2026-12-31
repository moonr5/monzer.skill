/** One line of JSON per event. Never pass names, phone numbers or notes. */
export function log(level, event, fields = {}) {
  process.stdout.write(`${JSON.stringify({ at: new Date().toISOString(), level, event, ...fields })}\n`);
}

/** Tells the owner that something broke. ALERT_URL is any address that accepts a JSON post, such as a chat webhook. */
export async function reportError(error, fields = {}) {
  log("error", "error", { ...fields, message: error.message, stack: error.stack });
  if (!process.env.ALERT_URL) return;
  try {
    await fetch(process.env.ALERT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `SmileCare error ${fields.reference ?? ""}: ${error.message}` }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (failure) {
    log("error", "alert_failed", { message: failure.message });
  }
}
