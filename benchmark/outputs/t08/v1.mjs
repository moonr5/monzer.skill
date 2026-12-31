/**
 * Leave rules of the HR system.
 *
 * | From     | Action  | To        | Who                               | Condition / effect                    |
 * |----------|---------|-----------|-----------------------------------|---------------------------------------|
 * | -        | request | pending   | the employee                      | 1+ working day, no overlap, in balance; reserves the days |
 * | pending  | approve | approved  | their direct manager              | reserved days become used             |
 * | pending  | reject  | rejected  | their direct manager              | reason required; days are returned    |
 * | pending  | cancel  | cancelled | the employee                      | days are returned                     |
 * | approved | cancel  | cancelled | the employee, or their manager    | days are returned; see `today`        |
 *
 * Rejected and cancelled are final. Every other move throws.
 * Nobody decides on their own request, even if they are listed as their own manager.
 *
 * `annualDays` is one allowance for everything held by this instance: the API has no
 * notion of a leave year, so use one instance per leave year.
 */

const DAY_MS = 86_400_000;

/** Reads a real `YYYY-MM-DD` calendar date as UTC midnight, or throws. */
function parseDate(value, label) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const time = Date.parse(`${value}T00:00:00Z`);
    // Date.parse turns 2026-02-30 into 2 March, so check that it reads back the same.
    if (!Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value) return time;
  }
  throw new Error(`${label} must be a valid YYYY-MM-DD date, got ${JSON.stringify(value)}`);
}

function requireArray(value, label) {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value;
}

const isMissing = (id) => id === undefined || id === null || id === "";

export class LeaveService {
  #employees = new Map();
  #holidays = new Set();
  #weekend = new Set();
  #requests = new Map();
  #today;

  /**
   * @param {object} options
   * @param {{ id: string|number, managerId?: string|number|null, annualDays: number }[]} options.employees
   * @param {string[]} options.holidays `YYYY-MM-DD` dates
   * @param {number[]} options.weekend weekday numbers, 0 = Sunday to 6 = Saturday
   * @param {() => string} [options.today] optional: returns the business's current `YYYY-MM-DD` date.
   *   When given, approved leave that has already started can be cancelled only by the manager.
   */
  constructor({ employees, holidays, weekend, today } = {}) {
    for (const { id, managerId = null, annualDays } of requireArray(employees, "employees")) {
      if (isMissing(id)) throw new Error("Every employee needs an id");
      if (this.#employees.has(id)) throw new Error(`Duplicate employee id: ${id}`);
      if (!Number.isFinite(annualDays) || annualDays < 0) {
        throw new Error(`annualDays of employee ${id} must be a number of 0 or more`);
      }
      this.#employees.set(id, { id, managerId, annualDays });
    }
    for (const holiday of requireArray(holidays, "holidays")) {
      this.#holidays.add(parseDate(holiday, "Holiday"));
    }
    for (const day of requireArray(weekend, "weekend")) {
      if (!Number.isInteger(day) || day < 0 || day > 6) {
        throw new Error(`Weekend days must be numbers from 0 to 6, got ${JSON.stringify(day)}`);
      }
      this.#weekend.add(day);
    }
    if (today !== undefined && typeof today !== "function") {
      throw new Error("today must be a function that returns a YYYY-MM-DD date");
    }
    this.#today = today;
  }

  request({ employeeId, start, end } = {}) {
    this.#employee(employeeId);
    const startTime = parseDate(start, "start");
    const endTime = parseDate(end, "end");
    if (endTime < startTime) throw new Error(`end (${end}) is before start (${start})`);

    const clash = this.#activeRequests(employeeId).find((r) => start <= r.end && r.start <= end);
    if (clash) {
      throw new Error(`Overlaps ${clash.status} leave from ${clash.start} to ${clash.end}`);
    }

    const days = this.#workingDays(startTime, endTime);
    if (days === 0) throw new Error(`There are no working days from ${start} to ${end}`);

    const { available } = this.balance(employeeId);
    if (days > available) {
      throw new Error(`Not enough leave: ${days} days requested, ${available} available`);
    }

    const request = { id: crypto.randomUUID(), employeeId, start, end, days, status: "pending" };
    this.#requests.set(request.id, request);
    return { ...request };
  }

  approve(id, byEmployeeId) {
    // No balance check here: the days were reserved when the request was made.
    const request = this.#requestToDecide(id, byEmployeeId, "approve");
    request.status = "approved";
    return { ...request };
  }

  /** The returned request also carries the `reason`. */
  reject(id, byEmployeeId, reason) {
    const request = this.#requestToDecide(id, byEmployeeId, "reject");
    if (typeof reason !== "string" || reason.trim() === "") {
      throw new Error("A reason is required to reject a request");
    }
    request.status = "rejected";
    request.reason = reason.trim();
    return { ...request };
  }

  cancel(id, byEmployeeId) {
    const request = this.#request(id);
    const isOwner = byEmployeeId === request.employeeId;
    const isManager = !isOwner && this.#isManagerOf(byEmployeeId, request.employeeId);

    if (!isOwner && !isManager) {
      throw new Error("Only the employee or their manager can cancel this request");
    }
    if (request.status !== "pending" && request.status !== "approved") {
      throw new Error(`Cannot cancel a request that is ${request.status}`);
    }
    if (isManager && request.status === "pending") {
      throw new Error("A manager must reject a pending request, with a reason, not cancel it");
    }
    if (isOwner && request.status === "approved" && this.#hasStarted(request)) {
      throw new Error("This leave has already started; only the manager can cancel it");
    }
    request.status = "cancelled";
    return { ...request };
  }

  /** Always calculated from the requests, so it cannot drift from them. */
  balance(employeeId) {
    const total = this.#employee(employeeId).annualDays;
    const used = { approved: 0, pending: 0 };
    for (const { status, days } of this.#activeRequests(employeeId)) used[status] += days;
    return { total, ...used, available: total - used.approved - used.pending };
  }

  #employee(id) {
    const employee = this.#employees.get(id);
    if (!employee) throw new Error(`Unknown employee: ${id}`);
    return employee;
  }

  #request(id) {
    const request = this.#requests.get(id);
    if (!request) throw new Error(`Unknown leave request: ${id}`);
    return request;
  }

  /** Requests that hold days: pending and approved. */
  #activeRequests(employeeId) {
    return [...this.#requests.values()].filter(
      (r) => r.employeeId === employeeId && (r.status === "pending" || r.status === "approved"),
    );
  }

  // The missing-id check stops an absent caller from matching an absent manager.
  #isManagerOf(byEmployeeId, employeeId) {
    return !isMissing(byEmployeeId) && byEmployeeId === this.#employee(employeeId).managerId;
  }

  #requestToDecide(id, byEmployeeId, action) {
    const request = this.#request(id);
    if (byEmployeeId === request.employeeId) {
      throw new Error(`Employees cannot ${action} their own request`);
    }
    if (!this.#isManagerOf(byEmployeeId, request.employeeId)) {
      throw new Error(`Only the employee's manager can ${action} this request`);
    }
    if (request.status !== "pending") {
      throw new Error(`Cannot ${action} a request that is ${request.status}`);
    }
    return request;
  }

  #hasStarted(request) {
    if (!this.#today) return false;
    return parseDate(this.#today(), "today") >= parseDate(request.start, "start");
  }

  #workingDays(startTime, endTime) {
    let days = 0;
    for (let time = startTime; time <= endTime; time += DAY_MS) {
      if (!this.#weekend.has(new Date(time).getUTCDay()) && !this.#holidays.has(time)) days++;
    }
    return days;
  }
}
