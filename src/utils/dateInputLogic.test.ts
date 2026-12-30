import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthCalendarGrid,
  clampIsoDateParts,
  commitSegmentValue,
  parseIsoDateParts,
  stepSegmentValue,
} from './dateInputLogic';

test('parseIsoDateParts and clampIsoDateParts validate and clamp leap-year and month bounds', () => {
  assert.deepEqual(parseIsoDateParts('2026-12-09'), { year: 2026, month: 12, day: 9 });
  assert.equal(parseIsoDateParts('2026-02-30'), null);
  assert.deepEqual(clampIsoDateParts(2026, 2, 31), { year: 2026, month: 2, day: 28 });
  assert.deepEqual(clampIsoDateParts(2024, 2, 31), { year: 2024, month: 2, day: 29 });
});

test('commitSegmentValue allows editing day, month, or year independently in any order', () => {
  const initial = '2026-12-06';
  const fallback = '2026-12-06';

  // Edit day first ("09")
  assert.equal(commitSegmentValue(initial, fallback, 'day', '09'), '2026-12-09');
  // Edit month first ("11")
  assert.equal(commitSegmentValue(initial, fallback, 'month', '11'), '2026-11-06');
  // Edit year first ("2027")
  assert.equal(commitSegmentValue(initial, fallback, 'year', '2027'), '2027-12-06');
  // Single digit pads cleanly ("5" -> 05)
  assert.equal(commitSegmentValue(initial, fallback, 'day', '5'), '2026-12-05');
  // Out-of-range day clamps to month max ("31" in Feb 2026 -> 28)
  assert.equal(commitSegmentValue('2026-02-10', fallback, 'day', '31'), '2026-02-28');
});

test('stepSegmentValue wraps day/month cleanly and clamps year', () => {
  assert.equal(stepSegmentValue('2026-12-31', '2026-12-06', 'day', 1), '2026-12-01');
  assert.equal(stepSegmentValue('2026-12-01', '2026-12-06', 'day', -1), '2026-12-31');
  assert.equal(stepSegmentValue('2026-12-06', '2026-12-06', 'month', 1), '2026-01-06');
  assert.equal(stepSegmentValue('2026-01-06', '2026-12-06', 'month', -1), '2026-12-06');
  assert.equal(stepSegmentValue('2026-12-06', '2026-12-06', 'year', 1), '2027-12-06');
});

test('buildMonthCalendarGrid builds Monday-first grid for December 2026', () => {
  const cells = buildMonthCalendarGrid(2026, 12);
  assert.equal(cells.length % 7, 0);
  // Dec 1, 2026 is Tuesday -> index 0 is Monday Nov 30
  assert.equal(cells[0].iso, '2026-11-30');
  assert.equal(cells[0].inCurrentMonth, false);
  assert.equal(cells[1].iso, '2026-12-01');
  assert.equal(cells[1].inCurrentMonth, true);
  assert.ok(cells.some((c) => c.iso === '2026-12-06' && c.inCurrentMonth));
  assert.ok(cells.some((c) => c.iso === '2026-12-31' && c.inCurrentMonth));
});
