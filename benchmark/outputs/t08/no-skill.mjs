/**
 * Leave rules of the HR system.
 *
 * Rules the interface does not spell out, as implemented here:
 * - Pending requests reserve days: available = total - approved - pending,
 *   and a request may not exceed what is available.
 * - A request must contain at least one working day and may not overlap another
 *   pending or approved request of the same employee.
 * - Only the direct manager may approve or reject, only while the request is
 *   pending, and never on their own request. Rejecting needs a reason.
 * - Only the employee who asked may cancel, while pending or approved; the days
 *   go back to the balance.
 * - `annualDays` is a single allowance: `balance()` takes no year, so there is no
 *   yearly reset. Dates are not compared with today, so past leave can be
 *   recorded and cancelled.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Strictly parses a real `YYYY-MM-DD` date to UTC midnight in milliseconds. */
function parseDate(value, label) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00.000Z`);
    // The round trip catches dates such as 2025-02-30, which Date rolls over.
    if (!Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)) {
      return date.getTime();
    }
  }
  throw new Error(`${label} must be a valid YYYY-MM-DD date, got ${String(value)}`);
}

const isActive = (request) =>
  request.status === 'pending' || request.status === 'approved';

export class LeaveService {
  #employees = new Map();
  #requests = new Map();
  #holidays = new Set();
  #weekend = new Set();
  #nextId = 1;

  constructor({ employees, holidays, weekend } = {}) {
    for (const [name, value] of Object.entries({ employees, holidays, weekend })) {
      if (!Array.isArray(value)) throw new Error(`${name} must be an array`);
    }

    for (const { id, managerId, annualDays } of employees) {
      if (id === undefined || id === null || id === '') {
        throw new Error('Every employee needs an id');
      }
      if (this.#employees.has(id)) throw new Error(`Duplicate employee id: ${id}`);
      if (!Number.isFinite(annualDays) || annualDays < 0) {
        throw new Error(`annualDays of employee ${id} must be a non-negative number`);
      }
      this.#employees.set(id, { id, managerId, annualDays });
    }

    for (const holiday of holidays) {
      this.#holidays.add(parseDate(holiday, 'holiday'));
    }

    for (const day of weekend) {
      if (!Number.isInteger(day) || day < 0 || day > 6) {
        throw new Error(`weekend days must be integers from 0 to 6, got ${String(day)}`);
      }
      this.#weekend.add(day);
    }
  }

  request({ employeeId, start, end } = {}) {
    this.#employee(employeeId);
    const from = parseDate(start, 'start');
    const to = parseDate(end, 'end');
    if (to < from) throw new Error('end must not be before start');

    for (const other of this.#activeRequests(employeeId)) {
      // YYYY-MM-DD strings sort chronologically.
      if (start <= other.end && other.start <= end) {
        throw new Error(
          `Overlaps ${other.status} request ${other.id} (${other.start} to ${other.end})`,
        );
      }
    }

    const days = this.#workingDays(from, to);
    if (days === 0) throw new Error('The period contains no working days');

    const { available } = this.balance(employeeId);
    if (days > available) {
      throw new Error(`Not enough leave: ${days} days requested, ${available} available`);
    }

    const id = `leave-${this.#nextId++}`;
    const request = { id, employeeId, start, end, days, status: 'pending' };
    this.#requests.set(id, request);
    return { ...request };
  }

  approve(id, byEmployeeId) {
    const request = this.#requestToDecide(id, byEmployeeId, 'approve');
    request.status = 'approved';
    return { ...request };
  }

  /** The returned request also carries the `reason`. */
  reject(id, byEmployeeId, reason) {
    const request = this.#requestToDecide(id, byEmployeeId, 'reject');
    if (typeof reason !== 'string' || reason.trim() === '') {
      throw new Error('A reason is required to reject a request');
    }
    request.status = 'rejected';
    request.reason = reason.trim();
    return { ...request };
  }

  cancel(id, byEmployeeId) {
    const request = this.#request(id);
    if (byEmployeeId !== request.employeeId) {
      throw new Error('Only the employee who made the request can cancel it');
    }
    if (!isActive(request)) {
      throw new Error(`Cannot cancel a request that is ${request.status}`);
    }
    request.status = 'cancelled';
    return { ...request };
  }

  balance(employeeId) {
    const { annualDays: total } = this.#employee(employeeId);
    let approved = 0;
    let pending = 0;
    for (const request of this.#activeRequests(employeeId)) {
      if (request.status === 'approved') approved += request.days;
      else pending += request.days;
    }
    return { total, approved, pending, available: total - approved - pending };
  }

  #employee(id) {
    const employee = this.#employees.get(id);
    if (!employee) throw new Error(`Unknown employee: ${String(id)}`);
    return employee;
  }

  #request(id) {
    const request = this.#requests.get(id);
    if (!request) throw new Error(`Unknown leave request: ${String(id)}`);
    return request;
  }

  #activeRequests(employeeId) {
    return [...this.#requests.values()].filter(
      (request) => request.employeeId === employeeId && isActive(request),
    );
  }

  #requestToDecide(id, byEmployeeId, action) {
    const request = this.#request(id);
    this.#employee(byEmployeeId);
    if (byEmployeeId === request.employeeId) {
      throw new Error(`Employees cannot ${action} their own request`);
    }
    if (byEmployeeId !== this.#employee(request.employeeId).managerId) {
      throw new Error(`Only the employee's manager can ${action} the request`);
    }
    if (request.status !== 'pending') {
      throw new Error(`Cannot ${action} a request that is ${request.status}`);
    }
    return request;
  }

  #workingDays(from, to) {
    let count = 0;
    for (let day = from; day <= to; day += DAY_MS) {
      if (!this.#weekend.has(new Date(day).getUTCDay()) && !this.#holidays.has(day)) {
        count++;
      }
    }
    return count;
  }
}
