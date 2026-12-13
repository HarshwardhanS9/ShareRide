import { calcDays, overlapsAny, formatINR } from './booking';

describe('calcDays (must match the server so the preview equals the charged amount)', () => {
  test('end date is exclusive', () => expect(calcDays('2026-12-10', '2026-12-12')).toBe(2));
  test('same day or reversed gives 0', () => {
    expect(calcDays('2026-12-10', '2026-12-10')).toBe(0);
    expect(calcDays('2026-12-12', '2026-12-10')).toBe(0);
  });
  test('missing values give 0', () => expect(calcDays('', '2026-12-10')).toBe(0));
  test('DST-free: crosses month/year', () => expect(calcDays('2026-12-30', '2027-01-02')).toBe(3));
});

describe('overlapsAny', () => {
  const booked = [{ startDate: '2026-12-10T00:00:00.000Z', endDate: '2026-12-15T00:00:00.000Z' }];
  test('detects overlap', () => expect(overlapsAny('2026-12-14', '2026-12-16', booked)).toBe(booked[0]));
  test('back-to-back is allowed', () => {
    expect(overlapsAny('2026-12-15', '2026-12-17', booked)).toBeNull();
    expect(overlapsAny('2026-12-08', '2026-12-10', booked)).toBeNull();
  });
});

test('formatINR uses Indian digit grouping', () => {
  expect(formatINR(123456)).toBe('₹1,23,456');
});
