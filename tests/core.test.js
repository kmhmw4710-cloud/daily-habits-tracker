const test = require('node:test'), assert = require('node:assert');
const C = require('../js/core.js');
const old = { habits: [{ id: '1', name: 'Read' }], checks: { '2026-2': { 1: [1, 28, 30] } } };

test('legacy import keeps history, skips invalid dates, is repeatable', () => {
  const s = C.importLegacy(C.emptyState(), old);
  C.importLegacy(s, old);
  assert.equal(Object.keys(s.habits).length, 1);
  assert.deepEqual(Object.keys(s.done), ['1|2026-02-01', '1|2026-02-28']);
});
test('same id with a different name does not overwrite cloud habit', () => {
  const s = C.emptyState();
  C.receive(s, 'habits', { id: '1', name: 'Gym', updatedAt: 500 });
  C.importLegacy(s, old); C.importLegacy(s, old);
  assert.equal(s.habits['1'].name, 'Gym');
  assert.equal(Object.keys(s.habits).length, 2);
});
test('stale cloud row cannot overwrite a pending edit', () => {
  const s = C.emptyState();
  C.put(s, 'habits', { id: 'a', name: 'new' }, 100);
  assert.equal(C.receive(s, 'habits', { id: 'a', name: 'old', updatedAt: 50 }), false);
  assert.equal(Object.keys(s.outbox).length, 1);
});
test('edit during upload stays queued', () => {
  const s = C.emptyState();
  const sent = C.put(s, 'habits', { id: 'a', name: 'v1' }, 100);
  C.put(s, 'habits', { id: 'a', name: 'v2' }, 101);
  C.ack(s, 'habits', sent);
  assert.equal(s.outbox['habits:a'].row.name, 'v2');
});
test('streak ignores an unfinished today and unscheduled days', () => {
  const done = new Set(['18', '19', '20']), is = d => done.has(String(d.getDate()));
  assert.equal(C.streak(is, undefined, new Date(2026, 11, 21)), 3);
  assert.equal(C.streak(is, [6, 0], new Date(2026, 11, 21)), 2);
});
test('stats: longest streak, weekly consistency, today not counted as missed', () => {
  const dates = new Set(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-19', '2026-12-20']);
  const r = C.habitStats(dates, undefined, null, new Date(2026, 11, 21));
  assert.deepEqual([r.current, r.longest, r.total, r.week], [2, 3, 5, [2, 6]]);
});
test('conflict: keep mine re-queues on the new revision, keep cloud drops it', () => {
  for (const mine of [true, false]) {
    const s = C.emptyState();
    C.put(s, 'habits', { id: 'a', name: 'mine' });
    C.receive(s, 'habits', { id: 'a', name: 'cloud', rev: 3, updatedAt: 1 });
    C.resolve(s, C.conflictId(s.conflicts[0]), mine);
    assert.equal(s.habits.a.name, mine ? 'mine' : 'cloud');
    assert.equal(s.outbox['habits:a']?.row.rev, mine ? 3 : undefined);
    assert.equal(s.conflicts.length, 0);
  }
});
test('missing fields equal to defaults are not a conflict', () => {
  const s = C.emptyState();
  C.put(s, 'habits', { id: 'a', name: 'x' });
  C.receive(s, 'habits', { id: 'a', name: 'x', order: 0, description: '', category: '', color: '#10b981', icon: 'check', days: [0,1,2,3,4,5,6], rev: 1 });
  assert.equal(s.conflicts, undefined);
});
test('future ticks and days before creation do not count', () => {
  const r = C.habitStats(new Set(['2026-12-20', '2026-12-30']), undefined, null, new Date(2026, 11, 21));
  assert.equal(r.total, 1);
  assert.equal(C.existed({ createdAt: '2026-12-10T12:00:00' }, '2026-12-01', false), false);
  assert.equal(C.existed({ createdAt: '2026-12-10T12:00:00' }, '2026-12-01', true), true);
});
