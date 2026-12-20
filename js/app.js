import * as S from './store.js';
import { QUOTES } from './quotes.js';

/* ================= утилиты ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const toMin = t => { if (!t || !/^\d\d:\d\d$/.test(t)) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMin = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const plural = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c; };
const fmtDur = m => { m = Math.round(m); if (m < 60) return `${m} мин`; const h = Math.floor(m / 60), r = m % 60; return r ? `${h} ч ${r} мин` : `${h} ч`; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const F = {
  dm: new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }),
  dmy: new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }),
  short: new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }),
  wd: new Intl.DateTimeFormat('ru-RU', { weekday: 'long' }),
  full: new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }),
  month: new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }),
};
const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const icon = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const inFrame = (() => { try { return self !== top; } catch { return true; } })();
const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '');

function safeUrl(u) {
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch { return null; }
}
function normUrl(input) {
  let s = (input || '').trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && /^[\w-]+(\.[\w-]+)+/.test(s)) s = 'https://' + s;
  return safeUrl(s);
}
function ytInfo(u) {
  try {
    const x = new URL(u), h = x.hostname.replace(/^(www|m|music)\./, '');
    let id = null;
    if (h === 'youtu.be') id = x.pathname.slice(1).split('/')[0];
    else if (h === 'youtube.com' || h.endsWith('.youtube.com')) {
      if (x.pathname === '/watch') id = x.searchParams.get('v');
      else { const m = x.pathname.match(/^\/(shorts|live|embed)\/([\w-]{6,})/); if (m) id = m[2]; }
      if (!id) return { yt: true, playlist: x.searchParams.has('list') };
    } else return null;
    return id && /^[\w-]{6,20}$/.test(id) ? { yt: true, id } : { yt: true };
  } catch { return null; }
}
function hostLabel(u) {
  const y = ytInfo(u);
  if (y) return y.playlist ? 'YouTube · плейлист' : 'YouTube';
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; }
}
const linkThumb = url => {
  const y = ytInfo(url);
  return `<span class="lthumb">${y?.id ? `<img class="yt" data-src="https://i.ytimg.com/vi/${esc(y.id)}/mqdefault.jpg" alt="">` : icon(y ? 'play' : 'link')}</span>`;
};

/* ================= состояние ================= */
const DEFAULT_CATS = [
  { id: 'ar', name: 'Арабский', color: '#1f9d63' },
  { id: 'code', name: 'Программирование', color: '#2f6fe4' },
  { id: 'school', name: 'Школа', color: '#e2761b' },
  { id: 'other', name: 'Другое', color: '#8b6cd1' },
];
const EXTRA_COLORS = ['#c2410c', '#0e7490', '#be185d', '#4d7c0f', '#6d28d9', '#b45309'];
const VIEWS = ['day', 'courses', 'journal', 'find', 'prefs'];
const STATUS = ['plan', 'done', 'skip'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const WDS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const DEF_NOTIFY = { on: true, before: 10, morning: '07:30', evening: '21:30' };
const RSUGG = ['Повторить пройденный урок', 'Выучить 10 новых слов', 'Прочитать страницу Корана', '30 минут практики кода', 'Сделать домашнее задание', 'Повторить сарф-таблицы'];

const st = {
  view: 'day', date: today(), lastToday: today(), calMonth: today().slice(0, 7),
  sessions: new Map(), courses: new Map(), routines: new Map(), checks: new Set(), cats: [], settings: { theme: 'system', showQuote: true, notify: { ...DEF_NOTIFY } },
  anim: 'view', pop: null, qOff: 0,
  range: '7', histLimit: 40, q: '', linkCat: 'all', installEvt: null,
};
let ed = null;   // редактор занятия
let cd = null;   // редактор курса
let rd = null;   // редактор задачи
const main = $('#main'), dlg = $('#dlg'), askEl = $('#ask'), lb = $('#lb');

async function loadAll() {
  const [ss, cs, kv, rs, ck] = await Promise.all([S.all('sessions'), S.all('courses'), S.all('kv'), S.all('routines'), S.all('checks')]);
  st.routines = new Map(rs.map(r => [r.id, r]));
  st.checks = new Set(ck.map(c => c.id));
  st.sessions = new Map(ss.map(s => [s.id, s]));
  st.courses = new Map(cs.map(c => [c.id, c]));
  const cats = kv.find(x => x.id === 'cats');
  st.cats = cats?.list?.length ? cats.list : DEFAULT_CATS.map(c => ({ ...c }));
  const set = kv.find(x => x.id === 'settings');
  st.settings = { theme: 'system', showQuote: true, ...(set || {}) };
  st.settings.notify = { ...DEF_NOTIFY, ...(set?.notify || {}) };
  delete st.settings.id;
}
const saveCats = () => S.put('kv', { id: 'cats', list: st.cats });
const saveSettings = () => S.put('kv', { id: 'settings', ...st.settings });

/* ================= данные ================= */
const catOf = id => st.cats.find(c => c.id === id) || { id, name: 'Без категории', color: '#8a948f' };
const colorOf = id => { const c = catOf(id).color; return isHex(c) ? c : '#8a948f'; };
const sessionsOn = d => [...st.sessions.values()].filter(s => s.date === d);
const sorted = list => list.sort((a, b) => (toMin(a.start) ?? 9999) - (toMin(b.start) ?? 9999) || a.createdAt - b.createdAt);
function durOf(s) {
  if (s.status === 'done' && s.minutes > 0) return s.minutes;
  const a = toMin(s.start), b = toMin(s.end);
  if (a != null && b != null && b > a) return b - a;
  return s.minutes > 0 ? s.minutes : null;
}
function newSession(p = {}) {
  const now = Date.now();
  return { id: uid(), date: st.date, start: '', end: '', title: '', catId: st.cats[0]?.id || 'other', courseId: null, lessonNo: null,
    status: 'plan', links: [], photos: [], notes: '', minutes: null, seriesId: null, createdAt: now, updatedAt: now, doneAt: null, ...p };
}
const autoTitle = (c, n) => n ? `${c.name} — урок ${n}` : c.name;
function courseProgress(c) {
  let m = Math.max(0, +c.base || 0);
  for (const s of st.sessions.values()) if (s.courseId === c.id && s.status === 'done' && s.lessonNo > m) m = s.lessonNo;
  return m;
}
function nextLesson(c, exceptId) {
  let m = courseProgress(c);
  for (const s of st.sessions.values()) if (s.id !== exceptId && s.courseId === c.id && s.status === 'plan' && s.lessonNo > m) m = s.lessonNo;
  return m + 1;
}
function lastDone(c) {
  let best = null;
  for (const s of st.sessions.values()) if (s.courseId === c.id && s.status === 'done' && (!best || s.date > best.date)) best = s;
  return best;
}
function suggestStart(date) {
  let m = null;
  for (const s of sessionsOn(date)) {
    const a = toMin(s.start), b = toMin(s.end);
    const e = b ?? (a != null ? a + (durOf(s) || 45) : null);
    if (e != null && (m == null || e > m)) m = e;
  }
  if (m == null && date === today()) { const n = new Date(); m = Math.ceil((n.getHours() * 60 + n.getMinutes() + 5) / 15) * 15; }
  if (m == null || m > 23 * 60) return '';
  return fromMin(m);
}
const endAfter = (start, dur) => start ? fromMin(Math.min(toMin(start) + dur, 23 * 60 + 59)) : '';
const activeCourses = () => [...st.courses.values()].filter(c => !c.archived)
  .sort((a, b) => st.cats.findIndex(x => x.id === a.catId) - st.cats.findIndex(x => x.id === b.catId) || a.name.localeCompare(b.name, 'ru'));

async function saveSessions(list) {
  try {
    const now = Date.now();
    list.forEach(s => { s.updatedAt = now; st.sessions.set(s.id, s); });
    await S.putMany('sessions', list);
    return true;
  } catch (e) { console.error(e); toast('Не удалось сохранить. Проверь свободное место на устройстве.'); return false; }
}
async function saveCourse(c) {
  try { st.courses.set(c.id, c); await S.put('courses', c); return true; }
  catch (e) { console.error(e); toast('Не удалось сохранить курс'); return false; }
}

/* ежедневные задачи */
const ckey = (rid, d) => `${rid}|${d}`;
const isChecked = (rid, d) => st.checks.has(ckey(rid, d));
const routinesOn = d => { const w = parse(d).getDay(); return [...st.routines.values()].filter(r => !r.archived && (!r.from || r.from <= d) && r.days.includes(w)).sort((a, b) => (toMin(a.time) ?? 9999) - (toMin(b.time) ?? 9999) || a.createdAt - b.createdAt); };
function daysLabel(days) {
  const k = [...days].sort().join();
  if (days.length === 7) return 'Каждый день';
  if (k === '1,2,3,4,5') return 'По будням';
  if (k === '0,6') return 'По выходным';
  return WEEK.filter(x => days.includes(x)).map(x => WDS[x]).join(', ');
}
function routineStreak(r) {
  const on = x => r.days.includes(parse(x).getDay());
  let d = today(), n = 0;
  if (on(d) && !isChecked(r.id, d)) d = addDays(d, -1);
  for (let g = 0; g < 1000; g++) {
    if (r.from && d < r.from) break;
    if (on(d)) { if (isChecked(r.id, d)) n++; else break; }
    d = addDays(d, -1);
  }
  return n;
}
async function toggleCheck(rid, d) {
  const k = ckey(rid, d);
  try {
    if (st.checks.has(k)) { st.checks.delete(k); await S.del('checks', k); }
    else { st.checks.add(k); await S.put('checks', { id: k, rid, date: d, at: Date.now() }); }
  } catch (e) { console.error(e); toast('Не удалось сохранить'); }
  st.pop = 'r:' + rid; render(); updateBadge();
  const r = st.routines.get(rid), sk = r && isChecked(rid, d) ? routineStreak(r) : 0;
  if (sk >= 3 && d === today()) toast(`${r.title}: ${sk} ${plural(sk, 'день', 'дня', 'дней')} подряд. Так держать!`);
}
function quoteFor(d) {
  const pool = st.settings.onlyIlm ? QUOTES.filter(q => q.k) : QUOTES;
  const [y, m, dd] = d.split('-').map(Number), n = Math.round(Date.UTC(y, m - 1, dd) / 864e5) + st.qOff;
  return pool[((n % pool.length) + pool.length) % pool.length];
}

/* фото */
const urlCache = new Map();
async function photoURL(id) {
  if (urlCache.has(id)) return urlCache.get(id);
  const p = await S.get('photos', id);
  if (!p?.blob) return null;
  const u = URL.createObjectURL(p.blob);
  urlCache.set(id, u);
  return u;
}
function forgetPhoto(id) { const u = urlCache.get(id); if (u) URL.revokeObjectURL(u); urlCache.delete(id); }
async function dropPhotos(ids) { ids = [...ids]; ids.forEach(forgetPhoto); try { await S.delMany('photos', ids); } catch (e) { console.warn(e); } }
function hydrate(root) {
  $$('img[data-photo]', root).forEach(async img => {
    const u = await photoURL(img.dataset.photo);
    if (u) img.src = u; else img.closest('.ph,.phi')?.classList.add('hide');
  });
  $$('img.yt[data-src]', root).forEach(img => {
    img.addEventListener('error', () => img.replaceWith(document.createRange().createContextualFragment(icon('play'))), { once: true });
    img.src = img.dataset.src;
  });
}
async function compress(file, max = 1600, q = 0.82) {
  let src, url;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    url = URL.createObjectURL(file);
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  }
  const w = src.width, h = src.height, k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  src.close?.(); if (url) URL.revokeObjectURL(url);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
  if (!blob) throw new Error('toBlob failed');
  return { blob, w: c.width, h: c.height };
}

/* ================= отрисовка ================= */
function render() {
  $$('[data-view]').forEach(a => a.setAttribute('aria-current', a.dataset.view === st.view ? 'page' : 'false'));
  const v = { day: viewDay, courses: viewCourses, journal: viewJournal, find: viewFind, prefs: viewPrefs }[st.view];
  main.innerHTML = v();
  main.dataset.anim = st.anim;
  animateBar(!!st.anim); st.anim = '';
  $$(':is(.card,.course,.tile,.rit,.lrow,.hitem,.quote,.rblock,.panel,.hrow,.col .stk)', main).forEach((el, i) => el.style.setProperty('--i', Math.min(i, 14)));
  st.pop = null;
  hydrate(main);
  if (st.view === 'find') findResults();
  if (st.view === 'prefs') storageInfo();
  document.title = { day: 'Yawmi — мой день', courses: 'Курсы — Yawmi', journal: 'Журнал — Yawmi', find: 'Поиск — Yawmi', prefs: 'Настройки — Yawmi' }[st.view];
}

// Полоска «Сделано»: плавно едет от прошлого значения к новому
function animateBar(fresh) {
  const bar = $('.prog .bar>i', main), num = $('.prog .num', main);
  if (!bar) { st.prevBar = null; return; }
  const to = parseFloat(bar.style.width) || 0, n = +(num?.textContent || 0);
  const prev = st.prevBar && st.prevBar.date === st.date && !fresh ? st.prevBar : null;
  st.prevBar = { date: st.date, w: to, n };
  if (!prev || reduced()) return;
  if (prev.w !== to) {
    bar.style.transition = 'none'; bar.style.width = prev.w + '%'; void bar.offsetWidth;
    bar.style.transition = ''; bar.style.width = to + '%';
  }
  if (prev.n !== n && num) { num.classList.add('bump'); }
  if (to === 100 && prev.w < 100) {
    bar.parentElement.classList.add('full');
    setTimeout(() => toast('Всё на сегодня сделано — альхамдулиллях!'), 450);
  }
}
function dots(list) {
  const by = new Map();
  for (const s of list) { if (s.status === 'skip') continue; const x = by.get(s.catId) || { all: 0, done: 0 }; x.all++; if (s.status === 'done') x.done++; by.set(s.catId, x); }
  return [...by].slice(0, 5).map(([id, x]) => `<i style="--c:${colorOf(id)}" class="${x.done === x.all ? '' : 'o'}"></i>`).join('');
}
function relLabel(d) {
  const n = Math.round((parse(d) - parse(today())) / 864e5);
  const w = n === 0 ? 'Сегодня' : n === 1 ? 'Завтра' : n === -1 ? 'Вчера'
    : n > 1 ? `Через ${n} ${plural(n, 'день', 'дня', 'дней')}` : `${-n} ${plural(-n, 'день', 'дня', 'дней')} назад`;
  return `${w} · ${F.wd.format(parse(d))}`;
}
const dayTitle = d => (d.slice(0, 4) === today().slice(0, 4) ? F.dm : F.dmy).format(parse(d));
const shortD = d => F.short.format(parse(d)).replace('.', '');

