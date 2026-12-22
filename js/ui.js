// Dashboard, habit cards, statistics, form and theme. Uses S, app, $, esc, modal from index.html.
const I = { check:'M5 12l5 5L20 7', home:'M3 11l9-8 9 8v10h-6v-6H9v6H3z', list:'M9 6h12M9 12h12M9 18h12M4 6h0M4 12h0M4 18h0', chart:'M4 20V10M10 20V4M16 20v-7M22 20H2',
  gear:'M12 9a3 3 0 100 6 3 3 0 000-6M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', book:'M4 5a3 3 0 013-2h13v16H7a3 3 0 00-3 2zM4 5v16', water:'M12 3s7 7 7 12a7 7 0 01-14 0c0-5 7-12 7-12z',
  gym:'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12', moon:'M20 14A8 8 0 1110 4a7 7 0 0010 10z', sun:'M12 7a5 5 0 100 10 5 5 0 000-10M12 1v2M12 21v2M1 12h2M21 12h2', heart:'M12 20S3 14 3 8a5 5 0 019-3 5 5 0 019 3c0 6-9 12-9 12z', code:'M8 7l-5 5 5 5M16 7l5 5-5 5', star:'M12 3l3 6 6 1-4.500 4 1 7-5.500-3-5.500 3 1-7L3 10l6-1z' };
const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n] || I.check}"/></svg>`;
const ICONS = ['check','book','water','gym','moon','sun','heart','code','star'];
const CATS = ['عبادة','صحة','رياضة','تعلم','عمل','شخصي'];
const COLORS = ['#10b981','#0ea5e9','#8b5cf6','#f59e0b','#ef4444','#ec4899'];
const MSG = ['خطوة صغيرة كل يوم تصنع فرقاً كبيراً','الاستمرار أهم من الكمال','ابدأ بالأسهل ثم أكمل','يومك الحالي فرصة جديدة','قليل دائم خير من كثير منقطع'];
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const isDone = id => d => !!S.checks[d.getFullYear()+'-'+(d.getMonth()+1)]?.[id]?.includes(d.getDate());
const due = (h, d) => (h.days || [0,1,2,3,4,5,6]).includes(d.getDay());
const ago = n => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate() - n, 12); };
const datesOf = id => new Set(Object.entries(S.checks).flatMap(([mk, m]) => {
  const [y, mo] = mk.split('-').map(Number); return (m[id] || []).map(d => dayKey(new Date(y, mo - 1, d)));
}));
const pct = ([done, total]) => total ? Math.round(done / total * 100) + '%' : '—';
const safeColor = c => /^#[0-9a-f]{6}$/i.test(c) ? c : COLORS[0];
const kpi = ([l, v]) => `<div class="card kpi"><small>${l}</small><b>${v}</b></div>`;
const rate = d => { const all = S.habits.filter(h => due(h, d) && Core.existed(h, dayKey(d), isDone(h.id)(d))), n = all.filter(h => isDone(h.id)(d)).length; return { n, total: all.length, p: all.length ? n / all.length : 0 }; };

