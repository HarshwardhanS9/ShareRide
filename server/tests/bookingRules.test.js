const {
  parseDateOnly, calcDays, rangesOverlap, validateRange, canTransition, todayUTC,
} = require('../src/utils/bookingRules');

const NOW = new Date('2026-12-13T10:00:00Z');
const d = (s) => parseDateOnly(s);

describe('parseDateOnly', () => {
  test('parses YYYY-MM-DD to UTC midnight', () => {
    expect(d('2026-12-20').toISOString()).toBe('2026-12-20T00:00:00.000Z');
  });
  test('rejects impossible and malformed dates', () => {
    expect(d('2026-02-31')).toBeNull();
    expect(d('20-12-2026')).toBeNull();
    expect(d('')).toBeNull();
    expect(d(undefined)).toBeNull();
  });
});

describe('calcDays (end date exclusive)', () => {
  test('10th to 12th is 2 days', () => expect(calcDays(d('2026-12-10'), d('2026-12-12'))).toBe(2));
  test('same day is 0 days', () => expect(calcDays(d('2026-12-10'), d('2026-12-10'))).toBe(0));
  test('end before start clamps to 0', () => expect(calcDays(d('2026-12-12'), d('2026-12-10'))).toBe(0));
  test('crosses month and year boundaries', () => expect(calcDays(d('2026-12-30'), d('2027-01-02'))).toBe(3));
});

describe('rangesOverlap', () => {
  const a = [d('2026-12-10'), d('2026-12-15')];
  test('overlapping ranges', () => expect(rangesOverlap(...a, d('2026-12-14'), d('2026-12-18'))).toBe(true));
  test('one range inside the other', () => expect(rangesOverlap(...a, d('2026-12-11'), d('2026-12-12'))).toBe(true));
  test('back-to-back ranges do not overlap (return day = next pickup day)', () => {
    expect(rangesOverlap(...a, d('2026-12-15'), d('2026-12-17'))).toBe(false);
    expect(rangesOverlap(...a, d('2026-12-08'), d('2026-12-10'))).toBe(false);
  });
});

describe('validateRange', () => {
  const opts = { now: NOW, maxDays: 30 };
  test('valid range', () => expect(validateRange(d('2026-12-13'), d('2026-12-15'), opts)).toBeNull());
  test('missing dates', () => expect(validateRange(null, d('2026-12-15'), opts)).toMatch(/required/));
  test('start in the past', () => expect(validateRange(d('2026-12-12'), d('2026-12-15'), opts)).toMatch(/past/));
  test('zero-length', () => expect(validateRange(d('2026-12-14'), d('2026-12-14'), opts)).toMatch(/after/));
  test('too long', () => expect(validateRange(d('2026-12-14'), d('2027-02-14'), opts)).toMatch(/at most 30/));
});

describe('canTransition (booking state machine)', () => {
  const future = d('2026-12-20');
  const past = d('2026-12-01');
  const t = (from, to, actor, startDate = future) => canTransition({ from, to, actor, startDate, now: NOW });

  test.each([
    ['pending', 'approved', 'owner'],
    ['pending', 'rejected', 'owner'],
    ['pending', 'cancelled', 'renter'],
    ['pending', 'cancelled', 'admin'],
    ['approved', 'cancelled', 'renter'],
    ['approved', 'cancelled', 'owner'],
  ])('%s -> %s by %s is allowed', (from, to, actor) => {
    expect(t(from, to, actor).ok).toBe(true);
  });

  test.each([
    ['pending', 'approved', 'renter'], // renter cannot approve their own request
    ['pending', 'completed', 'owner'], // must be approved first
    ['pending', 'rejected', 'admin'],
    ['approved', 'rejected', 'owner'],
    ['approved', 'pending', 'owner'],
  ])('%s -> %s by %s is refused', (from, to, actor) => {
    expect(t(from, to, actor).ok).toBe(false);
  });

  test('terminal states cannot change', () => {
    ['rejected', 'cancelled', 'completed'].forEach((from) => {
      expect(t(from, 'approved', 'owner').ok).toBe(false);
      expect(t(from, 'cancelled', 'admin').ok).toBe(false);
    });
  });

  test('unknown status is refused', () => expect(t('pending', 'paid', 'owner').reason).toMatch(/Unknown/));

  test('cannot complete before the rental starts', () => {
    expect(t('approved', 'completed', 'owner', future).ok).toBe(false);
    expect(t('approved', 'completed', 'owner', past).ok).toBe(true);
    expect(t('approved', 'completed', 'owner', todayUTC(NOW)).ok).toBe(true);
  });

  test('renter cannot cancel an approved booking once it has started; owner still can', () => {
    expect(t('approved', 'cancelled', 'renter', past).ok).toBe(false);
    expect(t('approved', 'cancelled', 'owner', past).ok).toBe(true);
  });
});