function card(s, o = {}) {
  const color = colorOf(s.catId), cat = catOf(s.catId), co = s.courseId && st.courses.get(s.courseId), d = durOf(s);
  const done = s.status === 'done', skip = s.status === 'skip';
  const nowM = new Date().getHours() * 60 + new Date().getMinutes();
  const isNow = !o.date && s.status === 'plan' && s.date === today() && toMin(s.start) != null && toMin(s.start) <= nowM && nowM < (toMin(s.end) ?? toMin(s.start) + 45);
  const time = s.start ? `${s.start}${s.end ? '–' + s.end : ''}` : 'Без времени';
  const meta = [`<span class="chip">${esc(cat.name)}</span>`];
  if (isNow) meta.unshift('<span class="tag nowt">Сейчас</span>');
  if (co) meta.push(`<span>${esc(co.name)}${s.lessonNo ? ` · урок ${s.lessonNo}${co.total ? '/' + co.total : ''}` : ''}</span>`);
  else if (s.lessonNo) meta.push(`<span>урок ${s.lessonNo}</span>`);
  if (s.links?.length) meta.push(`<span class="mi" title="Ссылки">${icon('link')}${s.links.length}</span>`);
  if (s.photos?.length) meta.push(`<span class="mi" title="Фото">${icon('image')}${s.photos.length}</span>`);
  if (s.notes) meta.push(`<span class="mi" title="Есть заметки">${icon('note')}</span>`);
  if (s.seriesId) meta.push(`<span class="mi" title="Повторяется">${icon('repeat')}</span>`);
  const thumbs = s.photos?.length ? `<div class="thumbs">${s.photos.slice(0, 4).map(p => `<span class="ph"><img data-photo="${esc(p)}" alt=""></span>`).join('')}</div>` : '';
  const head = `${o.date ? esc(shortD(s.date)) + ' · ' : ''}${esc(time)}${d ? ' · ' + fmtDur(d) : ''}${skip ? ' · пропущено' : ''}`;
  return `<article class="card${done ? ' done' : ''}${skip ? ' skip' : ''}${isNow ? ' now' : ''}${st.pop === s.id ? ' pop' : ''}" data-id="${esc(s.id)}" style="--c:${color}">
    <button type="button" class="chk" data-act="toggle" aria-pressed="${done}" aria-label="${done ? 'Отметить как не сделанное' : 'Отметить как сделанное'}: ${esc(s.title)}">${icon('check')}</button>
    <div class="cb" data-act="open" role="button" tabindex="0">
      <div class="ct">${head}</div>
      <h3 dir="auto">${esc(s.title || cat.name)}</h3>
      <div class="cm">${meta.join('')}</div>${thumbs}
    </div></article>`;
}

