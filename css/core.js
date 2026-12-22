// Pure data logic (no DOM, no network) so it can be tested in Node.
(function (root) {
  const DEFAULTS = ['الفجر جماعة','ورد القرآن','أذكار الصباح والمساء','شرب 2.5 لتر ماء','الذهاب للجيم / تمرين','قراءة 20 دقيقة','3000 سعرة حرارية','النوم الساعة 11 مساءً','تعلم مهارة جديدة','تنظيم مهام اليوم'];
  const emptyState = () => ({ habits: {}, done: {}, outbox: {} });
  const keyOf = (type, r) => type === 'habits' ? r.id : r.habitId + '|' + r.day;

  // local edit: save immediately and queue it (one pending entry per record)
  function put(state, type, rec, now = Date.now()) {
    const key = keyOf(type, rec);
    const row = { ...rec, rev: state[type][key]?.rev || 0, updatedAt: Math.max(now, (state[type][key]?.updatedAt ?? 0) + 1) };
    state[type][key] = row;
    state.outbox[type + ':' + key] = { type, row };
    return row;
  }
  const content = r => JSON.stringify([r.name, r.order || 0, r.description || '', r.category || '', r.color || '#10b981', r.icon || 'check', r.days || [0,1,2,3,4,5,6], r.done, !!r.deleted]);
  // cloud row arriving. A pending edit survives unless the server moved past the revision it was based on.
  function receive(state, type, rec) {
    const key = keyOf(type, rec), id = type + ':' + key, pending = state.outbox[id];
    if (pending) {
      if ((rec.rev || 0) <= (pending.row.rev || 0)) return false;
      if (pending.row.deleted && !rec.deleted) { pending.row.rev = rec.rev; return false; } // delete wins
      if (content(pending.row) !== content(rec)) // keep the losing edit instead of discarding it
        state.conflicts = [...(state.conflicts || []), { type, lost: pending.row, at: Date.now() }].slice(-50);
      delete state.outbox[id];
    }
    state[type][key] = rec;
    return true;
  }
  // server accepted a row: remember its new revision, also for an edit made meanwhile
  function accept(state, type, sent, rev) {
    const key = keyOf(type, sent);
    for (const r of [state[type][key], state.outbox[type + ':' + key]?.row]) if (r) r.rev = rev;
    ack(state, type, sent);
  }
  const conflictId = c => c.at + ':' + keyOf(c.type, c.lost);
  // mine = true re-applies the kept edit on top of the current cloud revision
  function resolve(state, id, mine) {
    const i = (state.conflicts || []).findIndex(c => conflictId(c) === id);
    if (i < 0) return false;
    const [c] = state.conflicts.splice(i, 1);
    if (mine) put(state, c.type, c.lost);
    return true;
  }
  // a habit counts on a past day only if it already existed, or was done that day
  const existed = (h, day, done) => done || !h.createdAt || iso(new Date(h.createdAt)) <= day;
  // upload succeeded: keep the entry if the user edited again meanwhile
  function ack(state, type, sent) {
    const id = type + ':' + keyOf(type, sent);
    if (state.outbox[id]?.row.updatedAt === sent.updatedAt) delete state.outbox[id];
  }

  const norm = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7).toString(36);
  const pad = n => String(n).padStart(2, '0');

  // merge the old localStorage format ('habit-tracker-v1') after cloud rows are loaded
  function importLegacy(state, old) {
    if (!old || !Array.isArray(old.habits)) return state;
    const checks = old.checks || {};
    const untouched = old.habits.every((h, i) => h.name === DEFAULTS[i]) &&
      !Object.values(checks).some(m => Object.values(m).some(a => a.length));
    if (untouched && Object.keys(state.habits).length) return state;
    const ids = {};
    old.habits.forEach((h, i) => {
      let id = String(h.id);
      const same = Object.values(state.habits).find(x => norm(x.name) === norm(h.name));
      if (same) id = same.id;
      else {
        if (state.habits[id]) id += '-' + hash(norm(h.name)); // same id, different habit
        put(state, 'habits', { ...h, id, name: h.name, order: h.order ?? i, deleted: false, createdAt: h.createdAt || new Date().toISOString() }, 1);
      }
      ids[h.id] = id;
    });
    for (const [mk, month] of Object.entries(checks)) {
      const [y, m] = mk.split('-').map(Number);
      for (const [oldId, days] of Object.entries(month)) {
        const habitId = ids[oldId];
        if (!habitId || !(m >= 1 && m <= 12)) continue;
        for (const d of days) {
          if (!(d >= 1 && d <= new Date(y, m, 0).getDate())) continue;
          const rec = { habitId, day: `${y}-${pad(m)}-${pad(d)}`, done: true };
          if (!state.done[keyOf('done', rec)]) put(state, 'done', rec, 1);
        }
      }
    }
    return state;
  }
  // the shape the UI and backups use: { habits, checks: { 'YYYY-M': { id: [days] } } }
  function view(state) {
    const habits = Object.values(state.habits).filter(h => !h.deleted).sort((a, b) => a.order - b.order);
    const checks = {};
    for (const r of Object.values(state.done)) {
      if (!r.done) continue;
      const [y, m, d] = r.day.split('-').map(Number);
      ((checks[y + '-' + m] ??= {})[r.habitId] ??= []).push(d);
    }
    return { habits, checks };
  }
  // consecutive scheduled days done; an unfinished today does not break it
  function streak(isDone, days = [0,1,2,3,4,5,6], today = new Date()) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    let n = 0;
    if (!isDone(d)) d.setDate(d.getDate() - 1);
    for (let i = 0; i < 3660 && days.length; i++, d.setDate(d.getDate() - 1)) {
      if (!days.includes(d.getDay())) continue;
      if (!isDone(d)) break;
      n++;
    }
    return n;
  }
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const noon = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  // dates: Set of 'YYYY-MM-DD'. A habit starts at its creation or first completion, whichever is earlier.
  function habitStats(dates, days = [0,1,2,3,4,5,6], createdAt, today = new Date()) {
    const end = noon(today), first = [...dates].sort()[0];
    let start = createdAt ? noon(new Date(createdAt)) : end;
    if (first && first < iso(start)) start = new Date(first + 'T12:00');
    const out = { current: streak(d => dates.has(iso(d)), days, today), longest: 0, total: [...dates].filter(x => x <= iso(end)).length, week: [0, 0], month: [0, 0] };
    let run = 0;
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      if (!days.includes(d.getDay())) continue;
      const done = dates.has(iso(d));
      if (!done && iso(d) === iso(end)) continue; // today is not missed yet
      run = done ? run + 1 : 0;
      out.longest = Math.max(out.longest, run);
      const age = Math.round((end - d) / 864e5);
      for (const [k, len] of [['week', 7], ['month', 30]])
        if (age < len) { out[k][1]++; if (done) out[k][0]++; }
    }
    return out;
  }
  const api = { habitStats, streak, DEFAULTS, emptyState, put, receive, ack, importLegacy, view, accept, resolve, conflictId, existed };
  typeof module === 'object' ? module.exports = api : root.Core = api;
})(this);
