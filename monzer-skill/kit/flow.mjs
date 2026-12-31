// Rules for records: allowed moves, balances with reservations, and one result per intent.

// states({ draft: { send: 'sent' }, sent: { pay: 'paid', void: 'void' }, paid: {}, void: {} })
export function states(table) {
  for (const [from, moves] of Object.entries(table)) for (const [action, to] of Object.entries(moves))
    if (!Object.hasOwn(table, to)) throw new Error(`${from}.${action} leads to ${to}, which has no row`);
  const row = (s) => { if (!Object.hasOwn(table, s)) throw new Error(`Unknown status: ${s}`); return table[s]; };
  return {
    actions: (status) => Object.keys(row(status)), // what the screen may offer now
    move(status, action) {
      const r = row(status);
      if (!Object.hasOwn(r, action)) throw Object.assign(new Error(`Cannot ${action} when ${status}`), { code: 'invalid_transition', status, action, allowed: Object.keys(r) });
      return r[action];
    },
  };
}

// Leave days, stock, seats, credit. Every reservation ends once, by confirm or release.
export class Balance {
  #total; #held = new Map(); #used = new Map();
  constructor(total) { this.#total = check(total, 'Total', 0); }
  get view() {
    const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0), pending = sum(this.#held), used = sum(this.#used);
    return { total: this.#total, used, pending, available: this.#total - used - pending };
  }
  reserve(id, amount) {
    check(amount, 'Amount', 1);
    if (this.#held.has(id) || this.#used.has(id)) throw new Error(`${id} already holds a reservation`);
    const { available } = this.view;
    if (amount > available) throw Object.assign(new Error(`Only ${available} left, ${amount} asked`), { code: 'insufficient', available, short: amount - available });
    this.#held.set(id, amount);
  }
  confirm(id) { this.#used.set(id, this.#take(this.#held, id)); } // moves its own hold, so it never competes with itself
  release(id) { this.#take(this.#held, id); } // rejected, cancelled, expired, failed
  refund(id) { this.#take(this.#used, id); } // a confirmed one is undone
  #take(map, id) { if (!map.has(id)) throw new Error(`Nothing to change for ${id}`); const n = map.get(id); map.delete(id); return n; }
}
function check(n, name, min) { if (!Number.isInteger(n) || n < min) throw new Error(`${name} must be a whole number, ${min} or more`); return n; }

// One result per caller and key. In production the claim is a unique row in the same transaction as the work.
export class Idempotency {
  #seen = new Map();
  async run(caller, key, body, work) {
    const id = JSON.stringify([caller, key]), print = canonical(body), old = this.#seen.get(id);
    if (old) {
      if (old.print !== print) throw Object.assign(new Error('This key was already used for a different request'), { code: 'key_reused' });
      return old.result; // also while the first is still running
    }
    const result = Promise.resolve().then(work);
    this.#seen.set(id, { print, result });
    try { return await result; } catch (e) { this.#seen.delete(id); throw e; } // nothing was done, so a retry may run
  }
}
const canonical = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
