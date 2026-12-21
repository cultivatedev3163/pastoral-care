import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatNote, parseNote, withWeek, weekSummary, overview } from '../src/care.js';
import { weekStart, localHour, localWeekday } from '../src/time.js';
import { getConfig } from '../src/config.js';

const cfg = getConfig({
  TIMEZONE: 'Australia/Melbourne',
  CONTACT_DAYS: '14',
  ADMIN_PERSON_ID: '1',
  LEADERS: '{"Ps Daniel":1,"Catie":2}',
});

test('week starts Monday midnight Melbourne, across daylight saving', () => {
  // Wed 23 Dec 2026, 10am Melbourne (AEDT, UTC+11) = 22 Dec 23:00 UTC
  const ws = weekStart(new Date('2026-12-22T23:00:00Z'), 'Australia/Melbourne');
  assert.equal(ws.toISOString(), '2026-12-20T13:00:00.000Z'); // Mon 21 Dec 00:00 AEDT
  // Winter (AEST, UTC+10): Thu 18 Jun 2026
  const w2 = weekStart(new Date('2026-06-18T02:00:00Z'), 'Australia/Melbourne');
  assert.equal(w2.toISOString(), '2026-06-14T14:00:00.000Z'); // Mon 15 Jun 00:00 AEST
  // Sunday night still belongs to the week that began the previous Monday
  const w3 = weekStart(new Date('2026-12-27T12:00:00Z'), 'Australia/Melbourne'); // Sun 27 Dec 11pm
  assert.equal(w3.toISOString(), '2026-12-20T13:00:00.000Z');
});

test('Monday 5pm detection in summer and winter', () => {
  assert.equal(localWeekday(new Date('2026-12-21T06:00:00Z'), 'Australia/Melbourne'), 'Mon');
  assert.equal(localHour(new Date('2026-12-21T06:00:00Z'), 'Australia/Melbourne'), 17);
  assert.equal(localHour(new Date('2026-12-21T07:00:00Z'), 'Australia/Melbourne'), 18);
  assert.equal(localHour(new Date('2026-06-15T07:00:00Z'), 'Australia/Melbourne'), 17);
});

test('notes round-trip', () => {
  const t = formatNote({ method: 'call', noAnswer: false, note: 'Mum is in hospital.\nPray.' });
  assert.equal(t, 'Contact: Phone call\n\nMum is in hospital.\nPray.');
  assert.deepEqual(parseNote(t), { method: 'call', noAnswer: false, body: 'Mum is in hospital.\nPray.' });
  assert.deepEqual(parseNote('Contact: Text (no answer)'), { method: 'text', noAnswer: true, body: '' });
  assert.equal(parseNote('Visited after church').method, 'other');
});

const now = new Date('2026-12-23T00:00:00Z'); // Wed 23 Dec, 11am Melbourne
const c = (date, extra = {}) => ({ id: date, date, method: 'call', noAnswer: false, ...extra });
const person = (id, contacts, status = null) => ({ id, name: 'P' + id, firstName: 'P' + id, leader: 'Catie', status, steps: {}, contacts });

test('due and reached follow a two-week rhythm', () => {
  const people = withWeek([
    person('a', []), // never contacted -> due
    person('b', [c('2026-12-16T00:00:00Z')]), // contacted last week -> not due
    person('c', [c('2026-12-10T00:00:00Z')]), // two weeks ago -> due
    person('d', [c('2026-12-22T00:00:00Z'), c('2026-12-01T00:00:00Z')]), // contacted this week after a gap -> due + reached
    person('e', [c('2026-12-16T00:00:00Z')], 'Needs Care'), // needs care -> always due
    person('f', [c('2026-12-22T00:00:00Z', { noAnswer: true }), c('2026-12-02T00:00:00Z')]), // tried this week -> reached
    person('g', [c('2026-12-15T00:00:00Z', { noAnswer: true }), c('2026-12-02T00:00:00Z')]), // only a failed try last week -> due
    person('h', [c('2026-12-18T13:00:00Z', { loggedAt: '2026-12-22T06:00:00Z' }), c('2026-11-20T00:00:00Z')]), // logged this week, dated last Saturday -> due + reached
  ], cfg, now);
  const by = Object.fromEntries(people.map((p) => [p.id, p]));
  assert.equal(by.a.due, true);
  assert.equal(by.b.due, false);
  assert.equal(by.c.due, true);
  assert.equal(by.d.due && by.d.reached, true);
  assert.equal(by.e.due, true);
  assert.equal(by.f.reached, true);
  assert.equal(by.g.due, true);
  assert.equal(by.h.due && by.h.reached, true);
  assert.deepEqual(weekSummary(people), { due: 7, reached: 3, toGo: 4 });
});

test('overview lists leaders and attention', () => {
  const people = withWeek([
    person('a', [], 'Urgent'),
    person('b', [c('2026-10-01T00:00:00Z')]),
    { ...person('c', []), flagged: true },
  ], cfg, now);
  const o = overview(people, cfg, now);
  assert.equal(o.leaders.length, 2);
  assert.equal(o.leaders.find((l) => l.option === 'Catie').people, 3);
  assert.deepEqual(o.attention.map((a) => a.reason), ['Urgent', 'Flagged by Catie', 'Not reached in 11 weeks']);
});