/* ---------- День ---------- */
function viewDay() {
  const d = st.date, t = today(), list = sorted(sessionsOn(d));
  const active = list.filter(s => s.status !== 'skip'), done = list.filter(s => s.status === 'done');
  const rs = routinesOn(d), rdone = rs.filter(r => isChecked(r.id, d)).length;
  const allN = active.length + rs.length, allDone = done.length + rdone;
  const pct = allN ? Math.round(allDone / allN * 100) : 0;
  const doneMin = done.reduce((a, s) => a + (durOf(s) || 0), 0);
  const planMin = active.reduce((a, s) => a + (durOf(s) || 0), 0);
  const mon = addDays(d, -((parse(d).getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const x = addDays(mon, i), dd = parse(x);
    return `<button type="button" class="wd${x === d ? ' sel' : ''}${x === t ? ' today' : ''}" data-act="pick" data-date="${x}" aria-label="${esc(F.full.format(dd))}" aria-current="${x === d ? 'date' : 'false'}"><small>${WD[dd.getDay()]}</small><b>${dd.getDate()}</b><span class="dots">${dots(sessionsOn(x))}</span></button>`;
  }).join('');
  const overdue = d === t ? [...st.sessions.values()].filter(s => s.status === 'plan' && s.date < t && s.date >= addDays(t, -14)) : [];
  const note = overdue.length ? `<div class="note"><p>${overdue.length} ${plural(overdue.length, 'занятие', 'занятия', 'занятий')} за прошлые дни ${overdue.length % 10 === 1 && overdue.length % 100 !== 11 ? 'не отмечено' : 'не отмечены'}.</p><button type="button" class="btn sm" data-act="move-overdue">${icon('next')}Перенести на сегодня</button><button type="button" class="btn sm ghost" data-act="skip-overdue">Отметить пропущенными</button></div>` : '';
  const prog = allN ? `<div class="prog"><span>Сделано <b class="num">${allDone}</b> из ${allN}</span><span class="bar" role="progressbar" aria-label="Прогресс дня" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></span><span>${fmtDur(doneMin)}${planMin ? ' / ' + fmtDur(planMin) : ''}</span></div>` : '';
  return `<section class="band"><div class="wrap"><div class="hero">
      <div class="dhead"><div><p class="sub">${esc(relLabel(d))}</p><h1>${esc(dayTitle(d))}</h1></div>
        <div class="dnav"><button type="button" class="ib" data-act="prev" aria-label="Предыдущий день">${icon('left')}</button>${d !== t ? `<button type="button" class="btn sm" data-act="today">Сегодня</button>` : ''}<button type="button" class="ib" data-act="next" aria-label="Следующий день">${icon('right')}</button><button type="button" class="ib" data-act="jump" aria-label="Выбрать дату">${icon('cal')}</button></div></div>
      <div class="week">${week}</div>${prog}</div></div></section>
    <div class="wrap dbody">
      <div class="list">${note}${st.settings.showQuote ? quoteBlock(d, 'q-m') : ''}${routinesBlock(d)}${list.length ? list.map(s => card(s)).join('') + `<button type="button" class="btn ghost" data-act="new">${icon('plus')}Добавить занятие</button>` : emptyDay(d)}</div>
      <aside class="dside">${st.settings.showQuote ? quoteBlock(d, 'q-d') : ''}${qaPanel(d)}${calPanel()}</aside>
    </div>`;
}
function quoteBlock(d, cls) {
  const q = quoteFor(d);
  return `<figure class="quote ${cls}${st.qSwap ? ' swap' : ''}"><div class="qh"><span>${{ a: 'Аят дня', h: 'Хадис дня', s: 'Мудрость дня' }[q.t]}</span><span class="qbtns"><button type="button" class="ib" data-act="q-all" aria-label="Все цитаты" title="Все цитаты">${icon('book')}</button><button type="button" class="ib" data-act="q-copy" aria-label="Скопировать цитату">${icon('copy')}</button><button type="button" class="ib" data-act="q-next" aria-label="Другая цитата">${icon('repeat')}</button></span></div>
    <blockquote lang="ar" dir="rtl">${esc(q.ar)}</blockquote><p class="qru">${esc(q.ru)}</p><figcaption>${esc(q.src)} · смысловой перевод</figcaption></figure>`;
}
function routinesBlock(d) {
  const rs = routinesOn(d), t = today();
  if (!st.routines.size) return `<section class="rblock"><div class="rhead"><h2>Задачи на каждый день</h2></div><p class="hint" style="margin-bottom:10px">Дела без точного времени, которые повторяются: «Повторить урок», «10 новых слов», «Страница Корана». Отмечаешь галочкой — приложение считает серию дней.</p><button type="button" class="btn sm pri" data-act="r-new">${icon('plus')}Добавить задачу</button></section>`;
  const done = rs.filter(r => isChecked(r.id, d)).length;
  const items = rs.map(r => {
    const c = isChecked(r.id, d), sk = routineStreak(r), fut = d > t;
    return `<button type="button" class="rit${c ? ' on' : ''}${st.pop === 'r:' + r.id ? ' pop' : ''}" data-act="r-check" data-id="${esc(r.id)}" style="--c:${colorOf(r.catId)}" aria-pressed="${c}"${fut ? ' disabled title="Отметить можно в этот день"' : ''}><span class="box">${icon('check')}</span><span class="rt" dir="auto">${esc(r.title)}</span>${r.time ? `<small>${esc(r.time)}</small>` : ''}${sk > 1 ? `<small class="sk" title="Серия дней">${icon('flame')}${sk}</small>` : ''}</button>`;
  }).join('');
  return `<section class="rblock"><div class="rhead"><h2>Задачи дня ${rs.length ? `<span class="cnt">${done}/${rs.length}</span>` : ''}</h2><button type="button" class="btn sm ghost" data-act="r-manage">${icon('prefs')}Настроить</button></div>${rs.length ? `<div class="rlist">${items}</div>` : '<p class="hint">На этот день задач по расписанию нет.</p>'}</section>`;
}
function prevDayWithSessions(d) {
  for (let i = 1; i <= 14; i++) { const x = addDays(d, -i); if (sessionsOn(x).length) return x; }
  return null;
}
function emptyDay(d) {
  const prev = prevDayWithSessions(d), t = today();
  return `<div class="empty"><h3>${d < t ? 'В этот день ничего не записано' : 'План на день пока пуст'}</h3>
    <p class="muted">Добавь уроки, домашку и всё, что хочешь успеть. К каждому занятию можно прикрепить ссылки и фото.</p>
    <div class="acts"><button type="button" class="btn pri" data-act="new">${icon('plus')}Добавить занятие</button>
    ${prev ? `<button type="button" class="btn" data-act="copy-day" data-from="${prev}">${icon('copy')}Повторить план за ${esc(shortD(prev))}</button>` : ''}</div></div>`;
}
function qaPanel(d) {
  const cs = activeCourses();
  if (!cs.length) return `<section class="panel"><h2>Быстро добавить</h2><p class="hint">Заведи курсы или плейлисты (например, «Нахв» или «Python с нуля») — здесь появятся кнопки «следующий урок».</p><p style="margin-top:10px"><a class="btn sm" href="#courses">${icon('book')}К курсам</a></p></section>`;
  return `<section class="panel"><h2>Следующий урок</h2><div class="qa">${cs.slice(0, 8).map(c => `<button type="button" data-act="qa" data-course="${esc(c.id)}" style="--c:${colorOf(c.catId)}"><i class="dot"></i><span dir="auto">${esc(c.name)}</span><small>урок ${nextLesson(c)}</small></button>`).join('')}</div></section>`;
}
function calPanel() {
  const [y, m] = st.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7, n = new Date(y, m, 0).getDate(), t = today();
  const info = new Map();
  for (const s of st.sessions.values()) {
    if (!s.date.startsWith(st.calMonth) || s.status === 'skip') continue;
    const x = info.get(s.date) || { a: 0, d: 0 }; x.a++; if (s.status === 'done') x.d++; info.set(s.date, x);
  }
  let cells = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(w => `<span class="h">${w}</span>`).join('') + '<span></span>'.repeat(off);
  for (let i = 1; i <= n; i++) {
    const ds = `${y}-${pad(m)}-${pad(i)}`, x = info.get(ds);
    cells += `<button type="button" data-act="pick" data-date="${ds}" class="${ds === st.date ? 'sel ' : ''}${ds === t ? 'today ' : ''}${x ? 'has ' : ''}${x && x.d === x.a ? 'full' : ''}" aria-label="${esc(F.full.format(parse(ds)))}${x ? `, занятий: ${x.a}` : ''}">${i}</button>`;
  }
  return `<section class="panel"><div class="calh"><b>${esc(cap(F.month.format(first)))}</b><button type="button" class="ib" data-act="cal-prev" aria-label="Предыдущий месяц">${icon('left')}</button><button type="button" class="ib" data-act="cal-next" aria-label="Следующий месяц">${icon('right')}</button></div><div class="cal">${cells}</div></section>`;
}

/* ---------- Курсы ---------- */
function viewCourses() {
  const all = [...st.courses.values()];
  const act = activeCourses(), arch = all.filter(c => c.archived);
  const body = act.length ? `<div class="grid">${act.map(courseCard).join('')}</div>`
    : `<div class="empty" style="margin:20px 0"><h3>Пока нет курсов</h3><p class="muted">Курс — это серия уроков: плейлист на YouTube, книга по сарфу, курс по Python. Приложение запомнит, на каком уроке ты остановился, и подскажет следующий.</p><div class="acts"><button type="button" class="btn pri" data-act="course-new">${icon('plus')}Добавить курс</button></div></div>`;
  return `<section class="phead"><div class="wrap"><div class="hero"><div><h1>Курсы и плейлисты</h1><p>Прогресс по урокам: что пройдено и какой урок следующий.</p></div><button type="button" class="btn light" data-act="course-new">${icon('plus')}Новый курс</button></div></div></section>
    <div class="wrap">${body}${arch.length ? `<details class="arch"><summary>Завершённые (${arch.length})</summary><div class="grid">${arch.map(courseCard).join('')}</div></details>` : ''}</div>`;
}
function courseCard(c) {
  const cat = catOf(c.catId), p = courseProgress(c), n = nextLesson(c), last = lastDone(c), src = safeUrl(c.source);
  const pct = c.total ? Math.min(100, Math.round(p / c.total * 100)) : null;
  return `<article class="course" style="--c:${colorOf(c.catId)}">
    <div class="top"><span class="chip">${esc(cat.name)}</span><span>${c.archived ? '<span class="tag">завершён</span> ' : ''}</span></div>
    <h3 dir="auto">${esc(c.name)}</h3>
    <div class="big">${p}<small>${c.total ? ` из ${c.total} ${plural(c.total, 'урока', 'уроков', 'уроков')}` : ` ${plural(p, 'урок пройден', 'урока пройдено', 'уроков пройдено')}`}</small></div>
    ${pct != null ? `<div class="cbar" role="progressbar" aria-label="Прогресс курса" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>` : ''}
    <p class="hint">${last ? `Последний урок: ${esc(shortD(last.date))}` : 'Пока нет отмеченных уроков'}${c.total && p >= c.total ? ' · курс пройден' : ''}</p>
    ${src ? `<a class="srclink" href="${esc(src)}" target="_blank" rel="noopener">${icon('play')}${esc(hostLabel(src))}</a>` : ''}
    <div class="acts"><button type="button" class="btn sm pri" data-act="qa" data-course="${esc(c.id)}" data-date="${today()}">${icon('plus')}Урок ${n} на сегодня</button><button type="button" class="btn sm" data-act="course-edit" data-id="${esc(c.id)}">${icon('edit')}Изменить</button></div>
  </article>`;
}

/* ---------- Журнал ---------- */
function streaks() {
  const dates = [...new Set([...st.sessions.values()].filter(s => s.status === 'done').map(s => s.date))].sort();
  const set = new Set(dates);
  let d = today(); if (!set.has(d)) d = addDays(d, -1);
  let cur = 0; while (set.has(d)) { cur++; d = addDays(d, -1); }
  let best = 0, run = 0, prev = null;
  for (const x of dates) { run = prev && addDays(prev, 1) === x ? run + 1 : 1; best = Math.max(best, run); prev = x; }
  return { cur, best };
}
function viewJournal() {
  const t = today(), n = st.range === 'all' ? null : +st.range;
  const all = [...st.sessions.values()];
  const from = n ? addDays(t, -(n - 1)) : (all.map(s => s.date).sort()[0] || t);
  const inR = all.filter(s => s.date >= from && s.date <= t);
  const done = inR.filter(s => s.status === 'done'), planned = inR.filter(s => s.status !== 'skip');
  const total = done.reduce((a, s) => a + (durOf(s) || 0), 0);
  const days = Math.max(1, Math.round((parse(t) - parse(from)) / 864e5) + 1);
  const { cur, best } = streaks();
  const byCat = new Map();
  for (const s of done) { const x = byCat.get(s.catId) || { m: 0, n: 0 }; x.m += durOf(s) || 0; x.n++; byCat.set(s.catId, x); }
  const maxM = Math.max(1, ...[...byCat.values()].map(x => x.m));
  const catRows = [...byCat].sort((a, b) => b[1].m - a[1].m).map(([id, x]) =>
    `<div class="hrow" style="--c:${colorOf(id)}"><span>${esc(catOf(id).name)}</span><span class="t"><i style="width:${Math.max(2, x.m / maxM * 100)}%"></i></span><em>${fmtDur(x.m)} · ${x.n}</em></div>`).join('');

  let cols = '';
  if (n) {
    const ds = Array.from({ length: n }, (_, i) => addDays(from, i));
    const per = ds.map(x => { const m = new Map(); let sum = 0; for (const s of done) if (s.date === x) { const v = durOf(s) || 15; m.set(s.catId, (m.get(s.catId) || 0) + v); sum += v; } return { x, m, sum }; });
    const mx = Math.max(60, ...per.map(p => p.sum));
    cols = `<div class="cols">${per.map(p => `<button type="button" class="col${p.x === st.date ? ' sel' : ''}" data-act="pick" data-date="${p.x}" aria-label="${esc(F.full.format(parse(p.x)))}: ${p.sum ? fmtDur(p.sum) : 'ничего'}"><span class="stk" style="height:${p.sum / mx * 100}%">${[...p.m].map(([id, v]) => `<i style="--c:${colorOf(id)};flex:${v} 1 0"></i>`).join('')}</span></button>`).join('')}</div>
      <div class="collab">${per.map((p, i) => `<span>${n <= 7 ? WD[parse(p.x).getDay()] : (i % 5 === 0 || i === n - 1 ? parse(p.x).getDate() : '')}</span>`).join('')}</div>
      <div class="legend">${st.cats.filter(c => byCat.has(c.id)).map(c => `<span class="chip" style="--c:${colorOf(c.id)}">${esc(c.name)}</span>`).join('')}</div>`;
  }
  const rlist = [...st.routines.values()].filter(r => !r.archived);
  let rSched = 0, rDone = 0;
  const rRows = rlist.map(r => {
    let sch = 0, dn = 0;
    const f = r.from && r.from > from ? r.from : from;
    for (let x = f, g = 0; x <= t && g < 2000; x = addDays(x, 1), g++) if (r.days.includes(parse(x).getDay())) { sch++; if (isChecked(r.id, x)) dn++; }
    rSched += sch; rDone += dn;
    return `<div class="hrow" style="--c:${colorOf(r.catId)}"><span dir="auto">${esc(r.title)}</span><span class="t"><i style="width:${sch ? dn / sch * 100 : 0}%"></i></span><em>${dn}/${sch} · ${icon('flame')}${routineStreak(r)}</em></div>`;
  }).join('');
  const cs = activeCourses();
  const courseRows = cs.map(c => { const p = courseProgress(c); return `<div class="hrow" style="--c:${colorOf(c.catId)}"><span dir="auto">${esc(c.name)}</span><span class="t"><i style="width:${c.total ? Math.min(100, p / c.total * 100) : 0}%"></i></span><em>${p}${c.total ? ' / ' + c.total : ''}</em></div>`; }).join('');

  const hist = done.sort((a, b) => b.date.localeCompare(a.date) || (toMin(b.start) ?? 0) - (toMin(a.start) ?? 0));
  let h = '', last = null;
  for (const s of hist.slice(0, st.histLimit)) {
    if (s.date !== last) { h += `<h4>${esc(cap(F.full.format(parse(s.date))))}</h4>`; last = s.date; }
    const dd = durOf(s);
    h += `<button type="button" class="hitem" data-act="open-s" data-id="${esc(s.id)}" style="--c:${colorOf(s.catId)}"><i class="dot"></i><span dir="auto">${esc(s.title)}</span><em>${dd ? fmtDur(dd) : ''}</em></button>`;
  }
  const rangeBtns = [['7', '7 дней'], ['30', '30 дней'], ['all', 'Всё время']].map(([v, l]) => `<button type="button" data-act="range" data-v="${v}" aria-pressed="${st.range === v}">${l}</button>`).join('');

  return `<section class="phead"><div class="wrap"><div class="hero"><div><h1>Журнал</h1><p>Что сделано и сколько времени ушло на каждое направление.</p></div><div class="seg" style="background:rgb(255 255 255/.12)">${rangeBtns}</div></div></div></section>
  <div class="wrap">
    <section class="sec"><div class="tiles">
      <div class="tile acc"><b>${fmtDur(total)}</b><span>на учёбу${n ? ` за ${n} ${plural(n, 'день', 'дня', 'дней')}` : ' за всё время'}</span></div>
      <div class="tile"><b>${done.length}</b><span>из ${planned.length} ${plural(planned.length, 'занятия', 'занятий', 'занятий')} сделано</span></div>
      <div class="tile"><b>${cur}</b><span>${plural(cur, 'день', 'дня', 'дней')} подряд, рекорд: ${best}</span></div>
      <div class="tile"><b>${fmtDur(total / days)}</b><span>в среднем за день</span></div>
      ${rSched ? `<div class="tile"><b>${Math.round(rDone / rSched * 100)}%</b><span>ежедневных задач выполнено</span></div>` : ''}
    </div></section>
    ${n ? `<section class="sec"><h2>По дням</h2>${done.length ? cols : '<p class="muted">За этот период ещё нет отмеченных занятий.</p>'}</section>` : ''}
    <section class="sec"><h2>По направлениям</h2>${catRows ? `<div class="hrows">${catRows}</div>` : '<p class="muted">Отмечай занятия галочкой — здесь появится, сколько времени ушло на арабский, программирование и школу.</p>'}</section>
    ${rRows ? `<section class="sec"><h2>Ежедневные задачи</h2><div class="hrows">${rRows}</div></section>` : ''}
    ${courseRows ? `<section class="sec"><h2>Курсы</h2><div class="hrows">${courseRows}</div></section>` : ''}
    <section class="sec hist"><h2>Что сделано</h2>${h || '<p class="muted">Пока пусто.</p>'}${hist.length > st.histLimit ? `<button type="button" class="btn" data-act="more-hist">Показать ещё</button>` : ''}</section>
  </div>`;
}

/* ---------- Поиск и материалы ---------- */
function viewFind() {
  const chips = [['all', 'Все', null], ...st.cats.map(c => [c.id, c.name, colorOf(c.id)])].map(([v, l, c]) =>
    `<button type="button" data-act="link-cat" data-v="${esc(v)}" aria-pressed="${st.linkCat === v}"${c ? ` style="--c:${c}"` : ''}>${c ? '<i class="dot"></i>' : ''}${esc(l)}</button>`).join('');
  return `<section class="phead"><div class="wrap"><div class="hero" style="display:block"><h1>Материалы и поиск</h1><p>Все ссылки на уроки в одном месте. Ищи по названию, заметкам и ссылкам.</p>
    <label class="search">${icon('search')}<input type="search" id="q" placeholder="Например: сарф, циклы, алгебра" value="${esc(st.q)}" autocomplete="off" dir="auto" aria-label="Поиск"></label></div></div></section>
    <div class="wrap"><div class="fbar"><div class="seg">${chips}</div></div><div id="fres"></div></div>`;
}
function findResults() {
  const box = $('#fres'); if (!box) return;
  const q = st.q.trim().toLowerCase(), terms = q.split(/\s+/).filter(Boolean);
  const pool = [...st.sessions.values()].filter(s => st.linkCat === 'all' || s.catId === st.linkCat);
  if (terms.length) {
    const hits = pool.filter(s => {
      const co = s.courseId && st.courses.get(s.courseId);
      const hay = [s.title, s.notes, co?.name, catOf(s.catId).name, ...(s.links || []).flatMap(l => [l.label, l.url])].join(' ').toLowerCase();
      return terms.every(t => hay.includes(t));
    }).sort((a, b) => b.date.localeCompare(a.date));
    box.innerHTML = `<p class="hint" style="margin:12px 0">Найдено: ${hits.length}</p><div class="list" style="padding-bottom:24px">${hits.slice(0, 100).map(s => card(s, { date: true })).join('') || '<div class="empty"><h3>Ничего не нашлось</h3><p class="muted">Попробуй другое слово или убери фильтр категории.</p></div>'}</div>`;
  } else {
    const seen = new Set(), rows = [];
    for (const s of pool.sort((a, b) => b.date.localeCompare(a.date))) for (const l of s.links || []) {
      const u = safeUrl(l.url); if (!u || seen.has(u)) continue; seen.add(u); rows.push({ l, u, s });
    }
    for (const c of st.courses.values()) { const u = safeUrl(c.source); if (u && !seen.has(u) && (st.linkCat === 'all' || c.catId === st.linkCat)) { seen.add(u); rows.push({ l: { label: c.name }, u, c }); } }
    box.innerHTML = rows.length ? `<div class="links">${rows.slice(0, 200).map(r => `<div class="lrow">${linkThumb(r.u)}<div class="lt"><a class="ttl" href="${esc(r.u)}" target="_blank" rel="noopener" dir="auto">${esc(r.l.label || hostLabel(r.u))}</a><small>${esc(hostLabel(r.u))}</small>${r.s ? `<button type="button" class="from" data-act="open-s" data-id="${esc(r.s.id)}">${esc(r.s.title)} · ${esc(shortD(r.s.date))}</button>` : '<small>Источник курса</small>'}</div></div>`).join('')}</div>`
      : `<div class="empty" style="margin:12px 0 24px"><h3>Ссылок пока нет</h3><p class="muted">Добавляй ссылки на уроки YouTube в карточку занятия — они соберутся здесь.</p></div>`;
  }
  hydrate(box);
}

/* ---------- Настройки ---------- */
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function viewPrefs() {
  const th = [['system', 'Авто', 'prefs'], ['light', 'Светлая', 'sun'], ['dark', 'Тёмная', 'moon']].map(([v, l, i]) => `<button type="button" data-act="theme" data-v="${v}" aria-pressed="${st.settings.theme === v}">${icon(i)}${l}</button>`).join('');
  const used = id => [...st.sessions.values()].some(s => s.catId === id) || [...st.courses.values()].some(c => c.catId === id);
  const cats = st.cats.map(c => `<div class="catrow"><input type="color" value="${isHex(c.color) ? c.color : '#8a948f'}" data-cat-color="${esc(c.id)}" aria-label="Цвет категории ${esc(c.name)}"><input type="text" value="${esc(c.name)}" data-cat-name="${esc(c.id)}" aria-label="Название категории" maxlength="40"><button type="button" class="ib" data-act="cat-del" data-id="${esc(c.id)}" aria-label="Удалить категорию ${esc(c.name)}" title="${used(c.id) ? 'Используется — занятия перейдут в другую категорию' : 'Удалить'}"${st.cats.length < 2 ? ' disabled' : ''}>${icon('trash')}</button></div>`).join('');
  let install;
  if (isStandalone()) install = `<p>${icon('check')} Приложение уже установлено и открыто как отдельное окно.</p>`;
  else install = `${st.installEvt ? `<p style="margin-bottom:10px"><button type="button" class="btn pri" data-act="install">${icon('install')}Установить Yawmi</button></p>` : ''}
    <ol class="steps"><li><b>iPhone / iPad (Safari):</b> «Поделиться» → «На экран „Домой“».</li><li><b>Android (Chrome):</b> меню ⋮ → «Установить приложение» или «Добавить на гл. экран».</li><li><b>ПК (Chrome, Edge):</b> значок установки справа в адресной строке или меню → «Установить Yawmi».</li></ol>
    ${inFrame ? '<p class="hint" style="margin-top:10px">Сейчас открыт предпросмотр. Установка станет доступна, когда приложение будет на твоём сайте (этап «выложить»).</p>' : isIOS() ? '<p class="hint" style="margin-top:10px">На iPhone установка возможна только через Safari.</p>' : ''}`;
  return `<section class="phead"><div class="wrap"><div class="hero"><div><h1>Настройки</h1><p>Тема, категории, установка и резервная копия.</p></div></div></div></section>
  <div class="wrap prefs">
    <section class="sec"><h2>Тема</h2><div class="seg">${th}</div></section>
    <section class="sec"><h2>Цитата дня</h2><label class="switch"><input type="checkbox" id="q-show"${st.settings.showQuote ? ' checked' : ''}>Показывать аят или хадис дня на главном экране</label><label class="switch"><input type="checkbox" id="q-ilm"${st.settings.onlyIlm ? ' checked' : ''}>Только о знании и учёбе</label><p class="hint" style="margin:6px 0 12px">${(() => { const na = QUOTES.filter(q => q.t === 'a').length, nh = QUOTES.filter(q => q.t === 'h').length; return `В подборке ${QUOTES.length} цитат: ${na} ${plural(na, 'аят', 'аята', 'аятов')}, ${nh} ${plural(nh, 'хадис', 'хадиса', 'хадисов')} и изречения; о знании — ${QUOTES.filter(q => q.k).length}.`; })()}</p><button type="button" class="btn sm" data-act="q-all">${icon('book')}Открыть все цитаты</button></section>
    <section class="sec"><h2>Ежедневные задачи</h2><p class="hint" style="margin-bottom:12px">${st.routines.size ? `Задач: ${st.routines.size}.` : 'Пока нет задач.'} Это дела без точного времени: каждый день или по выбранным дням недели.</p><div class="acts"><button type="button" class="btn" data-act="r-manage">${icon('repeat')}Открыть список</button><button type="button" class="btn" data-act="r-new">${icon('plus')}Новая задача</button></div></section>
    <section class="sec"><h2>Уведомления</h2>${notifyPrefs()}</section>
    <section class="sec"><h2>Категории</h2>${cats}<button type="button" class="btn sm" data-act="cat-add">${icon('plus')}Добавить категорию</button></section>
    <section class="sec"><h2>Установить на телефон и ПК</h2>${install}</section>
    <section class="sec"><h2>Данные</h2>
      <p class="hint" id="storeInfo" style="margin-bottom:12px">${S.persistent ? 'Данные хранятся на этом устройстве.' : 'Внимание: здесь браузер не даёт сохранять данные — после закрытия вкладки они пропадут.'}</p>
      <div class="acts"><button type="button" class="btn" data-act="export">${icon('down')}Скачать резервную копию</button>
      <label class="btn">${icon('up')}Загрузить копию<input type="file" accept="application/json,.json" id="importFile" class="vh"></label>
      <button type="button" class="btn danger" data-act="wipe">${icon('trash')}Удалить все данные</button></div>
      <p class="hint" style="margin-top:12px">Синхронизация между телефоном и ПК появится на следующем этапе. Пока переносить данные можно резервной копией.</p></section>
    <section class="sec"><h2>Горячие клавиши (ПК)</h2><p class="hint"><span class="kbd">N</span> новое занятие · <span class="kbd">T</span> сегодня · <span class="kbd">←</span> <span class="kbd">→</span> день назад/вперёд · <span class="kbd">/</span> поиск · <span class="kbd">1</span>–<span class="kbd">5</span> разделы · <span class="kbd">Esc</span> закрыть</p></section>
    <section class="sec"><h2>О приложении</h2><p class="hint">Yawmi 1.3 · <span lang="ar" dir="rtl">يومي</span> — «мой день». Работает без интернета после первой загрузки.</p></section>
  </div>`;
}
function notifyPrefs() {
  const N = st.settings.notify;
  const opt = (v, l) => `<option value="${v}"${+N.before === v ? ' selected' : ''}>${l}</option>`;
  let sys;
  if (!('Notification' in self)) sys = isIOS() && !isStandalone() ? 'На iPhone системные уведомления работают только у приложения, установленного на экран «Домой» (iOS 16.4+).' : 'Этот браузер не поддерживает системные уведомления.';
  else if (Notification.permission === 'granted') sys = '';
  else if (Notification.permission === 'denied') sys = 'Системные уведомления запрещены для этого сайта в настройках браузера. Разреши их там — значок замка слева от адреса.';
  else sys = null;
  const where = inFrame ? 'Сейчас открыт предпросмотр внутри Claude: здесь браузер не даёт системные уведомления. Напоминания внутри приложения работают.'
    : location.protocol === 'file:' ? 'Приложение открыто как файл: системные уведомления так не работают. Напоминания внутри приложения работают.' : '';
  return `<label class="switch"><input type="checkbox" id="n-on"${N.on ? ' checked' : ''}>Напоминания включены</label>
    <div class="nrow">
      <label class="f"><span>О занятии</span><select id="n-before">${opt(0, 'В момент начала')}${opt(5, 'За 5 минут')}${opt(10, 'За 10 минут')}${opt(15, 'За 15 минут')}${opt(30, 'За 30 минут')}</select></label>
      <label class="f"><span>Утренний план</span><input type="time" id="n-morning" value="${esc(N.morning)}"></label>
      <label class="f"><span>Вечерний итог</span><input type="time" id="n-evening" value="${esc(N.evening)}"></label>
    </div>
    <p class="hint" style="margin-top:10px">Пустое время — напоминание выключено. Время для задач ставится в самой задаче.</p>
    <p style="margin-top:12px"><button type="button" class="btn sm" data-act="n-test">${icon('clock')}Проверить напоминание</button></p>
    <div class="ncard"><b>Системные уведомления</b>
      ${sys === '' ? `<p class="okline">${icon('check')}Включены: напоминания придут, даже когда приложение свёрнуто.</p>`
        : sys === null ? `<p class="hint">Чтобы напоминания приходили, когда Yawmi свёрнуто, разреши уведомления.</p><button type="button" class="btn pri sm" data-act="n-enable">${icon('clock')}Разрешить уведомления</button>`
        : `<p class="hint">${esc(sys)}</p>`}
      ${where ? `<p class="hint">${esc(where)}</p>` : ''}
      <p class="hint">Когда приложение открыто, напоминание появляется вверху экрана со звуком и вибрацией. Когда свёрнуто — приходит системное уведомление. Если приложение закрыто полностью, нужен push-сервер — его добавим вместе с синхронизацией.</p>
    </div>`;
}
async function storageInfo() {
  const el = $('#storeInfo'); if (!el || !S.persistent) return;
  try {
    const e = await navigator.storage?.estimate?.(); if (!e) return;
    const mb = x => (x / 1048576).toFixed(x < 10485760 ? 1 : 0);
    const persisted = await navigator.storage?.persisted?.();
    el.textContent = `Данные хранятся на этом устройстве · занято ${mb(e.usage || 0)} МБ${persisted ? ' · защищены от автоочистки' : ''}.`;
  } catch {}
}

/* ================= редактор занятия ================= */
function recentTitles() {
  const seen = new Set();
  return [...st.sessions.values()].sort((a, b) => b.updatedAt - a.updatedAt).map(s => s.title).filter(t => t && !seen.has(t) && seen.add(t)).slice(0, 30);
}
function openEditor(id, preset = {}, restore = null) {
  const orig = id ? st.sessions.get(id) : null;
  if (id && !orig) return;
  const d = restore ? restore.d : orig ? structuredClone(orig) : newSession({ date: st.date, start: suggestStart(st.date), ...preset });
  if (!restore && !orig && d.start && !d.end) d.end = endAfter(d.start, 45);
  ed = { d, isNew: restore ? restore.isNew : !orig, added: new Set(restore?.added || []), removed: new Set(restore?.removed || []),
    repeat: restore?.repeat || 'none', until: restore?.until || addDays(d.date, 27), repDays: restore?.repDays || [parse(d.date).getDay()], dirty: !!restore, saved: false };
  dlg.dataset.kind = 'session';
  renderEditor();
  if (!dlg.open) dlg.showModal();
  if (ed.isNew && matchMedia('(min-width:720px)').matches) $('#e-title', dlg)?.focus();
}
function renderEditor() {
  const d = ed.d;
  const courses = [...st.courses.values()].filter(c => !c.archived || c.id === d.courseId).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const rep = [['none', 'Не повторять'], ['daily', 'Каждый день'], ['weekdays', 'По будням (пн–пт)'], ['weekly', 'Каждую неделю'], ['days', 'По выбранным дням']];
  dlg.innerHTML = `<div class="sh-h"><h2 id="dlgTitle">${ed.isNew ? 'Новое занятие' : 'Занятие'}</h2><button type="button" class="ib" data-e="close" aria-label="Закрыть">${icon('x')}</button></div>
  <div class="sh-b">
    <label class="f"><span>Что будешь делать</span><input type="text" class="title-in" id="e-title" value="${esc(d.title)}" placeholder="Например: Нахв — урок 15" dir="auto" autocomplete="off" list="e-titles" maxlength="200"></label>
    <datalist id="e-titles">${recentTitles().map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <div class="f"><span class="lbl" id="l-cat">Направление</span><div class="seg" id="e-cats" role="group" aria-labelledby="l-cat">${st.cats.map(c => `<button type="button" data-cat="${esc(c.id)}" aria-pressed="${c.id === d.catId}" style="--c:${colorOf(c.id)}"><i class="dot"></i>${esc(c.name)}</button>`).join('')}</div></div>
    <div class="row">
      <label class="f"><span>Курс / плейлист</span><select id="e-course"><option value="">Без курса</option>${courses.map(c => `<option value="${esc(c.id)}"${c.id === d.courseId ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new">+ Новый курс…</option></select></label>
      <label class="f${d.courseId ? '' : ' hide'}" id="e-lesson-w"><span>Номер урока</span><input type="number" id="e-lesson" min="1" max="9999" inputmode="numeric" value="${d.lessonNo ?? ''}"></label>
    </div>
    <div class="row">
      <label class="f"><span>Дата</span><input type="date" id="e-date" value="${esc(d.date)}" required></label>
      <label class="f"><span>Начало</span><input type="time" id="e-start" value="${esc(d.start)}"></label>
      <label class="f"><span>Конец</span><input type="time" id="e-end" value="${esc(d.end)}"></label>
    </div>
    <p class="hint" id="e-durhint" style="margin-top:-8px"></p>
    <div class="f"><span class="lbl" id="l-st">Статус</span><div class="seg" id="e-status" role="group" aria-labelledby="l-st">${[['plan', 'Запланировано'], ['done', 'Сделано'], ['skip', 'Пропущено']].map(([v, t]) => `<button type="button" data-status="${v}" aria-pressed="${d.status === v}">${t}</button>`).join('')}</div></div>
    <label class="f${d.status === 'done' ? '' : ' hide'}" id="e-min-w"><span>Сколько минут ушло на самом деле</span><input type="number" id="e-min" min="1" max="1440" inputmode="numeric" value="${d.minutes ?? ''}" placeholder="Например, 40"></label>
    <div class="f"><span class="lbl">Ссылки на уроки и материалы</span><div class="lk" id="e-links"></div>
      <div class="lkadd"><input type="url" id="e-url" placeholder="Вставь ссылку: YouTube, сайт, документ" inputmode="url" autocomplete="off" aria-label="Ссылка"><button type="button" class="btn" data-e="link-add">${icon('plus')}Добавить</button>
      <input type="text" class="lab" id="e-ulabel" placeholder="Подпись, необязательно: «Урок 15 — хабар и мубтада»" dir="auto" aria-label="Подпись к ссылке" maxlength="120"></div>
      <p class="err hide" id="e-urlerr"></p></div>
    <div class="f"><span class="lbl">Фото: конспект, тетрадь, задание</span><div class="phs" id="e-photos"></div><p class="hint hide" id="e-phstat" role="status"></p></div>
    <label class="f"><span>Заметки</span><textarea id="e-notes" dir="auto" placeholder="Что понял, что повторить, новые слова…" maxlength="20000">${esc(d.notes)}</textarea></label>
    ${ed.isNew ? `<div class="row"><label class="f"><span>Повторять</span><select id="e-rep">${rep.map(([v, t]) => `<option value="${v}"${ed.repeat === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label class="f${ed.repeat === 'none' ? ' hide' : ''}" id="e-until-w"><span>До какого числа</span><input type="date" id="e-until" value="${esc(ed.until)}"></label></div>
    <div class="f${ed.repeat === 'days' ? '' : ' hide'}" id="e-days-w"><span class="lbl">Дни недели</span><div class="days" id="e-days">${WEEK.map(x => `<button type="button" data-rday="${x}" aria-pressed="${ed.repDays.includes(x)}">${WDS[x]}</button>`).join('')}</div></div>` : ''}
    ${!ed.isNew && d.seriesId ? `<p class="hint">${icon('repeat')} Это занятие из повторяющейся серии.</p>` : ''}
    <p class="err hide" id="e-err" role="alert"></p>
  </div>
  <div class="sh-f">${ed.isNew ? '' : `<button type="button" class="ib" data-e="delete" aria-label="Удалить занятие" title="Удалить">${icon('trash')}</button><button type="button" class="btn sm ghost" data-e="tomorrow">${icon('next')}На след. день</button><button type="button" class="btn sm ghost" data-e="dup">${icon('copy')}Копия</button>`}
    <span class="sp"></span><button type="button" class="btn" data-e="close">Отмена</button><button type="button" class="btn pri" data-e="save">${icon('check')}Сохранить</button></div>`;
  renderLinks(); renderPhotos(); updDur();
}
function renderLinks() {
  const box = $('#e-links', dlg);
  box.innerHTML = ed.d.links.map(l => { const u = safeUrl(l.url); return u ? `<div class="lki">${linkThumb(u)}<a href="${esc(u)}" target="_blank" rel="noopener" dir="auto">${esc(l.label || hostLabel(u))}<small>${esc(hostLabel(u))}</small></a><button type="button" class="ib" data-e="link-rm" data-id="${esc(l.id)}" aria-label="Убрать ссылку">${icon('x')}</button></div>` : ''; }).join('');
  hydrate(box);
}
function renderPhotos() {
  const box = $('#e-photos', dlg);
  box.innerHTML = ed.d.photos.map((p, i) => `<div class="phi"><button type="button" class="v" data-e="ph-view" data-i="${i}" aria-label="Открыть фото ${i + 1}"><img data-photo="${esc(p)}" alt=""></button><button type="button" class="rm" data-e="ph-rm" data-id="${esc(p)}" aria-label="Убрать фото ${i + 1}">${icon('x')}</button></div>`).join('')
    + `<label class="phadd">${icon('image')}<span>Добавить фото</span><input type="file" accept="image/*" multiple id="e-file"></label>`;
  hydrate(box);
}
function updDur() {
  const a = toMin(ed.d.start), b = toMin(ed.d.end), el = $('#e-durhint', dlg);
  el.textContent = a != null && b != null ? (b > a ? `Длительность: ${fmtDur(b - a)}` : 'Конец должен быть позже начала') : 'Время можно не указывать.';
  el.classList.toggle('err', a != null && b != null && b <= a);
}
function editorErr(msg) { const e = $('#e-err', dlg); e.textContent = msg; e.classList.toggle('hide', !msg); if (msg) e.scrollIntoView({ block: 'nearest' }); }
function addLink() {
  const inp = $('#e-url', dlg), lab = $('#e-ulabel', dlg), err = $('#e-urlerr', dlg);
  if (!inp.value.trim()) { inp.focus(); return; }
  const u = normUrl(inp.value);
  if (!u) { err.textContent = 'Это не похоже на ссылку. Нужен адрес вида https://…'; err.classList.remove('hide'); return; }
  err.classList.add('hide');
  if (ed.d.links.some(l => l.url === u)) { err.textContent = 'Эта ссылка уже добавлена'; err.classList.remove('hide'); return; }
  ed.d.links.push({ id: uid(), label: lab.value.trim().slice(0, 120), url: u });
  inp.value = ''; lab.value = ''; ed.dirty = true;
  renderLinks(); inp.focus();
}
async function addPhotos(files) {
  const stat = $('#e-phstat', dlg);
  let k = 0;
  for (const f of files) {
    if (f.type && !f.type.startsWith('image/')) continue;
    k++; stat.textContent = `Сжимаю фото ${k}…`; stat.classList.remove('hide');
    try {
      const { blob, w, h } = await compress(f);
      const id = uid();
      await S.put('photos', { id, blob, w, h, at: Date.now() });
      if (!ed) { await dropPhotos([id]); return; }
      ed.d.photos.push(id); ed.added.add(id); ed.dirty = true;
      renderPhotos();
    } catch (e) {
      console.error(e);
      stat.textContent = 'Не получилось открыть это фото. Попробуй JPG или PNG.';
      return;
    }
  }
  stat.classList.add('hide');
}
function seriesDates(start, rule, until, days = []) {
  const out = [], w0 = parse(start).getDay();
  for (let x = addDays(start, 1), i = 0; x <= until && i < 400; x = addDays(x, 1), i++) {
    const w = parse(x).getDay();
    if (rule === 'daily' || (rule === 'weekdays' && w > 0 && w < 6) || (rule === 'weekly' && w === w0) || (rule === 'days' && days.includes(w))) out.push(x);
    if (out.length >= 120) break;
  }
  return out;
}
async function saveEditor() {
  const d = ed.d;
  d.title = (d.title || '').trim();
  const co = d.courseId && st.courses.get(d.courseId);
  d.lessonNo = d.courseId && +d.lessonNo > 0 ? Math.round(+d.lessonNo) : null;
  if (!d.title) d.title = co ? autoTitle(co, d.lessonNo) : catOf(d.catId).name;
  if (!/^\d{4}-\d\d-\d\d$/.test(d.date)) return editorErr('Укажи дату');
  const a = toMin(d.start), b = toMin(d.end);
  if (!d.start) d.end = d.end || '';
  if (a != null && b != null && b <= a) return editorErr('Время окончания должно быть позже начала');
  if (b != null && a == null) return editorErr('Укажи время начала или убери время окончания');
  d.minutes = d.status === 'done' && +d.minutes > 0 ? Math.min(1440, Math.round(+d.minutes)) : null;
  d.doneAt = d.status === 'done' ? (d.doneAt || Date.now()) : null;
  const list = [d];
  if (ed.isNew && ed.repeat !== 'none') {
    if (!ed.until || ed.until <= d.date) return editorErr('Дата окончания повторов должна быть позже даты занятия');
    if (ed.repeat === 'days' && !ed.repDays.length) return editorErr('Выбери хотя бы один день недели');
    d.seriesId = uid();
    const wasAuto = co && d.title === autoTitle(co, d.lessonNo);
    seriesDates(d.date, ed.repeat, ed.until, ed.repDays).forEach((x, i) => {
      const n = d.lessonNo ? d.lessonNo + i + 1 : null;
      list.push(newSession({ date: x, start: d.start, end: d.end, title: wasAuto ? autoTitle(co, n) : d.title, catId: d.catId, courseId: d.courseId,
        lessonNo: n, links: d.links.map(l => ({ ...l, id: uid() })), seriesId: d.seriesId }));
    });
  }
  if (!(await saveSessions(list))) return;
  ed.saved = true;
  const removed = [...ed.removed];
  const wasNew = ed.isNew;
  closeDlg(true);
  if (removed.length) dropPhotos(removed);
  if (st.view === 'day' && d.date !== st.date && wasNew) { st.date = d.date; st.calMonth = d.date.slice(0, 7); }
  render();
  toast(list.length > 1 ? `Добавлено ${list.length} ${plural(list.length, 'занятие', 'занятия', 'занятий')}` : wasNew ? 'Занятие добавлено' : 'Сохранено');
}
function bindEditor() {
  dlg.addEventListener('input', e => {
    if (dlg.dataset.kind !== 'session' || !ed) return;
    const t = e.target, d = ed.d;
    const map = { 'e-title': 'title', 'e-date': 'date', 'e-start': 'start', 'e-end': 'end', 'e-notes': 'notes', 'e-lesson': 'lessonNo', 'e-min': 'minutes' };
    const prevStart = d.start;
    if (map[t.id]) { d[map[t.id]] = t.value; ed.dirty = true; }
    if (t.id === 'e-start' && t.value) {
      const a0 = toMin(prevStart), b0 = toMin(d.end), a1 = toMin(t.value);
      const dur = a0 != null && b0 != null && b0 > a0 ? b0 - a0 : 45;
      if (b0 == null || b0 <= a1 || a0 != null) { d.end = endAfter(t.value, dur); $('#e-end', dlg).value = d.end; }
    }
    if (t.id === 'e-start' || t.id === 'e-end') updDur();
    if (t.id === 'e-until') ed.until = t.value;
    if (t.id === 'e-lesson') {
      const co = d.courseId && st.courses.get(d.courseId), title = $('#e-title', dlg);
      if (co && /— урок \d*$/.test(d.title) && d.title.startsWith(co.name)) { d.title = autoTitle(co, +t.value || null); title.value = d.title; }
    }
    if (t.id !== 'e-url' && t.id !== 'e-ulabel') editorErr('');
  });
  dlg.addEventListener('change', e => {
    if (dlg.dataset.kind !== 'session' || !ed) return;
    const t = e.target, d = ed.d;
    if (t.id === 'e-course') {
      if (t.value === '__new') { t.value = d.courseId || ''; openCourse(null, { fromEditor: true, catId: d.catId }); return; }
      setCourse(t.value || null);
    }
    if (t.id === 'e-rep') { ed.repeat = t.value; $('#e-until-w', dlg).classList.toggle('hide', t.value === 'none'); $('#e-days-w', dlg).classList.toggle('hide', t.value !== 'days'); ed.dirty = true; }
    if (t.id === 'e-file' && t.files?.length) { const fs = [...t.files]; t.value = ''; addPhotos(fs); }
  });
  dlg.addEventListener('keydown', e => {
    if (dlg.dataset.kind !== 'session') return;
    if ((e.target.id === 'e-url' || e.target.id === 'e-ulabel') && e.key === 'Enter') { e.preventDefault(); addLink(); }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveEditor(); }
  });
}
function setCourse(cid) {
  const d = ed.d, old = d.courseId && st.courses.get(d.courseId), co = cid && st.courses.get(cid);
  const titleWasAuto = !d.title.trim() || (old && d.title === autoTitle(old, d.lessonNo));
  d.courseId = co ? co.id : null; ed.dirty = true;
  if (co) {
    d.catId = co.catId;
    d.lessonNo = nextLesson(co, d.id);
    if (titleWasAuto) d.title = autoTitle(co, d.lessonNo);
    const src = safeUrl(co.source);
    if (src && !d.links.some(l => l.url === src)) { d.links.push({ id: uid(), label: co.name, url: src }); renderLinks(); }
    if (d.start && toMin(d.end) == null) d.end = endAfter(d.start, co.dur || 45);
  } else { d.lessonNo = null; if (titleWasAuto) d.title = ''; }
  $('#e-title', dlg).value = d.title;
  $('#e-lesson', dlg).value = d.lessonNo ?? '';
  $('#e-lesson-w', dlg).classList.toggle('hide', !co);
  $('#e-end', dlg).value = d.end;
  $$('#e-cats button', dlg).forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === d.catId));
  updDur();
}

/* ================= редактор курса ================= */
function openCourse(id, opt = {}) {
  const orig = id && st.courses.get(id);
  const c = orig ? { ...orig } : { id: uid(), name: '', catId: opt.catId || st.cats[0]?.id, source: '', total: null, base: 0, dur: 45, notes: '', archived: false, createdAt: Date.now() };
  cd = { c, isNew: !orig, dirty: false, fromEditor: !!opt.fromEditor, prev: opt.fromEditor ? { kind: 'session' } : null };
  dlg.dataset.kind = 'course';
  dlg.innerHTML = `<div class="sh-h"><h2 id="dlgTitle">${cd.isNew ? 'Новый курс' : 'Курс'}</h2><button type="button" class="ib" data-c="close" aria-label="Закрыть">${icon('x')}</button></div>
  <div class="sh-b">
    <label class="f"><span>Название</span><input type="text" class="title-in" id="c-name" value="${esc(c.name)}" placeholder="Например: Нахв — аль-Аджуррумия" dir="auto" maxlength="120" autocomplete="off"></label>
    <div class="f"><span class="lbl" id="l-ccat">Направление</span><div class="seg" id="c-cats" role="group" aria-labelledby="l-ccat">${st.cats.map(x => `<button type="button" data-ccat="${esc(x.id)}" aria-pressed="${x.id === c.catId}" style="--c:${colorOf(x.id)}"><i class="dot"></i>${esc(x.name)}</button>`).join('')}</div></div>
    <label class="f"><span>Ссылка на плейлист, канал или курс</span><input type="url" id="c-src" value="${esc(c.source)}" placeholder="https://www.youtube.com/playlist?list=…" inputmode="url" autocomplete="off"></label>
    <div class="row">
      <label class="f"><span>Всего уроков</span><input type="number" id="c-total" min="1" max="9999" inputmode="numeric" value="${c.total ?? ''}" placeholder="Не знаю"></label>
      <label class="f"><span>Уже пройдено до этого</span><input type="number" id="c-base" min="0" max="9999" inputmode="numeric" value="${c.base || 0}"></label>
      <label class="f"><span>Урок длится, мин</span><input type="number" id="c-dur" min="5" max="600" inputmode="numeric" value="${c.dur || 45}"></label>
    </div>
    <label class="f"><span>Заметки о курсе</span><textarea id="c-notes" dir="auto" placeholder="Учитель, книга, порядок тем…" maxlength="5000">${esc(c.notes)}</textarea></label>
    ${cd.isNew ? '' : `<label style="display:flex;gap:10px;align-items:center;min-height:44px;font-weight:600"><input type="checkbox" id="c-arch"${c.archived ? ' checked' : ''} style="width:22px;height:22px">Курс завершён (убрать в архив)</label>`}
    <p class="err hide" id="c-err" role="alert"></p>
  </div>
  <div class="sh-f">${cd.isNew ? '' : `<button type="button" class="ib" data-c="delete" aria-label="Удалить курс">${icon('trash')}</button>`}<span class="sp"></span><button type="button" class="btn" data-c="close">Отмена</button><button type="button" class="btn pri" data-c="save">${icon('check')}Сохранить</button></div>`;
  if (!dlg.open) dlg.showModal();
  if (matchMedia('(min-width:720px)').matches) $('#c-name', dlg).focus();
}
async function saveCourseEditor() {
  const c = cd.c, err = $('#c-err', dlg);
  c.name = $('#c-name', dlg).value.trim();
  if (!c.name) { err.textContent = 'Напиши название курса'; err.classList.remove('hide'); return; }
  const srcRaw = $('#c-src', dlg).value.trim();
  c.source = srcRaw ? normUrl(srcRaw) : '';
  if (srcRaw && !c.source) { err.textContent = 'Ссылка должна начинаться с https://'; err.classList.remove('hide'); return; }
  const num = (v, min) => { const n = Math.round(+v); return v !== '' && n >= min ? n : null; };
  c.total = num($('#c-total', dlg).value, 1);
  c.base = num($('#c-base', dlg).value, 0) || 0;
  c.dur = num($('#c-dur', dlg).value, 5) || 45;
  c.notes = $('#c-notes', dlg).value;
  c.archived = !!$('#c-arch', dlg)?.checked;
  if (!(await saveCourse(c))) return;
  const back = cd.fromEditor && ed;
  cd = null;
  if (back) { dlg.dataset.kind = 'session'; renderEditor(); setCourse(c.id); toast('Курс создан'); return; }
  closeDlg(true); render(); toast('Курс сохранён');
}
async function deleteCourse() {
  const c = cd.c, n = [...st.sessions.values()].filter(s => s.courseId === c.id);
  const ok = await ask({ title: `Удалить курс «${c.name}»?`, text: n.length ? `Занятия (${n.length}) останутся в расписании, просто без привязки к курсу.` : '', buttons: [{ v: 1, t: 'Удалить', danger: true }] });
  if (!ok) return;
  n.forEach(s => { s.courseId = null; });
  await saveSessions(n);
  st.courses.delete(c.id); await S.del('courses', c.id);
  closeDlg(true); render(); toast('Курс удалён');
}

/* ================= ежедневные задачи: окна ================= */
function openRoutine(id) {
  const o = id && st.routines.get(id);
  const r = o ? structuredClone(o) : { id: uid(), title: '', catId: st.cats[0]?.id, days: [0, 1, 2, 3, 4, 5, 6], time: '', notes: '', from: today(), archived: false, createdAt: Date.now() };
  rd = { r, isNew: !o, dirty: false, back: dlg.open && dlg.dataset.kind === 'routines' };
  dlg.dataset.kind = 'routine';
  const k = [...r.days].sort().join();
  dlg.innerHTML = `<div class="sh-h"><h2 id="dlgTitle">${rd.isNew ? 'Новая задача' : 'Задача'}</h2><button type="button" class="ib" data-r="close" aria-label="Закрыть">${icon('x')}</button></div>
  <div class="sh-b swap">
    <label class="f"><span>Что делать</span><input type="text" class="title-in" id="r-title" value="${esc(r.title)}" placeholder="Например: Повторить пройденный урок" dir="auto" maxlength="120" autocomplete="off"></label>
    ${rd.isNew ? `<div class="sugg">${RSUGG.map(x => `<button type="button" data-sugg="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
    <div class="f"><span class="lbl" id="l-rcat">Направление</span><div class="seg" id="r-cats" role="group" aria-labelledby="l-rcat">${st.cats.map(x => `<button type="button" data-rcat="${esc(x.id)}" aria-pressed="${x.id === r.catId}" style="--c:${colorOf(x.id)}"><i class="dot"></i>${esc(x.name)}</button>`).join('')}</div></div>
    <div class="f"><span class="lbl" id="l-rd">Когда</span><div class="seg" id="r-pre" role="group" aria-labelledby="l-rd">${[['all', 'Каждый день', '0,1,2,3,4,5,6'], ['wk', 'По будням', '1,2,3,4,5'], ['we', 'По выходным', '0,6']].map(([v, l, kk]) => `<button type="button" data-pre="${v}" aria-pressed="${k === kk}">${l}</button>`).join('')}</div>
      <div class="days" id="r-days" style="margin-top:8px">${WEEK.map(x => `<button type="button" data-wd="${x}" aria-pressed="${r.days.includes(x)}" aria-label="${WDS[x]}">${WDS[x]}</button>`).join('')}</div></div>
    <div class="row"><label class="f"><span>Напоминание (необязательно)</span><input type="time" id="r-time" value="${esc(r.time)}"></label><label class="f"><span>Начать с</span><input type="date" id="r-from" value="${esc(r.from || today())}"></label></div>
    <label class="f"><span>Заметка</span><textarea id="r-notes" dir="auto" placeholder="Например: какие уроки повторять, по какой книге" maxlength="3000" style="min-height:80px">${esc(r.notes)}</textarea></label>
    ${rd.isNew ? '' : `<label class="switch"><input type="checkbox" id="r-arch"${r.archived ? ' checked' : ''}>Поставить на паузу (не показывать)</label>`}
    <p class="err hide" id="r-err" role="alert"></p>
  </div>
  <div class="sh-f">${rd.isNew ? '' : `<button type="button" class="ib" data-r="delete" aria-label="Удалить задачу">${icon('trash')}</button>`}<span class="sp"></span><button type="button" class="btn" data-r="close">${rd.back ? 'Назад' : 'Отмена'}</button><button type="button" class="btn pri" data-r="save">${icon('check')}Сохранить</button></div>`;
  if (!dlg.open) dlg.showModal();
  if (rd.isNew && matchMedia('(min-width:720px)').matches) $('#r-title', dlg).focus();
}
function syncDays() {
  const k = [...rd.r.days].sort().join();
  $$('#r-days button', dlg).forEach(b => b.setAttribute('aria-pressed', rd.r.days.includes(+b.dataset.wd)));
  $$('#r-pre button', dlg).forEach(b => b.setAttribute('aria-pressed', { all: '0,1,2,3,4,5,6', wk: '1,2,3,4,5', we: '0,6' }[b.dataset.pre] === k));
}
async function saveRoutine() {
  const r = rd.r, err = $('#r-err', dlg);
  r.title = $('#r-title', dlg).value.trim();
  r.time = /^\d\d:\d\d$/.test($('#r-time', dlg).value) ? $('#r-time', dlg).value : '';
  r.from = /^\d{4}-\d\d-\d\d$/.test($('#r-from', dlg).value) ? $('#r-from', dlg).value : today();
  r.notes = $('#r-notes', dlg).value;
  r.archived = !!$('#r-arch', dlg)?.checked;
  if (!r.title) { err.textContent = 'Напиши, что нужно делать'; err.classList.remove('hide'); return; }
  if (!r.days.length) { err.textContent = 'Выбери хотя бы один день недели'; err.classList.remove('hide'); return; }
  try { await S.put('routines', r); st.routines.set(r.id, r); } catch (e) { console.error(e); toast('Не удалось сохранить задачу'); return; }
  const back = rd.back, wasNew = rd.isNew; rd = null;
  if (back) { openRoutines(); render(); return; }
  closeDlg(true); render(); updateBadge(); toast(wasNew ? 'Задача добавлена' : 'Задача сохранена');
}
async function deleteRoutine() {
  const r = rd.r;
  if (!(await ask({ title: `Удалить задачу «${r.title}»?`, text: 'История отметок этой задачи тоже удалится.', buttons: [{ v: 1, t: 'Удалить', danger: true }] }))) return;
  const ks = [...st.checks].filter(k => k.startsWith(r.id + '|'));
  try { await S.del('routines', r.id); await S.delMany('checks', ks); } catch (e) { toast('Не удалось удалить'); return; }
  st.routines.delete(r.id); ks.forEach(k => st.checks.delete(k));
  const back = rd.back; rd = null;
  if (back) { openRoutines(); render(); return; }
  closeDlg(true); render(); toast('Задача удалена');
}
function openRoutines() {
  dlg.dataset.kind = 'routines';
  const list = [...st.routines.values()].sort((a, b) => !!a.archived - !!b.archived || (toMin(a.time) ?? 9999) - (toMin(b.time) ?? 9999) || a.createdAt - b.createdAt);
  dlg.innerHTML = `<div class="sh-h"><h2 id="dlgTitle">Ежедневные задачи</h2><button type="button" class="ib" data-r="close" aria-label="Закрыть">${icon('x')}</button></div>
  <div class="sh-b swap">
    <p class="hint">Дела, которые повторяются каждый день или в выбранные дни недели. Они появляются в списке «Задачи дня» без привязки ко времени.</p>
    ${list.length ? `<div class="rrows">${list.map(r => `<div class="rrow${r.archived ? ' off' : ''}" style="--c:${colorOf(r.catId)}"><i class="dot"></i><span class="t" dir="auto">${esc(r.title)}<small>${esc(daysLabel(r.days))}${r.time ? ' · напоминание ' + esc(r.time) : ''}${r.archived ? ' · на паузе' : ` · серия ${routineStreak(r)}`}</small></span><button type="button" class="ib" data-r="edit" data-id="${esc(r.id)}" aria-label="Изменить задачу ${esc(r.title)}">${icon('edit')}</button></div>`).join('')}</div>` : '<div class="empty"><h3>Задач пока нет</h3><p class="muted">Например: «Повторить урок нахва» каждый день или «Сделать конспект» по понедельникам и четвергам.</p></div>'}
  </div>
  <div class="sh-f"><span class="sp"></span><button type="button" class="btn" data-r="close">Готово</button><button type="button" class="btn pri" data-r="new">${icon('plus')}Новая задача</button></div>`;
  if (!dlg.open) dlg.showModal();
}

/* ================= библиотека цитат ================= */
let qf = { f: 'all', q: '' };
function openQuotes() {
  dlg.dataset.kind = 'quotes';
  const tabs = [['all', 'Все'], ['k', 'О знании'], ['a', 'Аяты'], ['h', 'Хадисы'], ['s', 'Изречения']];
  dlg.innerHTML = `<div class="sh-h"><h2 id="dlgTitle">Аяты и хадисы</h2><button type="button" class="ib" data-q="close" aria-label="Закрыть">${icon('x')}</button></div>
  <div class="sh-b swap" style="gap:12px">
    <label class="search qsearch">${icon('search')}<input type="search" id="qq" placeholder="Поиск: знание, терпение, Коран…" value="${esc(qf.q)}" autocomplete="off" aria-label="Поиск по цитатам"></label>
    <div class="seg">${tabs.map(([v, l]) => `<button type="button" data-qf="${v}" aria-pressed="${qf.f === v}">${l}</button>`).join('')}</div>
    <div id="qlist" class="qlist"></div>
  </div>`;
  drawQuotes();
  if (!dlg.open) dlg.showModal();
}
function drawQuotes() {
  const box = $('#qlist', dlg); if (!box) return;
  const terms = qf.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = QUOTES.filter(q => (qf.f === 'all' || (qf.f === 'k' ? q.k : q.t === qf.f)) && terms.every(t => (q.ru + ' ' + q.src + ' ' + q.ar).toLowerCase().includes(t)));
  box.innerHTML = `<p class="hint">${list.length} ${plural(list.length, 'цитата', 'цитаты', 'цитат')}</p>` + list.map(q => `<figure class="qitem"><span class="qtag ${q.t}">${{ a: 'Аят', h: 'Хадис', s: 'Изречение' }[q.t]}${q.k ? ' · о знании' : ''}</span><blockquote lang="ar" dir="rtl">${esc(q.ar)}</blockquote><p>${esc(q.ru)}</p><figcaption>${esc(q.src)}</figcaption></figure>`).join('');
}

/* ================= диалоги ================= */
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function animClose(el) {
  if (!el.open || el.classList.contains('closing')) return;
  if (reduced()) { el.close(); return; }
  el.classList.add('closing');
  let fin = false;
  const end = () => { if (fin) return; fin = true; el.removeEventListener('animationend', onEnd); el.classList.remove('closing'); el.close(); };
  const onEnd = e => { if (e.target === el) end(); };
  el.addEventListener('animationend', onEnd);
  setTimeout(end, 300);
}
function closeDlg() { animClose(dlg); }
async function requestClose() {
  const dirty = (dlg.dataset.kind === 'session' && ed?.dirty) || (dlg.dataset.kind === 'course' && cd?.dirty) || (dlg.dataset.kind === 'routine' && rd?.dirty);
  if (dirty && !(await ask({ title: 'Закрыть без сохранения?', text: 'Изменения пропадут.', buttons: [{ v: 1, t: 'Закрыть', danger: true }], cancel: 'Продолжить' }))) return;
  if (dlg.dataset.kind === 'course' && cd?.fromEditor && ed) { cd = null; dlg.dataset.kind = 'session'; renderEditor(); return; }
  if (dlg.dataset.kind === 'routine' && rd?.back) { rd = null; openRoutines(); return; }
  closeDlg(true);
}
dlg.addEventListener('cancel', e => { e.preventDefault(); requestClose(); });
dlg.addEventListener('close', () => {
  if (ed && !ed.saved && ed.added.size) dropPhotos(ed.added);
  ed = null; cd = null; rd = null; dlg.innerHTML = ''; dlg.dataset.kind = '';
});
dlg.addEventListener('click', async e => {
  if (e.target === dlg) return requestClose();
  const b = e.target.closest('button,[data-e]');
  if (!b) return;
  if (dlg.dataset.kind === 'routine' && rd) {
    const r = rd.r;
    if (b.dataset.sugg) { $('#r-title', dlg).value = b.dataset.sugg; rd.dirty = true; if (/арабск|урок|слов|сарф|Коран/i.test(b.dataset.sugg) && st.cats.some(c => c.id === 'ar')) { r.catId = 'ar'; } else if (/код/i.test(b.dataset.sugg) && st.cats.some(c => c.id === 'code')) r.catId = 'code'; else if (/домашн/i.test(b.dataset.sugg) && st.cats.some(c => c.id === 'school')) r.catId = 'school'; $$('#r-cats button', dlg).forEach(x => x.setAttribute('aria-pressed', x.dataset.rcat === r.catId)); }
    if (b.dataset.rcat) { r.catId = b.dataset.rcat; rd.dirty = true; $$('#r-cats button', dlg).forEach(x => x.setAttribute('aria-pressed', x === b)); }
    if (b.dataset.pre) { r.days = { all: [0, 1, 2, 3, 4, 5, 6], wk: [1, 2, 3, 4, 5], we: [0, 6] }[b.dataset.pre]; rd.dirty = true; syncDays(); }
    if (b.dataset.wd) { const w = +b.dataset.wd; r.days = r.days.includes(w) ? r.days.filter(x => x !== w) : [...r.days, w]; rd.dirty = true; syncDays(); }
    if (b.dataset.r === 'close') requestClose();
    if (b.dataset.r === 'save') saveRoutine();
    if (b.dataset.r === 'delete') deleteRoutine();
    return;
  }
  if (dlg.dataset.kind === 'quotes') {
    if (b.dataset.q === 'close') requestClose();
    if (b.dataset.qf) { qf.f = b.dataset.qf; $$('[data-qf]', dlg).forEach(x => x.setAttribute('aria-pressed', x === b)); drawQuotes(); $('#qlist', dlg).scrollTop = 0; }
    return;
  }
  if (dlg.dataset.kind === 'routines') {
    if (b.dataset.r === 'close') requestClose();
    if (b.dataset.r === 'new') openRoutine(null);
    if (b.dataset.r === 'edit') openRoutine(b.dataset.id);
    return;
  }
  if (dlg.dataset.kind === 'course') {
    if (b.dataset.ccat) { cd.c.catId = b.dataset.ccat; cd.dirty = true; $$('#c-cats button', dlg).forEach(x => x.setAttribute('aria-pressed', x === b)); }
    if (b.dataset.c === 'close') requestClose();
    if (b.dataset.c === 'save') saveCourseEditor();
    if (b.dataset.c === 'delete') deleteCourse();
    return;
  }
  if (!ed) return;
  const d = ed.d, a = b.dataset.e;
  if (b.dataset.rday) { const w = +b.dataset.rday; ed.repDays = ed.repDays.includes(w) ? ed.repDays.filter(x => x !== w) : [...ed.repDays, w]; b.setAttribute('aria-pressed', ed.repDays.includes(w)); ed.dirty = true; }
  if (b.dataset.cat) { d.catId = b.dataset.cat; ed.dirty = true; $$('#e-cats button', dlg).forEach(x => x.setAttribute('aria-pressed', x === b)); }
  if (b.dataset.status) {
    d.status = b.dataset.status; ed.dirty = true;
    $$('#e-status button', dlg).forEach(x => x.setAttribute('aria-pressed', x === b));
    $('#e-min-w', dlg).classList.toggle('hide', d.status !== 'done');
  }
  if (a === 'close') requestClose();
  if (a === 'save') saveEditor();
  if (a === 'link-add') addLink();
  if (a === 'link-rm') { d.links = d.links.filter(l => l.id !== b.dataset.id); ed.dirty = true; renderLinks(); }
  if (a === 'ph-view') lightbox(d.photos, +b.dataset.i);
  if (a === 'ph-rm') {
    const id = b.dataset.id; d.photos = d.photos.filter(p => p !== id); ed.dirty = true;
    if (ed.added.has(id)) { ed.added.delete(id); dropPhotos([id]); } else ed.removed.add(id);
    renderPhotos();
  }
  if (a === 'delete') { const id = d.id; if (await deleteSession(id)) closeDlg(true); }
  if (a === 'tomorrow' || a === 'dup') {
    if (ed.dirty && !(await ask({ title: 'Сначала сохранить изменения?', buttons: [{ v: 1, t: 'Сохранить и продолжить' }] }))) return;
    const s = d; s.date = a === 'tomorrow' ? addDays(s.date, 1) : s.date;
    if (a === 'tomorrow') { await saveSessions([s]); }
    else {
      await saveSessions([s]);
      const copy = newSession({ ...structuredClone(s), id: uid(), status: 'plan', photos: [], minutes: null, doneAt: null, seriesId: null, createdAt: Date.now(), links: s.links.map(l => ({ ...l, id: uid() })) });
      await saveSessions([copy]);
    }
    if (ed.removed.size) dropPhotos(ed.removed);
    ed.saved = true; closeDlg(true); render();
    toast(a === 'tomorrow' ? `Перенесено на ${shortD(s.date)}` : 'Копия создана', a === 'tomorrow' ? { action: 'Открыть день', onAction: () => { st.date = s.date; go('day'); } } : {});
  }
});
dlg.addEventListener('input', e => { if (e.target.id === 'qq') { qf.q = e.target.value; drawQuotes(); return; } if (dlg.dataset.kind === 'course' && cd) cd.dirty = true; if (dlg.dataset.kind === 'routine' && rd) rd.dirty = true; });
bindEditor();

askEl.addEventListener('cancel', e => { e.preventDefault(); animClose(askEl); });
lb.addEventListener('cancel', e => { e.preventDefault(); animClose(lb); });
function ask({ title, text = '', buttons = [{ v: 1, t: 'OK' }], cancel = 'Отмена' }) {
  return new Promise(res => {
    let val = null;
    askEl.innerHTML = `<div class="in"><h2>${esc(title)}</h2>${text ? `<p class="muted">${esc(text)}</p>` : ''}<div class="acts"><button type="button" class="btn" data-i="-1">${esc(cancel)}</button>${buttons.map((b, i) => `<button type="button" class="btn${b.danger ? ' danger' : i === buttons.length - 1 ? ' pri' : ''}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div></div>`;
    askEl.onclick = e => {
      if (e.target === askEl) return animClose(askEl);
      const b = e.target.closest('button[data-i]'); if (!b) return;
      const i = +b.dataset.i; val = i >= 0 ? buttons[i].v : null; animClose(askEl);
    };
    askEl.onclose = () => res(val);
    askEl.showModal();
    $$('button', askEl).at(-1).focus();
  });
}
function lightbox(ids, i) {
  if (!ids.length) return;
  let k = i;
  const draw = async () => {
    lb.innerHTML = `<div class="top"><span>${k + 1} / ${ids.length}</span><button type="button" class="ib" data-l="x" aria-label="Закрыть">${icon('x')}</button></div><div class="stage"><img alt="Фото ${k + 1}">${ids.length > 1 ? `<button type="button" class="ib nav p" data-l="p" aria-label="Предыдущее фото">${icon('left')}</button><button type="button" class="ib nav n" data-l="n" aria-label="Следующее фото">${icon('right')}</button>` : ''}</div>`;
    const u = await photoURL(ids[k]); const img = $('img', lb); if (u && img) img.src = u;
  };
  const step = n => { k = (k + n + ids.length) % ids.length; draw(); };
  lb.onclick = e => {
    const b = e.target.closest('[data-l]');
    if (!b) { if (e.target === lb || e.target.classList.contains('stage')) animClose(lb); return; }
    if (b.dataset.l === 'x') animClose(lb); if (b.dataset.l === 'p') step(-1); if (b.dataset.l === 'n') step(1);
  };
  lb.onkeydown = e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
  let x0 = null;
  lb.ontouchstart = e => { x0 = e.touches[0].clientX; };
  lb.ontouchend = e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50 && ids.length > 1) step(dx < 0 ? 1 : -1); };
  draw(); lb.showModal();
}
let toastT = null, toastExpire = null;
function toast(msg, { action, onAction, onExpire, ms = 4500 } = {}) {
  const el = $('#toast');
  clearTimeout(toastT);
  if (toastExpire) { const f = toastExpire; toastExpire = null; f(); }
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  el.classList.add('show');
  toastExpire = onExpire || null;
  if (action) $('button', el).onclick = () => { toastExpire = null; clearTimeout(toastT); el.classList.remove('show'); onAction?.(); };
  toastT = setTimeout(() => { el.classList.remove('show'); const f = toastExpire; toastExpire = null; f?.(); }, ms);
}

/* ================= действия ================= */
function go(view) { if (location.hash === '#' + view) { st.view = view; render(); } else location.hash = view; }
function setDate(d) { if (d === st.date && st.view === 'day') return; st.anim = d > st.date ? 'next' : 'prev'; st.date = d; st.calMonth = d.slice(0, 7); if (st.view !== 'day') go('day'); else render(); }

async function toggleDone(id) {
  const s = st.sessions.get(id); if (!s) return;
  s.status = s.status === 'done' ? 'plan' : 'done';
  s.doneAt = s.status === 'done' ? Date.now() : null;
  if (s.status !== 'done') s.minutes = null;
  await saveSessions([s]);
  st.pop = s.id; render(); updateBadge();
  const co = s.courseId && st.courses.get(s.courseId);
  if (s.status === 'done' && co && s.lessonNo) {
    const n = nextLesson(co), when = addDays(s.date, 1);
    const planned = [...st.sessions.values()].some(x => x.courseId === co.id && x.status === 'plan' && x.lessonNo === n);
    toast(`${co.name}: пройдено ${courseProgress(co)}${co.total ? ' из ' + co.total : ''}`, planned ? {} : { action: `Урок ${n} на завтра`, onAction: () => quickAdd(co.id, when, s.start) });
  }
}
async function quickAdd(cid, date, start) {
  const c = st.courses.get(cid); if (!c) return;
  const n = nextLesson(c), st0 = start || suggestStart(date), src = safeUrl(c.source);
  const s = newSession({ date, catId: c.catId, courseId: c.id, lessonNo: n, title: autoTitle(c, n), start: st0, end: endAfter(st0, c.dur || 45),
    links: src ? [{ id: uid(), label: c.name, url: src }] : [] });
  if (!(await saveSessions([s]))) return;
  render();
  toast(`Добавлено: ${s.title}${date !== st.date ? ' · ' + shortD(date) : ''}`, { action: 'Открыть', onAction: () => openEditor(s.id) });
}
async function deleteSession(id) {
  const s = st.sessions.get(id); if (!s) return false;
  let ids = [id];
  if (s.seriesId) {
    const rest = [...st.sessions.values()].filter(x => x.seriesId === s.seriesId && x.date > s.date);
    const v = await ask({ title: 'Удалить повторяющееся занятие?', text: rest.length ? `В серии дальше ещё ${rest.length}.` : '', buttons: rest.length ? [{ v: 'one', t: 'Только это' }, { v: 'next', t: 'Это и следующие', danger: true }] : [{ v: 'one', t: 'Удалить', danger: true }] });
    if (!v) return false;
    if (v === 'next') ids = [id, ...rest.map(x => x.id)];
  } else if (!(await ask({ title: 'Удалить занятие?', text: s.photos?.length ? 'Фото этого занятия тоже удалятся.' : '', buttons: [{ v: 1, t: 'Удалить', danger: true }] }))) return false;
  const removed = ids.map(i => st.sessions.get(i));
  try { await S.delMany('sessions', ids); } catch (e) { toast('Не удалось удалить'); return false; }
  ids.forEach(i => st.sessions.delete(i));
  render();
  let undone = false;
  toast(ids.length > 1 ? `Удалено занятий: ${ids.length}` : 'Занятие удалено', {
    action: 'Вернуть', ms: 6000,
    onAction: async () => { undone = true; await saveSessions(removed); render(); },
    onExpire: () => { if (!undone) dropPhotos(removed.flatMap(x => x.photos || [])); },
  });
  return true;
}
async function copyDay(from, to) {
  const next = new Map();
  const list = sorted(sessionsOn(from)).map(s => {
    const co = s.courseId && st.courses.get(s.courseId);
    let n = null, title = s.title;
    if (co) { n = next.get(co.id) ?? nextLesson(co); next.set(co.id, n + 1); if (s.title === autoTitle(co, s.lessonNo)) title = autoTitle(co, n); }
    return newSession({ date: to, start: s.start, end: s.end, title, catId: s.catId, courseId: s.courseId, lessonNo: n, links: (s.links || []).map(l => ({ ...l, id: uid() })) });
  });
  if (await saveSessions(list)) { render(); toast(`Скопировано занятий: ${list.length}`); }
}

main.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, card = b.closest('.card'), t = today();
  switch (a) {
    case 'toggle': return toggleDone(card.dataset.id);
    case 'open': return openEditor(card.dataset.id);
    case 'open-s': return openEditor(b.dataset.id);
    case 'prev': return setDate(addDays(st.date, -1));
    case 'next': return setDate(addDays(st.date, 1));
    case 'today': return setDate(t);
    case 'pick': return setDate(b.dataset.date);
    case 'jump': { const j = $('#jump'); j.value = st.date; try { j.showPicker(); } catch { j.focus(); j.click(); } return; }
    case 'cal-prev': case 'cal-next': {
      const [y, m] = st.calMonth.split('-').map(Number), d = new Date(y, m - 1 + (a === 'cal-next' ? 1 : -1), 1);
      st.calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; return render();
    }
    case 'qa': return quickAdd(b.dataset.course, b.dataset.date || st.date);
    case 'move-overdue': case 'skip-overdue': {
      const list = [...st.sessions.values()].filter(s => s.status === 'plan' && s.date < t && s.date >= addDays(t, -14));
      list.forEach(s => { if (a === 'move-overdue') s.date = t; else s.status = 'skip'; });
      await saveSessions(list); render();
      return toast(a === 'move-overdue' ? `Перенесено на сегодня: ${list.length}` : 'Отмечено как пропущенные');
    }
    case 'copy-day': return copyDay(b.dataset.from, st.date);
    case 'new': return openEditor(null);
    case 'r-check': return toggleCheck(b.dataset.id, st.date);
    case 'r-new': return openRoutine(null);
    case 'r-manage': return openRoutines();
    case 'q-all': return openQuotes();
    case 'q-next': st.qOff++; st.qSwap = true; render(); st.qSwap = false; return;
    case 'q-copy': { const q = quoteFor(st.date); try { await navigator.clipboard.writeText(`${q.ar}\n${q.ru}\n— ${q.src}`); toast('Цитата скопирована'); } catch { toast('Не удалось скопировать'); } return; }
    case 'n-enable': return enableNotify();
    case 'n-test': { inApp('Пора: Нахв — урок 15', '18:00–18:45 · так выглядит напоминание'); if (sysOk()) notify('Yawmi', 'Системное уведомление работает.', 'test'); return; }
    case 'course-new': return openCourse(null);
    case 'course-edit': return openCourse(b.dataset.id);
    case 'range': st.range = b.dataset.v; st.histLimit = 40; return render();
    case 'more-hist': st.histLimit += 40; return render();
    case 'link-cat': st.linkCat = b.dataset.v; $$('[data-act=link-cat]').forEach(x => x.setAttribute('aria-pressed', x === b)); return findResults();
    case 'theme': st.settings.theme = b.dataset.v; applyTheme(); saveSettings(); return render();
    case 'cat-add': {
      const used = new Set(st.cats.map(c => c.color));
      st.cats.push({ id: uid(), name: 'Новая категория', color: EXTRA_COLORS.find(c => !used.has(c)) || '#0e7490' });
      await saveCats(); render(); $$('[data-cat-name]').at(-1)?.select(); return;
    }
    case 'cat-del': return deleteCat(b.dataset.id);
    case 'install': if (st.installEvt) { st.installEvt.prompt(); const r = await st.installEvt.userChoice.catch(() => null); st.installEvt = null; if (r?.outcome === 'accepted') toast('Устанавливаю…'); render(); } return;
    case 'export': return exportData();
    case 'wipe': return wipe();
  }
});
main.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.cb')) { e.preventDefault(); openEditor(e.target.closest('.card').dataset.id); }
});
main.addEventListener('input', e => {
  if (e.target.id === 'q') { st.q = e.target.value; findResults(); }
});
main.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.catName) {
    const c = st.cats.find(x => x.id === t.dataset.catName); const v = t.value.trim();
    if (c && v) { c.name = v.slice(0, 40); await saveCats(); toast('Категория переименована'); } else if (c) t.value = c.name;
  }
  if (t.dataset.catColor) { const c = st.cats.find(x => x.id === t.dataset.catColor); if (c && isHex(t.value)) { c.color = t.value; await saveCats(); } }
  if (t.id === 'q-show') { st.settings.showQuote = t.checked; await saveSettings(); }
  if (t.id === 'q-ilm') { st.settings.onlyIlm = t.checked; st.qOff = 0; await saveSettings(); }
  if (t.id === 'n-on') { st.settings.notify.on = t.checked; await saveSettings(); tick(); }
  if (t.id === 'n-before') { st.settings.notify.before = +t.value; await saveSettings(); }
  if (t.id === 'n-morning' || t.id === 'n-evening') { st.settings.notify[t.id === 'n-morning' ? 'morning' : 'evening'] = /^\d\d:\d\d$/.test(t.value) ? t.value : ''; await saveSettings(); }
  if (t.id === 'importFile' && t.files?.[0]) { const f = t.files[0]; t.value = ''; importData(f); }
});
$('#jump').addEventListener('change', e => { if (/^\d{4}-\d\d-\d\d$/.test(e.target.value)) setDate(e.target.value); });
document.addEventListener('click', e => {
  if (e.target.closest('dialog,#main')) return;
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'new') openEditor(null);
  if (b.dataset.act === 'theme-cycle') {
    st.settings.theme = document.documentElement.dataset.ui === 'dark' ? 'light' : 'dark';
    applyTheme(); saveSettings(); if (st.view === 'prefs') render();
  }
});

