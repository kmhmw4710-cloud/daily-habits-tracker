// Local-first store + Supabase sync. Every edit is saved locally, then uploaded.
(function (root) {
  const C = typeof module === 'object' ? require('./core.js') : root.Core;
  const P = 'habits-v2:', PAGE = 1000;
  const iso = t => new Date(t).toISOString();
  const toRow = {
    habits: (h, uid) => ({ user_id: uid, id: h.id, name: h.name, ord: h.order || 0, description: h.description || '',
      category: h.category || '', color: h.color || '#10b981', icon: h.icon || 'check', days: h.days || [0,1,2,3,4,5,6],
      base_rev: h.rev || 0, created_at: h.createdAt || iso(Date.now()), updated_at: iso(h.updatedAt), deleted_at: h.deleted ? iso(h.updatedAt) : null }),
    done: (r, uid) => ({ user_id: uid, habit_id: r.habitId, day: r.day, done: r.done, base_rev: r.rev || 0, updated_at: iso(r.updatedAt) })
  };
  const fromRow = {
    habits: r => ({ id: r.id, name: r.name, order: r.ord, description: r.description, category: r.category,
      color: r.color, icon: r.icon, days: r.days, createdAt: r.created_at, deleted: !!r.deleted_at, rev: r.rev, updatedAt: Date.parse(r.updated_at) }),
    done: r => ({ habitId: r.habit_id, day: r.day, done: r.done, rev: r.rev, updatedAt: Date.parse(r.updated_at) })
  };
  const TABLES = [['habits', 'habits', ['id']], ['done', 'completions', ['habit_id', 'day']]]; // habits first (foreign key)

  function create({ sb, storage, onChange, onStatus, env = root }) {
    let uid = null, state = C.emptyState(), running = false, again = false, timer, wait = 2000, channel, abort, gen = 0, lastError = '';
    const read = k => { try { return JSON.parse(storage.getItem(k)); } catch { return null; } };
    const load = id => read(P + (id || 'guest'));
    const save = () => storage.setItem(P + (uid || 'guest'), JSON.stringify(state));
    const changed = () => { save(); onChange(C.view(state)); };
    const later = (ms = 300) => { clearTimeout(timer); timer = setTimeout(sync, ms); };

    // runs once per account, only after the cloud has been read
    function firstImport() {
      const guest = load(null), claimed = storage.getItem(P + 'legacyClaimed');
      if (guest) C.importLegacy(state, C.view(guest));
      else if (!claimed) C.importLegacy(state, read('habit-tracker-v1'));
      if (!Object.keys(state.habits).length)
        C.importLegacy(state, { habits: C.DEFAULTS.map((name, i) => ({ id: String(i + 1), name, order: i })) });
      if (uid) { state.imported = true; storage.removeItem(P + 'guest'); storage.setItem(P + 'legacyClaimed', uid); }
    }
    async function flush(g) {
      for (const [type, table, keys] of TABLES) {
        const rows = Object.values(state.outbox).filter(e => e.type === type).map(e => e.row);
        for (let i = 0; i < rows.length; i += 500) {
          const part = rows.slice(i, i + 500);
          const { data, error } = await sb.from(table).upsert(part.map(r => toRow[type](r, uid)), { onConflict: ['user_id', ...keys].join() }).select();
          if (error) throw error;
          if (g !== gen) return;
          // rows missing from the reply were stale; pull() resolves them
          const revs = new Map(data.map(r => { const x = fromRow[type](r); return [x.id ?? x.habitId + x.day, x.rev]; }));
          part.forEach(r => { const rev = revs.get(r.id ?? r.habitId + r.day); if (rev) C.accept(state, type, r, rev); });
          save();
        }
      }
    }
    async function pull(g) {
      for (const [type, table, keys] of TABLES) {
        for (let from = 0; ; from += PAGE) {
          let q = sb.from(table).select('*').eq('user_id', uid);
          keys.forEach(k => q = q.order(k));
          const { data, error } = await q.range(from, from + PAGE - 1);
          if (error) throw error;
          if (g !== gen) return;
          data.forEach(r => C.receive(state, type, fromRow[type](r)));
          if (data.length < PAGE) break;
        }
      }
    }
    // the cloud lost habits this device thinks are uploaded: send them and their history again
    async function repair(g) {
      const { data, error } = await sb.from('habits').select('*').eq('user_id', uid).order('id').range(0, PAGE - 1);
      if (error || g !== gen) return false;
      const inCloud = new Set(data.map(r => r.id));
      const missing = Object.values(state.habits).filter(h => !inCloud.has(h.id));
      const ids = new Set(missing.map(h => h.id));
      const history = Object.values(state.done).filter(r => ids.has(r.habitId));
      missing.forEach(h => { h.rev = 0; C.put(state, 'habits', h); });
      history.forEach(r => { r.rev = 0; C.put(state, 'done', r); });
      // ticks for a habit that exists nowhere can never upload, so stop them blocking the queue
      for (const [key, e] of Object.entries(state.outbox))
        if (e.type === 'done' && !state.habits[e.row.habitId]) delete state.outbox[key];
      save();
      return missing.length > 0;
    }
    // one sync at a time, so an old response can never land after a newer one
    async function sync() {
      if (!uid) return onStatus('local');
      if (!sb || env.navigator?.onLine === false) return onStatus('offline');
      if (running) { again = true; return; }
      running = true; const g = gen; onStatus('syncing');
      try {
        await flush(g);
        if (g === gen) await pull(g);
        if (g === gen) {
          if (!state.imported) { firstImport(); again = true; }
          if (Object.keys(state.outbox).length) again = true;
          state.lastSync = Date.now(); lastError = '';
          changed(); wait = 2000; onStatus('synced');
        }
      } catch (e) {
        console.error(e); lastError = String(e?.message || e);
        if (e?.code === '23503' && g === gen && await repair(g).catch(() => false)) again = true;
        if (g === gen) { onStatus('error'); later(wait); wait = Math.min(wait * 2, 60000); }
      }
      running = false;
      if (again) { again = false; later(0); }
    }
    function close() {
      const id = uid; gen++; clearTimeout(timer); abort?.abort();
      if (channel) sb.removeChannel(channel);
      channel = null; uid = null; state = C.emptyState();
      return id;
    }
    function open(id) {
      close(); uid = id || null; state = load(uid) || C.emptyState();
      abort = new AbortController();
      const on = (t, ev, fn) => t?.addEventListener?.(ev, fn, { signal: abort.signal });
      on(env, 'online', () => later(0));
      on(env, 'offline', () => onStatus(uid ? 'offline' : 'local'));
      on(env.document, 'visibilitychange', () => { if (!env.document.hidden) later(0); });
      on(env, 'storage', e => { if (e.key === P + (uid || 'guest')) { state = load(uid) || state; onChange(C.view(state)); later(); } });
      if (!uid && !Object.keys(state.habits).length) firstImport();
      if (uid) storage.setItem(P + 'lastUid', uid);
      if (uid && sb) {
        channel = sb.channel('sync-' + uid);
        TABLES.forEach(([, table]) => channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: 'user_id=eq.' + uid }, () => later()));
        channel.subscribe();
      }
      changed(); return sync();
    }
    // after logout: drop the cache unless it still holds edits that were not uploaded
    function forget(id) {
      storage.removeItem(P + 'lastUid');
      const s = id && load(id);
      if (s && !Object.keys(s.outbox).length && !s.conflicts?.length) storage.removeItem(P + id);
    }
    function put(type, rec) { C.put(state, type, rec); changed(); later(); }
    function clearMonth(y, m) {
      const prefix = `${y}-${String(m).padStart(2, '0')}-`;
      Object.values(state.done).filter(r => r.done && r.day.startsWith(prefix)).forEach(r => C.put(state, 'done', { ...r, done: false }));
      changed(); later();
    }
    function replaceAll(backup) {
      Object.values(state.habits).filter(h => !h.deleted).forEach(h => C.put(state, 'habits', { ...h, deleted: true }));
      Object.values(state.done).filter(r => r.done).forEach(r => C.put(state, 'done', { ...r, done: false }));
      backup.habits.filter(h => h && h.name).forEach((h, i) =>
        C.put(state, 'habits', { ...h, id: String(h.id || i + 1), name: String(h.name).slice(0, 60), order: i, deleted: false }));
      for (const [mk, month] of Object.entries(backup.checks)) {
        const [y, m] = mk.split('-').map(Number);
        for (const [habitId, days] of Object.entries(month)) {
          if (!state.habits[habitId] || !(m >= 1 && m <= 12) || !Array.isArray(days)) continue;
          days.filter(d => d >= 1 && d <= new Date(y, m, 0).getDate()).forEach(d =>
            C.put(state, 'done', { habitId, day: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, done: true }));
        }
      }
      changed(); later();
    }
    const info = () => ({ pending: uid ? Object.keys(state.outbox).length : 0, conflicts: state.conflicts || [], lastSync: state.lastSync, lastError, habits: state.habits });
    function resolve(id, mine) { if (C.resolve(state, id, mine)) { changed(); later(); } }
    // ---- auth: the only place that talks to sb.auth about the session ----
    const PROFILE = P + 'profile';
    let onUser = () => {};
    function setUser(u) {
      const user = u && { id: u.id, email: u.email, name: u.user_metadata?.full_name || '', avatar: u.user_metadata?.avatar_url || '' };
      if (user) storage.setItem(PROFILE, JSON.stringify(user));
      onUser(user || null);
    }
    async function start(callbacks) {
      onUser = callbacks.user || onUser;
      sb?.auth.onAuthStateChange((event, session) => setTimeout(() => { // deferred: supabase-js holds a lock here
        if (event === 'PASSWORD_RECOVERY') callbacks.recovery?.();
        if (event === 'INITIAL_SESSION') return;
        if (session?.user) {
          if (session.user.id !== uid) open(session.user.id); else later(0);
          setUser(session.user);
        } else if (event === 'SIGNED_OUT' && uid) { open(null); setUser(null); }
      }, 0));
      let session = null;
      try { session = sb && (await sb.auth.getSession()).data.session; } catch (e) { console.error(e); }
      // offline with an expired or unloadable session: keep using this user's cache
      const cached = !session && (!sb || env.navigator?.onLine === false) ? storage.getItem(P + 'lastUid') : null;
      const id = session?.user.id || cached || null;
      if (session) setUser(session.user); else onUser(cached ? read(PROFILE) || { id: cached, email: '' } : null);
      open(id);
      return id;
    }
    // returns null when the browser is about to leave for Google, otherwise an error code or message
    async function signInGoogle(redirectTo = env.location.origin) {
      if (env.navigator?.onLine === false) return 'offline';
      if (!sb) return 'unavailable';
      try {
        const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
        return error ? error.message : null;
      } catch (e) { return e.message; }
    }
    async function signOut() {
      const id = close();
      let failed = !sb;
      try { failed = failed || !!(await sb.auth.signOut({ scope: 'local' })).error; } catch { failed = true; }
      // offline, supabase-js keeps the session: remove it so logout really logs out
      const key = sb?.auth.storageKey;
      if (failed && key) storage.removeItem(key);
      storage.removeItem(PROFILE);
      forget(id);
    }
    return { start, signInGoogle, signOut, info, resolve, open, close, forget, put, clearMonth, replaceAll, sync };
  }
  const api = { create };
  typeof module === 'object' ? module.exports = api : root.Sync = api;
})(this);
