import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, fmtDay, localDate } from '../src/hub.js';

test('hub dates use the church time zone', () => {
  // 21 Dec 23:30 UTC is already 22 Dec in Melbourne.
  assert.equal(localDate(new Date('2026-12-21T23:30:00Z'), 'Australia/Melbourne'), '2026-12-22');
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(fmtDay('2026-12-24'), 'Thu 24 Dec');
});