async function deleteCat(id) {
  if (st.cats.length < 2) return;
  const c = st.cats.find(x => x.id === id), other = st.cats.find(x => x.id !== id);
  const ss = [...st.sessions.values()].filter(s => s.catId === id), cs = [...st.courses.values()].filter(x => x.catId === id);
  const ok = await ask({ title: `Удалить категорию «${c.name}»?`, text: ss.length || cs.length ? `Занятия (${ss.length}) и курсы (${cs.length}) перейдут в «${other.name}».` : '', buttons: [{ v: 1, t: 'Удалить', danger: true }] });
  if (!ok) return;
  ss.forEach(s => { s.catId = other.id; }); await saveSessions(ss);
  for (const x of cs) { x.catId = other.id; await saveCourse(x); }
  st.cats = st.cats.filter(x => x.id !== id);
  if (st.linkCat === id) st.linkCat = 'all';
  await saveCats(); render();
}

/* ================= резервная копия ================= */
const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
function dataURLToBlob(u) {
  const m = /^data:([\w/+.-]+);base64,(.*)$/.exec(u || ''); if (!m) return null;
  const bin = atob(m[2]), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: m[1] });
}
async function exportData() {
  if (inFrame) toast('В предпросмотре скачивание может не сработать — в установленном приложении оно работает.');
  try {
    const photos = [];
    for (const id of await S.keys('photos')) { const p = await S.get('photos', id); if (p?.blob) photos.push({ id: p.id, w: p.w, h: p.h, at: p.at, data: await blobToDataURL(p.blob) }); }
    const checks = [...st.checks].map(k => { const [rid, date] = k.split('|'); return { id: k, rid, date }; });
    const data = { app: 'yawmi', version: 2, exportedAt: new Date().toISOString(), cats: st.cats, settings: st.settings, courses: [...st.courses.values()], sessions: [...st.sessions.values()], routines: [...st.routines.values()], checks, photos };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = `yawmi-backup-${today()}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    if (!inFrame) toast('Резервная копия скачана');
  } catch (e) { console.error(e); toast('Не удалось создать копию'); }
}
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const int = (v, min = 0) => Number.isFinite(+v) && v !== null && v !== '' && +v >= min ? Math.round(+v) : null;
function cleanSession(o) {
  if (!o || typeof o.id !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(o.date)) return null;
  const tm = v => /^\d\d:\d\d$/.test(v) ? v : '';
  return { id: o.id.slice(0, 40), date: o.date, start: tm(o.start), end: tm(o.end), title: str(o.title, 200), catId: str(o.catId, 40) || 'other',
    courseId: typeof o.courseId === 'string' ? o.courseId.slice(0, 40) : null, lessonNo: int(o.lessonNo, 1), status: STATUS.includes(o.status) ? o.status : 'plan',
    links: (Array.isArray(o.links) ? o.links : []).map(l => ({ id: str(l?.id, 40) || uid(), label: str(l?.label, 120), url: safeUrl(l?.url) })).filter(l => l.url),
    photos: (Array.isArray(o.photos) ? o.photos : []).filter(p => typeof p === 'string').map(p => p.slice(0, 40)), notes: str(o.notes, 20000),
    minutes: int(o.minutes, 1), seriesId: typeof o.seriesId === 'string' ? o.seriesId.slice(0, 40) : null,
    createdAt: int(o.createdAt) || Date.now(), updatedAt: int(o.updatedAt) || Date.now(), doneAt: int(o.doneAt) };
}
function cleanRoutine(o) {
  if (!o || typeof o.id !== 'string') return null;
  const days = [...new Set((Array.isArray(o.days) ? o.days : []).map(Number).filter(x => Number.isInteger(x) && x >= 0 && x < 7))];
  if (!days.length) return null;
  return { id: o.id.slice(0, 40), title: str(o.title, 120) || 'Задача', catId: str(o.catId, 40) || 'other', days, time: /^\d\d:\d\d$/.test(o.time) ? o.time : '',
    notes: str(o.notes, 3000), from: /^\d{4}-\d\d-\d\d$/.test(o.from) ? o.from : today(), archived: !!o.archived, createdAt: int(o.createdAt) || Date.now() };
}
function cleanCourse(o) {
  if (!o || typeof o.id !== 'string') return null;
  return { id: o.id.slice(0, 40), name: str(o.name, 120) || 'Курс', catId: str(o.catId, 40) || 'other', source: safeUrl(o.source) || '', total: int(o.total, 1),
    base: int(o.base) || 0, dur: int(o.dur, 5) || 45, notes: str(o.notes, 5000), archived: !!o.archived, createdAt: int(o.createdAt) || Date.now() };
}
async function importData(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { return toast('Это не файл резервной копии Yawmi'); }
  if (data?.app !== 'yawmi' || !Array.isArray(data.sessions)) return toast('Это не файл резервной копии Yawmi');
  const mode = await ask({ title: 'Загрузить резервную копию?', text: `В файле: занятий ${data.sessions.length}, курсов ${data.courses?.length || 0}, задач ${data.routines?.length || 0}, фото ${data.photos?.length || 0}.`,
    buttons: [{ v: 'merge', t: 'Добавить к текущим' }, { v: 'replace', t: 'Заменить всё', danger: true }] });
  if (!mode) return;
  try {
    if (mode === 'replace') { await S.clearAll(); [...urlCache.keys()].forEach(forgetPhoto); }
    const photos = (data.photos || []).map(p => { const blob = dataURLToBlob(p?.data); return blob && typeof p.id === 'string' ? { id: p.id.slice(0, 40), blob, w: int(p.w), h: int(p.h), at: int(p.at) || Date.now() } : null; }).filter(Boolean);
    for (const p of photos) await S.put('photos', p);
    await S.putMany('courses', (data.courses || []).map(cleanCourse).filter(Boolean));
    await S.putMany('sessions', data.sessions.map(cleanSession).filter(Boolean));
    await S.putMany('routines', (data.routines || []).map(cleanRoutine).filter(Boolean));
    await S.putMany('checks', (data.checks || []).filter(c => typeof c?.rid === 'string' && /^\d{4}-\d\d-\d\d$/.test(c.date)).map(c => ({ id: ckey(c.rid.slice(0, 40), c.date), rid: c.rid.slice(0, 40), date: c.date, at: Date.now() })));
    const cats = (data.cats || []).filter(c => typeof c?.id === 'string').map(c => ({ id: c.id.slice(0, 40), name: str(c.name, 40) || 'Категория', color: isHex(c.color) ? c.color : '#8a948f' }));
    if (cats.length) {
      if (mode === 'replace') st.cats = cats; else { const have = new Set(st.cats.map(c => c.id)); cats.forEach(c => { if (!have.has(c.id)) st.cats.push(c); }); }
      await saveCats();
    } else if (mode === 'replace') { st.cats = DEFAULT_CATS.map(c => ({ ...c })); await saveCats(); }
    if (mode === 'replace' && ['system', 'light', 'dark'].includes(data.settings?.theme)) { st.settings.theme = data.settings.theme; st.settings.showQuote = data.settings.showQuote !== false; }
    await saveSettings();
    await loadAll(); applyTheme(); render();
    toast('Резервная копия загружена');
  } catch (e) { console.error(e); toast('Ошибка при загрузке копии'); }
}
async function wipe() {
  const ok = await ask({ title: 'Удалить все данные?', text: 'Все занятия, курсы, ссылки и фото будут удалены с этого устройства. Отменить это нельзя. Сначала можно скачать резервную копию.', buttons: [{ v: 1, t: 'Удалить всё', danger: true }] });
  if (!ok) return;
  await S.clearAll(); [...urlCache.keys()].forEach(forgetPhoto);
  st.sessions.clear(); st.courses.clear(); st.routines.clear(); st.checks.clear(); st.cats = DEFAULT_CATS.map(c => ({ ...c }));
  await saveCats(); await saveSettings();
  st.date = today(); go('day'); render(); toast('Все данные удалены');
}

/* ================= тема, PWA, клавиши ================= */
const mq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const m = st.settings.theme, host = document.documentElement.dataset.theme;
  const sysDark = host === 'dark' || host === 'light' ? host === 'dark' : mq.matches;
  const dark = m === 'dark' || (m === 'system' && sysDark);
  document.documentElement.dataset.ui = dark ? 'dark' : 'light';
  $('meta[name=theme-color]').setAttribute('content', dark ? '#0b0d12' : '#f3f5fa');
  $('.sfoot use')?.setAttribute('href', dark ? '#i-sun' : '#i-moon');
  try { localStorage.setItem('yawmi-theme', m); } catch {}
}
mq.addEventListener?.('change', () => st.settings.theme === 'system' && applyTheme());
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

function registerSW() {
  if (!('serviceWorker' in navigator) || inFrame) return;
  if (!(location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) return;
  let wantReload = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (wantReload) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = w => toast('Доступна новая версия приложения', { action: 'Обновить', ms: 20000, onAction: () => { wantReload = true; w.postMessage('skip'); } });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
  }).catch(e => console.info('Service worker не зарегистрирован:', e.message));
}
/* ================= уведомления ================= */
const NKEY = 'yawmi-notified';
let sentDay = today(), sent = new Set();
try { const o = JSON.parse(localStorage.getItem(NKEY) || '{}'); if (o.d === sentDay) sent = new Set(o.ids || []); } catch {}
function markSent(k) { sent.add(k); try { localStorage.setItem(NKEY, JSON.stringify({ d: sentDay, ids: [...sent] })); } catch {} }
async function notify(title, body, tag) {
  if (!('Notification' in self) || Notification.permission !== 'granted') return false;
  const opt = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', lang: 'ru', data: { url: './#day' } };
  try { const reg = await navigator.serviceWorker?.getRegistration?.(); if (reg?.active) { await reg.showNotification(title, opt); return true; } } catch {}
  try { const n = new Notification(title, opt); n.onclick = () => { focus(); go('day'); n.close(); }; return true; } catch { return false; }
}
let actx = null;
addEventListener('pointerdown', () => { if (!actx) { try { actx = new (self.AudioContext || self.webkitAudioContext)(); } catch {} } }, { once: true, capture: true });
function chime() {
  try {
    if (!actx) return; actx.resume?.();
    const t0 = actx.currentTime;
    [[784, 0], [1047, 0.16]].forEach(([f, d]) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.22, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.5);
      o.start(t0 + d); o.stop(t0 + d + 0.55);
    });
  } catch {}
}
let remindT = null;
function inApp(title, body) {
  const el = $('#remind'); if (!el) return;
  el.innerHTML = `<span class="ricon">${icon('clock')}</span><span class="rtx"><b>${esc(title)}</b><small>${esc(body)}</small></span><button type="button" class="btn sm pri" data-rm="open">Открыть</button><button type="button" class="ib" data-rm="x" aria-label="Скрыть напоминание">${icon('x')}</button>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  chime(); try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.([180, 90, 180]); } catch {}
  clearTimeout(remindT); remindT = setTimeout(() => el.classList.remove('show'), 25000);
}
$('#remind')?.addEventListener('click', e => {
  const b = e.target.closest('[data-rm]'); if (!b) return;
  $('#remind').classList.remove('show');
  if (b.dataset.rm === 'open') { if (st.date !== today()) setDate(today()); else go('day'); }
});
const sysOk = () => 'Notification' in self && Notification.permission === 'granted';
function deliver(title, body, tag) {
  if (document.visibilityState === 'visible') inApp(title, body);
  else if (sysOk()) notify(title, body, tag);
}
async function enableNotify() {
  if (!('Notification' in self)) return toast('Этот браузер не поддерживает уведомления');
  let p = 'default';
  try { p = await Notification.requestPermission(); } catch {}
  if (p === 'granted') { st.settings.notify.on = true; await saveSettings(); notify('Уведомления включены', 'Буду напоминать о занятиях и задачах.', 'test'); tick(); }
  else toast(p === 'denied' ? 'Уведомления запрещены в настройках браузера' : 'Разрешение не получено');
  render();
}
function updateBadge() {
  if (!navigator.setAppBadge || inFrame) return;
  const t = today();
  const left = sessionsOn(t).filter(s => s.status === 'plan').length + routinesOn(t).filter(r => !isChecked(r.id, t)).length;
  (left ? navigator.setAppBadge(left) : navigator.clearAppBadge()).catch(() => {});
}
function tick() {
  updateBadge();
  const N = st.settings.notify;
  if (!N?.on) return;
  const t = today();
  if (t !== sentDay) { sentDay = t; sent = new Set(); }
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  for (const s of sessionsOn(t)) {
    const a = toMin(s.start); if (s.status !== 'plan' || a == null) continue;
    const k = `s:${s.id}:${s.start}`, at = a - (+N.before || 0);
    if (m >= at && m <= a + 5 && !sent.has(k)) { markSent(k); deliver(m < a ? `Через ${a - m} мин: ${s.title}` : `Пора: ${s.title}`, `${s.start}${s.end ? '–' + s.end : ''} · ${catOf(s.catId).name}`, k); }
  }
  for (const r of routinesOn(t)) {
    const a = toMin(r.time), k = 'r:' + r.id;
    if (a == null || isChecked(r.id, t)) continue;
    if (m >= a && m <= a + 30 && !sent.has(k)) { markSent(k); deliver(r.title, 'Задача на сегодня — отметь, когда сделаешь', k); }
  }
  const mo = toMin(N.morning);
  if (mo != null && m >= mo && m <= mo + 90 && !sent.has('morning')) {
    markSent('morning');
    const ss = sorted(sessionsOn(t).filter(s => s.status === 'plan')), rs = routinesOn(t);
    if (ss.length || rs.length) deliver('План на сегодня', `${ss.length} ${plural(ss.length, 'занятие', 'занятия', 'занятий')} и ${rs.length} ${plural(rs.length, 'задача', 'задачи', 'задач')}${ss[0] ? ` · первое: ${ss[0].start ? ss[0].start + ' ' : ''}${ss[0].title}` : ''}`, 'morning');
  }
  const ev = toMin(N.evening);
  if (ev != null && m >= ev && m <= ev + 90 && !sent.has('evening')) {
    markSent('evening');
    const left = sessionsOn(t).filter(s => s.status === 'plan').length + routinesOn(t).filter(r => !isChecked(r.id, t)).length;
    if (left) deliver('Итоги дня', `Осталось отметить: ${left}. Что успел сегодня?`, 'evening');
  }
}
setInterval(tick, 20000);

