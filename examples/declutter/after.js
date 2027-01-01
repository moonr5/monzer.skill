let open = 0, selecting = false;
const CHEVRON = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>', TICK = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
const choice = (group, value, text, on, type = "radio") => `<label><input type="${type}" name="${group}" value="${value}" ${on ? "checked" : ""}>${text}</label>`;
const form = $("#form"), sheet = $("#sheet"), cards = $("#cards"), list = $("#list"), menu = $("#menu");
form.innerHTML = `${FIELDS}<button class="primary">Add job</button>`;
const editor = jobForm(form, () => sheet.close());

function row(j) {
  const extra = j.ok ? "" : '<span class="wait">Not confirmed</span>'; // the normal status is not shown, the exception is
  const text = `<span class="text"><span><b>${esc(j.name)}</b><span class="num">${money(j.price)}</span></span><span><small>${esc(j.work)}</small>${extra}</span></span>`;
  if (selecting) return `<li data-id="${j.id}"><div class="swipe"><button type="button" class="row" role="checkbox" aria-checked="${picked.has(j.id)}"><span class="tick">${TICK}</span>${text}</button></div></li>`;
  return `<li data-id="${j.id}"><div class="swipe"><button type="button" class="row" aria-expanded="${open === j.id}"><span class="num">${j.time}</span>${text}${CHEVRON}</button>
    <div class="acts" aria-hidden="true"><button type="button" tabindex="-1" data-edit>Edit</button><button type="button" tabindex="-1" class="bad" data-del>Delete</button></div></div>
    ${open === j.id ? `<div class="more"><span>With ${esc(j.who)}. ${j.ok ? "Confirmed" : "Not confirmed"}.</span><a href="tel:${esc(j.phone)}">${esc(j.phone)}</a>${j.ok ? "" : '<button type="button" data-ok>Confirm</button>'}<button type="button" data-edit aria-label="Edit ${esc(j.name)}">Edit</button><button type="button" class="bad" data-del aria-label="Delete ${esc(j.name)}">Delete</button></div>` : ""}</li>`;
}
function draw() {
  const rows = shown(), on = filtersOn(), f = figures(), focus = document.activeElement?.closest?.("#list li")?.dataset.id;
  cards.innerHTML = f.map((c, i) => `<li><div><small>${c.name}</small><b>${c.value}</b><small>${c.note}</small>${c.waiting || (i === 0 && f[2].waiting) ? `<button type="button" data-waiting>${i ? "Show them" : `${f[2].value} not confirmed`}</button>` : ""}</div></li>`).join("");
  $("#filter").classList.toggle("on", on > 0); $("#filter span").textContent = on ? `Filter, ${on} on` : "Filter";
  for (const i of menu.querySelectorAll("input")) i.checked = i.name === "waiting" ? view.waiting : view[i.name] === i.value;
  const state = $("#state"); state.hidden = !on && view.sort === "time";
  state.innerHTML = `${esc([view.who, view.waiting && "not confirmed", view.sort !== "time" && `by ${view.sort}`].filter(Boolean).join(", ").replace(/^./, (c) => c.toUpperCase()))}. ${rows.length} of ${jobs.length} jobs.<button type="button">Clear</button>`;
  document.body.classList.toggle("selecting", selecting);
  $("#select").textContent = selecting ? "Done" : "Select"; $("#select").hidden = !rows.length && !selecting;
  $("#add").hidden = selecting; $("#bulk").hidden = !selecting; $("#count").textContent = `${picked.size} selected`; $("#ok").disabled = $("#del").disabled = !picked.size;
  list.innerHTML = rows.map(row).join("") || (jobs.length ? '<li class="empty">No jobs match.<br><button type="button" data-clear>Clear filters</button></li>' : '<li class="empty">No jobs today. Add one with the + button.</li>');
  if (focus) $(`li[data-id="${focus}"] .row`, list)?.focus({ preventScroll: true });
}
const clear = () => setView({ who: "", waiting: false, sort: "time" });
const edit = (j) => { editor.open(j); $("#sheet-title").textContent = j ? "Edit job" : "New job"; $(".primary", form).textContent = j ? "Save" : "Add job"; sheet.showModal(); if (!j) form.elements.name.focus(); };

menu.innerHTML = `<fieldset><legend>Show</legend>${["", ...CREW].map((c) => choice("who", c, c || "Everyone", view.who === c)).join("")}${choice("waiting", "1", "Not confirmed only", view.waiting, "checkbox")}</fieldset>
  <fieldset><legend>Sort by</legend>${["time", "price", "name"].map((s) => choice("sort", s, s[0].toUpperCase() + s.slice(1), view.sort === s)).join("")}</fieldset>`;
menu.onchange = (e) => { open = 0; setView({ [e.target.name]: e.target.type === "checkbox" ? e.target.checked : e.target.value }); };
$("#state").onclick = (e) => { if (e.target.matches("button")) { clear(); $("#filter").focus(); } };
cards.onclick = (e) => { if (e.target.closest("[data-waiting]")) setView({ who: "", waiting: true }); };
$("#dots").innerHTML = "<i class=on></i><i></i><i></i><i></i>";
cards.onscroll = () => { const at = Math.round(Math.abs(cards.scrollLeft) / (cards.firstElementChild.offsetWidth + 8)); [...$("#dots").children].forEach((d, i) => d.classList.toggle("on", i === at)); };
$("#select").onclick = () => { selecting = !selecting; open = 0; picked.clear(); draw(); };
$("#all").onclick = () => { const all = shown(); if (picked.size === all.length) picked.clear(); else all.forEach((j) => picked.add(j.id)); draw(); };
$("#ok").onclick = () => { selecting = false; confirmJobs([...picked]); }; $("#del").onclick = () => { selecting = false; remove([...picked]); };
$("#add").onclick = () => edit(); $("#close").onclick = () => sheet.close(); sheet.onclick = (e) => { if (e.target === sheet) sheet.close(); };
list.onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if ("clear" in b.dataset) return clear();
  const id = Number(b.closest("li").dataset.id), j = jobs.find((x) => x.id === id);
  if ("edit" in b.dataset) return edit(j);
  if ("del" in b.dataset) { open = 0; return remove([id]); }
  if ("ok" in b.dataset) return confirmJobs([id]);
  if (selecting) { if (picked.has(id)) picked.delete(id); else picked.add(id); } else open = open === id ? 0 : id;
  draw();
};
// Opening one row by swipe closes the others.
list.addEventListener("scroll", (e) => { if (Math.abs(e.target.scrollLeft) > 20) for (const s of list.querySelectorAll(".swipe")) if (s !== e.target && s.scrollLeft) s.scrollTo({ left: 0, behavior: "smooth" }); }, true);
draw();
