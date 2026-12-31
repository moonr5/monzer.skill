export const $ = (id) => document.getElementById(id);
const sar = new Intl.NumberFormat("en-SA", { style: "currency", currency: "SAR", minimumFractionDigits: 0 });
export const money = (halalas) => sar.format(halalas / 100);
export const longDay = (day) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(day));

export function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** Calls the server. Every failure comes back as an Error with a sentence that can be shown. */
export async function api(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(path, { method, headers: body && { "Content-Type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new Error("We could not reach the clinic. Check your connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error ?? "The clinic's system did not answer. Try again in a minute."), { status: response.status, fields: data.fields ?? {} });
  return data;
}

/** Sends a form once, keeps what was typed, and puts each message beside its field. */
export function onSend(form, notice, names, send) {
  const button = form.querySelector("[type=submit]");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const show = (fields) => names.forEach((name) => {
      $(`${name}-error`).textContent = fields[name] ?? "";
      form.elements[name]?.setAttribute?.("aria-invalid", String(Boolean(fields[name])));
    });
    button.disabled = true;
    notice.hidden = true;
    show({});
    try {
      await send(Object.fromEntries(new FormData(form)));
    } catch (error) {
      show(error.fields ?? {});
      notice.className = "notice bad";
      notice.textContent = error.message;
      notice.hidden = false;
      const first = names.find((name) => error.fields?.[name]);
      const target = first && form.elements[first];
      (target instanceof RadioNodeList ? target[0] : target)?.focus?.();
    } finally {
      button.disabled = false;
    }
  });
}