addEventListener('beforeinstallprompt', e => { e.preventDefault(); st.installEvt = e; if (st.view === 'prefs') render(); });
addEventListener('appinstalled', () => { st.installEvt = null; toast('Yawmi установлено'); if (st.view === 'prefs') render(); });

document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.target.closest?.('input,textarea,select,[contenteditable]')) return;
  const c = e.code;
  if (c === 'KeyN') { e.preventDefault(); openEditor(null); }
  else if (c === 'KeyT') setDate(today());
  else if (c === 'Slash') { e.preventDefault(); go('find'); setTimeout(() => $('#q')?.focus(), 0); }
  else if (/^Digit[1-5]$/.test(c)) go(VIEWS[+c.slice(5) - 1]);
  else if (st.view === 'day' && c === 'ArrowLeft') setDate(addDays(st.date, -1));
  else if (st.view === 'day' && c === 'ArrowRight') setDate(addDays(st.date, 1));
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  tick();
  const t = today();
  if (t !== st.lastToday) { if (st.date === st.lastToday) { st.date = t; st.calMonth = t.slice(0, 7); } st.lastToday = t; render(); }
});
function route() {
  const h = location.hash.slice(1);
  if (h === 'new') { history.replaceState(null, '', '#day'); st.view = 'day'; render(); openEditor(null); return; }
  const v = VIEWS.includes(h) ? h : 'day';
  if (v !== st.view) st.anim = 'view';
  st.view = v;
  render();
}
addEventListener('hashchange', () => { route(); scrollTo(0, 0); main.focus({ preventScroll: true }); });

