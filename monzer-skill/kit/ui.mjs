// Small browser helpers for faults that keep coming back. No dependencies. In a single-file page, paste the ones you use.

// Runs an action once per item and ignores the second half of a double-click, even when the button now belongs to the next item.
export function oncePerPress(button, action, { settle = 400 } = {}) {
  let busy = false, last = -Infinity;
  button.addEventListener('click', async (e) => {
    if (busy || e.timeStamp - last < settle) return;
    busy = true; button.setAttribute('aria-busy', 'true');
    try { await action(e); } finally { busy = false; last = performance.now(); button.removeAttribute('aria-busy'); }
  });
}

// Only the newest search result may be shown.
export function latest(load) {
  let controller;
  return async (...args) => {
    controller?.abort();
    const mine = (controller = new AbortController());
    try { const value = await load(...args, mine.signal); return mine.signal.aborted ? { stale: true } : { value }; }
    catch (error) { if (mine.signal.aborted) return { stale: true }; throw error; }
  };
}

// A loader that never flashes: waits before showing, then stays long enough to be seen.
export async function withLoader(promise, show, hide, { delay = 250, least = 400 } = {}) {
  let shownAt = 0;
  const timer = setTimeout(() => { shownAt = performance.now(); show(); }, delay);
  try { return await promise; } finally {
    clearTimeout(timer);
    if (shownAt) { await new Promise((r) => setTimeout(r, Math.max(0, least - (performance.now() - shownAt)))); hide(); }
  }
}

// Undo for every step, newest first, not only the last one.
export function undoStack(limit = 50) {
  const steps = [];
  return {
    push(label, undo) { steps.push({ label, undo }); if (steps.length > limit) steps.shift(); },
    get next() { return steps.at(-1)?.label ?? null; },
    async undo() { const s = steps.pop(); if (!s) return null; try { await s.undo(); return s.label; } catch (e) { steps.push(s); throw e; } },
  };
}

// Keeps typed text through reload and Back. Never saves passwords, card details, codes or fields marked data-private.
export function draft(form, key, store = sessionStorage) {
  const secret = (f) => !f.name || f.type === 'password' || f.type === 'file' || f.type === 'hidden' || f.dataset.private !== undefined || /(^|\s)(cc-|one-time-code|current-password|new-password)/.test(f.autocomplete || f.getAttribute('autocomplete') || '');
  const fields = () => [...form.elements].filter((f) => 'value' in f && !['BUTTON', 'OUTPUT', 'FIELDSET'].includes(f.tagName) && !secret(f));
  const read = () => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };
  const saved = read();
  if (saved) {
    for (const f of fields()) if (Object.hasOwn(saved, f.name)) {
      if (f.type === 'checkbox' || f.type === 'radio') f.checked = saved[f.name].includes(f.value); else f.value = saved[f.name][0] ?? '';
    }
  }
  const save = () => {
    const data = {};
    for (const f of fields()) { data[f.name] ??= []; if ((f.type !== 'checkbox' && f.type !== 'radio') || f.checked) data[f.name].push(f.value); }
    try { store.setItem(key, JSON.stringify(data)); } catch { /* storage full or blocked: the form still works */ }
  };
  form.addEventListener('input', save); form.addEventListener('change', save);
  return { restored: Boolean(saved), clear: () => store.removeItem(key) }; // clear only after the server says yes
}

// Calls back when the business's day changes, also after the computer slept.
export function onNewDay(zone, callback, now = () => new Date()) {
  const day = () => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(now());
  let current = day();
  const check = () => { const d = day(); if (d !== current) { current = d; callback(d); } };
  const timer = setInterval(check, 30000);
  document.addEventListener('visibilitychange', check);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
}
