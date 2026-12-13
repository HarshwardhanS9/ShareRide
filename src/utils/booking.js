// Mirrors server/src/utils/bookingRules.js so the price preview matches what the server charges.
// End date is exclusive: 10th -> 12th = 2 rental days, vehicle returned on the 12th.

const DAY_MS = 24 * 60 * 60 * 1000;

const toUTC = (yyyyMmDd) => (yyyyMmDd ? new Date(`${String(yyyyMmDd).slice(0, 10)}T00:00:00Z`) : null);

export function calcDays(startDate, endDate) {
  const s = toUTC(startDate);
  const e = toUTC(endDate);
  if (!s || !e || Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 0;
  return Math.max(0, Math.round((e - s) / DAY_MS));
}

/** Does [start, end) overlap any of the booked ranges ({startDate, endDate} ISO strings)? */
export function overlapsAny(startDate, endDate, ranges = []) {
  const s = toUTC(startDate);
  const e = toUTC(endDate);
  if (!s || !e) return null;
  return ranges.find((r) => s < new Date(r.endDate) && e > new Date(r.startDate)) || null;
}

/** Today's date as YYYY-MM-DD in the user's local time zone (for <input type="date" min>). */
export function todayISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Display a date-only value without time-zone drift. */
export const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';

export const formatINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export const STATUS_BADGE = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'mid',
  completed: 'info',
};

export const BOOKING_STATUSES = Object.keys(STATUS_BADGE);

/** Has the booking's start date arrived (in UTC date terms, matching the server)? */
export const hasStarted = (startDate) => new Date(startDate) <= toUTC(todayISO());