/* ================= запуск ================= */
async function cleanupOrphans() {
  try {
    const used = new Set([...st.sessions.values()].flatMap(s => s.photos || []));
    const orphans = (await S.keys('photos')).filter(id => !used.has(id));
    if (orphans.length) await S.delMany('photos', orphans);
  } catch (e) { console.warn(e); }
}
async function start(data = {}) {
  await S.open();
  await loadAll();
  applyTheme();
  if (!S.persistent) $('#storeNote').textContent = 'Предпросмотр: данные не сохраняются после закрытия';
  if (typeof data?.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(data.date)) { st.date = data.date; st.calMonth = data.date.slice(0, 7); }
  route();
  if (data?.ed?.d) openEditor(null, {}, data.ed); else cleanupOrphans();
  self.claude?.hot?.snapshot?.(() => ({ date: st.date, ed: ed ? { d: ed.d, isNew: ed.isNew, added: [...ed.added], removed: [...ed.removed], repeat: ed.repeat, until: ed.until, repDays: ed.repDays } : null }));
  registerSW();
  tick();
}
const hot = self.claude?.hot;
(hot?.ready ? hot.ready(start) : start(hot?.data ?? {}))?.catch?.(e => { console.error(e); main.innerHTML = '<p class="boot">Не удалось запустить приложение. Обнови страницу.</p>'; });