function card(h, manage) {
  const on = isDone(h.id)(new Date()), id = esc(h.id);
  const st = Core.habitStats(datesOf(h.id), h.days, h.createdAt), month = st.month[1] ? Math.round(st.month[0] / st.month[1] * 100) : 0;
  return `<article class="card habit${on ? ' on' : ''}${on && justDone === h.id ? ' just' : ''}" style="--hc:${safeColor(h.color)}">
  <span class="badge">${icon(h.icon)}</span>
  <div class="info"><b>${esc(h.name)}</b>${h.description ? `<p class="sub">${esc(h.description)}</p>` : ''}
  <div><span class="chip">${esc(h.category || 'عام')}</span><span class="chip${st.current ? ' hot' : ''}">🔥 ${st.current} متتالي</span></div>
  <div class="dots" role="img" aria-label="آخر 7 أيام">${[6,5,4,3,2,1,0].map(n => `<i class="${isDone(h.id)(ago(n)) ? 'y' : due(h, ago(n)) ? '' : 'off'}" title="${dayKey(ago(n))}"></i>`).join('')}</div>
  <div class="meter" role="progressbar" aria-label="التزام 30 يوماً" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${month}"><i style="width:${month}%"></i></div></div>
  <button class="tick" data-toggle="${id}" aria-pressed="${on}" aria-label="إنجاز ${esc(h.name)}">${icon('check')}</button>
  ${manage ? `<div class="acts"><button class="btn" data-edit="${id}">تعديل</button><button class="btn d" data-del="${id}">حذف</button></div>` : ''}</article>`;
}
function renderStats() {
  const rows = S.habits.map(h => ({ h, ...Core.habitStats(datesOf(h.id), h.days, h.createdAt) }));
  const sum = k => rows.reduce((a, r) => [a[0] + r[k][0], a[1] + r[k][1]], [0, 0]);
  const ranked = rows.filter(r => r.month[1]).sort((a, b) => b.month[0] / b.month[1] - a.month[0] / a.month[1]);
  const name = r => r ? esc(r.h.name) : '—';
  $('#summary').innerHTML = [['إجمالي الإنجازات', rows.reduce((a, r) => a + r.total, 0)], ['التزام 7 أيام', pct(sum('week'))], ['التزام 30 يوم', pct(sum('month'))],
    ['أطول سلسلة لعادة', Math.max(0, ...rows.map(r => r.longest))], ['أفضل عادة', name(ranked[0])], ['الأصعب', name(ranked.length > 1 ? ranked.at(-1) : null)]].map(kpi).join('');
  // whole weeks, Sunday on top, like GitHub
  const span = 15 * 7 + new Date().getDay() + 1;
  $('#heat').innerHTML = [...Array(span)].map((_, i) => { const d = ago(span - 1 - i), r = rate(d);
    return `<i class="l${Math.ceil(r.p * 4)}" title="${dayKey(d)}: ${r.n}/${r.total}"></i>`; }).join('');
  $('#per').innerHTML = '<tr><th>العادة</th><th>الحالي</th><th>الأطول</th><th>الأيام</th><th>7 أيام</th><th>30 يوم</th></tr>' +
    rows.map(r => `<tr><td>${name(r)}</td><td>${r.current}</td><td>${r.longest}</td><td>${r.total}</td><td>${pct(r.week)}</td><td>${pct(r.month)}</td></tr>`).join('');
}
function ui() {
  const now = new Date(), today = rate(now), p = Math.round(today.p * 100);
  const streak = Core.streak(d => S.habits.some(h => due(h, d) && isDone(h.id)(d)), [...new Set(S.habits.flatMap(h => h.days || [0,1,2,3,4,5,6]))]);
  $('#hi').textContent = now.getHours() < 12 ? 'صباح الخير 👋' : 'مساء الخير 👋';
  $('#date').textContent = now.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#msg').textContent = MSG[now.getDate() % MSG.length];
  $('#today').innerHTML = `<div class="card hero"><div class="ring" style="--p:${p}"><b>${p}%</b></div><div><h2>تقدم اليوم</h2><p>${today.n} مكتمل · ${today.total - today.n} متبقي</p></div></div>` +
    [['السلسلة الحالية', '🔥 ' + streak], ['كل العادات', S.habits.length]].map(kpi).join('');
  // area chart: completion rate of the last 14 days (oldest on the right, RTL)
  const pts = [...Array(14)].map((_, i) => [300 - i * 300 / 13, 110 - rate(ago(13 - i)).p * 100]);
  const line = pts.map(([x, y], i) => i ? `C${(pts[i-1][0] + x) / 2} ${pts[i-1][1]} ${(pts[i-1][0] + x) / 2} ${y} ${x} ${y}` : `M${x} ${y}`).join('');
  $('#week').innerHTML = `<svg viewBox="-4 0 308 120" role="img" aria-label="نسبة الإنجاز آخر 14 يوم، اليوم ${p}%">
    <defs><linearGradient id="lg" x1="0" x2="1"><stop stop-color="#b07cf7"/><stop offset="1" stop-color="#67d4f5"/></linearGradient></defs>
    ${[10, 43, 76, 110].map(y => `<path class="gl" d="M0 ${y}H300"/>`).join('')}
    <path d="${line}L0 110L300 110Z" fill="url(#lg)" opacity=".18"/><path d="${line}" fill="none" stroke="url(#lg)" stroke-width="3" stroke-linecap="round"/></svg>`;
  // month calendar shaded by completion
  const y = now.getFullYear(), m = now.getMonth();
  $('#caltitle').textContent = now.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
  $('#cal').innerHTML = ['ح','ن','ث','ر','خ','ج','س'].map(n => `<small>${n}</small>`).join('') + '<span></span>'.repeat(new Date(y, m, 1).getDay()) +
    [...Array(new Date(y, m + 1, 0).getDate())].map((_, i) => { const d = new Date(y, m, i + 1, 12), r = rate(d);
      return `<b class="${i + 1 === now.getDate() ? 'now' : ''}" style="--a:${d <= now || r.n ? Math.round(r.p * 70) : 0}%" title="${r.n}/${r.total}">${i + 1}</b>`; }).join('');
  $('#bycat').innerHTML = [...new Set(S.habits.filter(h => due(h, now)).map(h => h.category || 'عام'))].map(c => {
    const all = S.habits.filter(h => due(h, now) && (h.category || 'عام') === c), n = all.filter(h => isDone(h.id)(now)).length, v = Math.round(n / all.length * 100);
    return `<div class="catrow"><span class="mini" style="--p:${v}">${v}%</span><div>${esc(c)}<span class="track"><i style="width:${v}%"></i></span></div><small>${n}/${all.length}</small></div>`;
  }).join('') || '<p class="sub">لا توجد عادات مطلوبة اليوم.</p>';
  syncBadge();
  const sync = document.body.dataset.sync;
  const empty = sync === 'syncing' ? '<div class="card skel"></div>'.repeat(3)
    : sync === 'error' ? '<div class="card">تعذر تحميل بياناتك. <button class="btn" data-retry="1">إعادة المحاولة</button></div>'
    : '<div class="card sub">لا توجد عادات هنا. ابدأ بإضافة عادة جديدة.</div>';
  $('#cards').innerHTML = S.habits.filter(h => due(h, now)).map(h => card(h)).join('') || empty;
  const cats = [...new Set(S.habits.map(h => h.category).filter(Boolean))], sel = $('#cat').value;
  $('#cat').innerHTML = '<option value="">كل التصنيفات</option>' + cats.map(c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const q = $('#q').value.trim().toLowerCase(), by = $('#sort').value, cat = $('#cat').value;
  const list = S.habits.filter(h => (!cat || h.category === cat) && (h.name + ' ' + (h.description || '')).toLowerCase().includes(q));
  if (by === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  if (by === 'streak') list.sort((a, b) => Core.streak(isDone(b.id), b.days) - Core.streak(isDone(a.id), a.days));
  $('#all').innerHTML = list.map(h => card(h, true)).join('') || empty;
  renderStats();
}
const AUTH_ERR = { offline: 'لا يوجد اتصال بالإنترنت', unavailable: 'خدمة تسجيل الدخول غير متاحة الآن' };
function renderAccount(user) {
  const box = $('#account');
  if (!user) {
    box.innerHTML = '<p class="sub">بياناتك محفوظة على هذا الجهاز فقط.</p><button class="btn p" data-login="1">تسجيل الدخول</button>';
    return;
  }
  const initial = esc((user.name || user.email || '؟')[0].toUpperCase());
  box.innerHTML = `<div class="who"><span class="avatar">${initial}${/^https:/.test(user.avatar) ? `<img src="${esc(user.avatar)}" alt="" referrerpolicy="no-referrer">` : ''}</span>
  <div><b>${esc(user.name || 'حسابي')}</b><small dir="ltr">${esc(user.email)}</small></div></div>
  <p class="sub" id="acst">${esc($('#st').textContent)}</p><button class="btn" data-logout="1">تسجيل الخروج</button>`;
  box.querySelector('img')?.addEventListener('error', e => e.target.remove()); // offline: show the initial
}
async function logout() {
  document.querySelectorAll('#lo,[data-logout]').forEach(b => { b.disabled = true; b.setAttribute('aria-busy', 'true'); });
  await app.signOut();
  location.reload();
}
async function googleSignIn(button) {
  button.disabled = true; button.setAttribute('aria-busy', 'true'); $('#er').textContent = '';
  const error = await app.signInGoogle(window.location.origin);
  if (!error) return; // the page is navigating to Google
  button.disabled = false; button.removeAttribute('aria-busy'); $('#er').textContent = AUTH_ERR[error] || error;
}
// coming back with the browser's Back button must not leave the button spinning
addEventListener('pageshow', e => { if (e.persisted) document.querySelectorAll('[aria-busy=true]').forEach(b => { b.disabled = false; b.removeAttribute('aria-busy'); }); });
function syncBadge() {
  const i = app.info(), now = document.body.dataset.sync, t = STATUS[now] || '';
  $('#st').dataset.state = now || '';
  if (now && now !== 'syncing' && now !== lastState) {
    if (now === 'offline') toast('وضع أوفلاين');
    else if (now === 'error') toast('تعذرت المزامنة');
    else if (now === 'synced' && lastState) toast('متزامن');
    lastState = now;
  }
  $('#st').textContent = t + (i.pending && document.body.dataset.sync !== 'local' ? ` · ${i.pending} معلّق` : '') + (i.conflicts.length ? ` · ⚠ ${i.conflicts.length} تعارض` : '');
  if ($('#acst')) $('#acst').textContent = $('#st').textContent;
}
function syncPanel() {
  const i = app.info();
  const show = (type, r) => !r ? '—' : type === 'done' ? (r.done ? 'مكتمل' : 'غير مكتمل')
    : esc([r.deleted ? '(محذوفة)' : '', r.name, r.description, r.category, `${(r.days || [0,1,2,3,4,5,6]).map(d => WD[d]).join('، ')}`].filter(Boolean).join(' · '));
  const items = i.conflicts.map(c => {
    const id = esc(Core.conflictId(c)), r = c.lost, cur = c.type === 'habits' ? i.habits[r.id] : { done: isDone(r.habitId)(new Date(r.day + 'T12:00')) };
    return `<div class="conflict"><b>${c.type === 'habits' ? 'عادة' : `${esc(i.habits[r.habitId]?.name || '')} · ${esc(r.day)}`}</b>
    <p>تعديلك: ${show(c.type, r)}</p><p>المحفوظ في السحابة: ${show(c.type, cur)}</p>
    <div class="row"><button class="btn p" data-res="${id}" data-mine="1">استخدم تعديلي</button><button class="btn" data-res="${id}">أبقِ نسخة السحابة</button></div></div>`;
  }).join('') || '<p class="sub">لا توجد تعارضات.</p>';
  modal('تفاصيل المزامنة', `<p>تغييرات معلقة: <b>${i.pending}</b></p><p>آخر مزامنة ناجحة: <b>${i.lastSync ? new Date(i.lastSync).toLocaleString('ar-EG') : 'لم تتم بعد'}</b></p>
  ${i.lastError ? `<p class="err" dir="auto">آخر خطأ: ${esc(i.lastError)}</p>` : ''}${items}`,
  [{ t: 'مزامنة الآن', c: 'p', f: () => { app.sync(); } }, { t: 'إغلاق' }]);
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.className = 'show'; clearTimeout(el.t); el.t = setTimeout(() => el.className = '', 2200); }
function habitForm(h) {
  const pick = (name, values, cur, draw) => `<div class="pick">${values.map(v => `<label><input type="radio" name="${name}" value="${v}" ${v === cur ? 'checked' : ''}>${draw(v)}</label>`).join('')}</div>`;
  const cats = [...new Set([...CATS, h?.category].filter(Boolean))];
  modal(h ? 'تعديل العادة' : 'عادة جديدة', `<input id="fn" maxlength="60" placeholder="اسم العادة" value="${esc(h?.name || '')}">
  <input id="fd" maxlength="140" placeholder="وصف (اختياري)" value="${esc(h?.description || '')}">
  <select id="fc" aria-label="التصنيف"><option value="">عام</option>${cats.map(c => `<option ${c === h?.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
  <small>الأيقونة</small>${pick('ic', ICONS, ICONS.includes(h?.icon) ? h.icon : 'check', v => `<span>${icon(v)}</span>`)}
  <small>اللون</small>${pick('col', [...new Set([...COLORS, safeColor(h?.color)])], safeColor(h?.color), v => `<span style="background:${v}"></span>`)}
  <small>أيام التكرار</small>${`<div class="pick">${WD.map((n, i) => `<label><input type="checkbox" name="day" value="${i}" ${!h || due(h, { getDay: () => i }) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>`}`,
  [{ t: 'حفظ', c: 'p', f: () => {
    const name = $('#fn').value.trim(), days = [...document.querySelectorAll('[name=day]:checked')].map(x => +x.value);
    if (!name || !days.length) { toast('اكتب الاسم واختر يوماً على الأقل'); return false; }
    app.put('habits', { ...(h || { id: crypto.randomUUID(), order: Math.max(-1, ...S.habits.map(x => x.order || 0)) + 1, deleted: false, createdAt: new Date().toISOString() }), days, name,
      description: $('#fd').value.trim(), category: $('#fc').value, icon: document.querySelector('[name=ic]:checked').value, color: document.querySelector('[name=col]:checked').value });
    toast('تم الحفظ');
  } }, { t: 'إلغاء' }]);
}
// drawer: everything behind it is inert, so focus cannot leave while it is open
function drawer(open) {
  const d = $('#drawer'), was = d.classList.contains('open');
  if (open === was) return;
  d.classList.toggle('open', open); d.inert = !open; $('#scrim').hidden = !open;
  document.querySelectorAll('main,.top,#menu').forEach(el => el.inert = open);
  $('#menu').setAttribute('aria-expanded', open);
  if (open) (d.querySelector('[aria-current=page]') || $('#dclose')).focus();
  else $('#menu').focus();
}
let lastState = '', justDone = '';
function show(view) {
  drawer(false);
  ['dash', 'habits', 'stats', 'settings'].forEach(v => $('#v-' + v).hidden = v !== view);
  document.querySelectorAll('nav [data-view]').forEach(b => b.setAttribute('aria-current', b.dataset.view === view ? 'page' : 'false'));
  if (view === 'stats') { C1?.resize(); C3?.resize(); $('#heat').scrollLeft = -9999; }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const { view, toggle, edit, del } = b.dataset, find = id => S.habits.find(h => h.id === id);
  if (b.id === 'menu') drawer(true);
  if (b.dataset.login) { drawer(false); loginModal(); }
  if (b.dataset.logout) logout();
  if (b.dataset.google) googleSignIn(b);
  if (b.id === 'dclose') drawer(false);
  if (toggle) justDone = isDone(toggle)(new Date()) ? '' : toggle; // animate only the habit just ticked
  if (view) show(view);
  if (b.dataset.retry) app.sync();
  if (b.id === 'st' || b.dataset.sync) syncPanel();
  if (b.dataset.res) { app.resolve(b.dataset.res, !!b.dataset.mine); syncPanel(); }
  if (b.dataset.add) habitForm();
  if (toggle) app.put('done', { habitId: toggle, day: dayKey(new Date()), done: !isDone(toggle)(new Date()) });
  if (edit) habitForm(find(edit));
  if (del) { const h = find(del); modal('حذف العادة', `<p>ستختفي «${esc(h.name)}» من كل أجهزتك.</p>`,
    [{ t: 'حذف العادة', c: 'd', f: () => { app.put('habits', { ...h, deleted: true }); toast('تم الحذف'); } }, { t: 'إلغاء' }]); }
  if (b.id === 'th') {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t; localStorage.setItem('habits-theme', t);
    C1?.destroy(); C3?.destroy(); initCharts(); render();
  }
});
document.addEventListener('click', e => { if (e.target.id === 'scrim') drawer(false); });
document.addEventListener('input', e => { if (['q', 'cat', 'sort'].includes(e.target.id)) ui(); });
// Escape must work even when a re-rendered dialog has lost focus
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return;
  if (!$('#modal').hidden) close(); else drawer(false); });
// a tab left open overnight must move to the new day
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
addEventListener('DOMContentLoaded', () => {
  $('#menu').innerHTML = icon('list') + '<span>القائمة</span>';
  const nav = { dash: 'home', habits: 'list', stats: 'chart', settings: 'gear' };
  document.querySelectorAll('nav [data-view]').forEach(b => b.innerHTML = icon(nav[b.dataset.view]) + `<span>${b.textContent}</span>`);
  show('dash');
});
