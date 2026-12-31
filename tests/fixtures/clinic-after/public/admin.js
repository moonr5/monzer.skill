import { $, api, element, longDay, money, onSend } from "./shared.js";

const hint = (text) => element("p", { className: "hint" }, text);
const phone = (p) => element("a", { href: `tel:+${p}` }, `0${p.slice(3, 5)} ${p.slice(5, 8)} ${p.slice(8)}`);

function visit(b, day) {
  const name = `${b.name}, ${longDay(day)} ${b.time}`;
  const cancel = element("button", { className: "secondary", type: "button" }, "Cancel visit");
  cancel.setAttribute("aria-label", `Cancel visit: ${name}`);
  cancel.addEventListener("click", async () => {
    if (!window.confirm(`Cancel the visit of ${name}? The time becomes free for others. The patient is not told automatically.`)) return;
    cancel.disabled = true;
    try {
      await api(`/api/bookings/${b.id}`, { method: "DELETE" });
      await show(`The visit of ${b.name} is cancelled. Call them to let them know.`);
    } catch (error) {
      cancel.disabled = false;
      say(error.message, "bad");
    }
  });
  return element("li", { className: "visit" }, element("strong", { className: "time" }, b.time), element("div", {}, element("span", { className: "who" }, b.name), element("span", { className: "what" }, `${b.service} · ${b.reference}`)), phone(b.phone), cancel);
}

function say(text, tone) {
  Object.assign($("staff-notice"), { textContent: text, className: `notice ${tone}`, hidden: !text });
}

async function show(news = "") {
  let bookings, stats, messages;
  try {
    if (!(await api("/api/session")).signedIn) throw Object.assign(new Error("Sign in to continue."), { status: 401 });
    [bookings, stats, messages] = await Promise.all([api("/api/bookings"), api("/api/stats"), api("/api/messages")]);
  } catch (error) {
    if (error.status !== 401) {
      const box = $("staff").hidden ? $("login-notice") : $("staff-notice");
      Object.assign(box, { textContent: error.message, className: "notice bad", hidden: false });
      return;
    }
    $("login").hidden = false;
    $("staff").hidden = $("signout").hidden = true;
    $("title").textContent = "Staff sign-in";
    return;
  }
  $("login").hidden = true;
  $("staff").hidden = $("signout").hidden = false;
  $("title").textContent = "Coming visits";
  $("today").textContent = stats.visits ? `Today: ${stats.visits} ${stats.visits === 1 ? "visit" : "visits"}, ${money(stats.expectedHalalas)} expected.` : "No visits today.";
  say(news, "good");
  const days = Map.groupBy(bookings, (b) => b.day);
  $("visits").replaceChildren(...(days.size ? [...days].flatMap(([day, list]) => [element("h2", {}, longDay(day)), element("ul", { className: "visits panel" }, ...list.map((b) => visit(b, day)))]) : [hint("Nobody has booked yet. New visits appear here.")]));
  $("messages").replaceChildren(...(messages.length ? messages.map((m) => element("article", { className: "panel message" }, element("a", { href: `mailto:${m.email}` }, m.email), element("p", {}, m.body))) : [hint("No messages.")]));
}

onSend($("login"), $("login-notice"), ["password"], async (values) => {
  await api("/api/login", { method: "POST", body: values });
  $("login").reset();
  await show();
});
$("signout").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
    await show();
  } catch (error) {
    say(error.message, "bad");
  }
});
show();
