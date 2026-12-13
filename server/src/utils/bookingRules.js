/**
 * Booking domain rules. Pure functions only (no database), so they are unit-tested directly.
 *
 * State machine:
 *
 *   pending ──approve(owner)──▶ approved ──complete(owner, after start)──▶ completed
 *      │                           │
 *      ├─reject(owner)──▶ rejected └─cancel(renter before start | owner | admin)──▶ cancelled
 *      └─cancel(renter | admin)──▶ cancelled
 *
 * rejected, cancelled and completed are terminal.
 *
 * Dates are date-only. A booking from 10 Dec to 12 Dec is 2 rental days; the vehicle is
 * returned on 12 Dec, so another booking may start on 12 Dec (end date is exclusive).
 */

const STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'completed'];
const TERMINAL = ['rejected', 'cancelled', 'completed'];
// Bookings in these states hold the vehicle's dates.
const BLOCKING_STATUSES = ['approved'];

const TRANSITIONS = {
  pending: {
    approved: ['owner'],
    rejected: ['owner'],
    cancelled: ['renter', 'admin'],
  },
  approved: {
    completed: ['owner', 'admin'],
    cancelled: ['renter', 'owner', 'admin'],
  },
  rejected: {},
  cancelled: {},
  completed: {},
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Parse "YYYY-MM-DD" (or any ISO string) to a Date at UTC midnight. Returns null if invalid. */
function parseDateOnly(value) {
  if (!value) return null;
  const str = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const d = new Date(`${str}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== str) return null; // rejects 2026-02-31
  return d;
}

function todayUTC(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Number of rental days between two date-only values (end exclusive). */
function calcDays(start, end) {
  if (!start || !end) return 0;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / DAY_MS));
}

/** Half-open interval overlap: [aStart, aEnd) and [bStart, bEnd). */
function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && aEnd > bStart;
}

/** Validate a requested range. Returns an error message, or null if valid. */
function validateRange(start, end, { now = new Date(), maxDays = 30 } = {}) {
  if (!start || !end) return 'Start and end dates are required (YYYY-MM-DD)';
  if (start < todayUTC(now)) return 'Start date cannot be in the past';
  const days = calcDays(start, end);
  if (days < 1) return 'End date must be after the start date';
  if (days > maxDays) return `A single booking can be at most ${maxDays} days`;
  return null;
}

/**
 * Can `actor` ('renter' | 'owner' | 'admin') move a booking from `from` to `to`?
 * Returns { ok: true } or { ok: false, reason }.
 */
function canTransition({ from, to, actor, startDate, now = new Date() }) {
  if (!STATUSES.includes(to)) return { ok: false, reason: `Unknown status "${to}"` };
  if (TERMINAL.includes(from)) return { ok: false, reason: `Booking is already ${from}` };

  const allowedActors = (TRANSITIONS[from] || {})[to];
  if (!allowedActors) return { ok: false, reason: `Cannot change a ${from} booking to ${to}` };
  if (!allowedActors.includes(actor)) {
    return { ok: false, reason: `Only the ${allowedActors.join(' or ')} can mark this booking ${to}` };
  }

  const today = todayUTC(now);
  if (from === 'approved' && to === 'cancelled' && actor === 'renter' && startDate <= today) {
    return { ok: false, reason: 'An approved booking can only be cancelled before the start date' };
  }
  if (to === 'completed' && startDate > today) {
    return { ok: false, reason: 'A booking cannot be completed before it starts' };
  }
  return { ok: true };
}

module.exports = {
  STATUSES,
  TERMINAL,
  BLOCKING_STATUSES,
  TRANSITIONS,
  parseDateOnly,
  todayUTC,
  calcDays,
  rangesOverlap,
  validateRange,
  canTransition,
};
