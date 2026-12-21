const test = require('node:test'), assert = require('node:assert');
const Sync = require('../js/sync.js');
// fake cloud shared by several "devices"
function cloud() {
  const db = { habits: new Map(), completions: new Map() }, net = { fail: false, lose: false };
  const sb = {
    from: t => {
      const q = { upsert: rows => ({ select: async () => {
          if (net.fail) return { error: 'net' };
          const data = [];
          rows.forEach(r => {
            const k = [r.user_id, r.id ?? r.habit_id, r.day].join(), old = db[t].get(k);
            if (old && r.base_rev !== old.rev) return;
            const row = { ...r, rev: old ? old.rev + 1 : 1 }; db[t].set(k, row); data.push(row); });
          if (net.lose) { net.lose = false; return { error: 'reply lost' }; }
          return { data };
        } }),
        select: () => q, order: () => q, eq: (_, u) => (q.u = u, q),
        range: async () => net.fail ? { error: 'net' } : { data: [...db[t].values()].filter(r => r.user_id === q.u) } };
      return q;
    },
    channel: () => ({ on() { return this; }, subscribe() {} }), removeChannel() {}
  };
  return { sb, db, net };
}
function device(c, init = {}) {
  const m = new Map(Object.entries(init)), d = {};
  const storage = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
  d.app = Sync.create({ sb: c.sb, storage, env: {}, onStatus: s => d.status = s, onChange: v => d.view = v });
  d.storage = storage; return d;
}
const settle = async d => { for (let i = 0; i < 3; i++) await d.app.sync(); };
console.error = () => {};

test('two devices: add, complete, delete; offline edit is retried; logout clears cache', async t => {
  const c = cloud(), a = device(c), b = device(c);
  t.after(() => { a.app.close(); b.app.close(); });
  await a.app.open('u1'); await settle(a);
  await b.app.open('u1'); await settle(b);
  assert.equal(b.view.habits.length, 10); // no duplicated defaults

  c.net.fail = true;
  a.app.put('habits', { id: 'x', name: 'Code', order: 10, deleted: false });
  a.app.put('done', { habitId: 'x', day: '2026-12-21', done: true });
  await a.app.sync();
  assert.equal(a.status, 'error'); assert.equal(a.view.habits.length, 11);
  c.net.fail = false; await settle(a); await settle(b);
  assert.deepEqual(b.view.checks['2026-12'].x, [21]);

  b.app.put('habits', { ...b.view.habits.find(h => h.id === 'x'), deleted: true });
  await settle(b); await settle(a);
  assert.equal(a.view.habits.length, 10);
  a.app.forget(a.app.close());
  assert.equal(a.storage.getItem('habits-v2:u1'), null);
});
test('old localStorage data goes to one account only', async t => {
  const c = cloud(), d = device(c, { 'habit-tracker-v1': JSON.stringify({ habits: [{ id: '1', name: 'Mine' }], checks: {} }) });
  t.after(() => d.app.close());
  await d.app.open('u1'); await settle(d);
  assert.deepEqual(d.view.habits.map(h => h.name), ['Mine']);
  await d.app.open('u2'); await settle(d);
  assert.ok(!d.view.habits.some(h => h.name === 'Mine'));
});
async function pair(t) {
  const c = cloud(), a = device(c), b = device(c);
  t.after(() => { a.app.close(); b.app.close(); });
  for (const d of [a, b]) { await d.app.open('u1'); await settle(d); }
  const habit = d => d.view.habits.find(h => h.id === '1');
  const conflicts = d => JSON.parse(d.storage.getItem('habits-v2:u1')).conflicts || [];
  return { c, a, b, habit, conflicts };
}
test('simultaneous edits: first upload wins, the other is kept in conflicts', async t => {
  const { a, b, habit, conflicts } = await pair(t);
  a.app.put('habits', { ...habit(a), name: 'from A' });
  b.app.put('habits', { ...habit(b), name: 'from B' });
  await settle(a); await settle(b);
  assert.equal(habit(b).name, 'from A');
  assert.equal(conflicts(b)[0].lost.name, 'from B');
});
test('offline delete beats a concurrent edit', async t => {
  const { a, b, habit } = await pair(t);
  b.app.put('habits', { ...habit(b), deleted: true });
  a.app.put('habits', { ...habit(a), name: 'edited' });
  await settle(a); await settle(b); await settle(a);
  assert.equal(habit(a), undefined); assert.equal(habit(b), undefined);
});
test('lost server reply: retry creates no false conflict', async t => {
  const { c, a, habit, conflicts } = await pair(t);
  a.app.put('habits', { ...habit(a), name: 'once' });
  c.net.lose = true; await a.app.sync(); await settle(a);
  assert.equal(habit(a).name, 'once'); assert.equal(conflicts(a).length, 0);
});
