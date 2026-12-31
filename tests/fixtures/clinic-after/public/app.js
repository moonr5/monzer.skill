import { $, api, element, longDay, money, onSend } from "./shared.js";

const booking = $("booking");
let asked = 0;

function choice(name, value, label, note) {
  return element("label", { className: "choice" }, element("input", { type: "radio", name, value }), element("span", {}, label), ...(note ? [element("small", {}, note)] : []));
}

function retry(message, again) {
  return element("p", { className: "hint" }, `${message} `, element("button", { type: "button", className: "link", onclick: again }, "Try again"));
}

async function showServices() {
  const box = $("services");
  try {
    const services = await api("/api/services");
    box.replaceChildren(...services.map((s) => choice("serviceId", s.id, s.name, money(s.priceHalalas))));
    if (!services.length) box.append(element("p", { className: "hint" }, "No services can be booked online at the moment."));
  } catch (error) {
    box.replaceChildren(retry(error.message, showServices));
  }
  box.removeAttribute("aria-busy");
}

async function showTimes() {
  const mine = ++asked;
  const day = $("day").value;
  const box = $("times");
  $("day-error").textContent = "";
  if (!day) return box.replaceChildren(element("p", { className: "hint" }, "Choose a day to see its free times."));
  try {
    const times = await api(`/api/slots?day=${encodeURIComponent(day)}`);
    if (mine !== asked) return; // a newer day was chosen meanwhile
    box.replaceChildren(...(times.length ? times.map((t) => choice("time", t, t)) : [element("p", { className: "hint" }, "This day is full. Choose another day.")]));
  } catch (error) {
    if (mine !== asked) return;
    if (error.status === 422) {
      $("day-error").textContent = error.message;
      box.replaceChildren();
    } else box.replaceChildren(retry(error.message, showTimes));
  }
}

onSend(booking, $("booking-notice"), ["serviceId", "day", "time", "name", "phone"], async (values) => {
  let made;
  try {
    made = await api("/api/bookings", { method: "POST", body: values });
  } catch (error) {
    if (error.status === 409) await showTimes();
    throw error;
  }
  const facts = { Reference: made.reference, When: `${longDay(made.day)}, ${made.time}`, Service: made.service, "To pay at the clinic": money(made.priceHalalas) };
  $("done-facts").replaceChildren(...Object.entries(facts).flatMap(([k, v]) => [element("dt", {}, k), element("dd", {}, v)]));
  booking.hidden = true;
  $("done").hidden = false;
  $("done").focus();
});

$("again").addEventListener("click", () => {
  booking.reset();
  booking.hidden = false;
  $("done").hidden = true;
  showTimes();
  $("day").focus();
});

onSend($("message"), $("message-notice"), ["email", "body"], async (values) => {
  await api("/api/messages", { method: "POST", body: values });
  $("message").reset();
  Object.assign($("message-notice"), { className: "notice good", textContent: "Your message has reached the clinic. We answer by email.", hidden: false });
});

const start = new Date();
$("day").min = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(start);
$("day").addEventListener("change", showTimes);
showServices();
showTimes();
