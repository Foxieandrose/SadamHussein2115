/* Kurs OWoIIIRP – aplikacja jednoplikowa. Treść: content.json (budowana skryptem build/build_content.py). */
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = 864e5, LS = 'ow3rp-kurs-offline-v1';
const LET = 'abcd';
let D = null, CARDS = [], CI = {}, TOP = {}, ROUTE = '', RUN = null, SESS = null, QZ = null, TRM = 0;
const now = () => Date.now();
const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
const fmtDate = t => new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = t => new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const plural = (n, a, b, c) => n === 1 ? a : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? b : c;
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/<[^>]+>/g, ' ');
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); }

/* ---------- stan i zapis ---------- */
function blank() { return { cards: {}, tests: [], lessons: {}, sheets: {}, settings: { newPerDay: 40, target: 'okr' }, day: { date: 0, newDone: 0 }, acc: {}, mapst: {}, upd: 0 }; }
const dcopy = x => x == null ? x : JSON.parse(JSON.stringify(x));   // dane z synchronizacji są zamrożone – pracujemy na kopii
function load() { try { const s = JSON.parse(localStorage.getItem(LS)); if (s && s.cards) return Object.assign(blank(), s); } catch (e) {} return blank(); }
let S = load();
function persist() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} }
const NSH = 6;
const SY = { db: null, uid: null, dirty: new Set(), timer: null, busy: false };
function shard(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % NSH; }
function touch(name) { SY.dirty.add(name); if (!SY.db) return; clearTimeout(SY.timer); SY.timer = setTimeout(flush, 2500); }
function save(cardId) { persist(); if (cardId) touch('c' + shard(cardId)); else touch('meta'); }
function docRef(name) { return SY.db.collection('data/users/' + SY.uid).doc('ow3rp_' + name); }
async function flush() {
  if (!SY.db || SY.busy || !SY.dirty.size) return;
  SY.busy = true;
  const names = [...SY.dirty]; SY.dirty.clear();
  try {
    for (const n of names) {
      if (n === 'meta') await docRef('meta').set({ tests: S.tests.slice(-120), lessons: S.lessons, sheets: S.sheets, settings: S.settings, day: S.day, acc: S.acc, mapst: S.mapst, upd: Date.now() });
      else { const i = +n.slice(1); const m = {}; for (const [id, v] of Object.entries(S.cards)) if (shard(id) === i) m[id] = v; await docRef(n).set({ m }); }
    }
    setSync(true);
  } catch (e) { names.forEach(n => SY.dirty.add(n)); setSync(false); }
  SY.busy = false;
  if (SY.dirty.size) { clearTimeout(SY.timer); SY.timer = setTimeout(flush, 4000); }
}
function setSync(on) { const el = $('#sync'); if (!el) return; el.classList.toggle('on', !!on); el.title = on ? 'Postęp zapisuje się na Twoim koncie (synchronizacja)' : 'Postęp zapisany tylko na tym urządzeniu'; }
async function syncInit() {
  setSync(false);
  if (!window.claude || typeof window.claude.use !== 'function') return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const uid = await user.id(); if (!uid) return;
    SY.db = db; SY.uid = uid; setSync(true);
    const err = () => setSync(false);
    for (let i = 0; i < NSH; i++) {
      docRef('c' + i).onSnapshot(s => {
        if (!s.exists) { touch('c' + i); return; }
        const r = (dcopy(s.data()) || {}).m || {}; let ch = false, local = false;
        for (const [id, v] of Object.entries(r)) { const l = S.cards[id]; if (!l || (v.last || 0) > (l.last || 0)) { S.cards[id] = v; ch = true; } }
        for (const [id, v] of Object.entries(S.cards)) if (shard(id) === i && (!r[id] || (v.last || 0) > (r[id].last || 0))) local = true;
        if (ch) { persist(); softRender(); } if (local) touch('c' + i);
      }, err);
    }
    docRef('meta').onSnapshot(s => {
      if (!s.exists) { touch('meta'); return; }
      const m = dcopy(s.data()) || {}; let ch = false;
      const ids = new Set(S.tests.map(t => t.id));
      for (const t of m.tests || []) if (!ids.has(t.id)) { S.tests.push(t); ch = true; }
      S.tests.sort((a, b) => a.date - b.date);
      if (ch && CARDS.length) rescoreTests(true);
      for (const [k, v] of Object.entries(m.lessons || {})) if (!S.lessons[k]) { S.lessons[k] = v; ch = true; }
      for (const [k, v] of Object.entries(m.acc || {})) { const cur = new Set(S.acc[k] || []); const n0 = cur.size; (v || []).forEach(x => cur.add(x)); if (cur.size !== n0) { S.acc[k] = [...cur]; ch = true; } }
      for (const [k, v] of Object.entries(m.mapst || {})) if (!S.mapst[k] || (v.t || 0) > (S.mapst[k].t || 0)) { S.mapst[k] = v; ch = true; }
      for (const [k, v] of Object.entries(m.sheets || {})) if (!S.sheets[k] || (v.date || 0) > (S.sheets[k].date || 0)) { S.sheets[k] = v; ch = true; }
      if ((m.upd || 0) > (S.upd || 0)) { if (m.settings) S.settings = { ...S.settings, ...m.settings }; if (m.day && m.day.date >= S.day.date) S.day = m.day; S.upd = m.upd; ch = true; }
      if (ch) { persist(); softRender(); }
    }, err);
  } catch (e) { setSync(false); }
}
let softT = null;
function softRender() { clearTimeout(softT); softT = setTimeout(() => { if (!RUN && !SESS && !QZ) route(); }, 500); }

/* ---------- powtórki (pudełka) ---------- */
const BOX = [0, 1, 3, 7, 14, 30];
function examDates() { return { szk: Date.parse(D.dates.szk + 'T12:30:00'), okr: Date.parse(D.dates.okr + 'T10:00:00'), ctr: Date.parse(D.dates.ctr + 'T09:00:00') }; }
function nextExam(t) { const e = examDates(); if (t < e.szk) return e.szk; if (t < e.okr) return e.okr; if (t < e.ctr) return e.ctr; return 0; }
function phase(t = now()) { const e = examDates(); return t < e.szk + DAY / 2 ? 'szk' : t < e.okr + DAY / 2 ? 'okr' : 'ctr'; }
function daysTo(ts, t = now()) { return Math.round((dayStart(ts) - dayStart(t)) / DAY); }
const MIN = 60000;
/* Powtórki jak w pozostałych kursach olimpijskich: cztery oceny, odstępy w dniach, bez kroków minutowych.
   Nowa karta: Powtórz – jutro (i jeszcze raz w tej sesji), Trudne – 2 dni, Dobrze – 4, Łatwe – 8.
   Karta powtarzana: Powtórz – jutro (i jeszcze raz w tej sesji), Trudne ×1,2, Dobrze ×2,5, Łatwe ×3,5 odstępu.
   Maks. 90 dni i najpóźniej dzień przed najbliższym etapem olimpiady. */
const GR = { bad: 'again', mid: 'hard', again: 'again', hard: 'hard', ok: 'ok', easy: 'easy' };
const prevIvl = st => !st ? 0 : st.ivl ? st.ivl : st.b ? BOX[Math.min(BOX.length - 1, st.b)] : 0;
function dayIvl(st, res, t) {
  const g = GR[res] || 'ok', base = st && st.q !== 'new' ? prevIvl(st) : 0;
  let d = g === 'again' ? 1 : g === 'hard' ? (base ? Math.max(base + 1, base * 1.2) : 2) : g === 'ok' ? (base ? Math.max(base + 2, base * 2.5) : 4) : (base ? Math.max(base + 4, base * 3.5) : 8);
  d = Math.min(d, 90);
  const ex = nextExam(t); if (ex) { const left = daysTo(ex, t); if (left > 1) d = Math.min(d, left - 1); }
  return Math.max(1, Math.round(d));
}
function schedule(st, res, t) {
  const g = GR[res] || 'ok', s = st ? { ...st } : { n: 0, w: 0 };
  const d = dayIvl(st, g, t);
  s.n = (s.n || 0) + 1; s.g = g;
  if (g === 'again') { s.w = (s.w || 0) + 1; if (st && st.q === 'rev') s.lapses = (s.lapses || 0) + 1; }
  s.ivl = d; s.q = 'rev'; s.step = 0; s.due = dayStart(t) + d * DAY; s.last = t;
  s.b = d >= 21 ? 5 : d >= 7 ? 4 : d >= 3 ? 3 : d >= 2 ? 2 : 1;
  return s;
}
function ivlLabel(st, res) { const d = dayIvl(st, res, now()); const g = GR[res]; return (g === 'again' ? 'jutro + dziś' : d === 1 ? 'jutro' : d < 31 ? `${d} dni` : `${Math.round(d / 30)} mies.`); }
function srsReschedule() { return 0; }
function srsModeHTML() { return '<p class="small muted" style="margin:6px 0 0">Nowa karta: Powtórz – jutro i jeszcze raz w tej sesji, Trudne – za 2 dni, Dobrze – za 4 dni, Łatwe – za 8 dni. Karta powtarzana: odstęp ×1,2 / ×2,5 / ×3,5. Najwyżej 90 dni i najpóźniej dzień przed najbliższym etapem olimpiady.</p>'; }
function srsModeBind() {}
const isDue = (s, t) => s && s.due <= dayStart(t) + DAY - 1;
const mastered = s => s && (s.q ? s.q === 'rev' && s.ivl >= 7 : s.b >= 3);
function rollDay() { const d = dayStart(now()); if (S.day.date !== d) { S.day = { date: d, newDone: 0 }; } }

/* ---------- budowa kart ---------- */
const POOLS = {
  szk: { n: 'Testy szkolne 2013–2025', d: '520 pytań wielokrotnego wyboru z 13 edycji (dział I programu)', lvl: 'szk' },
  okr1: { n: 'Testy okręgowe cz. I 2013–2025', d: '559 pytań wielokrotnego wyboru z 13 edycji (działy I–II)', lvl: 'okr' },
  poj: { n: 'Fiszki z lekcji', d: 'każdy wiersz tabel z lekcji: daty, urzędy, kadencje, liczby, osoby, paremie', lvl: 'szk' },
  okr2: { n: 'Zadania otwarte – okręgowy cz. II', d: 'arkusze 2013–2025 rozbite na zadania z kluczem i wycinkiem arkusza', lvl: 'okr' },
  ctr1: { n: 'Zadania etapu centralnego cz. I', d: 'zadania z arkuszy centralnych 2013–2025 z kluczem', lvl: 'ctr' },
  ctr2: { n: 'Centralny cz. II – archiwalne programy zmienne', d: 'części II z lat 2013–2025 (prezydentury, Konstytucja, sądy, prawa człowieka, 20 lat w UE, II kadencja A. Dudy)', lvl: 'ctr' },
  aut: { n: 'Pytania autorskie – program zmienny i aktualności', d: '40 nowych pytań w stylu olimpiady: Polska w UE i stan na XI 2026', lvl: 'szk' },
  qz: { n: 'Quizy finałowe', d: '760 pytań ustnych z 8 quizów (2014–2025)', lvl: 'ctr' },
  logo: { n: 'Loga i symbole', d: 'godło, organy państwa, partie, organizacje międzynarodowe – rozpoznaj znak', lvl: 'okr' },
  osoby: { n: 'Osoby – kto jest kim', d: 'ok. 90 osób: urzędy w Polsce, rząd, sądy i organy kontroli, Polacy w instytucjach UE, świat (w obie strony)', lvl: 'okr' },
};
const LVL_OF_T = t => (TOP[t] && TOP[t].st) || 'okr';
function buildCards() {
  const C = [];
  for (const m of D.mc) C.push({ ...m, k: 'mc', ans: m.k, pool: m.pool || m.st, lvl: m.lvl || (m.st === 'szk' ? 'szk' : 'okr') });
  for (const o of D.op) C.push({ ...o, k: 'op' });
  for (const q of D.qz) C.push({ ...q, k: 'qz', pool: 'qz', lvl: 'ctr' });
  for (const b of D.lc) C.push({ ...b, k: 'bc', pool: b.pool || ({ D: 'daty', T: 'poj', O: 'post' }[b.kind] || 'poj'), lvl: b.lvl || LVL_OF_T(b.t), tg: b.tg || [] });
  CARDS = C; CI = {}; for (const c of C) CI[c.id] = c;
}
const sheetLabel = sid => { const s = D.sheets.find(x => x.id === sid); return s ? s.name : sid; };
const lvlRank = { szk: 0, okr: 1, ctr: 2 };

/* ---------- nawigacja ---------- */
const NAV = [
  ['', 'Start', '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>'],
  ['program', 'Program', '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'],
  ['analiza', 'Analiza', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  ['lekcje', 'Lekcje', '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/>'],
  ['fiszki', 'Fiszki', '<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 2h12a2 2 0 0 1 2 2v12"/>'],
  ['testy', 'Testy', '<path d="M9 11l2 2 4-4M5 3h14v18H5z"/>'],
  ['arkusze', 'Arkusze', '<path d="M6 2h9l5 5v15H6zM14 2v6h6"/>'],
  ['mapa', 'Mapa', '<path d="M9 3 3 6v15l6-3 6 3 6-3V3l-6 3zM9 3v15M15 6v15"/>'],
  ['szukaj', 'Szukaj', '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'],
];
const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
function navHTML() {
  const cur = (location.hash.replace(/^#\/?/, '').split(/[-/]/)[0] || ''); 
  const map = { pkt: 'program', lekcja: 'lekcje', sesja: 'fiszki', test: 'testy', wynik: 'testy', arkusz: 'arkusze', quiz: 'testy' };
  const act = map[cur] ?? cur;
  $('#tabs').innerHTML = NAV.map(([h, n]) => `<a href="#${h}" class="${act === h ? 'on' : ''}">${n}</a>`).join('');
  const bot = [NAV[0], NAV[1], NAV[4], NAV[5], ['wiecej', 'Więcej', '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>']];
  $('#bottom').innerHTML = bot.map(([h, n, p]) => `<a href="#${h}" class="${act === h || (h === 'wiecej' && ['analiza', 'lekcje', 'arkusze', 'mapa', 'osoby', 'loga', 'szukaj', 'wiecej', 'ustawienia'].includes(act)) ? 'on' : ''}">${svg(p)}<span>${n}</span></a>`).join('');
}
function route() {
  const h = location.hash.replace(/^#\/?/, ''); const parts = h.split(/[-/]/); const p = parts[0] === 'start' ? '' : parts[0]; const a = parts[1], b = parts.slice(2).join('-');
  if (RUN && p !== 'test') { runSave(); if (RUN.timer) clearInterval(RUN.timer); RUN = null; toast('Test zapisany – wrócisz do niego przyciskiem „Wznów”.'); }
  if (p !== 'quiz') { if (QZ && QZ.timer) clearInterval(QZ.timer); QZ = null; }
  if (p !== 'sesja') SESS = null;
  ROUTE = h; navHTML(); setTimeout(runBannerBind, 0);
  const app = $('#app');
  const V = { '': vHome, analiza: vAnaliza, lekcje: vLekcje, lekcja: vLekcja, fiszki: vFiszki, sesja: vSesja, testy: vTesty, test: vTest, wynik: vWynik, quiz: vQuiz, mapa: vMapa, loga: vLoga, osoby: vOsoby, arkusze: vArkusze, arkusz: vArkusz, program: vProgram, pkt: vPunkt, szukaj: vSzukaj, wiecej: vWiecej, ustawienia: vUstawienia };
  (V[p] || vHome)(app, a, b);
  if (!p || !['sesja', 'test', 'quiz'].includes(p)) window.scrollTo(0, 0);
}
function ask(msg, yes, onYes) {
  const d = document.createElement('div'); d.className = 'modal';
  d.innerHTML = `<div class="mbox" role="dialog" aria-modal="true"><p>${esc(msg)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-x="0">Anuluj</button><button class="btn red" data-x="1">${esc(yes)}</button></div></div>`;
  document.body.appendChild(d); const close = () => d.remove();
  d.onclick = e => { const x = e.target.dataset.x; if (e.target === d || x === '0') close(); if (x === '1') { close(); onYes(); } };
  d.querySelector('[data-x="1"]').focus();
}
function stopRun() { if (RUN && RUN.timer) clearInterval(RUN.timer); RUN = null; runClear(); }
const RUNKEY = LS + '-run';
function runSave() { if (!RUN) return; const R = RUN; const left = R.mins ? Math.max(0, R.start + R.mins * 60000 - now()) : 0;
  const v = { id: R.id, kind: R.kind, title: R.title, mins: R.mins, items: R.items, ans: R.ans, typed: R.typed, tr: R.tr || 0, shown: R.shown || {}, marks: R.marks || {}, left, t: now() };
  try { localStorage.setItem(RUNKEY, JSON.stringify(v)); } catch (e) {} }
function runLoad() { try { const x = JSON.parse(localStorage.getItem(RUNKEY) || 'null'); return x && x.items && x.items.length ? x : null; } catch (e) { return null; } }
function runClear() { try { localStorage.removeItem(RUNKEY); } catch (e) {} }
function runResume() { const x = runLoad(); if (!x) return; if (RUN && RUN.timer) clearInterval(RUN.timer);
  RUN = { id: x.id, kind: x.kind, title: x.title, mins: x.mins, items: x.items, ans: x.ans || {}, typed: x.typed || {}, tr: x.tr || 0, shown: x.shown || {}, marks: x.marks || {}, start: x.mins ? now() - (x.mins * 60000 - (x.left || 0)) : now() };
  go('#test'); }
function runBanner() { const x = runLoad(); if (!x || RUN) return ''; const n = Object.keys(x.ans || {}).length + Object.keys(x.typed || {}).length;
  return `<div class="card row between" id="resume" style="border-color:var(--un)"><span><b>${x.tr ? 'Niedokończony trening' : 'Niedokończony test'}:</b> ${esc(x.title || '')} <span class="small muted">· odpowiedzi: ${n}${x.mins ? ` · zostało ${Math.ceil((x.left || 0) / 60000)} min` : ''}</span></span><span class="row"><button class="btn pri sm" id="rs-go">Wznów</button><button class="btn sm" id="rs-no">Porzuć</button></span></div>`; }
function runBannerBind() { const g = $('#rs-go'); if (g) g.onclick = runResume; const n = $('#rs-no'); if (n) n.onclick = () => ask('Porzucić niedokończony test? Odpowiedzi zostaną usunięte.', 'Porzuć', () => { runClear(); route(); }); }
const go = h => { location.hash = h; };

/* ---------- START ---------- */
function stats(filter) {
  const t = now(); let total = 0, seen = 0, mast = 0, due = 0;
  for (const c of CARDS) { if (filter && !filter(c)) continue; total++; const s = S.cards[c.id]; if (s) { seen++; if (mastered(s)) mast++; if (isDue(s, t)) due++; } }
  return { total, seen, mast, due };
}
const STAGE = {
  szk: { n: 'Etap szkolny', d: 'wtorek 3 XI 2026, 12:30 · 40 pytań, 40 min', lvl: 1 },
  okr: { n: 'Etap okręgowy', d: 'sobota 12 XII 2026, 10:00 · cz. I (40 pytań) i cz. II (40 pkt)', lvl: 1 },
  ctr: { n: 'Etap centralny', d: 'niedziela 7 III 2027 · 50 + 40 pkt + quiz', lvl: 2 },
};
function vHome(app) {
  rollDay();
  const e = examDates(), t = now(), ph = phase(t);
  const tgt = ph === 'szk' ? e.szk : ph === 'okr' ? e.okr : e.ctr;
  const dl = daysTo(tgt, t);
  const st = stats(c => ph === 'szk' ? c.lvl === 'szk' : ph === 'okr' ? lvlRank[c.lvl] <= 1 : true);
  const lastT = S.tests.slice(-3).reverse();
  const lessonsDone = Object.keys(S.lessons).length;
  app.innerHTML = `${runBanner()}
  <section class="hero">
    ${starRing('ring')}
    <div>
      <div class="eyebrow">XV Ogólnopolska Olimpiada Wiedzy o III RP · COPTIOSH</div>
      <h1>Od testu szkolnego <em>do finału</em></h1>
      <p class="lead">Wszystkie arkusze z 13 edycji (2013/14–2025/26) zamienione na fiszki z wyjaśnieniem każdej odpowiedzi, ${D.lessons.length} lekcji według programu z aktualnym stanem na 16 listopada 2026, program zmienny „Miejsce i rola Polski w UE”, zadania otwarte z wycinkami arkuszy i kluczem, quiz finałowy na czas i generator testów każdego etapu.</p>
      <div class="row"><a class="btn pri big" href="#sesja">Powtórka na dziś</a><a class="btn big" href="#testy">Test próbny</a><a class="btn big" href="#lekcja-L34">Program zmienny</a></div>
    </div>
    <div class="count">
      <div class="k">${STAGE[ph].n}</div>
      <div class="big">${dl > 0 ? dl : 'dziś'}<small>${dl > 0 ? plural(dl, 'dzień', 'dni', 'dni') : ''}</small></div>
      <div class="r"><span>${STAGE[ph].d}</span></div>
      <div class="r"><span>Etap szkolny</span><b>3 XI 2026</b></div>
      <div class="r"><span>Etap okręgowy</span><b>12 XII 2026</b></div>
      <div class="r"><span>Etap centralny</span><b>7 III 2027</b></div>
    </div>
  </section>
  <div class="grid g4" style="margin-top:16px">
    <div class="card kpi"><div class="n">${st.due}</div><div class="l">kart do powtórki dziś</div></div>
    <div class="card kpi"><div class="n">${st.seen}<span class="small muted"> / ${st.total}</span></div><div class="l">kart przerobionych (zakres: ${ph === 'szk' ? 'szkolny' : ph === 'okr' ? 'okręgowy' : 'całość'})</div><div class="bar" style="margin-top:8px"><i style="width:${pct(st.seen, st.total)}%"></i></div></div>
    <div class="card kpi"><div class="n">${st.mast}</div><div class="l">kart opanowanych (≥ 7 dni)</div></div>
    <div class="card kpi"><div class="n">${lessonsDone}<span class="small muted"> / ${D.lessons.length}</span></div><div class="l">lekcji przeczytanych</div></div>
  </div>
  <div class="callout"><b>Zmiany od poprzedniej edycji, o które zapyta klucz:</b> Prezydent K. Nawrocki (od 6 VIII 2025), Marszałek Sejmu W. Czarzasty, wicemarszałek M. Horała (Rozwój Plus), RPO S. Gregorczyk-Abram, I Prezes SN Z. Kapiński, przewodniczący KRS D. Zawistowski, Prezes NIK M. Haładyj, prezes ZUS L. Laska, szef BBN B. Grodecki, partia KO zamiast PO, Nowoczesnej i iPL, nowe kluby Rozwój Plus i Centrum, spór o kierowanie TK. <a href="#lekcja-L33">Lekcja L33 →</a></div>
  <h2>Plan do ${ph === 'szk' ? 'etapu szkolnego' : ph === 'okr' ? 'etapu okręgowego' : 'finału'}</h2>
  ${planHTML(ph)}
  <h2>Na skróty</h2>
  <div class="grid g3">
    <a class="tile" href="#lekcje"><b>Lekcje i ściągi</b><span>${D.lessons.length} lekcji: dział I (szkolny), II (okręgowy), III (centralny), program zmienny, aktualności i strategia</span></a>
    <a class="tile" href="#fiszki"><b>Fiszki</b><span>${CARDS.length} kart: testy archiwalne, zadania otwarte, quizy, osoby, loga i tabele z lekcji</span></a>
    <a class="tile" href="#testy"><b>Generator testów</b><span>szkolny, okręgowy cz. I i II, centralny cz. I i II (program zmienny), quiz finałowy na czas</span></a>
    <a class="tile" href="#lekcja-L12"><b>Kadencje i szefowie</b><span>19 instytucji z pkt 18 programu: skrót, kto powołuje, ile lat, kto rządzi teraz</span></a>
    <a class="tile" href="#osoby"><b>Osoby – kto jest kim</b><span>${(D.people || []).length} osób: urzędy w Polsce, rząd, sądy, Polacy w instytucjach UE, świat – fiszki w obie strony</span></a>
    <a class="tile" href="#lekcja-L37"><b>Strategia i klucz</b><span>format etapów, schodki punktowe, punkt pocieszenia, nawyki organizatora i sporne klucze</span></a>
    <a class="tile" href="#arkusze"><b>Arkusze oryginalne</b><span>${D.sheets.length} arkuszy z kluczami z lat 2013/14–2025/26</span></a>
    <a class="tile" href="#mapa"><b>Mapa Europy</b><span>program zmienny: rok wejścia do UE (Wspólnot), NATO, Rady Europy, stolice</span></a>
    <a class="tile" href="#analiza"><b>Analiza etapów</b><span>tematy, typy zadań i pułapki organizatora policzone na całym archiwum</span></a>
  </div>
  ${lastT.length ? `<h2>Ostatnie testy</h2><div class="card">${lastT.map(testRow).join('')}</div>` : ''}
  <p class="foot">Stan materiałów: ${fmtDate(Date.parse(D.built))}. Arkusze, regulamin i program: coptiosh.eu/owoiiirp. Fakty bieżące sprawdzone w źródłach oficjalnych (gov.pl, sejm.gov.pl i API Sejmu, senat.gov.pl, prezydent.pl, sn.pl, trybunal.gov.pl, stat.gov.pl, pkw.gov.pl, strony instytucji UE) – źródła w lekcjach L12 i L33. Przed każdym etapem sprawdź, czy któryś urząd nie zmienił obsady: organizator pyta o stan w dniu testu.</p>`;
}
function planHTML(ph) {
  const P = {
    szk: [
      ['do 3 XI', 'Dział I: L01–L18. Codziennie 40 nowych fiszek z „Testy szkolne”.', ['lekcje', 'fiszki']],
      ['3 XI', 'Etap szkolny: 40 pytań / 40 min, punkt tylko za komplet. Próg 20 pkt.', []],
    ],
    okr: [
      ['do 29 XI', 'Dział II: L19–L24 (partie, wskaźniki demokracji, prawo, prawo cywilne, karne i administracyjne). Fiszki: „Testy okręgowe cz. I” (559 pytań) + „Fiszki z lekcji”. Powtórz dział I – jest w zakresie.', ['lekcje', 'fiszki']],
      ['30 XI – 6 XII', 'Zadania otwarte cz. II – codziennie jeden arkusz okręgowy z lat 2021–2025 na czas (40 min), ocena kluczem lub przez Claude. Kluczowe tabele: L12 (kadencje), L08 (N/C/Z/S), L11 (mapa województw), L19 (loga i liderzy partii).', ['testy', 'arkusze']],
      ['7–11 XII', 'Aktualności (L33) i strategia (L37–L38); test „Okręgowy cz. I” na czas co drugi dzień; przejrzyj tagi „pułapka”, „sporne”, „aktualne”.', ['lekcje', 'testy']],
      ['12 XII', 'Etap okręgowy: cz. I o 10:00 (40 pytań, 40 min, kratka z liczbą zaznaczeń), cz. II (40 pkt, 40 min).', []],
    ],
    ctr: [
      ['XII–I', 'Dział III: L25–L33 (polityki publiczne, bezpieczeństwo, zdrowie, prawa człowieka, UE, ONZ, NATO, rządy PiS, aktualności). Arkusze centralne cz. I.', ['lekcje', 'arkusze']],
      ['II', 'Program zmienny w szczegółach (L34–L36): daty dzienne, Polacy w instytucjach UE, liczba miejsc, okresy 2004–2015, 2015–2023, od 2023; mapa Europy codziennie; arkusz 2024/25 cz. II („20 lat Polski w UE”).', ['lekcje', 'mapa']],
      ['1–6 III', 'Quiz finałowy na czas, test „Centralny cz. II”, aktualności na dzień finału.', ['quiz', 'testy']],
      ['7 III', 'Finał: cz. I – 50 pkt / 50 min (całość programu), cz. II – 40 pkt / 40 min (program zmienny), cz. III – quiz 10 pkt dla 10 najlepszych.', []],
    ],
  }[ph];
  return `<div class="card"><table class="plan"><tbody>${P.map(r => `<tr><td class="mono" style="white-space:nowrap;width:120px">${r[0]}</td><td>${r[1]}</td><td style="width:1%;white-space:nowrap">${r[2].map(x => `<a class="btn sm" href="#${x}">${(NAV.find(n => n[0] === x) || [x, x === 'quiz' ? 'Quiz' : x])[1]}</a>`).join(' ')}</td></tr>`).join('')}</tbody></table>
  <p class="small muted" style="margin:10px 0 0">Plan przełącza się automatycznie po każdym etapie.</p></div>`;
}
function testRow(t) { return `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)"><span><b>${esc(t.title)}</b> <span class="muted small">· ${fmtShort(t.date)}</span></span><span class="mono">${fmtPts(t.score)} / ${t.max} pkt (${pct(t.score, t.max)}%)</span></div>`; }
const fmtPts = x => Number.isInteger(x) ? x : x.toFixed(1).replace('.', ',');

/* ---------- ANALIZA ---------- */
function bars(rows, max, cls = 'c1', unit = '') {
  return rows.map(([lbl, v, v2]) => `<div class="hb"><span class="lbl" title="${esc(lbl)}">${esc(lbl)}</span><span class="t"><i class="${cls}" style="width:${pct(v, max)}%"></i>${v2 != null ? `<i class="c2" style="width:${pct(v2, max)}%"></i>` : ''}</span><span class="num mono small">${fmtPts(v)}${v2 != null ? '/' + fmtPts(v2) : ''}${unit}</span></div>`).join('');
}
const tname = c => (TOP[c] || {}).n || c;
function vAnaliza(app) {
  const A = D.analysis;
  const order = D.topics.map(t => t.c);
  const mcRows = st => order.filter(k => A['mc_' + st][k]).map(k => [tname(k), A['mc_' + st][k]]).sort((a, b) => b[1] - a[1]);
  const kl = A.k_len, kn = Object.values(kl).reduce((a, b) => a + b, 0);
  const opRows = part => order.filter(k => A.op_pts_topic[part + '|' + k]).map(k => [tname(k), A.op_pts_topic[part + '|' + k]]).sort((a, b) => b[1] - a[1]);
  const cats = {}; for (const [ed, yr, n, c] of A.qz_cat) { const k = c.replace(/[:.]$/, '').toLowerCase().slice(0, 70); (cats[k] = cats[k] || []).push(ed); }
  const catRows = Object.entries(cats).sort((a, b) => b[1].length - a[1].length);
  const my = topicMastery();
  const mx = arr => Math.max(1, ...arr.map(r => r[1]));
  const tg = A.tags || {};
  app.innerHTML = `
  <div class="eyebrow">Mapa olimpiady</div><h1>Co się punktuje na którym etapie</h1>
  <p class="lead">Policzone na całym archiwum 2013/14–2025/26: ${A.mc_szk_n + A.mc_okr1_n} pytań testowych, ${D.op.length} zadań otwartych (okręgowe cz. II i centralne) i ${D.qz.length} pytań z quizów finałowych. Tematy przypisano do lekcji kursu.</p>
  <div class="grid g3">
    <div class="card stage"><div class="eyebrow">I stopień – szkolny (3 XI 2026)</div><b>40 pytań wielokrotnego wyboru, 40 min</b><p class="small">Dział I programu (38 punktów: ustrój RP, instytucje, historia ustroju, społeczeństwo obywatelskie). Awans: min. 50% (20 pkt); wyjątkowo jeden uczeń ze szkoły z min. 40%.</p></div>
    <div class="card stage"><div class="eyebrow">II stopień – okręgowy (12 XII 2026)</div><b>Cz. I: 40 pytań, 40 min · Cz. II: 40 pkt, 40 min</b><p class="small">Działy I–II (partie, wskaźniki demokracji, prawo). Do cz. II przechodzi do 12 najlepszych w okręgu (min. 40%). Na centralny: min. 50% z obu części i limit okręgu – ok. 80 osób w kraju.</p></div>
    <div class="card stage c"><div class="eyebrow">III stopień – centralny (7 III 2027)</div><b>Cz. I: 50 pkt / 50 min · Cz. II: 40 pkt / 40 min · Cz. III: quiz</b><p class="small">Cz. I – cały program stały (działy I–III); cz. II – program zmienny „Miejsce i rola Polski w UE”; quiz – 10 najlepszych, 10 pytań z 10 kategorii.</p></div>
  </div>
  <div class="callout"><b>Wniosek strategiczny.</b> ${pct(kn - (kl[1] || 0), kn)}% pytań testowych ma więcej niż jedną poprawną odpowiedź, a punkt jest tylko za komplet – precyzja wygrywa. W cz. II okręgowego i na centralnym klucz wymaga pełnych nazw, poprawnych nazwisk, kadencji i dat dziennych; za serie (6 dat, 8 skrótów) są schodki punktowe, a za mapę i tabele – punkt pocieszenia. Najwięcej punktów dają: instytucje i kadencje, Rada Ministrów i administracja, organizacje międzynarodowe, Sejm i Senat, partie z liderami, a w tym roku – Polska w UE.</div>
  <h2>Testy wyboru – etap szkolny i okręgowy cz. I</h2>
  <div class="grid g2">
    <div class="card"><h3>Etap szkolny – tematy</h3><div class="legend"><span><i class="c2"></i>testy szkolne (${A.mc_szk_n})</span></div>${bars(mcRows('szk'), mx(mcRows('szk')), 'c2')}</div>
    <div class="card"><h3>Etap okręgowy cz. I – tematy</h3><div class="legend"><span><i class="c1"></i>testy okręgowe (${A.mc_okr1_n})</span></div>${bars(mcRows('okr1'), mx(mcRows('okr1')))}</div>
  </div>
  <div class="card"><h3>Jak zbudowane są pytania testowe</h3>
    <div class="grid g4">${[1, 2, 3, 4].map(n => `<div class="kpi"><div class="n">${pct(kl[n] || 0, kn)}%</div><div class="l">pytań z ${n} ${plural(n, 'poprawną odpowiedzią', 'poprawnymi', 'poprawnymi')}</div></div>`).join('')}</div>
    <ul class="small" style="margin-top:12px">
      <li><b>${A.all4} pytań (${pct(A.all4, kn)}%) ma wszystkie cztery odpowiedzi poprawne</b>.</li>
      <li>Odpowiedź „żaden / żadne z powyższych” pojawia się w ${A.zaden} pytaniach i jest poprawna w ${A.zaden_ok} (${pct(A.zaden_ok, A.zaden)}%) – częściej niż myślisz, zwłaszcza przy liczbach, datach i „aktualnie”.</li>
      <li>${A.alt} pytań ma w kluczu wariant alternatywny („lub”) – kurs zalicza oba.</li>
      <li>W kursie oznaczono: ${tg.pulapka || 0} pułapek (przekręcone nazwiska, RFN zamiast Niemiec, Rada Europejska vs Rada Europy), ${tg.sporne || 0} kluczy spornych, ${tg.blad_klucza || 0} kluczy nieaktualnych lub błędnych i ${tg.aktualne || 0} pytań zależnych od czasu (przeredagowanych na rok testu).</li>
      <li>${A.repeats} pytań w archiwum to niemal dosłowne powtórki z innej edycji (${A.repeat_groups} grup) – fiszki z archiwum to najszybszy zysk.</li>
    </ul></div>
  <h2>Okręgowy cz. II i centralny – zadania otwarte</h2>
  <div class="grid g2">
    <div class="card"><h3>Okręgowy cz. II – punkty wg tematu</h3>${bars(opRows('okr2'), mx(opRows('okr2')), 'c1', ' pkt')}</div>
    <div class="card"><h3>Stałe typy zadań cz. II</h3><ul class="small">
      <li><b>Logotypy partii</b> → nazwa, lider, czy partia istnieje (5 pkt).</li>
      <li><b>Skróty z kadencjami</b> (KRS, KRRiT, RPO, RPP…), liczby w RP (gminy, powiaty, okręgi).</li>
      <li><b>Prezydenci, premierzy, marszałkowie</b> – imię, nazwisko, lata; rządy powołane w II i III kroku.</li>
      <li><b>Tabela N / C / Z / S</b> – organy naczelne, centralne, administracja zespolona i specjalna.</li>
      <li><b>Daty z I RP i konstytucji</b> (schodki punktowe), typy kultury politycznej, kodeksy z datami.</li>
      <li><b>Praca ze źródłem</b> (5–10 pkt): mapa województw z literami, schemat partii, tekst ustawy.</li></ul>
      <p class="small muted">Ocena: literówka w nazwisku = błąd; „[…]” w kluczu – wariant albo element nieobowiązkowy; podanie więcej odpowiedzi niż trzeba z jedną błędną = 0 pkt.</p></div>
  </div>
  <div class="grid g2">
    <div class="card"><h3>Centralny cz. I – punkty wg tematu</h3>${bars(opRows('ctr1'), mx(opRows('ctr1')), 'c3', ' pkt')}</div>
    <div class="card"><h3>Centralny cz. II – archiwum programu zmiennego</h3>${bars(opRows('ctr2'), mx(opRows('ctr2')), 'c4', ' pkt')}<p class="small muted">Temat cz. II zmienia się co roku: narodziny III RP (2013/14), prezydentury Wałęsy, Kwaśniewskiego, L. Kaczyńskiego, Komorowskiego i Dudy, Konstytucja III RP (2021/22), władza sądownicza (2022/23), prawa człowieka a Polska (2023/24), 20 lat Polski w UE (2024/25), II kadencja A. Dudy (2025/26). W 2026/27: Miejsce i rola Polski w UE – lekcje L34–L36 i arkusz 2024/25.</p></div>
  </div>
  <div class="grid g2">
    <div class="card"><h3>Quiz finałowy – kategorie</h3><div class="tw" style="max-height:420px;overflow:auto"><table class="small"><tbody>${catRows.map(([k, eds]) => `<tr><td>${esc(k[0].toUpperCase() + k.slice(1))}</td><td class="mono" style="white-space:nowrap">${eds.join(', ')}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h3>Zasady quizu</h3><p class="small">10 kategorii po 10 pytań; każdy z 10 finalistów dostaje jedno pytanie z każdej kategorii. 15 sekund na rozpoczęcie odpowiedzi, liczy się pierwsza odpowiedź. Pełna odpowiedź – 1 pkt, błędna lub niepełna – 0 pkt.</p><p class="small"><b>Pewniaki</b> (kategorie powtarzane w quizach): kadencje organów, partie i ich liderzy lub skróty, organizacje międzynarodowe i ich siedziby, NATO, droga Polski do UE, KRS, premierzy i ministrowie (aktualny skład RM), kodeksy z latami, Konstytucja RP, daty i wydarzenia.</p><a class="btn pri" href="#quiz">Trenuj quiz na czas</a></div>
  </div>
  <h2>Co z tego wynika – priorytety</h2>
  <div class="card tw"><table><thead><tr><th>#</th><th>Na okręgowy (12 XII)</th><th>Na centralny (7 III)</th></tr></thead><tbody>
    <tr><td><b>1</b></td><td>Fiszki z 26 testów wyboru (szkolne + okręgowe cz. I) – pułapki, „żadne z nich”, „aktualnie”</td><td>Arkusze centralne cz. I 2019–2025: loga, ministrowie, kodeksy, paremie, podmioty polityki gospodarczej</td></tr>
    <tr><td><b>2</b></td><td>Zadania otwarte cz. II: kadencje, skróty, prezydenci i premierzy, N/C/Z/S, mapa województw</td><td>Program zmienny w szczegółach: daty dzienne, Polacy w instytucjach UE, liczba miejsc – cz. II 40 pkt</td></tr>
    <tr><td><b>3</b></td><td>Aktualności (L33) i partie (L19)</td><td>Quiz finałowy na czas, aktualności na dzień finału</td></tr>
  </tbody></table></div>
  ${my.length ? `<h2>Twoje wyniki wg tematów</h2><div class="card">${bars(my.map(r => [tname(r.t), r.ok, null]), 100, 'c4', '%')}<p class="small muted">Odsetek kart danego tematu ocenionych jako „Dobrze” lub „Łatwe” przy ostatniej powtórce (min. 5 kart).</p></div>` : ''}`;
}
function topicMastery() {
  const agg = {};
  for (const c of CARDS) { const s = S.cards[c.id]; if (!s) continue; const a = agg[c.t] || (agg[c.t] = { t: c.t, n: 0, ok: 0 }); a.n++; if (s.b > 0) a.ok++; }
  return Object.values(agg).filter(a => a.n >= 5).map(a => ({ t: a.t, ok: pct(a.ok, a.n) })).sort((a, b) => a.ok - b.ok);
}

/* ---------- LEKCJE ---------- */
const GRP = { SZK: 'Dział I – stopień szkolny (obowiązuje na każdym etapie)', OKR: 'Dział II – stopień okręgowy', CTR: 'Dział III – stopień centralny', ZM: 'Program zmienny XV edycji – Miejsce i rola Polski w UE (centralny cz. II)', A: 'Aktualności i strategia' };
function vLekcje(app) {
  const groups = {};
  for (const l of D.lessons) (groups[l.grp] || (groups[l.grp] = [])).push(l);
  app.innerHTML = `<div class="eyebrow">Moduł merytoryczny</div><h1>Lekcje i ściągi</h1>
  <p class="lead">Lekcje według programu tematycznego OWoIIIRP (Zał. 1 i 2 do regulaminu): dział I (zakres szkolny), dział II (okręgowy), dział III (centralny), program zmienny XV edycji, na końcu aktualności i strategia. Fakty bieżące – stan na 10 XII 2026. Każda lekcja ma ściągę do druku oraz przyciski do fiszek i testu z tematu.</p>
  ${D.lessons.length ? '' : '<div class="card empty">Lekcje są w przygotowaniu.</div>'}
  ${Object.keys(GRP).filter(g => groups[g]).map(g => `<h2>${GRP[g]}</h2><div class="toc">${groups[g].map(l => `<a href="#lekcja-${l.id}"><span class="no">${l.id}</span><span><b>${esc(l.title)}</b><span class="mt">${esc(l.prog)} · ${l.min} min · ${l.t.map(tname).join(', ')}</span></span><span class="done-dot ${S.lessons[l.id] ? 'on' : ''}">${S.lessons[l.id] ? '✓' : ''}</span></a>`).join('')}</div>`).join('')}`;
}
function vLekcja(app, id) {
  const i = D.lessons.findIndex(l => l.id === id); const l = D.lessons[i];
  if (!l) { app.innerHTML = '<div class="empty">Nie ma takiej lekcji.</div>'; return; }
  const n = l.pool ? CARDS.filter(c => c.pool === l.pool).length : CARDS.filter(c => l.t.includes(c.t)).length;
  const fbtn = `<a class="btn sm" href="${l.pool ? '#sesja-p-' + l.pool : '#sesja-t-' + l.t.join('-')}">${l.pool ? 'Fiszki: ' + (POOLS[l.pool] ? POOLS[l.pool].n : l.pool) : 'Fiszki z tematu'} (${n})</a>`;
  const prev = D.lessons[i - 1], next = D.lessons[i + 1];
  app.innerHTML = `<div class="lesson">
    <div class="small noprint"><a href="#lekcje">← Lekcje</a></div>
    <div class="eyebrow" style="margin-top:12px">${esc(GRP[l.grp] || '')} · program: ${esc(l.prog)}</div>
    <h1>${esc(l.title)}</h1>
    ${l.lead ? `<p class="lead">${esc(l.lead)}</p>` : ''}${logoStrip(l.id)}
    <div class="row noprint" style="margin:6px 0 18px"><button class="btn sm" id="tSc">Pokaż ściągę</button><button class="btn sm" id="pr">Ściąga PDF</button>${fbtn}<button class="btn sm" id="tst">Test z tematu</button></div>
    <div id="lsc" class="sheet" hidden>${l.sc || '<p>Brak ściągi.</p>'}</div>
    <div class="md" id="lmd">${l.h}</div>
    <div class="row noprint" style="margin:24px 0"><button class="btn ${S.lessons[l.id] ? '' : 'pri'}" id="done">${S.lessons[l.id] ? '✓ Przeczytane' : 'Oznacz jako przeczytane'}</button></div>
    <div class="grid g2 noprint">${prev ? `<a class="tile" href="#lekcja-${prev.id}"><span>← poprzednia</span><b>${esc(prev.title)}</b></a>` : '<span></span>'}${next ? `<a class="tile" href="#lekcja-${next.id}" style="text-align:right"><span>następna →</span><b>${esc(next.title)}</b></a>` : ''}</div>
  </div>`;
  if (window.Czytnik) Czytnik.enhance($('#lmd'), { ns: LS, id: l.id, accent: 'var(--un)', quiz: t => (D.lc || []).filter(c => { const s = c.src || ''; return s.startsWith('Lekcja ' + l.id + ' ') && (s.endsWith(' – ' + t) || s.endsWith(' · ' + t)); }).map(c => ({ q: c.q, a: c.a, e: c.e })) });
  $('#tSc').onclick = () => { const s = $('#lsc'); s.hidden = !s.hidden; $('#lmd').hidden = !s.hidden ? true : false; $('#tSc').textContent = s.hidden ? 'Pokaż ściągę' : 'Pokaż lekcję'; };
  $('#pr').onclick = () => downloadPdf(l.id, l.title);
  $('#done').onclick = () => { if (S.lessons[l.id]) delete S.lessons[l.id]; else S.lessons[l.id] = now(); save(); vLekcja(app, id); };
  if ($('#tst')) $('#tst').onclick = () => { if (l.pool === 'qz') return go('#quiz'); const pr = l.pool && PRESETS.find(p => p.kind === ({ qz: 'quiz' }[l.pool] || l.pool)); if (pr) startTest({ ...pr }); else startTest({ kind: 'custom', title: 'Test z tematu: ' + l.title, topics: l.t, n: 20, mins: 20 }); };
}

async function downloadPdf(id, title) {
  const url = id ? `sciagi/${id}.pdf` : 'sciagi/wszystkie.pdf';
  const name = id ? `Sciaga-OW3RP-${id}.pdf` : 'Sciagi-OW3RP-wszystkie.pdf';
  toast('Przygotowuję PDF…');
  try {
    const blob = await (await fetch(url)).blob();
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (dl) { await dl.save({ filename: name, data: blob }); toast('Zapisano PDF'); return; }
    toast('Pobieranie działa w Claude – otwieram PDF'); window.open(url, '_blank');
  } catch (e) { if (e && e.code === 'declined') return; toast('Nie udało się zapisać – otwieram PDF'); window.open(url, '_blank'); }
}

/* ---------- FISZKI ---------- */
function vFiszki(app) {
  try { srsReschedule(); } catch (e) {}
  rollDay();
  const t = now();
  const f = S.settings.fz || (S.settings.fz = { pools: phase() === 'szk' ? ['szk', 'poj', 'aut'] : ['szk', 'okr1', 'okr2', 'poj', 'aut'], topic: '', flag: '' });
  const pstats = Object.keys(POOLS).map(p => ({ p, ...stats(c => c.pool === p) })).filter(s => s.total);
  app.innerHTML = `<div class="eyebrow">Powtórki</div><h1>Fiszki</h1>
  <p class="lead">Front: pytanie (z odpowiedziami a–d, jeśli to test). Możesz zaznaczyć odpowiedź albo wpisać swoją. Odwrót: klucz, wyjaśnienie, ramka „Uwaga” przy spornych kluczach i źródło. Po odwróceniu oceniasz kartę jednym z czterech przycisków: Powtórz, Trudne, Dobrze, Łatwe – na każdym widać, kiedy karta wróci.</p>${srsModeHTML()}
  <div class="card"><div class="row between"><b>Zestaw na sesję</b><span class="small muted">nowych dziś: ${S.day.newDone} / ${S.settings.newPerDay} · <a href="#ustawienia">zmień</a></span></div>
  <div class="seg" id="presets"><button data-p="szk">Wszystko na szkolny</button><button data-p="okr">Wszystko na okręgowy</button><button data-p="ctr">Wszystko na centralny</button><button data-p="o2">Tylko cz. II okręgowego</button><button data-p="qz">Quiz</button></div>
  ${pstats.map(s => `<label class="ck deck" style="grid-template-columns:auto minmax(0,1fr) auto"><input type="checkbox" value="${s.p}" ${f.pools.includes(s.p) ? 'checked' : ''} ${s.total ? '' : 'disabled'}><span><b>${POOLS[s.p].n}</b><br><span class="small muted">${POOLS[s.p].d}</span><span class="bar" style="margin-top:6px;max-width:320px"><i style="width:${pct(s.seen, s.total)}%"></i></span></span><span class="small mono" style="text-align:right">${s.total}<br><span class="muted">${s.due ? s.due + ' do powt.' : s.seen + ' przer.'}</span></span></label>`).join('')}
  <div class="grid g2" style="margin-top:12px"><label><span class="small muted">Temat</span><select id="ftopic"><option value="">wszystkie tematy</option>${D.topics.map(x => `<option value="${x.c}" ${f.topic === x.c ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select></label>
  <label><span class="small muted">Tylko</span><select id="fflag"><option value="">wszystkie karty</option><option value="bad" ${f.flag === 'bad' ? 'selected' : ''}>moje błędy</option><option value="trap" ${f.flag === 'trap' ? 'selected' : ''}>pułapki i sporne klucze</option><option value="img" ${f.flag === 'img' ? 'selected' : ''}>z mapą lub ilustracją</option><option value="new" ${f.flag === 'new' ? 'selected' : ''}>tylko nowe</option></select></label></div>
  <div class="row" style="margin-top:14px"><button class="btn pri big" id="go">Zacznij sesję</button><span class="small muted" id="cnt"></span></div></div>`;
  const upd = () => { f.pools = $$('#app input[type=checkbox]:checked').map(x => x.value); f.topic = $('#ftopic').value; f.flag = $('#fflag').value; S.settings.fz = f; persist(); const q = sessQueue(f); $('#cnt').textContent = `${q.due} do powtórki, ${q.fresh} nowych dostępnych`; };
  $$('#app input[type=checkbox]').forEach(x => x.onchange = upd); $('#ftopic').onchange = upd; $('#fflag').onchange = upd;
  $$('#presets button').forEach(b => b.onclick = () => { const P = { szk: ['szk', 'poj', 'aut'], okr: ['szk', 'okr1', 'okr2', 'poj', 'aut'], ctr: ['ctr1', 'ctr2', 'qz', 'okr2', 'okr1', 'poj', 'aut', 'osoby', 'logo'], o2: ['okr2'], qz: ['qz'] }[b.dataset.p]; $$('#app input[type=checkbox]').forEach(x => x.checked = P.includes(x.value)); upd(); });
  $('#go').onclick = () => { upd(); save(); go('#sesja'); };
  upd();
}
function filterCard(c, f) {
  if (f.pools && f.pools.length && !f.pools.includes(c.pool)) return false;
  if (f.topics && f.topics.length && !f.topics.includes(c.t)) return false;
  if (f.topic && c.t !== f.topic) return false;
  if (f.pp && !(c.pp && c.pp.includes(f.pp))) return false;
  const s = S.cards[c.id];
  if (f.flag === 'bad' && !(s && s.w)) return false;
  if (f.flag === 'trap' && !(c.tg && (c.tg.includes('pulapka') || c.tg.includes('sporne') || c.tg.includes('blad_klucza')) || c.u)) return false;
  if (f.flag === 'img' && !(c.img || c.crop)) return false;
  if (f.flag === 'new' && s) return false;
  return true;
}
function sessQueue(f) {
  const t = now(); const due = [], fresh = [];
  for (const c of CARDS) { if (!filterCard(c, f)) continue; const s = S.cards[c.id]; if (s) { if (isDue(s, t)) due.push(c); } else fresh.push(c); }
  return { due: due.length, fresh: fresh.length, dueL: due, freshL: fresh };
}
function vSesja(app, a, b) {
  try { srsReschedule(); } catch (e) {}
  rollDay();
  if (!SESS) {
    let f = { ...(S.settings.fz || { pools: ['szk', 'okr1', 'okr2'] }) };
    if (a === 't' && b) f = { pools: [], topics: b.split('-'), flag: '' };
    if (a === 'p' && b && POOLS[b]) f = { pools: [b], topics: null, flag: '' };
    if (a === 'pp' && b) f = { pools: [], topics: null, flag: '', pp: b };
    const q = sessQueue(f);
    const left = Math.max(0, S.settings.newPerDay - S.day.newDone);
    const dueL = shuffle(q.dueL).sort((x, y) => (S.cards[x.id].due - S.cards[y.id].due)).slice(0, 60);
    let freshL = q.freshL;
    // nowe karty: najpierw poziom bliższego etapu, potem nowsze edycje
    const target = lvlRank[{ szk: 'szk', okr: 'okr', ctr: 'ctr' }[phase()]];
    freshL = shuffle(freshL).sort((x, y) => (lvlRank[x.lvl] > target) - (lvlRank[y.lvl] > target));
    const nNew = (a === 't' || a === 'p' || a === 'pp') ? Math.min(30, freshL.length) : Math.min(left, freshL.length, Math.max(0, 40 - Math.min(dueL.length, 40)));
    const list = [...dueL.slice(0, 40), ...freshL.slice(0, nNew)];
    if (!list.length) { app.innerHTML = `<div class="sess"><h1>Na dziś wszystko zrobione</h1><p class="lead">${q.fresh && !left ? 'Dzienny limit nowych kart wyczerpany – możesz go zwiększyć w ustawieniach.' : 'Brak kart w wybranym zestawie.'}</p><div class="row"><a class="btn pri" href="#fiszki">Zmień zestaw</a><a class="btn" href="#ustawienia">Ustawienia</a><a class="btn" href="#testy">Zrób test</a></div></div>`; return; }
    SESS = { q: shuffle(list.slice(0, 12)).concat(list.slice(12)), i: 0, done: 0, ok: 0, back: false, sel: new Set(), typed: '', again: [], isNew: new Set(list.filter(c => !S.cards[c.id]).map(c => c.id)) };
  }
  renderCard(app);
}
function renderCard(app) {
  const s = SESS; const c = s.q[s.i];
  if (!c) { const p = pct(s.ok, s.done); app.innerHTML = `<div class="sess"><div class="eyebrow">Koniec sesji</div><h1>${s.done} ${plural(s.done, 'karta', 'karty', 'kart')}, ${p}% „Dobrze” lub „Łatwe”</h1><p class="lead">Karty z oceną „Powtórz” wróciły jeszcze raz w tej sesji i wrócą jutro; pozostałe za 2, 4 lub 8 dni albo później. ${S.day.newDone >= S.settings.newPerDay ? 'Limit nowych kart na dziś wyczerpany.' : ''}</p><div class="row"><button class="btn pri" id="more">Kolejna porcja</button><a class="btn" href="#fiszki">Zestawy</a><a class="btn" href="#start">Start</a></div></div>`; $('#more').onclick = () => { SESS = null; vSesja(app); }; return; }
  const st = S.cards[c.id];
  const info = `<span>${esc(POOLS[c.pool].n)} · ${esc(tname(c.t))}</span><span>${s.i + 1} / ${s.q.length}${st ? ` · pudełko ${st.b}` : ' · nowa'}</span>`;
  app.innerHTML = `<div class="sess">
   <div class="sbar"><a href="#fiszki" class="small">← zestawy</a><span class="sp bar"><i style="width:${pct(s.i, s.q.length)}%"></i></span><span class="mono small">${s.ok}/${s.done}</span></div>
   <div class="flip"><div class="fc ${s.back ? 'back' : ''}" id="fc">
     <div class="face f">${front(c, info)}</div>
     <div class="face b" id="fb">${s.back ? backHTML(c, info) : ''}</div>
   </div></div>
   <div id="act">${s.back ? gradeHTML(c) : `<div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri big" id="flipb">Sprawdź odpowiedź</button></div><div class="keys">spacja – odwróć · 1/2/3 – ocena</div>`}</div>
  </div>`;
  bindCard(app, c);
}
const SHEET = id => D.sheets.find(s => s.id === id);
function pageCrop(img, n) { const pg = img.p[n - 1]; if (!pg) return ''; return `<div class="pgc" style="aspect-ratio:${img.w}/${pg[1]}"><img loading="lazy" src="s/${img.f}" alt="Strona ${n}" style="top:${-100 * pg[0] / pg[1]}%"></div>`; }
function cropHTML(cr, alt) { if (!cr) return ''; const h = Math.max(20, cr.y1 - cr.y0); return `<div class="crop" style="aspect-ratio:827/${h}"><img loading="lazy" src="s/${cr.f}" alt="${alt}" style="top:${-100 * cr.y0 / h}%"></div>`; }
function pagesHTML(c, open, key) {
  if (!c.crop) return '';
  if (key) return c.kcrop ? `<details class="mapdet"><summary class="small">Klucz organizatora – wycinek arkusza</summary>${cropHTML(c.kcrop, 'Klucz do zadania')}</details>` : '';
  return cropHTML(c.crop, 'Zadanie z arkusza') + `<details class="mapdet"><summary class="small">Tekst zadania (do wyszukiwania i oceny)</summary><div class="small" style="margin-top:6px">${c.q}</div></details>`;
}
function stemHTML(c) {
  if (hasF(c)) return `<div class="fq" style="font-size:17px">${esc(qClean(c)).replace(/\n/g, '<br>')} <span class="chip">${fmtPts(c.pts)} pkt</span></div>${cropBox(c)}`;
  let h = c.k === 'op' && c.crop ? `<div class="fq" style="font-size:16px">Zadanie ${esc(c.no)} <span class="chip">${fmtPts(c.pts)} pkt</span></div>` : `<div class="fq">${c.k === 'qz' && c.cat ? `<span class="chip un">${esc(c.cat)}</span><br>` : ''}${c.k === 'qz' || c.k === 'bc' ? esc(c.q) : c.q}</div>`;
  if (c.img) h += `<div class="qimg" style="text-align:center">${c.img}</div>`;
  if (c.k === 'op') h += pagesHTML(c, c.vis);
  return h;
}
function front(c, info) {
  const s = SESS;
  let h = `<div class="fmeta">${info}</div>` + stemHTML(c);
  if (c.k === 'mc') h += `<div>${c.o.map((o, i) => `<button class="opt ${s.sel.has(LET[i]) ? 'sel' : ''}" data-l="${LET[i]}"><span class="l">${LET[i]}</span><span>${o}</span></button>`).join('')}</div><p class="small muted" style="margin:6px 0 0">Zaznacz wszystkie poprawne (może być kilka) albo od razu odwróć kartę.</p>`;
  else if (hasF(c)) h += fieldsHTML(c, s.tf || (s.tf = {}));
  else if (c.k === 'op') h += `<textarea id="typed" placeholder="Twoja odpowiedź (opcjonalnie) – np. a/ … b/ …" style="margin-top:6px;min-height:80px">${esc(s.typed)}</textarea>`;
  else h += `<input type="text" id="typed" placeholder="Twoja odpowiedź (opcjonalnie)" value="${esc(s.typed)}" autocomplete="off" style="margin-top:6px">`;
  if (c.k === 'op') h += `<div class="src">${esc(c.src)} · ${fmtPts(c.pts)} pkt za całe zadanie</div>`;
  if (c.k === 'qz') h += `<div class="src">${esc(c.src)}</div>`;
  return h;
}
function ppLink(c) { if (!c.pp || !c.pp.length) return ''; const u = (D.units || []).find(x => x.id === c.pp[0]); if (!u) return c.pp[0] === 'ZD' ? '<div class="src">Zadanie z dawnego programu zmiennego – poza programem XV edycji (ćwiczenie formatu).</div>' : c.pp[0] === 'X' ? '<div class="src">Pytanie poza programem tematycznym (ciekawostka z quizu).</div>' : ''; return `<div class="src">Punkt programu: <a href="#pkt-${u.id}">${esc(u.id)} – ${esc(u.txt.slice(0, 80))}${u.txt.length > 80 ? '…' : ''}</a> (wiedza i wszystkie zadania organizatora z tego punktu)</div>`; }
function backHTML(c, info) {
  const s = SESS; let h = `<div class="fmeta">${info}</div>`;
  if (c.k === 'mc') {
    const ok = c.ans.split(''); const chosen = [...s.sel];
    const answered = chosen.length > 0; const g = answered ? mcOk(c, chosen) : 0; const good = !!g;
    h += `<div class="fq" style="font-size:17px">${c.q}</div>${c.img ? `<div class="qimg" style="text-align:center">${c.img}</div>` : ''}`;
    h += c.o.map((o, i) => optRev(c, i, answered ? s.sel.has(LET[i]) : null)).join('');
    h += `<div class="row between" style="margin-top:6px"><span class="ans">Poprawne: ${ok.join(', ')}</span>${answered ? `<span class="verdict ${good ? 'ok' : 'bad'}">${g === 2 ? 'Dobrze (wariant klucza)' : good ? 'Dobrze' : 'Źle'}</span>` : ''}</div>${altNote(c)}`;
  } else if (hasF(c)) {
    const ev = evalOpen(c, s.tf, s.marks); s.ev = ev;
    h += `<div class="fq" style="font-size:17px">${esc(qClean(c)).replace(/\n/g, '<br>')}</div>${cropBox(c)}${fieldsReview(c, s.tf, ev, -1)}${fullKey(c)}`;
  } else {
    h += c.k === 'op' ? `${c.crop ? pagesHTML(c, false) : `<div class="fq" style="font-size:16px">${c.q}</div>`}<div class="ans" style="font:500 15px/1.5 var(--sans);white-space:pre-wrap">${esc(c.a)}</div>${pagesHTML(c, false, true)}` : `<div class="fq" style="font-size:17px">${c.k === 'qz' || c.k === 'bc' ? esc(c.q) : c.q}</div><div class="ans">${keyHTML(c)}</div>`;
    if (s.typed) { const a = isAcc(c.id, s.typed), m = scoreOpen(c.id, s.typed, c.a); h += `<div class="small" id="tyv">Twoja odpowiedź: <b>${esc(s.typed)}</b> <span class="verdict ${m >= .8 ? 'ok' : m >= .45 ? 'mid' : 'bad'}" style="margin-left:6px">${a ? 'uznana' : m >= .8 ? 'zgodna' : m >= .45 ? 'częściowo' : 'inna'}</span>${m < .8 ? ` <button class="btn sm" id="accOne" style="margin-left:6px">✓ Uznaję moją odpowiedź</button>` : ''}</div>`; }
  }
  if (c.e) h += c.k === 'mc' ? exHTML(c) : `<div class="ex">${esc(c.e)}</div>`;
  if (c.u) h += `<div class="note"><b>Uwaga:</b> ${c.k === 'mc' ? c.u : esc(c.u)}</div>`;
  if (c.l) h += `<div class="src">${c.l}</div>`;
  if (c.src) h += `<div class="src">${esc(c.src)}</div>`;
  h += ppLink(c);
  return h;
}
function keyHTML(c) { return c.k === 'op' ? esc(c.a).replace(/\n/g, '<br>') : esc(c.a); }
function gradeHTML(c) {
  const s = SESS; let sug = '';
  if (c.k === 'mc' && s.sel.size) sug = mcOk(c, [...s.sel]) ? 'g3' : 'g1';
  else if (hasF(c)) { const ev = evalOpen(c, s.tf, s.marks); if (ev.filled) sug = ev.pts >= c.pts ? 'g3' : ev.pts > 0 ? 'g2' : 'g1'; }
  else if (s.typed) { const m = scoreOpen(c.id, s.typed, c.a); sug = m >= .8 ? 'g3' : m >= .45 ? 'g2' : 'g1'; }
  const st = S.cards[c.id], B = (cl, r, t) => `<button class="${cl} ${sug === cl ? 'sug' : ''}" data-r="${r}">${t}<span>${ivlLabel(st, r)}</span></button>`;
  return `<div class="grade">${B('g1', 'again', 'Powtórz')}${B('g2', 'hard', 'Trudne')}${B('g3', 'ok', 'Dobrze')}${B('g4', 'easy', 'Łatwe')}</div><div class="keys">Zgadywałeś? Wybierz „Powtórz”, nawet jeśli trafiłeś. Klawisze 1–4.</div>`;
}
function nextGap(c) { const st = S.cards[c.id]; const b = Math.min(BOX.length - 1, ((st && st.b) || 0) + 1); return 'za ' + BOX[b] + ' ' + plural(BOX[b], 'dzień', 'dni', 'dni'); }
function bindCard(app, c) {
  const s = SESS;
  $$('#fc .face.f .opt').forEach(b => b.onclick = () => { const L = b.dataset.l; s.sel.has(L) ? s.sel.delete(L) : s.sel.add(L); b.classList.toggle('sel'); });
  const ti = $('#typed'); if (ti) { ti.oninput = () => s.typed = ti.value; ti.onkeydown = e => { if (e.key === 'Enter' && (ti.tagName === 'INPUT' || e.ctrlKey || e.metaKey)) { e.preventDefault(); flip(); } }; }
  if (hasF(c)) bindFields($('#fc .face.f'), (id, l, v) => { (s.tf || (s.tf = {}))[l] = v; });
  const fb = $('#flipb'); if (fb) fb.onclick = flip;
  
  function flip() { s.back = true; $('#fb').innerHTML = backHTML(c, $('#fc .fmeta').innerHTML); $('#fc').classList.add('back'); bindBack(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function bindBack() { if (hasF(c)) $$('#fb .fst[data-fl]').forEach(b => b.onclick = () => { s.marks = cycleMark(c, s.tf, s.marks || {}, b.dataset.fl, evalOpen(c, s.tf, s.marks)); $('#fb').innerHTML = backHTML(c, $('#fc .fmeta').innerHTML); bindBack(); }); $('#act').innerHTML = gradeHTML(c);  const ab = $('#accOne'); if (ab) ab.onclick = () => { setAcc(c.id, s.typed, true); $('#fb').innerHTML = backHTML(c, $('#fc .fmeta').innerHTML); bindBack(); toast('Uznano – ta odpowiedź będzie odtąd zaliczana'); }; }
  if (s.back) bindBack();
  function grade(r) {
    if (s.gradedAt === s.i) return; s.gradedAt = s.i;
    try {
      const t = now(); r = GR[r] || 'ok'; S.cards[c.id] = schedule(S.cards[c.id], r, t);
      if ((r === 'ok' || r === 'easy') && c.k !== 'mc' && s.typed && scoreOpen(c.id, s.typed, c.a) < .8) setAcc(c.id, s.typed, true);
      if (s.isNew.has(c.id)) { S.day.newDone = (S.day.newDone || 0) + 1; s.isNew.delete(c.id); touch('meta'); }
      s.done++; if (r === 'ok' || r === 'easy') s.ok++;
      if (r === 'again' && !(s.again || (s.again = [])).includes(c.id)) { s.again.push(c.id); s.q.splice(Math.min(s.q.length, s.i + 6), 0, c); }
      save(c.id);
    } catch (e) { showErr(e); }
    s.i++; s.back = false; s.sel = new Set(); s.typed = ''; s.tf = {}; s.marks = {};
    try { renderCard(app); } catch (e) { showErr(e); }
  }
  s.flip = flip; s.grade = grade;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#act .grade button[data-r]'); if (!b || !SESS || !SESS.back || !SESS.grade) return;
  e.preventDefault(); e.stopPropagation(); SESS.grade(b.dataset.r);
}, true);
function showErr(e) { try { console.error(e); toast('Błąd w kursie: ' + String((e && e.message) || e).slice(0, 140) + ' – odśwież stronę.'); } catch (x) {} }
window.addEventListener('error', e => { if (e && e.message) showErr(e.message); });
window.addEventListener('unhandledrejection', e => { const m = e && e.reason && (e.reason.message || e.reason); if (m) showErr(m); });
document.addEventListener('keydown', e => {
  if (!SESS || !location.hash.startsWith('#sesja')) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.target.tagName === 'SELECT') return;
  if (e.key === ' ' && !SESS.back) { e.preventDefault(); SESS.flip && SESS.flip(); }
  else if (SESS.back && ['1', '2', '3', '4'].includes(e.key)) SESS.grade(['again', 'hard', 'ok', 'easy'][+e.key - 1]);
  else if (!SESS.back && /^[a-d]$/.test(e.key)) { const b = $(`#fc .face.f .opt[data-l="${e.key}"]`); b && b.click(); }
});
/* podobieństwo odpowiedzi wpisanej do klucza (podpowiedź, nie wyrok) */
function variants(a) {
  const out = new Set(); const base = a.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ');
  out.add(base); out.add(a.replace(/[[\]()]/g, ' '));
  for (const m of a.matchAll(/\[(?:i\/lub:|lub:)?([^\]]+)\]/g)) out.add(m[1]);
  for (const m of a.matchAll(/\(([^)]+)\)/g)) out.add(m[1]);
  a.split(/;| lub |\/| albo /).forEach(x => out.add(x.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')));
  return [...out].map(x => toks(x)).filter(x => x.length);
}
const STOP = new Set(['i', 'w', 'z', 'na', 'do', 'ds', 'o', 'oraz', 'od', 'ze', 'r', 'roku', 'rok', 'lat', 'lata', 'art', 'nr', 'a', 'the', 'of', 'nie']);
function toks(s) { return fold(s).replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/).filter(w => w && !STOP.has(w)); }
function matchScore(user, ans) {
  const u = toks(user); if (!u.length) return 0;
  let best = 0;
  for (const v of variants(ans)) {
    const vs = new Set(v); let hit = 0;
    for (const w of u) if (vs.has(w) || [...vs].some(x => x.length > 4 && w.length > 4 && (x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5))))) hit++;
    const prec = hit / u.length, rec = Math.min(1, hit / v.length);
    const f = prec + rec ? 2 * prec * rec / (prec + rec) : 0; if (f > best) best = f;
  }
  return best;
}

const srt = x => String(x || '').split('').sort().join('');
function mcOk(c, sel) { const u = srt(Array.isArray(sel) ? sel.join('') : sel); if (!u) return 0; if (u === srt(c.ans)) return 1; return (c.ka || []).some(v => srt(v) === u) ? 2 : 0; }
const altNote = c => c.ka && c.ka.length ? `<div class="small kalt">Klucz organizatora zalicza też: <b>${c.ka.map(v => v.split('').join(', ')).join(' albo ')}</b></div>` : '';
function isAcc(id, u) { const a = S.acc[id]; return !!(a && u && a.includes(nrm(u))); }
function setAcc(id, u, on) { if (!u || !u.trim()) return; const x = nrm(u); const a = new Set(S.acc[id] || []); if (on) a.add(x); else a.delete(x); if (a.size) S.acc[id] = [...a]; else delete S.acc[id]; persist(); touch('meta'); }
function scoreOpen(id, u, ans) { return u ? (isAcc(id, u) ? 1 : matchScore(u, ans)) : 0; }

// Przeliczenie zapisanych wyników: warianty klucza (MC), uznane odpowiedzi, bez połówek
function rescoreTests(notify) {
  let up = 0, ch = 0;
  for (const t of S.tests || []) {
    let dirty = false;
    for (const r of t.res || []) {
      const c = CI[r.id]; if (!c) continue;
      let p = r.pts;
      if (r.k === 'mc') { const ok = mcOk(c, r.user || ''); if (ok && p < 1) { p = 1; r.alt = ok === 2 ? 1 : 0; } }
      else if (r.f && hasF(c)) { if (!r.manual) p = Math.min(r.max || c.pts, evalOpen(c, r.user, r.marks).pts); }
      else if (!r.manual) { if (r.user && isAcc(r.id, r.user)) { p = r.max || 1; r.acc = 1; } else if (r.user) p = matchScore(r.user, c.a) >= .8 ? (r.max || 1) : 0; }
      if (p !== r.pts) { if (p > r.pts) up++; r.pts = p; dirty = true; }
    }
    if (dirty) { t.score = t.res.reduce((a, r) => a + r.pts, 0); ch++; }
  }
  if (ch) { persist(); touch('meta'); if (notify && up) setTimeout(() => toast(`Doliczono ${up} ${plural(up, 'punkt', 'punkty', 'punktów')} w zapisanych testach (warianty klucza)`), 600); }
  return up;
}

/* ---------- TESTY ---------- */
const PRESETS = [
  { kind: 'szk', title: 'Etap szkolny', desc: 'Regulamin 4.3.4–4.3.13: 40 pytań wielokrotnego wyboru z działu I, 40 min, 0/1 pkt; awans – min. 20 pkt (50%)', mins: 40 },
  { kind: 'okr1', title: 'Okręgowy – część I', desc: 'Regulamin 4.4.2a i 4.4.9: 40 pytań MC z działów I–II, 40 min; do cz. II – do 12 najlepszych w okręgu z min. 16 pkt (40%)', mins: 40 },
  { kind: 'okr2', title: 'Okręgowy – część II', desc: 'Regulamin 4.4.2b: zadania otwarte za 30–35 pkt + jedno zadanie źródłowe (mapa, logotypy, schemat, tekst) za 5–10 pkt = 40 pkt, 40 min; awans – min. 40 pkt z 80 łącznie', mins: 40 },
  { kind: 'ctr1', title: 'Centralny – część I', desc: 'Regulamin 4.5.2a: zadania zamknięte i otwarte z działów I–III, 50 pkt, 50 min; finalista – min. 20 pkt', mins: 50 },
  { kind: 'ctr2', title: 'Centralny – część II: program zmienny', desc: 'ok. 40 pkt / 40 min: Miejsce i rola Polski w UE – zadania z arkuszy (m.in. „20 lat Polski w UE”) i fiszki z lekcji L34–L36', mins: 40 },
  { kind: 'quiz', title: 'Quiz finałowy', desc: '10 kategorii, 15 sekund na odpowiedź, 0–1 pkt jak w finale', mins: 0 },
];
const EURO = c => c.t === 'ZM' || c.t === 'UE';
function vTesty(app) {
  const hist = S.tests.slice().reverse();
  app.innerHTML = `${runBanner()}<div class="eyebrow">Sprawdzanie wiedzy</div><h1>Testy próbne</h1>
  <p class="lead">Generator losuje pytania z archiwum w formacie wybranego stopnia. Pytania testowe są punktowane jak na olimpiadzie (punkt tylko za komplet poprawnych odpowiedzi). Zadania otwarte kurs sprawdza z kluczem pole po polu.</p>
  <div class="card row between" style="align-items:center"><span><b>Tryb</b> <span class="small muted">· w treningu po każdym pytaniu klikasz „Sprawdź” i od razu widzisz klucz z wyjaśnieniem; bez limitu czasu, nie zmienia fiszek ani wyników</span></span><div class="seg" id="trm"><button data-m="0" class="${TRM ? '' : 'on'}">Test na czas</button><button data-m="1" class="${TRM ? 'on' : ''}">Trening</button></div></div>
  <div class="grid g3">${PRESETS.map((p, i) => `<div class="card"><h3>${p.title}</h3><p class="small muted">${p.desc}</p><button class="btn ${i < 3 ? 'pri' : ''}" data-i="${i}">Zacznij</button></div>`).join('')}</div>
  <div class="card"><h3>Arkusz z danego roku</h3><p class="small muted">Oryginalny test wyboru z wybranej edycji – 40 pytań w kolejności z arkusza.</p><div class="grid g3">
   <label><span class="small muted">Etap</span><select id="ys"><option value="szk">szkolny</option><option value="okr1">okręgowy cz. I</option></select></label>
   <label><span class="small muted">Edycja</span><select id="yy"></select></label>
   <span class="row" style="align-items:flex-end"><button class="btn" id="ygo">Rozwiąż (40 min)</button></span></div></div>
  <div class="card"><h3>Własny test</h3><div class="grid g3">
   <label><span class="small muted">Pula</span><select id="cpool"><option value="mc">pytania testowe (szkolne + okręgowe)</option><option value="op">zadania otwarte (okręgowe i centralne)</option><option value="bc">daty, pojęcia, postacie</option><option value="qz">pytania quizowe</option><option value="mix">wszystko</option></select></label>
   <label><span class="small muted">Temat</span><select id="ctop"><option value="">wszystkie</option>${D.topics.map(x => `<option value="${x.c}">${esc(x.n)}</option>`).join('')}</select></label>
   <label><span class="small muted">Liczba pytań</span><input type="number" id="cn" value="20" min="5" max="80"></label>
  </div><label class="ck"><input type="checkbox" id="cbad"> tylko pytania, w których się myliłem</label><button class="btn" id="cgo">Generuj</button></div>
  <h2>Historia</h2>${hist.length ? `<div class="card">${hist.map(t => `<a href="#wynik-${t.id}" style="text-decoration:none;color:inherit">${testRow(t)}</a>`).join('')}</div>` : '<p class="muted">Jeszcze nie ma wyników.</p>'}`;
  $$('#trm [data-m]').forEach(b => b.onclick = () => { TRM = +b.dataset.m; $$('#trm [data-m]').forEach(x => x.classList.toggle('on', x === b)); $$('#app [data-i]').forEach(x => { const p = PRESETS[+x.dataset.i]; if (p.kind !== 'quiz') x.textContent = TRM ? 'Trening' : 'Zacznij'; }); $('#ygo').textContent = TRM ? 'Trening' : 'Rozwiąż (40 min)'; $('#cgo').textContent = TRM ? 'Trening' : 'Generuj'; });
  $$('#app [data-i]').forEach(b => b.onclick = () => { const p = PRESETS[+b.dataset.i]; if (p.kind === 'quiz') go('#quiz'); else startTest({ ...p, tr: TRM }); });
  const yfill = () => { const st = $('#ys').value; $('#yy').innerHTML = [...new Set(D.mc.filter(c => c.pool === st).map(c => c.yr))].sort().reverse().map(y => `<option>${y}</option>`).join(''); }; yfill(); $('#ys').onchange = yfill;
  $('#ygo').onclick = () => { const st = $('#ys').value, yr = $('#yy').value; startTest({ kind: st, title: `${st === 'szk' ? 'Test szkolny' : 'Okręgowy cz. I'} ${yr}`, year: yr, mins: 40, tr: TRM }); };
  $('#cgo').onclick = () => startTest({ kind: 'custom', title: 'Test własny', pool: $('#cpool').value, topics: $('#ctop').value ? [$('#ctop').value] : null, n: Math.max(5, Math.min(80, +$('#cn').value || 20)), bad: $('#cbad').checked, mins: 0, tr: TRM });
}
function poolBy(fn) { return CARDS.filter(fn); }
function startTest(p) {
  let items = [];
  const mcF = (st, extra) => poolBy(c => c.k === 'mc' && st.includes(c.pool) && (!extra || extra(c)));
  const take = (arr, n) => pick(arr, n).map(c => ({ id: c.id, pts: 1 }));
  if (p.ids) items = p.ids.map(id => CI[id]).filter(Boolean).map(c => ({ id: c.id, pts: c.k === 'op' ? (c.pts || 1) : 1 }));
  else if (p.year) items = CARDS.filter(c => c.k === 'mc' && c.pool === p.kind && c.yr === p.year).sort((a, b) => a.n - b.n).map(c => ({ id: c.id, pts: 1 }));
  else if (p.kind === 'szk' || p.kind === 'okr1') { const used = new Set(); const add = (arr, n) => { for (const c of shuffle(arr)) { if (n <= 0) break; if (used.has(c.id)) continue; used.add(c.id); items.push({ id: c.id, pts: 1 }); n--; } }; if (p.kind === 'szk') { add(mcF(['szk'], c => +c.yr.slice(0, 4) >= 2019), 28); add(mcF(['aut'], c => c.t === 'AKT'), 3); add(mcF(['szk']), 40 - items.length); } else { add(mcF(['okr1'], c => +c.yr.slice(0, 4) >= 2019), 24); add(mcF(['aut'], c => c.t === 'AKT'), 3); add(mcF(['okr1']), 40 - items.length); add(mcF(['szk']), 40 - items.length); } }
  else if (p.kind === 'ctr2') { const seen = new Set(); items = [...buildOpenTest(26, ['ctr2', 'ctr1'], null, c => c.sid === '2024_ctr2' || EURO(c)), ...take(poolBy(c => c.k === 'bc' && EURO(c)), 14)].filter(x => !seen.has(x.id) && seen.add(x.id)); }
  else if (p.kind === 'okr2') { // Regulamin pkt 4.4.2b: zadania otwarte za 30–35 pkt + jedno zadanie źródłowe za 5–10 pkt = 40 pkt
    const SRCT = c => /materia(łem|ł) źródłow/.test(c.q || '');
    const srcPool = shuffle(CARDS.filter(c => c.k === 'op' && c.pool === 'okr2' && SRCT(c) && c.pts >= 5 && c.pts <= 10));
    const s1 = srcPool[0];
    items = s1 ? [...buildOpenTest(40 - s1.pts, ['okr2'], null, c => !SRCT(c), true), { id: s1.id, pts: s1.pts }] : buildOpenTest(40, ['okr2']);
  }
  else if (p.kind === 'ctr1') items = buildOpenTest(50, ['ctr1'], ['okr2']);
  else if (p.kind === 'custom') {
    let pool = p.pool === 'mc' ? mcF(['szk', 'okr1', 'aut']) : p.pool === 'op' ? poolBy(c => c.k === 'op') : p.pool === 'qz' ? poolBy(c => c.k === 'qz') : p.pool === 'bc' ? poolBy(c => c.k === 'bc') : CARDS.slice();
    if (p.topics) pool = pool.filter(c => p.topics.includes(c.t));
    if (p.pp) pool = pool.filter(c => c.pp && c.pp.includes(p.pp));
    if (p.bad) pool = pool.filter(c => S.cards[c.id] && S.cards[c.id].w);
    items = pick(pool, p.n || 20).map(c => ({ id: c.id, pts: c.k === 'op' ? (c.pts || 1) : 1 }));
  }
  if (!items.length) { toast('Brak pytań dla tych ustawień'); return; }
  stopRun();
  RUN = { id: 't' + Date.now().toString(36), kind: p.kind, title: p.title, mins: p.tr ? 0 : (p.mins || 0), start: now(), items, ans: {}, typed: {}, tr: p.tr ? 1 : 0, shown: {} }; runSave();
  go('#test');
}
function buildOpenTest(target, pools, extra, flt, strict) {
  const main = shuffle(CARDS.filter(c => c.k === 'op' && pools.includes(c.pool) && !c.nokey && c.pts && (!flt || flt(c))));
  const more = extra ? shuffle(CARDS.filter(c => c.k === 'op' && extra.includes(c.pool) && !c.nokey && c.pts)) : [];
  const out = []; let sum = 0; const usedSheet = {};
  for (const c of [...main, ...more]) { if (sum >= target) break; if (c.pts > target - sum + (strict ? 0 : 1)) continue; if ((usedSheet[c.sid] || 0) >= 3) continue; usedSheet[c.sid] = (usedSheet[c.sid] || 0) + 1; out.push({ id: c.id, pts: c.pts }); sum += c.pts; }
  return out.map(x => CI[x.id]).sort((a, b) => D.topics.findIndex(t => t.c === a.t) - D.topics.findIndex(t => t.c === b.t)).map(c => ({ id: c.id, pts: c.pts }));
}
function vTest(app) {
  if (!RUN) { go('#testy'); return; }
  const R = RUN;
  const maxP = R.items.reduce((a, it) => a + it.pts, 0);
  const finTxt = R.tr ? 'Zakończ trening' : 'Zakończ i sprawdź';
  app.innerHTML = `<div class="sticky noprint"><div class="row between"><span><b>${R.tr ? 'Trening: ' : ''}${esc(R.title)}</b> <span class="muted small">· ${R.items.length} ${plural(R.items.length, 'pytanie', 'pytania', 'pytań')}${R.tr ? ' · odpowiedź od razu po kliknięciu „Sprawdź”' : ` · ${maxP} pkt`}</span></span><span class="row"><span class="timer" id="tm"></span><button class="btn pri sm" id="fin">${finTxt}</button></span></div></div>
  ${R.tr ? '<p class="small muted">Trening nie zmienia Twoich fiszek ani wyników testów. Możesz wyjść w każdej chwili – postęp się zapisze.</p>' : '<p class="small muted">Możesz wyjść w każdej chwili – test się zapisze i wrócisz do niego przyciskiem „Wznów”.</p>'}
  <div id="qs">${R.items.map((it, n) => qHTML(CI[it.id], n, R, it.pts)).join('')}</div>
  <div class="row" style="margin:20px 0"><button class="btn pri big" id="fin2">${finTxt}</button><button class="btn" id="ab">${R.tr ? 'Wyjdź' : 'Przerwij'}</button></div>`;
  const keep = () => runSave();
  $$('#qs .opt').forEach(b => b.onclick = () => { const id = b.dataset.id, L = b.dataset.l; if (R.tr && R.shown[id]) return; const s = new Set(R.ans[id] || []); s.has(L) ? s.delete(L) : s.add(L); R.ans[id] = [...s]; b.classList.toggle('sel'); keep(); });
  $$('#qs [data-id]').forEach(i => { if ((i.tagName === 'INPUT' || i.tagName === 'TEXTAREA') && !i.dataset.fl) i.oninput = () => { R.typed[i.dataset.id] = i.value; keep(); }; });
  bindFields($('#qs'), (id, l, v) => { const o = (R.typed[id] && typeof R.typed[id] === 'object') ? R.typed[id] : (R.typed[id] = {}); o[l] = v; keep(); });
  if (R.tr) { const reveal = id => { const box = $('#tr-' + id); if (!box) return; box.innerHTML = trReveal(CI[id], R); const c = CI[id]; box.querySelectorAll('.fst[data-fl]').forEach(b => b.onclick = () => { const u = (R.typed[id] && typeof R.typed[id] === 'object') ? R.typed[id] : {}; R.marks = R.marks || {}; R.marks[id] = cycleMark(c, u, R.marks[id] || {}, b.dataset.fl, evalOpen(c, u, R.marks[id] || {})); reveal(id); keep(); }); }; $$('#qs [data-chk]').forEach(b => b.onclick = () => { R.shown[b.dataset.chk] = 1; b.remove(); reveal(b.dataset.chk); keep(); }); Object.keys(R.shown).forEach(reveal); }
  $('#fin').onclick = $('#fin2').onclick = () => R.tr ? (stopRun(), go('#testy'), toast('Trening zakończony')) : finishTest();
  $('#ab').onclick = () => R.tr ? (runSave(), clearInterval(R.timer), RUN = null, go('#testy')) : ask('Przerwać test? Odpowiedzi zostaną usunięte. (Żeby wrócić później, po prostu przejdź do innej zakładki – test się zapisze.)', 'Przerwij', () => { stopRun(); go('#testy'); });
  if (R.mins) { const tick = () => { const left = R.start + R.mins * 60000 - now(); const el = $('#tm'); if (!el) return; if (left <= 0) { el.textContent = '0:00'; clearInterval(R.timer); toast('Koniec czasu'); finishTest(); return; } const m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000); el.textContent = `${m}:${String(s).padStart(2, '0')}`; el.classList.toggle('low', left < 300000); }; clearInterval(R.timer); R.timer = setInterval(tick, 1000); tick(); }
  else { const el = $('#tm'); el.textContent = 'bez limitu'; el.style.fontSize = '14px'; }
}
/* Wyjaśnienie jak w kursie o mediach: na wierzchu poprawna odpowiedź (zielona litera), pozostałe odpowiedzi – każda w osobnej linii pod rozwinięciem */
function exHTML(c) {
  const e = String(c.e || '').trim(); if (!e) return '';
  const re = /(^|[.;]\s+)([a-d](?:\s*,\s*[a-d])*(?:\s+i\s+[a-d])?)\s+[–-]\s+/g, m = []; let r;
  while ((r = re.exec(e))) m.push({ at: r.index + r[1].length, body: r.index + r[0].length, L: r[2].split(/\s*(?:,|\si\s)\s*/).map(x => x.trim()) });
  const ok = (c.ans || '').split('');
  if (m.length < 2) return `<div class="ex">${e}</div>`;
  const pre = e.slice(0, m[0].at).trim().replace(/[;,]\s*$/, '');
  const seg = m.map((x, i) => ({ L: x.L, txt: e.slice(x.body, i + 1 < m.length ? m[i + 1].at : e.length).trim().replace(/[;,]\s*$/, '') }));
  const good = seg.filter(x => x.L.some(l => ok.includes(l))), bad = seg.filter(x => !x.L.some(l => ok.includes(l)));
  const line = (x, g) => `<div class="exl${g ? ' good' : ''}"><b>${x.L.map(l => l.toUpperCase()).join(', ')}</b><span>${x.txt}${/[.!?…)”]$/.test(x.txt) ? '' : '.'}</span></div>`;
  return `<div class="ex"><div class="small muted" style="margin-bottom:4px">Wyjaśnienie</div>${pre ? `<p style="margin:0 0 6px">${pre}${/[.!?…)”]$/.test(pre) ? '' : '.'}</p>` : ''}${good.map(x => line(x, 1)).join('')}${bad.length ? `<details class="more"><summary>Dlaczego nie pozostałe odpowiedzi</summary>${bad.map(x => line(x, 0)).join('')}</details>` : ''}</div>`;
}
function trReveal(c, R) {
  if (!c) return '';
  let h = '';
  if (c.k === 'mc') { const ok = c.ans.split(''), u = (R.ans[c.id] || []).slice().sort().join(''); const g = mcOk(c, u); h += `<div class="row between"><span class="ans">Poprawne: ${ok.join(', ')}</span>${u ? `<span class="verdict ${g ? 'ok' : 'bad'}">${g ? 'Dobrze' : 'Źle'}</span>` : ''}</div>${altNote(c)}`; }
  else if (hasF(c)) { const u = (R.typed[c.id] && typeof R.typed[c.id] === 'object') ? R.typed[c.id] : {}; const mk = (R.marks || {})[c.id] || {}; h += fieldsReview(c, u, evalOpen(c, u, mk), -1) + fullKey(c); }
  else h += `<div class="ans">${keyHTML(c)}</div>`;
  if (c.e) h += c.k === 'mc' ? exHTML(c) : `<div class="ex">${esc(c.e)}</div>`;
  if (c.u) h += `<div class="note"><b>Uwaga:</b> ${c.k === 'mc' ? c.u : esc(c.u)}</div>`;
  return h;
}
function qHTML(c, n, R, pts = 1) {
  if (!c) return '';
  if (R.tr) { const h0 = qHTML0(c, n, R, pts); return h0.replace(/<\/div>$/, `${R.shown[c.id] ? '' : `<button class="btn sm" data-chk="${c.id}" style="margin-top:8px">Sprawdź</button>`}<div id="tr-${c.id}"></div></div>`); }
  return qHTML0(c, n, R, pts);
}
function qHTML0(c, n, R, pts = 1) {
  const head = `<div class="h"><span>${n + 1}. ${esc(tname(c.t))}</span><span>${pts} pkt</span></div>`;
  if (c.k === 'mc') return `<div class="tq">${head}<div class="fq" style="font-size:18px">${c.q}</div>${c.img ? `<div class="qimg">${c.img}</div>` : ''}${c.o.map((o, i) => `<button class="opt ${(R.ans[c.id] || []).includes(LET[i]) ? 'sel' : ''}" data-id="${c.id}" data-l="${LET[i]}"><span class="l">${LET[i]}</span><span>${o}</span></button>`).join('')}</div>`;
  if (hasF(c)) return `<div class="tq">${head}<div class="fq" style="font-size:17px">${esc(qClean(c)).replace(/\n/g, '<br>')}</div>${cropBox(c)}${fieldsHTML(c, R.typed[c.id] || {})}<div class="src">${esc(c.src)}</div></div>`;
  if (c.k === 'op') return `<div class="tq">${head}<div class="fq" style="font-size:17px">${c.q}</div>${pagesHTML(c, c.vis)}<textarea data-id="${c.id}" placeholder="Odpowiedź (a/ … b/ …)">${esc(R.typed[c.id] || '')}</textarea><div class="src">${esc(c.src)}</div></div>`;
  return `<div class="tq">${head}<div class="fq" style="font-size:18px">${esc(c.q)}</div><input type="text" data-id="${c.id}" value="${esc(R.typed[c.id] || '')}" placeholder="Odpowiedź" autocomplete="off"></div>`;
}
function finishTest() {
  const R = RUN; if (!R) return; clearInterval(R.timer);
  const res = R.items.map(it => {
    const c = CI[it.id]; if (!c) return null;
    if (c.k === 'mc') { const a = (R.ans[c.id] || []).slice().sort().join(''); const ok = mcOk(c, a); return { id: c.id, k: 'mc', user: a, pts: ok ? 1 : 0, max: 1, alt: ok === 2 ? 1 : 0, auto: 1 }; }
    if (hasF(c)) { const u = (R.typed[c.id] && typeof R.typed[c.id] === 'object') ? R.typed[c.id] : {}; const ev = evalOpen(c, u, {}); const mx = it.pts || c.pts || 1; return { id: c.id, k: 'op', user: u, marks: {}, max: mx, pts: Math.min(mx, ev.pts), f: 1 }; }
    const u = (R.typed[c.id] || '').trim(); const m = scoreOpen(c.id, u, c.a); const mx = it.pts || 1;
    return { id: c.id, k: c.k, user: u, sim: m, max: mx, pts: m >= .8 ? mx : 0, acc: isAcc(c.id, u) ? 1 : 0 };
  }).filter(Boolean);
  const t = { id: R.id, kind: R.kind, title: R.title, date: now(), dur: Math.round((now() - R.start) / 1000), max: res.reduce((a, r) => a + (r.max || 1), 0), res, score: res.reduce((a, r) => a + r.pts, 0), saved: false };
  S.tests.push(t); persist(); RUN = null; go('#wynik-' + t.id);
}
function vWynik(app, id) {
  const t = S.tests.find(x => x.id === id); if (!t) { go('#testy'); return; }
  const recalc = () => { t.score = t.res.reduce((a, r) => a + r.pts, 0); };
  const thr = { szk: [20, 'awans do okręgowego: min. 20 pkt (50%) i miejsce w limicie szkoły (3 osoby do 10 uczestników, +1 na każde kolejne 10)'], okr1: [20, 'do cz. II przechodzi do 12 najlepszych w okręgu z min. 20/40 (50%) – 50% z cz. I daje też tytuł finalisty okręgowego'], okr2: [20, 'połowa punktów cz. II – awans na centralny wymaga min. 40/80 łącznie i miejsca w limicie okręgu (ok. 80 osób w kraju)'], ctr1: [20, 'tytuł finalisty: min. 40% (20/50); do cz. II przechodzi 50% najlepszych'], ctr2: [20, 'brak progu – laureatami zostaje 25 najlepszych z sumy cz. I i II (90 pkt); 10 najlepszych gra w quizie'] }[t.kind];
  const byT = {}; for (const r of t.res) { const c = CI[r.id]; if (!c) continue; const a = byT[c.t] || (byT[c.t] = { n: 0, p: 0 }); a.n += (r.max || 1); a.p += r.pts; }
  const open = t.res.filter(r => r.k !== 'mc');
  const scale = t.max ? ({ okr2: 40, ctr1: 60 }[t.kind] || t.max) / t.max : 1;
  app.innerHTML = `<div class="eyebrow">Wynik testu · ${fmtDate(t.date)} · ${Math.floor(t.dur / 60)} min ${t.dur % 60} s</div><h1>${esc(t.title)}</h1>
  <div class="grid g3 restop"><div class="card"><div class="pts" id="sc">${fmtPts(t.score)} <span class="small muted">/ ${t.max} pkt</span></div><div class="bar" style="margin-top:10px"><i id="scb" style="width:${pct(t.score, t.max)}%"></i></div>${thr ? `<p class="small" style="margin:10px 0 0" id="thr">${t.score * scale >= thr[0] ? '✓' : '✗'} ${thr[1]}</p>` : ''}</div>
  <div class="card" style="grid-column:span 2"><h3>Tematy</h3>${bars(Object.entries(byT).sort((a, b) => a[1].p / a[1].n - b[1].p / b[1].n).map(([k, v]) => [tname(k), pct(v.p, v.n)]), 100, 'c4', '%')}</div></div>
  ${open.length ? `<div class="callout"><b>Zadania otwarte sprawdziła aplikacja – pole po polu, według klucza i zasad punktacji organizatora.</b> „≈” oznacza zapis prawie zgodny (literówka?), „?” – pole opisowe do samodzielnej oceny. Kliknij znak przy polu, żeby zmienić ocenę; zaliczony przez Ciebie zapis będzie odtąd uznawany automatycznie. Punkty za całe zadanie możesz też ustawić ręcznie. <div class="row" style="margin-top:8px"><button class="btn sm" id="claude" hidden>Oceń otwarte z Claude</button></div></div>` : ''}
  <div class="row noprint resact"><button class="btn pri" id="toSrs">Błędne pytania do powtórek</button><a class="btn" href="#testy">Nowy test</a><span class="small muted">${t.res.filter(r => r.pts >= (r.max || 1)).length} w pełni dobrze · ${t.res.filter(r => r.pts < (r.max || 1)).length} z błędami</span></div>
  <h2 class="revh">Przegląd odpowiedzi</h2>
  <div id="rev">${t.res.map((r, i) => revHTML(r, i)).join('')}</div>`;
  const setPts = (i, g) => { const r = t.res[i]; r.pts = g; r.manual = 1; if (r.user && typeof r.user === 'string') setAcc(r.id, r.user, g >= (r.max || 1)); r.acc = g >= (r.max || 1) && r.user ? 1 : 0; recalc(); persist(); touch('meta'); $('#sc').innerHTML = `${fmtPts(t.score)} <span class="small muted">/ ${t.max} pkt</span>`; $('#scb').style.width = pct(t.score, t.max) + '%'; const th = $('#thr'); if (th && thr) th.textContent = `${t.score * scale >= thr[0] ? '✓' : '✗'} ${thr[1]}`; $$(`#rev [data-i="${i}"]`).forEach(x => x.classList.toggle('on', +x.dataset.g === r.pts)); const v = $('#vd' + i); if (v) { v.className = 'verdict ' + (r.pts >= (r.max || 1) ? 'ok' : r.pts > 0 ? 'mid' : 'bad'); v.textContent = `${fmtPts(r.pts)} / ${r.max || 1} pkt`; } };
  $$('#rev [data-g]').forEach(b => b.onclick = () => setPts(+b.dataset.i, +b.dataset.g));
  const bindF = i => { $$(`#fr${i} .fst[data-fl]`).forEach(b => b.onclick = () => { const r = t.res[i], c = CI[r.id]; r.marks = cycleMark(c, r.user, r.marks || {}, b.dataset.fl, evalOpen(c, r.user, r.marks)); const ev = evalOpen(c, r.user, r.marks); $('#fr' + i).innerHTML = fieldsReview(c, r.user, ev, i); bindF(i); r.manual = 0; setPts(i, Math.min(r.max || c.pts, ev.pts)); r.manual = 0; persist(); }); };
  t.res.forEach((r, i) => { if (r.f) bindF(i); });
  $('#toSrs').onclick = () => { let n = 0; for (const r of t.res) if (r.pts < (r.max || 1)) { S.cards[r.id] = schedule(S.cards[r.id], 'bad', now()); touch('c' + shard(r.id)); n++; } persist(); toast(n ? `${n} ${plural(n, 'pytanie trafiło', 'pytania trafiły', 'pytań trafiło')} do powtórek` : 'Bez błędów!'); };
  if (!t.saved) { t.saved = true; save(); }
  claudeGrade(t);
}
function optRev(c, j, chosen, tag = 'button') {
  const L = LET[j], ok = c.ans.includes(L);
  const cls = chosen === null ? (ok ? 'right' : '') : ok ? (chosen ? 'right' : 'miss') : (chosen ? 'wrong' : 'dim');
  const mark = chosen === null ? (ok ? '✔' : L) : ok ? '✔' : chosen ? '✘' : L;
  const tagTxt = chosen === null ? '' : ok && !chosen ? '<em class="otag">pominięta</em>' : !ok && chosen ? '<em class="otag">błędnie zaznaczona</em>' : ok ? '<em class="otag">zaznaczona</em>' : '';
  return `<${tag} class="opt ${cls}" ${tag === 'button' ? 'disabled' : 'style="cursor:default"'}><span class="l">${mark}</span><span class="ot">${c.o[j]}</span>${tagTxt}</${tag}>`;
}
function revHTML(r, i) {
  const c = CI[r.id]; if (!c) return '';
  const mx = r.max || 1;
  let body = `<div class="fq" style="font-size:17px">${c.k === 'mc' || c.k === 'op' ? c.q : esc(c.q)}</div>${c.img ? `<div class="qimg">${c.img}</div>` : ''}${c.k === 'op' ? pagesHTML(c, false) : ''}`;
  if (c.k === 'mc') body += c.o.map((o, j) => optRev(c, j, (r.user || '').includes(LET[j]), 'div')).join('') + `<div class="mcsum">Twoja odpowiedź: <b>${r.user ? r.user.split('').join(', ') : 'brak'}</b> · klucz: <b>${c.ans.split('').join(', ')}</b>${r.alt ? ' · <span class="ok-t">zaliczona jako wariant klucza</span>' : ''}</div>${altNote(c)}`;
  else if (r.f && hasF(c)) body = `<div class="fq" style="font-size:17px">${esc(qClean(c)).replace(/\n/g, '<br>')}</div>${cropBox(c)}<div id="fr${i}">${fieldsReview(c, r.user, evalOpen(c, r.user, r.marks), i)}</div>${fullKey(c)}<div class="seg accseg">${Array.from({ length: mx + 1 }, (_, g) => `<button data-i="${i}" data-g="${g}" class="${r.pts === g ? 'on' : ''}">${g} pkt</button>`).join('')}</div><div class="small" id="cl${i}"></div>`;
  else body += `<div class="small">Twoja odpowiedź: <b>${r.user ? esc(r.user).replace(/\n/g, '<br>') : '<span class="muted">brak</span>'}</b></div><div class="ans">Klucz: ${keyHTML(c)}</div><div class="seg accseg">${Array.from({ length: mx + 1 }, (_, g) => `<button data-i="${i}" data-g="${g}" class="${r.pts === g ? 'on' : ''}">${g} pkt</button>`).join('')}</div><div class="small" id="cl${i}"></div>`;
  if (c.e) body += `<div class="ex">${c.k === 'mc' ? c.e : esc(c.e)}</div>`;
  if (c.u) body += `<div class="note"><b>Uwaga:</b> ${c.k === 'mc' ? c.u : esc(c.u)}</div>`;
  body += ppLink(c);
  return `<div class="tq"><div class="h"><span>${i + 1}. ${esc(tname(c.t))}</span><span id="vd${i}" class="verdict ${r.pts >= mx ? 'ok' : r.pts > 0 ? 'mid' : 'bad'}">${fmtPts(r.pts)} / ${mx} pkt</span></div>${body}<div class="src">${esc(c.src || '')}</div></div>`;
}
async function getSample() { if (!window.claude || typeof window.claude.use !== 'function') return null; try { return await window.claude.use('sample'); } catch (e) { return null; } }
async function claudeGrade(t) {
  const btn = $('#claude'); if (!btn) return;
  const sample = await getSample(); if (!sample) return; btn.hidden = false;
  btn.onclick = async () => {
    const open = t.res.map((r, i) => ({ r, i })).filter(x => x.r.k !== 'mc' && x.r.user && (typeof x.r.user === 'string' || Object.values(x.r.user).some(v => String(v).trim())));
    if (!open.length) { toast('Brak wpisanych odpowiedzi do oceny'); return; }
    btn.disabled = true; btn.textContent = 'Claude ocenia…';
    const list = open.map(({ r, i }) => { const c = CI[r.id]; if (r.f && hasF(c)) return { nr: i + 1, max_pkt: r.max || 1, pytanie: qClean(c), zasada_punktacji: c.r || '', pola: c.f.map(fd => ({ pole: fd.l, polecenie: fd.p || '', klucz: fd.k, odpowiedz_ucznia: (r.user || {})[fd.l] || '' })), dowolna_kolejnosc: c.any || [] }; return { nr: i + 1, max_pkt: r.max || 1, pytanie: c.q.replace(/<[^>]+>/g, ' '), klucz: c.a, odpowiedz_ucznia: r.user }; });
    const prompt = `Jesteś egzaminatorem Olimpiady Wiedzy o III RP (COPTIOSH). Oceń odpowiedzi ucznia według klucza organizatora: literówki w nazwiskach i nazwach to błąd, wielkość liter nie ma znaczenia, nawiasy kwadratowe w kluczu oznaczają warianty dopuszczalne („lub:”) albo elementy nieobowiązkowe. Przyznaj punkty jak komisja: za każdy element zgodny z kluczem tyle, ile podaje klucz, maksymalnie max_pkt; jeśli uczeń podał więcej odpowiedzi niż wymagano i choć jedna jest błędna – 0 pkt za całe zadanie. Zwróć wyłącznie JSON: [{"nr":numer,"pkt":liczba,"uwaga":"krótko po polsku, max 25 słów"}].\n\n${JSON.stringify(list)}`;
    try {
      const out = await sample(prompt, { modelTier: 'quick' });
      const m = (out.text || '').match(/\[[\s\S]*\]/); const arr = m ? JSON.parse(m[0]) : [];
      for (const v of arr) { const i = v.nr - 1; const r = t.res[i]; if (!r) continue; r.pts = Math.max(0, Math.min(r.max || 1, Math.round(+v.pkt || 0))); const el = $('#cl' + i); if (el) el.innerHTML = `<b>Claude:</b> ${esc(v.uwaga || '')}`; $$(`#rev [data-i="${i}"]`).forEach(x => x.classList.toggle('on', +x.dataset.g === r.pts)); const vd = $('#vd' + i); if (vd) { vd.className = 'verdict ' + (r.pts >= (r.max || 1) ? 'ok' : r.pts > 0 ? 'mid' : 'bad'); vd.textContent = `${fmtPts(r.pts)} / ${r.max || 1} pkt`; } }
      t.score = t.res.reduce((a, r) => a + r.pts, 0); persist(); touch('meta');
      $('#sc').innerHTML = `${fmtPts(t.score)} <span class="small muted">/ ${t.max} pkt</span>`; $('#scb').style.width = pct(t.score, t.max) + '%';
      btn.textContent = 'Ocenione przez Claude';
    } catch (e) { btn.disabled = false; btn.textContent = 'Oceń otwarte z Claude'; toast(e && e.code === 'rate_limited' ? 'Za dużo zapytań – spróbuj za chwilę' : 'Ocena niedostępna'); }
  };
}

/* ---------- zadania otwarte: osobne pola, sprawdzanie i punktacja ---------- */
const hasF = c => !!(c && c.k === 'op' && Array.isArray(c.f) && c.f.length);
const nF = s => fold(s).replace(/[„”"'’`.,;:!?()[\]–—\-/]/g, ' ').replace(/\s+/g, ' ').trim();
const accK = (c, l) => c.id + '#' + l;
function fieldStatus(c, fd, v, lab) {
  if (fd.t === 'k') return 'self';
  v = String(v || '').trim(); if (fd.t === 'w') return v ? 'txt' : 'empty'; if (!v) return 'empty';
  if (fd.t === 'l') return 'self';
  const u = nF(v);
  if (fd.t === 'c') return fd.k.some(k => nF(k) === u) ? 'ok' : 'bad';
  if (isAcc(accK(c, lab || fd.l), v)) return 'ok';
  if (fd.k.some(k => nF(k) === u)) return 'ok';
  const near = fd.k.some(k => { const x = nF(k); return (x.length >= 5 && lev(u, x) <= (x.length >= 12 ? 2 : 1)) || matchScore(v, k) >= .8; });
  return near ? 'near' : 'bad';
}
function evalOpen(c, ans, marks) {
  ans = ans || {}; const st = {}, kix = {}; const byL = {}; c.f.forEach(fd => byL[fd.l] = fd);
  const inAny = new Set();
  for (const g of c.any || []) {
    const keys = g.map(l => byL[l]).filter(Boolean); const used = new Set(); const seen = new Set();
    for (const l of g) {
      inAny.add(l); const v = String(ans[l] || '').trim(); if (!v) { st[l] = 'empty'; continue; }
      if (seen.has(nF(v))) { st[l] = 'bad'; continue; } seen.add(nF(v));
      let best = 'bad', bi = -1;
      keys.forEach((kf, i) => { if (used.has(i)) return; const r = fieldStatus(c, kf, v, l); if (r === 'ok' && best !== 'ok') { best = 'ok'; bi = i; } else if (r === 'near' && best === 'bad') { best = 'near'; bi = i; } else if (r === 'self' && best === 'bad') { best = 'self'; } });
      if (best === 'ok') used.add(bi); st[l] = best; if (bi >= 0) kix[l] = bi;
    }
  }
  const krow = {};
  for (const g of c.anyr || []) {
    const used = new Set(); const rows = g.rows.map(r => r.slice());
    rows.forEach(r => r.forEach(l => inAny.add(l)));
    const stat = (row, kr) => row.map((l, j) => fieldStatus(c, { ...byL[l], k: kr[j] }, ans[l], l));
    const left = [];
    for (const row of rows) {
      if (!row.some(l => String(ans[l] || '').trim())) { row.forEach(l => st[l] = 'empty'); continue; }
      const i = g.keys.findIndex((kr, i) => !used.has(i) && stat(row, kr).every(x => x === 'ok'));
      if (i >= 0) { used.add(i); row.forEach((l, j) => { st[l] = 'ok'; krow[l] = g.keys[i][j]; }); } else left.push(row);
    }
    for (const row of left) {
      let bi = -1, bs = -1, best = null;
      g.keys.forEach((kr, i) => { if (used.has(i)) return; const ss = stat(row, kr); const sc = ss.filter(x => x === 'ok').length * 2 + ss.filter(x => x === 'near').length; if (sc > bs) { bs = sc; bi = i; best = ss; } });
      if (bi >= 0) { used.add(bi); row.forEach((l, j) => { st[l] = best[j]; krow[l] = g.keys[bi][j]; }); } else row.forEach(l => st[l] = String(ans[l] || '').trim() ? 'bad' : 'empty');
    }
  }
  for (const fd of c.f) if (!inAny.has(fd.l)) st[fd.l] = fieldStatus(c, fd, ans[fd.l]);
  for (const l in marks || {}) if (marks[l] === 1 || marks[l] === 0) st[l] = marks[l] ? 'ok' : 'bad';
  const units = (c.un || []).map(u => ({ f: u.f, p: u.p, m: u.m }));
  const inU = new Set(units.flatMap(u => u.f));
  for (const fd of c.f) if (!inU.has(fd.l) && fd.t !== 'w') units.push({ f: [fd.l], p: fd.pts == null ? 1 : fd.pts });
  let n = 0, sum = 0;
  for (const u of units) { const k = u.f.filter(l => st[l] === 'ok').length; if (u.m) { let up = 0; for (const [cnt, p] of u.m) if (k >= cnt && p > up) up = p; sum += up; if (k === u.f.length) n++; } else if (k === u.f.length) { n++; sum += u.p; } }
  let pts = sum;
  if (c.sc && c.sc.length) { pts = 0; for (const [cnt, p] of c.sc) if (n >= cnt && p > pts) pts = p; }
  const filled = c.f.some(fd => String(ans[fd.l] || '').trim());
  return { st, kix, krow, n, nu: units.length, pts: Math.min(pts, c.pts || pts), filled, self: c.f.some(fd => st[fd.l] === 'self'), chk: c.f.some(fd => fd.t === 'k') };
}
function fInput(c, fd, val, ro) {
  const a = `data-id="${c.id}" data-fl="${esc(fd.l)}"`;
  if (fd.t === 'c') return fd.o.length <= 6 ? `<span class="chs" ${a}>${fd.o.map(x => `<button type="button" data-v="${esc(x)}" class="${val === x ? 'on' : ''}" ${ro ? 'disabled' : ''}>${esc(x)}</button>`).join('')}</span>` : `<select ${a} ${ro ? 'disabled' : ''}><option value=""></option>${fd.o.map(x => `<option ${val === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  if (fd.t === 'l' || fd.t === 'w') return `<textarea ${a} rows="${fd.t === 'w' ? 10 : 2}" ${ro ? 'readonly' : ''}>${esc(val || '')}</textarea>`;
  return `<input type="text" ${a} value="${esc(val || '')}" autocomplete="off" autocapitalize="off" spellcheck="false" ${ro ? 'readonly' : ''}>`;
}
function fieldsHTML(c, vals) {
  vals = vals || {}; const byL = {}; c.f.forEach(fd => byL[fd.l] = fd);
  let h = '';
  if (c.grid) {
    const used = new Set();
    h += `<div class="ogw"><table class="og"><thead><tr><th></th>${c.grid.cols.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${c.grid.rows.map(([code, name]) => `<tr><th>${esc(name || code)}</th>${c.grid.cols.map(col => { const fd = byL[code + col]; if (!fd) return '<td></td>'; used.add(fd.l); return `<td>${fInput(c, fd, vals[fd.l])}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    const rest = c.f.filter(fd => !used.has(fd.l)); if (rest.length) h += fieldsList(c, rest, vals);
  } else h += fieldsList(c, c.f, vals);
  const anyNote = (c.any || []).length ? `<div class="small muted ofn">Pola ${c.any.map(g => g.join(', ')).join(' oraz ')} – w dowolnej kolejności.</div>` : '';
  const anyrNote = (c.anyr || []).length ? `<div class="small muted ofn">Wiersze możesz wypełnić w dowolnej kolejności.</div>` : '';
  return `<div class="ofs">${h}${anyNote}${anyrNote}</div>`;
}
function fieldsList(c, list, vals) {
  return list.filter(fd => fd.t !== 'k').map(fd => `<label class="of ${fd.t === 'l' || fd.t === 'w' ? 'long' : ''}"><span class="lb">${esc(fd.l)}</span><span class="pp">${fd.p ? esc(fd.p) : ''}</span>${fInput(c, fd, vals[fd.l])}</label>`).join('');
}
const ST_TXT = { ok: '✓', bad: '✗', near: '≈', empty: '–', self: '?' };
function keyOf(c, fd, ev) {
  if (ev && ev.krow && ev.krow[fd.l]) return ev.krow[fd.l];
  for (const g of c.anyr || []) for (const r of g.rows) { const j = r.indexOf(fd.l); if (j >= 0) return g.keys.map(kr => (kr[j] || [])[0]).filter(Boolean); }
  // klucz dla pola (w grupie „dowolna kolejność” – klucz dopasowanego elementu)
  for (const g of c.any || []) if (g.includes(fd.l)) { const i = ev && ev.kix[fd.l]; if (i != null) { const kf = c.f.find(x => x.l === g[i]); return kf ? kf.k : fd.k; } return g.map(l => (c.f.find(x => x.l === l) || {}).k || []).map(k => k[0]).filter(Boolean); }
  return fd.k;
}
function fieldsReview(c, ans, ev, ri) {
  ans = ans || {};
  const rows = c.f.map(fd => {
    const s = ev.st[fd.l] || 'empty'; const k = keyOf(c, fd, ev);
    const kk = fd.t === 'w' ? '<span class="muted">oceń poniżej, zaznaczając elementy</span>' : fd.t === 'l' || fd.t === 'k' ? esc(k[0] || '') : `<b>${esc(k[0] || '')}</b>${k.length > 1 ? `<span class="muted"> (też: ${k.slice(1).map(esc).join('; ')})</span>` : ''}`;
    const tg = fd.t === 'w' ? '' : s === 'ok' || s === 'bad' || s === 'near' || s === 'self' ? `<button class="fst ${s}" data-ri="${ri}" data-fl="${esc(fd.l)}" title="Kliknij, żeby zmienić ocenę pola">${ST_TXT[s]}</button>` : `<span class="fst empty">–</span>`;
    return `<tr class="${s}"><td class="lb">${esc(fd.l)}</td><td>${fd.p ? `<span class="pp">${esc(fd.p)}</span><br>` : ''}<span class="you">${fd.t === 'k' ? '<span class="muted">element wypowiedzi</span>' : ans[fd.l] ? esc(ans[fd.l]).replace(/\n/g, '<br>') : '<span class="muted">brak</span>'}</span></td><td class="kk">${kk}</td><td class="st">${tg}</td></tr>`;
  }).join('');
  const why = ev.chk ? '<div class="small muted">„?” – element klucza: kliknij ✓, jeśli był w Twojej wypowiedzi; punkty liczą się według skali organizatora.</div>' : ev.self ? '<div class="small muted">„?” – pole opisowe: porównaj z kluczem i kliknij, żeby zaliczyć (✓) albo nie (✗).</div>' : '';
  const near = Object.values(ev.st).includes('near') ? '<div class="small muted">„≈” – prawie zgodne z kluczem (literówka?). Komisja liczy literówkę w nazwisku jako błąd; kliknij ✓, jeśli to tylko inny dopuszczalny zapis.</div>' : '';
  return `<div class="ogw"><table class="orev"><thead><tr><th></th><th>Twoja odpowiedź</th><th>Klucz</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${why}${near}<div class="small" style="margin-top:6px"><b>${fmtPts(ev.pts)} / ${fmtPts(c.pts)} pkt</b> · ${ev.n} z ${ev.nu} ${plural(ev.nu, 'element', 'elementy', 'elementów')} zgodnych${c.r ? ` · <span class="muted">${esc(c.r)}</span>` : ''}</div>`;
}
function cycleMark(c, ans, marks, l, ev) {
  const cur = ev.st[l]; const v = String((ans || {})[l] || '').trim();
  const next = cur === 'ok' ? 0 : 1; marks[l] = next;
  const fd = c.f.find(x => x.l === l); if (fd && fd.t !== 'l' && fd.t !== 'c' && fd.t !== 'k' && fd.t !== 'w' && v) setAcc(accK(c, l), v, !!next);
  return marks;
}
function bindFields(root, store) {
  // store(id, label, value)
  root.querySelectorAll('input[data-fl],textarea[data-fl]').forEach(i => { i.oninput = () => store(i.dataset.id, i.dataset.fl, i.value); });
  root.querySelectorAll('select[data-fl]').forEach(i => { i.onchange = () => store(i.dataset.id, i.dataset.fl, i.value); });
  root.querySelectorAll('.chs').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => { const on = !b.classList.contains('on'); g.querySelectorAll('button').forEach(x => x.classList.remove('on')); if (on) b.classList.add('on'); store(g.dataset.id, g.dataset.fl, on ? b.dataset.v : ''); }));
}
const qClean = c => c.qc || c.q;
function cropBox(c) { if (!c.crop) return ''; const box = `<div class="cropw">${cropHTML(c.crop, 'Zadanie z arkusza')}<button class="btn sm zoomb" type="button">Powiększ arkusz</button></div>`; return c.vis ? box : `<details class="mapdet"><summary class="small">Pokaż oryginał</summary>${box}</details>`; }
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.zoomb'); if (!b) return; const w = b.closest('.cropw'); w.classList.toggle('zoom'); b.textContent = w.classList.contains('zoom') ? 'Zmniejsz' : 'Powiększ arkusz'; });
const fullKey = c => `<details class="mapdet"><summary class="small">Pełny klucz organizatora${c.kcrop ? ' i wycinek arkusza' : ''}</summary><div class="small" style="white-space:pre-wrap;margin-top:6px">${esc(c.a)}</div>${c.kcrop ? cropHTML(c.kcrop, 'Klucz do zadania') : ''}</details>`;

/* ---------- QUIZ FINAŁOWY ---------- */
const catKey = c => fold(c.cat).replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 28);
function vQuiz(app) {
  if (!QZ) {
    const byCat = {}; for (const c of CARDS.filter(c => c.k === 'qz')) (byCat[catKey(c)] || (byCat[catKey(c)] = [])).push(c);
    const cats = pick(Object.keys(byCat), 10); const items = cats.map(k => pick(byCat[k], 1)[0]);
    QZ = { items, i: 0, score: 0, phase: 'ready', res: [] };
  }
  const q = QZ;
  if (q.i >= q.items.length) {
    const t = { id: 'q' + Date.now().toString(36), kind: 'quiz', title: 'Quiz finałowy', date: now(), dur: 0, max: 10, res: q.res.map(r => ({ ...r, max: 1 })), score: q.score, saved: true };
    S.tests.push(t); save(); const wrong = q.res.filter(r => r.pts < 1);
    app.innerHTML = `<div class="sess"><div class="eyebrow">Quiz finałowy</div><h1>${q.score} / 10 pkt</h1><p class="lead">${q.score >= 8 ? 'Poziom podium.' : q.score >= 6 ? 'Dobrze – quiz ustala kolejność miejsc wśród 10 najlepszych.' : 'Trenuj szybkie odpowiedzi: 15 sekund to mało na zastanawianie się.'}</p><div class="card">${q.res.map(r => { const c = CI[r.id]; return `<div class="tq"><div class="h"><span>${esc(c.cat)}</span><span class="verdict ${r.pts === 2 ? 'ok' : r.pts ? 'mid' : 'bad'}">${r.pts} pkt</span></div><div>${esc(c.q)}</div><div class="ans">${esc(c.a)}</div></div>`; }).join('')}</div><p class="small muted">Quiz nie zmienia Twoich powtórek. Błędne pytania możesz dodać do fiszek przyciskiem.</p><div class="row">${wrong.length ? `<button class="btn" id="topow">Błędne do powtórek (${wrong.length})</button>` : ''}<button class="btn pri" id="again">Jeszcze raz</button><a class="btn" href="#testy">Testy</a></div></div>`;
    $('#again').onclick = () => { QZ = null; vQuiz(app); };
    const tp = $('#topow'); if (tp) tp.onclick = () => { for (const r of wrong) { S.cards[r.id] = schedule(S.cards[r.id], 'again', now()); touch('c' + shard(r.id)); } persist(); tp.disabled = true; tp.textContent = 'Dodano do powtórek'; };
    return;
  }
  const c = q.items[q.i];
  app.innerHTML = `<div class="sess"><div class="sbar"><span class="mono small">Pytanie ${q.i + 1}/10</span><span class="sp"></span><span class="mono">${q.score} pkt</span></div>
   <div class="card"><div class="eyebrow">Kategoria: ${esc(c.cat)}</div>
   ${q.phase === 'ready' ? `<p class="lead">Moderator czyta pytanie – masz 15 sekund, żeby zacząć odpowiadać. Odpowiedz na głos albo wpisz pierwsze słowa. Pełna odpowiedź – 1 pkt, błędna lub niepełna – 0 pkt.</p><button class="btn pri big" id="st">Pokaż pytanie</button>` :
    `<div class="qz-q">${esc(c.q)}</div>${q.phase === 'run' ? `<div class="qz-time"><i id="qt" style="width:100%"></i></div><input type="text" id="qa" placeholder="Twoja odpowiedź" autocomplete="off" style="margin-top:12px"><div class="row" style="margin-top:10px"><button class="btn pri" id="sh">Pokaż odpowiedź</button></div>` :
    `<div class="small">Twoja odpowiedź: <b>${esc(q.typed || '—')}</b></div><div class="ans">${esc(c.a)}</div>${c.e ? `<div class="ex">${esc(c.e)}</div>` : ''}${c.u ? `<div class="note"><b>Uwaga:</b> ${esc(c.u)}</div>` : ''}<p class="small muted">${esc(c.src)}</p><div class="grade" style="grid-template-columns:1fr 1fr"><button class="g1" data-p="0">0 pkt<span>źle / niepełna</span></button><button class="g3" data-p="1">1 pkt<span>pełna odpowiedź</span></button></div>`}`}
   </div></div>`;
  const st = $('#st'); if (st) st.onclick = () => { q.phase = 'run'; q.typed = ''; q.t0 = now(); vQuiz(app); };
  if (q.phase === 'run') {
    const inp = $('#qa'); inp.focus(); inp.oninput = () => q.typed = inp.value; inp.onkeydown = e => { if (e.key === 'Enter') reveal(); };
    $('#sh').onclick = reveal;
    clearInterval(q.timer); q.timer = setInterval(() => { const left = 15000 - (now() - q.t0); const el = $('#qt'); if (el) el.style.width = Math.max(0, left / 150) + '%'; if (left <= 0) reveal(); }, 100);
  }
  $$('[data-p]').forEach(b => b.onclick = () => { const p = +b.dataset.p; q.score += p; q.res.push({ id: c.id, k: 'qz', user: q.typed, pts: p }); q.i++; q.phase = 'ready'; vQuiz(app); });
  function reveal() { clearInterval(q.timer); q.phase = 'show'; vQuiz(app); }
}

function vArkusze(app) {
  const parts = [['okr2', 'Okręgowy – część II'], ['ctr1', 'Centralny – część I'], ['ctr2', 'Centralny – część II (program zmienny)'], ['quiz', 'Centralny – część III (quiz)'], ['okr1', 'Okręgowy – część I (test)'], ['szk', 'Szkolny (test)']];
  app.innerHTML = `<div class="eyebrow">Oryginały z coptiosh.eu</div><h1>Arkusze archiwalne</h1>
  <p class="lead">Wszystkie arkusze OWoIIIRP z lat 2013/14–2025/26 (${D.sheets.length} plików) – strony testu i klucza. Rozwiąż na kartce z zegarem, sprawdź kluczem i zapisz wynik. Testy wyboru są też w całości w fiszkach i w generatorze („Arkusz z danego roku”).</p>
  ${parts.map(([p, n]) => `<h2>${n}</h2><div class="grid g4">${D.sheets.filter(s => s.part === p).slice().reverse().map(s => `<a class="tile" href="#arkusz-${s.id.replace(/_/g, '-')}"><b>${s.ed} edycja · ${s.yr}</b><span>${s.var ? esc(s.var) + '<br>' : ''}${s.T[0].p.length} str.${s.K.length ? ` · klucz ${s.K.reduce((a, k) => a + k.p.length, 0)} str.` : ' · bez klucza'}${CARDS.filter(c => c.sid === s.id).length ? ` · ${CARDS.filter(c => c.sid === s.id).length} fiszek` : ''}${S.sheets[s.id] ? `<br><b class="chip ok">${S.sheets[s.id].pts}/${s.pts} pkt</b>` : ''}</span></a>`).join('')}</div>`).join('')}
  <p class="small muted">2019/20: etap centralny się nie odbył (pandemia). Quizy finałowe zachowały się z lat 2014/15–2018/19 i 2022/23–2024/25.</p>`;
}
function vArkusz(app, a, b) {
  const id = [a, b].filter(Boolean).join('-').replace(/-/g, '_'); const s = D.sheets.find(x => x.id === id); if (!s) { go('#arkusze'); return; }
  const n = CARDS.filter(c => c.sid === s.id).length;
  const own = CARDS.filter(c => c.sid === s.id || (c.k === 'mc' && s.id === `${c.yr.slice(0, 4)}_${c.pool}`)).sort((x, y) => (+x.no || x.n || 0) - (+y.no || y.n || 0));
  app.innerHTML = `<div class="small"><a href="#arkusze">← Arkusze</a></div>
  <div class="eyebrow" style="margin-top:12px">${esc(s.name)}</div><h1>${s.ed} OWoIIIRP · ${s.yr}${s.var ? ' · ' + esc(s.var) : ''}</h1>
  <div class="card row between">${s.min ? `<span class="row"><button class="btn pri" id="tm">Start: ${s.min} min</button><span class="timer" id="tmv"></span></span>` : '<span></span>'}<span class="row"><label class="row small">Mój wynik: <input type="number" id="mp" min="0" max="${s.pts}" style="width:90px" value="${S.sheets[s.id] ? S.sheets[s.id].pts : ''}"> / ${s.pts}</label><button class="btn sm" id="sv">Zapisz</button>${n ? `<a class="btn sm" href="#sesja-s-${s.id.replace(/_/g, '-')}">Fiszki z arkusza (${n})</a>` : ''}</span></div>
  ${own.length ? `<div class="row" style="margin:10px 0"><button class="btn pri" id="solve">Rozwiąż interaktywnie (${own.length} ${plural(own.length, 'zadanie', 'zadania', 'zadań')}${s.min ? `, ${s.min} min` : ''})</button><button class="btn" id="train">Trening</button><span class="small muted">odpowiedzi wpisujesz w osobne pola, kurs sprawdza je z kluczem; w treningu odpowiedź widzisz od razu</span></div>` : ''}
  <details class="mapdet" id="orig"><summary>Pokaż oryginał (skany arkusza i klucza)</summary><div class="seg" style="margin-top:8px"><button class="on" data-v="T">Arkusz (${s.T[0].p.length} str.)</button>${s.K.length ? `<button data-v="K">Klucz (${s.K.reduce((a, k) => a + k.p.length, 0)} str.)</button>` : ''}</div>
  <div class="pages" id="pg"></div></details>`;
  const show = v => { $('#pg').innerHTML = s[v].map(img => `<img loading="lazy" src="s/${img.f}" alt="${v === 'T' ? 'Arkusz' : 'Klucz'}" style="aspect-ratio:${img.w}/${img.h}">`).join(''); $$('.seg [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === v)); };
  $$('.seg [data-v]').forEach(b => b.onclick = () => show(b.dataset.v)); $('#orig').addEventListener('toggle', () => { if ($('#orig').open && !$('#pg').innerHTML) show('T'); });
  const tr = $('#train'); if (tr) tr.onclick = () => startTest({ kind: s.id.split('_')[1], title: s.name, mins: 0, tr: 1, ids: own.map(c => c.id) });
  const tb = $('#tm'); let tmr = null; if (tb) tb.onclick = () => { const end = now() + s.min * 60000; clearInterval(tmr); tmr = setInterval(() => { const l = end - now(); const el = $('#tmv'); if (!el) { clearInterval(tmr); return; } if (l <= 0) { el.textContent = 'koniec czasu'; clearInterval(tmr); return; } el.textContent = `${Math.floor(l / 60000)}:${String(Math.floor(l % 60000 / 1000)).padStart(2, '0')}`; }, 500); };
  const sb = $('#solve'); if (sb) sb.onclick = () => startTest({ kind: s.id.split('_')[1] === 'szk' || s.id.split('_')[1] === 'okr1' ? s.id.split('_')[1] : s.id.split('_')[1], title: s.name, mins: s.min || 0, ids: own.map(c => c.id) });
  $('#sv').onclick = () => { const v = +$('#mp').value; if (isNaN(v)) return; S.sheets[s.id] = { pts: v, date: now() }; save(); toast('Zapisano wynik'); };
}

/* ---------- PROGRAM ---------- */
const STG = { szk: 'Szkolny (I st.)', okr1: 'Okręgowy cz. I', okr2: 'Okręgowy cz. II', ctr1: 'Centralny cz. I', ctr2: 'Centralny cz. II', quiz: 'Quiz finałowy (centralny cz. III)', aut: 'Pytania kursu (nie organizatora)' };
const DZN = { I: 'Dział I – zagadnienia na stopień szkolny', II: 'Dział II – zagadnienia na stopień okręgowy', III: 'Dział III – zagadnienia na stopień centralny', Z: 'Program zmienny XV edycji (2026/27): Miejsce i rola Polski w UE' };
const DZR = { I: 'Sprawdzany na każdym etapie: szkolnym (test 40 pytań wielokrotnego wyboru, 40 min, wyłącznie z działu I – Regulamin pkt 4.3.4–4.3.5), okręgowym (cz. I – 40 pytań MC w 40 min; cz. II – zadania otwarte za 30–35 pkt i praca ze źródłem za 5–10 pkt w 40 min – pkt 4.4.2–4.4.3) i centralnym cz. I (50 pkt w 50 min, zadania zamknięte i otwarte – pkt 4.5.2a).',
  II: 'Sprawdzany na stopniu okręgowym (cz. I i II, działy I i II – Regulamin pkt 4.4.3) i centralnym cz. I (pkt 4.5.2a). Na stopniu szkolnym formalnie nie obowiązuje.',
  III: 'Sprawdzany tylko na stopniu centralnym w cz. I (50 pkt, 50 min, działy I–III – Regulamin pkt 4.5.2a) i w quizie finałowym.',
  Z: 'Cała cz. II stopnia centralnego (40 pkt, 40 min, zadania zamknięte i otwarte wyłącznie z programu zmiennego – Regulamin pkt 4.5.2b) oraz quiz finałowy (pkt 4.5.2c).' };
function unitItems(id, main) { return CARDS.filter(c => c.pp && (main ? c.pp[0] === id : c.pp.includes(id)) && ['mc', 'op', 'qz'].includes(c.k)); }
function lessonSec(ref) { const [lid, n] = ref.split('#'); const l = D.lessons.find(x => x.id === lid); if (!l) return ''; const parts = l.h.split(/(?=<h2>)/); if (l.h.startsWith('<h2>')) parts.unshift(''); return { l, html: parts[+n] || '' }; }
function vProgram(app, a) {
  const U = D.units || []; const dz = ['I', 'II', 'III', 'Z'].includes(a) ? a : 'I';
  const tot = U.reduce((s, u) => s + u.n, 0); const mx = Math.max(...U.map(u => u.n), 1);
  const list = U.filter(u => u.dz === dz);
  app.innerHTML = `<div class="eyebrow">Zał. 1 i 2 do Regulaminu XV edycji · testy i klucze organizatora 2013/14–2025/26</div><h1>Program olimpiady – punkt po punkcie</h1>
  <p class="lead">Kurs jest zbudowany na programie organizatora: każdy z ${U.length} punktów (38 + 17 + 19 programu stałego i 5 zmiennego) ma własną stronę z brzmieniem punktu, zasadami etapu z Regulaminu, wiedzą i <b>wszystkimi zadaniami organizatora</b> przypisanymi do tego punktu (${tot} zadań z kluczem). Liczba obok punktu = ile razy organizator o niego pytał – to on wyznacza wagę tematu.</p>
  <div class="seg">${['I', 'II', 'III', 'Z'].map(k => `<a href="#program-${k}" class="${k === dz ? 'on' : ''}">${{ I: 'Dział I', II: 'Dział II', III: 'Dział III', Z: 'Program zmienny' }[k]} (${U.filter(u => u.dz === k).length})</a>`).join('')}</div>
  <h2 style="margin-top:6px">${esc(DZN[dz])}</h2><p class="small">${esc(DZR[dz])}</p>
  <div class="toc">${list.map(u => `<a href="#pkt-${u.id}"><span class="no">${u.id}</span><span><b>${esc(u.txt.length > 150 ? u.txt.slice(0, 150) + '…' : u.txt)}</b><span class="mt">${u.n} zadań organizatora${u.n2 ? ` (+${u.n2} pobocznie)` : ''} · ${Object.entries(u.by).map(([k, v]) => (STG[k] || k).replace(/ \(.*\)/, '') + ': ' + v).join(' · ') || 'dotąd bez zadań w archiwum'}</span><span class="bar" style="display:block;height:4px;background:var(--line);border-radius:2px;margin-top:4px"><i style="display:block;height:4px;width:${Math.round(100 * u.n / mx)}%;background:var(--acc);border-radius:2px"></i></span></span></a>`).join('')}</div>
  ${(D.lit || []).length ? `<details class="card" style="margin-top:18px"><summary>Zalecana literatura – Zał. 3 do Regulaminu</summary>${D.lit.map(x => `<h3>${esc(x.t)}</h3>${x.items.length ? `<ol class="small">${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</ol>` : ''}`).join('')}</details>` : ''}`;
}
function itemHTML(c) {
  const src = `<div class="small mt">${esc(c.src || '')}</div>`;
  if (c.k === 'mc') { const ks = (c.k2 || c.ans || '').split(''); return `<div class="card">${src}<p><b>${esc(c.q)}</b></p><ol type="a" class="small">${c.o.map((o, i) => { const ok = ks.includes('abcd'[i]); return `<li style="${ok ? 'font-weight:700;color:var(--ok,#0a7a3d)' : ''}">${esc(o)}${ok ? ' ✓' : ''}</li>`; }).join('')}</ol>${c.e ? `<p class="small"><b>Wyjaśnienie:</b> ${esc(c.e)}</p>` : ''}${c.u ? `<p class="small"><b>Stan obecny:</b> ${esc(c.u)}</p>` : ''}</div>`; }
  if (c.k === 'op') return `<div class="card">${src}<div class="small">${c.q}</div><p class="small"><b>Klucz organizatora (${c.pts || '?'} pkt):</b><br>${esc(c.a || '').replace(/\n/g, '<br>')}</p>${c.e ? `<p class="small"><b>Wyjaśnienie:</b> ${esc(c.e)}</p>` : ''}${c.u ? `<p class="small"><b>Stan obecny:</b> ${esc(c.u)}</p>` : ''}${c.sid ? `<a class="small" href="#arkusz-${c.sid}">arkusz →</a>` : ''}</div>`;
  return `<div class="card">${src}<p><b>${esc(c.q)}</b></p><p class="small"><b>Odpowiedź z klucza:</b> ${esc(c.a)}</p>${c.e ? `<p class="small"><b>Wyjaśnienie:</b> ${esc(c.e)}</p>` : ''}${c.u ? `<p class="small"><b>Stan obecny:</b> ${esc(c.u)}</p>` : ''}</div>`;
}
function vPunkt(app, id) {
  const U = D.units || []; const i = U.findIndex(u => u.id === id); const u = U[i];
  if (!u) { app.innerHTML = '<div class="empty">Nie ma takiego punktu programu.</div>'; return; }
  const main = unitItems(id, true).filter(c => c.pool !== 'aut'), side = unitItems(id, false).filter(c => c.pp[0] !== id && c.pool !== 'aut'), own = unitItems(id, false).filter(c => c.pool === 'aut');
  const order = ['szk', 'okr1', 'okr2', 'ctr1', 'ctr2', 'quiz'];
  const byS = {}; for (const c of main) { const k = c.k === 'qz' ? 'quiz' : c.pool; (byS[k] || (byS[k] = [])).push(c); }
  const yrs = {}; for (const c of main) yrs[c.yr] = (yrs[c.yr] || 0) + 1;
  const secs = (u.secs || []).map(lessonSec).filter(Boolean);
  const prev = U[i - 1], next = U[i + 1];
  app.innerHTML = `<div class="lesson"><div class="small noprint"><a href="#program-${u.dz}">← Program: ${esc({ I: 'dział I', II: 'dział II', III: 'dział III', Z: 'program zmienny' }[u.dz])}</a></div>
  <div class="eyebrow" style="margin-top:12px">${u.dz === 'Z' ? 'Zał. 2 do Regulaminu – program zmienny XV edycji' : 'Zał. 1 do Regulaminu – stały program tematyczny'} · punkt ${esc(u.id)}</div>
  <h1>${esc(u.id)}. ${esc(u.txt)}</h1>${u.sub && u.sub.length ? `<p class="small">${u.sub.map(esc).join(' · ')}</p>` : ''}
  <div class="card"><b>Etapy (Regulamin):</b> <span class="small">${esc(DZR[u.dz])}</span></div>
  <h2>Jak organizator pyta o ten punkt</h2>
  <p>${main.length ? `W archiwum testów organizatora (2013/14–2025/26) jest <b>${main.length}</b> zadań, których głównym tematem jest ten punkt${side.length ? `, i ${side.length} dotyczących go pobocznie` : ''}.` : 'W opublikowanych testach organizatora nie ma dotąd zadań głównie z tego punktu – mimo to obowiązuje on na egzaminie; wiedzę oparto na brzmieniu programu i źródłach urzędowych.'}</p>
  ${main.length ? `<div class="row" style="flex-wrap:wrap;gap:6px">${order.filter(k => byS[k]).map(k => `<span class="chip">${esc(STG[k])}: ${byS[k].length}</span>`).join('')}</div><p class="small mt">Według edycji: ${Object.keys(yrs).sort().map(y => `${y}: ${yrs[y]}`).join(' · ')}</p>` : ''}
  <div class="row noprint" style="margin:10px 0 4px">${main.length + side.length ? `<a class="btn sm pri" href="#sesja-pp-${u.id}">Fiszki z tego punktu (${main.length + side.length + own.length})</a><button class="btn sm" id="tpp">Test z tego punktu</button>` : ''}</div>
  <h2>Wiedza</h2>${u.ux || ''}
  ${secs.map(s => `<div class="md">${s.html}</div><p class="small mt">Z lekcji <a href="#lekcja-${s.l.id}">${esc(s.l.id)} – ${esc(s.l.title)}</a></p>`).join('')}
  ${!u.ux && !secs.length ? '<p class="small">Treść w przygotowaniu.</p>' : ''}
  <h2>Wszystkie zadania organizatora z kluczem (${main.length})</h2>
  ${order.filter(k => byS[k]).map(k => `<details class="card"><summary><b>${esc(STG[k])}</b> – ${byS[k].length}</summary>${byS[k].sort((a, b) => (a.yr || '').localeCompare(b.yr || '') || (a.n || 0) - (b.n || 0)).map(itemHTML).join('')}</details>`).join('')}
  ${side.length ? `<details class="card"><summary><b>Zadania z innych punktów, które dotyczą też tego punktu</b> – ${side.length}</summary>${side.map(itemHTML).join('')}</details>` : ''}
  ${own.length ? `<details class="card"><summary><b>Pytania przygotowane w kursie (nie pochodzą od organizatora)</b> – ${own.length}</summary>${own.map(itemHTML).join('')}</details>` : ''}
  <div class="grid g2 noprint" style="margin-top:20px">${prev ? `<a class="tile" href="#pkt-${prev.id}"><span>← ${esc(prev.id)}</span><b>${esc(prev.txt.slice(0, 70))}</b></a>` : '<span></span>'}${next ? `<a class="tile" href="#pkt-${next.id}" style="text-align:right"><span>${esc(next.id)} →</span><b>${esc(next.txt.slice(0, 70))}</b></a>` : ''}</div></div>`;
  if ($('#tpp')) $('#tpp').onclick = () => startTest({ kind: 'custom', title: `Test – punkt ${u.id} programu`, pp: u.id, n: Math.min(20, main.length + side.length), mins: 20 });
}

/* ---------- OSOBY ---------- */
const PG = { a: 'Najważniejsze urzędy w Polsce (XI 2026)', r: 'Rada Ministrów', s: 'Sądy, trybunały i organy kontroli', e: 'Polacy w instytucjach UE (program zmienny)', h: 'Postacie III RP', w: 'Świat i organizacje międzynarodowe', t: 'Autorzy pojęć i teorii' };
const FK = 'ow3rp-foto';
function fotoAll() { try { return JSON.parse(localStorage.getItem(FK) || '{}'); } catch (e) { return {}; } }
function fotoSet(id, url) { const f = fotoAll(); if (url) f[id] = url; else delete f[id]; try { localStorage.setItem(FK, JSON.stringify(f)); return true; } catch (e) { toast('Brak miejsca w pamięci przeglądarki'); return false; } }
function shrink(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 240 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.8)); }; im.onerror = rej; im.src = r.result; }; r.onerror = rej; r.readAsDataURL(file); }); }
const inits = n => n.split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('');
function vOsoby(app) {
  const P = D.people || []; const F = fotoAll(); const nF = Object.keys(F).length;
  const q = (S.settings.oq || '').trim();
  const hits = q ? P.filter(p => fold(p.n + ' ' + p.r + ' ' + p.c).includes(fold(q))) : P;
  app.innerHTML = `<div class="eyebrow">Kto jest kim – stan na 16 XI 2026</div><h1>Osoby</h1>
  <p class="lead">${P.length} osób, o które pyta olimpiada: najważniejsze urzędy w Polsce, skład Rady Ministrów, prezesi sądów, trybunałów i organów kontroli, szefowie organizacji międzynarodowych i państw, postacie III RP oraz autorzy pojęć i teorii. Fiszki działają w obie strony (osoba → funkcja i funkcja → osoba). Możesz też dodać własne zdjęcia – zostają tylko w tej przeglądarce i włączają trening „zdjęcie → osoba”.</p>
  <div class="row" style="margin-bottom:10px"><a class="btn pri" href="#sesja-p-osoby">Fiszki: osoby (${CARDS.filter(c => c.pool === 'osoby').length})</a><button class="btn" id="ofq" ${nF ? '' : 'disabled'}>Trening ze zdjęć (${nF})</button><input type="search" id="oq" placeholder="szukaj: nazwisko, funkcja, państwo" value="${esc(q)}" style="max-width:320px"></div>
  <div id="otr"></div>
  ${Object.keys(PG).map(g => { const L = hits.filter(p => p.g === g); return L.length ? `<h2>${PG[g]}</h2><div class="people">${L.map(p => `<div class="person"><label class="ph" title="Dodaj lub zmień zdjęcie">${F[p.id] ? `<img src="${F[p.id]}" alt="${esc(p.n)}">` : `<span>${esc(inits(p.n))}</span>`}<input type="file" accept="image/*" data-id="${p.id}" hidden></label><div><b>${esc(p.n)}</b><span class="small muted">${esc(p.c)}</span><div class="small">${esc(p.r)}</div>${p.u ? `<a class="small" href="${esc(p.u)}" target="_blank" rel="noopener">strona urzędu ↗</a>` : ''}${F[p.id] ? `<button class="btn sm" data-del="${p.id}" style="margin-top:4px">usuń zdjęcie</button>` : ''}</div></div>`).join('')}</div>` : ''; }).join('')}
  <p class="foot">Zdjęcia, które dodasz, są zmniejszane do 240 px i zapisywane wyłącznie w pamięci tej przeglądarki (nie trafiają do kursu ani na serwer).</p>`;
  let tt; $('#oq').oninput = e => { clearTimeout(tt); tt = setTimeout(() => { S.settings.oq = e.target.value; persist(); vOsoby(app); const i = $('#oq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  $$('#app input[type=file][data-id]').forEach(inp => inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try { const u = await shrink(f); if (fotoSet(inp.dataset.id, u)) vOsoby(app); } catch (e) { toast('Nie udało się wczytać obrazu'); } });
  $$('#app [data-del]').forEach(b => b.onclick = () => { fotoSet(b.dataset.del, null); vOsoby(app); });
  const fq = $('#ofq'); if (fq) fq.onclick = () => fotoTrain($('#otr'), P.filter(p => F[p.id]), F);
}
function fotoTrain(box, L, F) {
  if (!L.length) return; const p = pick(L, 1)[0];
  box.innerHTML = `<div class="card"><div class="row" style="align-items:flex-start;gap:16px"><img src="${F[p.id]}" alt="Kto to?" style="width:140px;border-radius:12px"><div style="flex:1;min-width:220px"><b>Kto to jest i jaką funkcję pełni (pełnił)?</b><input type="text" id="oa" placeholder="imię i nazwisko" autocomplete="off" style="margin:8px 0"><div class="row"><button class="btn pri" id="osh">Pokaż</button><button class="btn" id="onx">Następne</button></div><div id="ores"></div></div></div></div>`;
  const show = () => { const u = $('#oa').value; const ok = u && matchScore(u, p.n) >= .8; $('#ores').innerHTML = `<p style="margin:10px 0 0">${u ? `<span class="verdict ${ok ? 'ok' : 'bad'}">${ok ? 'Dobrze' : 'Sprawdź'}</span> ` : ''}<b>${esc(p.n)}</b> (${esc(p.c)}) – ${esc(p.r)}</p>`; };
  $('#osh').onclick = show; $('#oa').onkeydown = e => { if (e.key === 'Enter') show(); }; $('#onx').onclick = () => fotoTrain(box, L, F);
}
/* ---------- LOGA ---------- */
const LOGO_FOR = { L01: ['godlo', 'flaga_pl'], L05: ['pkw'], L06: ['sejm', 'senat'], L07: ['prezydent'], L10: ['rpo', 'ipn', 'nbp'], L12: ['ipn', 'nbp', 'zus', 'rpo'], L14: ['zus', 'nfz'], L19: ['ko', 'pis', 'psl', 'p2050', 'lewica', 'razem', 'zieloni'], L26: ['policja', 'cba'], L27: ['nfz'], L28: ['amnesty', 'redcross'], L29: ['eu'], L30: ['onz', 'unesco', 'unicef', 'who', 'fao', 'iaea', 'imf', 'wb', 'wto', 'unhcr', 'wipo', 'oecd'], L31: ['nato', 'obwe', 'v4', 'efta'], L34: ['eu'] };
function logoStrip(id) { const L = (LOGO_FOR[id] || []).map(k => (D.logos || []).find(x => x.short === k)).filter(Boolean); return L.length ? `<div class="lstrip">${L.map(x => `<a href="#loga" title="${esc(x.name)}"><img src="media/logo/${x.f}" alt="${esc(x.name)}" loading="lazy"></a>`).join('')}</div>` : ''; }
function vLoga(app) {
  const L = D.logos || []; const hide = !!S.settings.lhide;
  const G = [['PL', 'Państwo polskie – symbole, organy i instytucje'], ['PTY', 'Partie polityczne (stan na XII 2026)'], ['ORG', 'Organizacje międzynarodowe']];
  const card = l => `<div class="logo-card"><img src="media/logo/${l.f}" alt="${hide ? 'znak do rozpoznania' : esc(l.name)}" loading="lazy">${hide ? `<details><summary class="small">pokaż</summary><b>${esc(l.name)}</b><span>${esc(l.note)}</span></details>` : `<b>${esc(l.name)}</b><span>${esc(l.note)}</span>`}</div>`;
  app.innerHTML = `<div class="eyebrow">Symbole i emblematy</div><h1>Loga i symbole</h1>
  <p class="lead">Na etapie centralnym (cz. I) co roku jest zadanie „do podanego loga dopisz nazwę partii / organizacji i jej szefa lub siedzibę”, a na okręgowym zdarzają się mapy i emblematy organizacji. Tu masz ${L.length} znaków. Ukryj nazwy, żeby się sprawdzić, albo przećwicz je w fiszkach.</p>
  <div class="row" style="margin-bottom:12px"><button class="btn ${hide ? 'pri' : ''}" id="lh">${hide ? 'Pokaż nazwy' : 'Ukryj nazwy (sprawdzian)'}</button><a class="btn" href="#sesja-p-logo">Fiszki: loga (${CARDS.filter(c => c.pool === 'logo').length})</a></div>
  ${G.map(([g, n]) => { const X = L.filter(l => l.grp === g); return X.length ? `<h2>${n}</h2><div class="logo-grid">${X.map(card).join('')}</div>` : ''; }).join('')}
  <p class="foot">Grafiki: Wikimedia Commons (${[...new Set(L.map(l => l.lic).filter(Boolean))].join(', ')}); strony plików z autorami i licencjami są podlinkowane w danych kursu. Znaki należą do instytucji, partii i organizacji; użyte w celach edukacyjnych, do rozpoznawania. Na Commons brak wolnych plików m.in. dla TK, SN, NIK, KRRiT, Straży Granicznej, ABW, UOKiK i Konfederacji – sprawdź je na stronach tych instytucji.</p>`;
  $('#lh').onclick = () => { S.settings.lhide = !hide; persist(); vLoga(app); };
}

/* ---------- gwiazdy UE, flagi ---------- */
function starPath(cx, cy, r) { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.382 : r; d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * Math.sin(a)).toFixed(2); } return d + 'Z'; }
function starsSVG(R, r) { let s = ''; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; s += `<path d="${starPath(R * Math.sin(a), -R * Math.cos(a), r)}"/>`; } return s; }
const starRing = cls => `<svg class="${cls}" viewBox="-60 -60 120 120" aria-hidden="true" fill="none" stroke="#E3B341" stroke-width="5" stroke-linejoin="round"><path d="M-44 34h88M-36 34V-4M-18 34V-4M0 34V-4M18 34V-4M36 34V-4M-48 -6 0 -40 48 -6z"/><circle cx="0" cy="-18" r="6"/></svg>`;
const ISO = { 1: 'is', 2: 'no', 3: 'se', 4: 'fi', 5: 'ru', 6: 'ee', 7: 'lv', 8: 'kz', 9: 'dk', 10: 'ie', 11: 'gb', 12: 'lt', 13: 'by', 14: 'nl', 15: 'de', 16: 'pl', 17: 'ua', 18: 'be', 19: 'cz', 20: 'lu', 21: 'fr', 22: 'sk', 23: 'md', 24: 'at', 25: 'hu', 26: 'ro', 27: 'ge', 28: 'az', 29: 'ch', 30: 'si', 31: 'hr', 32: 'am', 33: 'it', 34: 'ba', 35: 'rs', 36: 'bg', 37: 'tr', 38: 'pt', 39: 'es', 40: 'me', 41: 'xk', 42: 'al', 43: 'mk', 44: 'gr', 45: 'cy', 46: 'mt', 47: 'ad', 48: 'li', 49: 'mc', 50: 'sm', 51: 'va' };
const flag = () => '';

/* ---------- MAPA ---------- */
let MAPSVG = null, MAPP = null;
function mapSvg() { if (MAPSVG) return Promise.resolve(MAPSVG); if (!MAPP && window.__MAPSVG) MAPP = Promise.resolve(MAPSVG = window.__MAPSVG); if (!MAPP) MAPP = fetch(D.mapa.geo.svg).then(r => { if (!r.ok) throw 0; return r.text(); }).then(t => (MAPSVG = t)); return MAPP; }
const ORGS = [['nato', 'NATO'], ['uw', 'Układ Warszawski'], ['ue', 'UE (Wspólnoty)'], ['pow', 'Niepodległość / rozpad federacji'], ['re', 'Rada Europy']];
const MVIEWS = [['all', 'Cała'], ['west', 'Zachód'], ['north', 'Północ'], ['cent', 'Środek'], ['bal', 'Bałkany'], ['east', 'Wschód']];
const viewOf = n => { const g = D.mapa.geo.groups || {}; for (const k of ['bal', 'cent', 'west', 'north', 'east']) if ((g[k] || []).includes(+n)) return k; return 'all'; };
const stN = n => D.mapa.states.find(s => s.n === +n);
const nrm = s => fold(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function lev(a, b) { const m = a.length, n = b.length; if (Math.abs(m - n) > 3) return 9; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[n]; }
function orgDisp(s, k) { const o = s.org && s.org[k]; if (!o) return '–'; const a = o.a[0]; if (k === 'ue' && s.ue === 1952) return '1952 (EWWiS) / 1958 (EWG)'; if (a === 'nie') return k === 'ue' && s.cand ? 'nie (kandydat)' : 'nie'; return a; }
function seatsOf(n) { const g = {}; for (const x of D.mapa.seats.filter(x => x.n === +n)) (g[x.city] = g[x.city] || []).push(x.org.split(' – ')[0]); return Object.entries(g).map(([c, o]) => `${c} – ${o.join(', ')}`); }
async function mountMap(el, o = {}) {
  el.innerHTML = '<div class="mapwrap"><p class="small muted" style="padding:20px">Ładowanie mapy…</p></div>';
  let t; try { t = await mapSvg(); } catch (e) { el.innerHTML = `<img src="${D.mapa.img}" alt="Mapa Europy z numerami państw" style="width:100%;border-radius:8px">`; return null; }
  el.innerHTML = `${o.views === false ? '' : `<div class="seg mviews">${MVIEWS.map(([k, n]) => `<button data-v="${k}" class="${k === 'all' ? 'on' : ''}">${n}</button>`).join('')}</div>`}<div class="mapwrap">${t}</div>`;
  const svg = $('svg', el); const m = { svg, el };
  const fit = () => { const w = svg.getBoundingClientRect().width; if (!w) return; const upp = svg.viewBox.baseVal.width / w; const k = Math.max(.42, Math.min(1.5, 10.5 * upp / 10.5)); svg.style.setProperty('--ls', k.toFixed(3)); svg.style.setProperty('--ls2', Math.min(k, 1.2).toFixed(3)); };
  m.setView = v => { const b = D.mapa.geo.views[v] || D.mapa.geo.views.all; svg.setAttribute('viewBox', b.join(' ')); $$('.mviews button', el).forEach(x => x.classList.toggle('on', x.dataset.v === v)); fit(); };
  fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(svg);
  m.mark = (n, cls) => { $$('.' + cls, svg).forEach(p => p.classList.remove(cls)); if (n != null) $$(`[data-n="${n}"]`, svg).forEach(p => p.classList.add(cls)); };
  m.layer = k => { $$('.st', svg).forEach(p => { const s = stN(p.dataset.n); const a = k && s && s.org && s.org[k] ? s.org[k].a[0] : 'nie'; p.classList.toggle('in', !!k && a !== 'nie'); p.classList.toggle('cand', k === 'ue' && !!s && s.cand && a === 'nie'); }); };
  m.labels = on => svg.classList.toggle('nolab', !on);
  m.cities = on => svg.classList.toggle('showct', !!on);
  $$('.mviews button', el).forEach(b => b.onclick = () => m.setView(b.dataset.v));
  if (o.onPick) { svg.classList.add('clk'); svg.addEventListener('click', e => { const p = e.target.closest('[data-n]'); if (p) o.onPick(+p.dataset.n, e); }); }
  return m;
}
document.addEventListener('toggle', e => { const d = e.target; if (!d.classList || !d.classList.contains('mapdet') || !d.open || d.dataset.on) return; d.dataset.on = 1; mountMap($('.mapslot', d)); }, true);
const mapDetHTML = (label, cls = '') => `<details class="mapdet ${cls}"><summary class="small">${label}</summary><div class="mapslot"></div><p class="small muted" style="margin:6px 0 0">Własna mapa w numeracji organizatora (2025/26). <a href="${D.mapa.img}" target="_blank" rel="noopener">Oryginał z testu</a></p></details>`;

function vMapa(app) {
  const M = D.mapa; if (!M) { app.innerHTML = '<div class="empty">Brak mapy.</div>'; return; }
  const tab = S.settings.mtab || 'trening';
  app.innerHTML = `<div class="eyebrow">Program zmienny – Miejsce i rola Polski w UE</div><h1>Mapa Europy</h1>
  <p class="lead">Mapa kursowa: ${M.states.length} państw Europy i okolic – do programu zmiennego „Miejsce i rola Polski w UE”. W trybie <b>Trening</b> wpisujesz nazwę, stolicę oraz rok wejścia do UE (Wspólnot), NATO i Rady Europy. Na centralnym cz. II 2024/25 i 2025/26 była mapa z numerami państw i rokiem akcesji (10 pkt) – mapa organizatora jest w lekcji L34.</p>
  <div class="seg" id="mtab"><button data-t="trening" class="${tab === 'trening' ? 'on' : ''}">Trening</button><button data-t="mapa" class="${tab === 'mapa' ? 'on' : ''}">Przeglądaj mapę</button><button data-t="tab" class="${tab === 'tab' ? 'on' : ''}">Tabela państw</button></div>
  <div id="mbody"></div>`;
  $$('#mtab button').forEach(b => b.onclick = () => { S.settings.mtab = b.dataset.t; persist(); vMapa(app); });
  const body = $('#mbody');
  if (tab === 'tab') { body.innerHTML = mapTable(); return; }
  body.innerHTML = `<div class="mgrid"><div class="card mcard"><div id="mapw"></div>${tab === 'mapa' ? `<div class="row small" style="margin-top:8px;gap:14px"><label class="ck"><input type="checkbox" id="mlab" checked> numery</label><label class="ck"><input type="checkbox" id="mct"> siedziby instytucji</label></div>` : ''}</div><div class="card mside" id="mside"></div></div>`;
  if (tab === 'mapa') mapBrowse(); else mapTrain();
}
function mapTable() {
  const M = D.mapa;
  return `<div class="card tw"><table><thead><tr><th>Nr</th><th>Państwo</th><th>Stolica</th>${ORGS.map(([, n]) => `<th>${n}</th>`).join('')}</tr></thead><tbody>${M.states.map(s => `<tr><td class="mono">${s.n}</td><td><b>${esc(s.name)}</b>${s.note ? `<div class="small muted">${esc(s.note)}</div>` : ''}</td><td>${esc(s.cap)}</td>${ORGS.map(([k]) => `<td class="mono small">${esc(orgDisp(s, k))}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="small muted">${esc(M.uwaga)} Stan na XI 2026. Warstwa „Układ Warszawski”: członkami były państwa – ZSRR zaliczono Rosji jako kontynuatorce, republiki radzieckie mają „nie” z notą; „Niepodległość”: państwa powstałe z rozpadu ZSRR, Jugosławii i Czechosłowacji oraz zjednoczone Niemcy.</p></div>
  <h2>Siedziby instytucji</h2><div class="card tw"><table><thead><tr><th>Instytucja</th><th>Miasto</th><th>Nr</th></tr></thead><tbody>${M.seats.map(s => `<tr><td>${esc(s.org)}</td><td>${esc(s.city)}</td><td class="mono">${s.n}</td></tr>`).join('')}</tbody></table></div>`;
}
async function mapBrowse() {
  const side = $('#mside');
  side.innerHTML = `<h3>Warstwy</h3><div class="seg" id="mlay"><button data-k="" class="on">bez warstwy</button>${ORGS.map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('')}</div><p class="small muted" id="mleg">Kliknij państwo, żeby zobaczyć szczegóły.</p><div id="minfo"></div>`;
  const show = n => { const s = stN(n); if (!s) return; m.mark(n, 'sel');
    $('#minfo').innerHTML = `<div class="minfo"><div class="row between"><b style="font-size:20px">${s.n} · ${esc(s.name)}</b></div><div>stolica: <b>${esc(s.cap)}</b></div><table class="mt"><tbody>${ORGS.map(([k, nm]) => `<tr><td>${nm}</td><td><b class="mono">${esc(orgDisp(s, k))}</b>${s.org[k].note ? `<div class="small muted">${esc(s.org[k].note)}</div>` : ''}</td></tr>`).join('')}</tbody></table>${s.note ? `<p class="small">${esc(s.note)}</p>` : ''}${seatsOf(n).length ? `<p class="small"><b>Siedziby:</b> ${seatsOf(n).map(esc).join('; ')}</p>` : ''}</div>`; };
  const m = await mountMap($('#mapw'), { onPick: show }); if (!m) return;
  $$('#mlay button').forEach(b => b.onclick = () => { $$('#mlay button').forEach(x => x.classList.toggle('on', x === b)); m.layer(b.dataset.k); const k = b.dataset.k; $('#mleg').innerHTML = k ? `<span class="lgd in"></span> członkowie (${D.mapa.states.filter(s => s.org[k].a[0] !== 'nie').length} z ${D.mapa.states.length} państw na mapie)${k === 'ue' ? ' · <span class="lgd cand"></span> kandydaci' : ''} · stan na XI 2026` : 'Kliknij państwo, żeby zobaczyć szczegóły.'; });
  $('#mlab').onchange = e => m.labels(e.target.checked); $('#mct').onchange = e => m.cities(e.target.checked);
}
const MFIELDS = [['nr', 'Numer'], ['name', 'Państwo'], ['cap', 'Stolica'], ...ORGS];
function mapCheck(s, f, u) {
  const key = `map:${s.n}:${f}`; const v = (u || '').trim();
  if (!v) return { ok: false, exp: mapExp(s, f) };
  if (S.acc[key] && S.acc[key].includes(nrm(v))) return { ok: true, acc: 1, exp: mapExp(s, f) };
  if (f === 'nr') return { ok: parseInt(v, 10) === s.n, exp: String(s.n) };
  if (f === 'name' || f === 'cap') { const L = (f === 'name' ? s.names : s.caps).map(nrm), x = nrm(v); if (L.includes(x)) return { ok: true, exp: mapExp(s, f) }; const d = Math.min(...L.map(y => lev(x, y))); return { ok: false, near: d <= 2 && x.length > 3, exp: mapExp(s, f) }; }
  const acc = s.org[f].a; const x = nrm(v); const yrs = v.match(/\b(1[89]\d\d|20\d\d)\b/g);
  let tok = yrs ? yrs[0] : /kandyd/.test(x) ? 'kandydat' : /^(nie|n|brak|x|0|nie nalezy|nie jest|nie nalezy do)/.test(x) || /^[-–—]+$/.test(v) ? 'nie' : x;
  return { ok: acc.includes(tok), exp: mapExp(s, f) };
}
function mapExp(s, f) { if (f === 'nr') return String(s.n); if (f === 'name') return s.name; if (f === 'cap') return s.cap; return orgDisp(s, f) + (s.org[f].note ? ' – ' + s.org[f].note : ''); }
async function mapTrain() {
  const side = $('#mside');
  const cfg = S.settings.mtr || (S.settings.mtr = { mode: 'num', fields: ['cap', 'nato', 'uw'] });
  const MS = S.mapst || (S.mapst = {});
  let cur = null, clicked = null, done = false;
  const m = await mountMap($('#mapw'), { onPick: n => { if (cfg.mode !== 'click' || done) return; clicked = n; m.mark(n, 'sel'); const el = $('#mclk'); if (el) el.innerHTML = `zaznaczono: nr ${n}`; } });
  if (!m) return;
  const nextState = () => { const L = D.mapa.states; const w = L.map(s => { const r = MS[s.n]; return r ? Math.max(.25, 1 + 2 * (r.bad || 0) - (r.ok || 0) + (now() - (r.t || 0) > DAY ? .5 : 0)) : 3; }); let x = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < L.length; i++) { x -= w[i]; if (x <= 0) return L[i]; } return L[L.length - 1]; };
  const fieldsFor = () => [...(cfg.mode === 'num' ? ['name'] : cfg.mode === 'name' ? ['nr'] : []), ...cfg.fields];
  const mastered = () => D.mapa.states.filter(s => MS[s.n] && MS[s.n].last === 1).length;
  function render() {
    done = false; clicked = null; m.mark(null, 'sel'); m.mark(null, 'q'); m.mark(null, 'okm'); m.mark(null, 'badm');
    cur = nextState(); if (cfg.mode === 'num') { m.mark(cur.n, 'q'); }
    const small = m.svg.getBoundingClientRect().width < 620; m.setView(small && cfg.mode === 'num' ? viewOf(cur.n) : 'all');
    const prompt = cfg.mode === 'num' ? `Państwo nr <b>${cur.n}</b> <span class="small muted">(podświetlone na mapie)</span>` : cfg.mode === 'name' ? `<b>${esc(cur.name)}</b> <span class="small muted">– znajdź na mapie i podaj numer</span>` : `Wskaż na mapie: <b>${esc(cur.name)}</b> <span id="mclk" class="small muted">– kliknij państwo</span>`;
    side.innerHTML = `<div class="row between"><div class="seg" id="mmode">${[['num', 'numer → dane'], ['name', 'nazwa → numer'], ['click', 'wskaż na mapie']].map(([k, n]) => `<button data-m="${k}" class="${cfg.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="small muted" style="margin-bottom:4px">Co wpisujesz:</div><div class="seg" id="mfl">${[['cap', 'Stolica'], ...ORGS].map(([k, n]) => `<button data-f="${k}" class="${cfg.fields.includes(k) ? 'on' : ''}">${n}</button>`).join('')}</div>
    <p class="mq">${prompt}</p><form id="mform" autocomplete="off">${fieldsFor().map(f => `<label class="mf"><span>${(MFIELDS.find(x => x[0] === f) || [f, f])[1]}</span><input data-f="${f}" type="text" inputmode="${f === 'name' || f === 'cap' ? 'text' : 'text'}" placeholder="${f === 'nr' ? 'nr na mapie' : f === 'name' || f === 'cap' ? '' : 'rok albo „nie”'}"><em id="r-${f}"></em></label>`).join('')}</form>
    <div class="row" style="margin-top:10px"><button class="btn pri" id="mchk">Sprawdź</button><button class="btn" id="mnext">Pomiń</button></div><div id="mafter"></div>
    <p class="small muted" id="mstat">Opanowane (ostatnio bez błędu): ${mastered()} z ${D.mapa.states.length} · Enter – przejście do kolejnego pola / sprawdzenie. Po sprawdzeniu państwo zostaje na ekranie, dopóki nie klikniesz „Następne państwo”. Lata: wpisz rok przystąpienia albo „nie”; przy UE dla kandydatów zaliczam też „kandydat”.</p>`;
    $$('#mmode button').forEach(b => b.onclick = () => { cfg.mode = b.dataset.m; persist(); render(); });
    $$('#mfl button').forEach(b => b.onclick = () => { const f = b.dataset.f; cfg.fields = cfg.fields.includes(f) ? cfg.fields.filter(x => x !== f) : [...cfg.fields, f]; if (!cfg.fields.length && cfg.mode === 'click') cfg.fields = ['cap']; persist(); render(); });
    $('#mchk').onclick = check; $('#mnext').onclick = render;
    $('#mform').onsubmit = e => { e.preventDefault(); check(); };
    $$('#mform input').forEach((i, k, all) => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const nx = all.slice(k + 1).find(x => !x.readOnly); if (nx) nx.focus(); else check(); } });
    const first = $('#mform input'); if (first && matchMedia('(min-width:700px)').matches) first.focus();
  }
  function check() {
    if (done) { recheck(); return; }
    done = true; let all = true; const rs = {};
    if (cfg.mode === 'click') { const ok = clicked === cur.n; all = ok; m.mark(null, 'sel'); if (clicked && !ok) m.mark(clicked, 'badm'); m.mark(cur.n, ok ? 'okm' : 'q'); $('#mclk').innerHTML = ok ? '<span class="verdict ok">✓ dobrze</span>' : `<span class="verdict bad">✗</span> to nr ${cur.n}${clicked ? ` (wskazano nr ${clicked} – ${esc(stN(clicked).name)})` : ''}`; }
    else m.mark(cur.n, 'q');
    for (const i of $$('#mform input')) { const f = i.dataset.f; const r = mapCheck(cur, f, i.value); rs[f] = r; if (!r.ok) all = false; showField(f, r, i.value); i.readOnly = r.ok; }
    const rec = MS[cur.n] || (MS[cur.n] = { ok: 0, bad: 0 }); if (all) rec.ok++; else rec.bad++; rec.last = all ? 1 : 0; rec.t = now(); persist(); touch('meta');
    $('#mnext').hidden = true; $('#mchk').textContent = 'Sprawdź poprawione'; $('#mchk').classList.remove('pri'); $('#mchk').hidden = all;
    after(all);
    $('#mstat').innerHTML = `${all ? '<b class="verdict ok">Komplet!</b>' : '<b class="verdict bad">Są błędy</b> – możesz uznać swoją odpowiedź przyciskiem „uznaję”.'} · Opanowane: ${mastered()} z ${D.mapa.states.length}`;
  }
  function after(all) {
    const s = cur; const box = $('#mafter'); if (!box) return;
    box.innerHTML = `<div class="minfo mcardinfo"><div class="small muted">${all ? 'Wszystko dobrze. Opracuj państwo i przejdź dalej, kiedy chcesz.' : 'Popraw błędne pola (możesz je wpisać jeszcze raz) albo uznaj swoją odpowiedź. Państwo zostaje na ekranie.'}</div><div style="margin-top:8px"><b style="font-size:18px">${s.n} · ${esc(s.name)}</b> – stolica: <b>${esc(s.cap)}</b></div><table class="mt"><tbody>${ORGS.map(([k, nm]) => `<tr><td>${nm}</td><td><b class="mono">${esc(orgDisp(s, k))}</b>${s.org[k].note ? `<div class="small muted">${esc(s.org[k].note)}</div>` : ''}</td></tr>`).join('')}</tbody></table>${s.note ? `<p class="small">${esc(s.note)}</p>` : ''}${seatsOf(s.n).length ? `<p class="small"><b>Siedziby:</b> ${seatsOf(s.n).map(esc).join('; ')}</p>` : ''}</div>
    <div class="row" style="margin-top:12px"><button class="btn pri" id="mgo" disabled>Następne państwo →</button></div>`;
    const go = $('#mgo'); setTimeout(() => { go.disabled = false; }, 700); go.onclick = render;
  }
  function recheck() {
    let all = true;
    for (const i of $$('#mform input')) { const f = i.dataset.f; const r = mapCheck(cur, f, i.value); if (!r.ok) all = false; showField(f, r, i.value); i.readOnly = r.ok; }
    if (cfg.mode === 'click' && clicked !== cur.n) all = false;
    if (all) { $('#mchk').hidden = true; toast('Teraz wszystko dobrze'); }
    const nx = $$('#mform input').find(x => !x.readOnly); if (nx) nx.focus();
  }
  function showField(f, r, v) {
    const el = $('#r-' + f); if (!el) return;
    el.className = r.ok ? 'ok' : r.near ? 'mid' : 'bad';
    el.innerHTML = r.ok ? `✓${r.acc ? ' (uznana wcześniej)' : ''}${f !== 'nr' && f !== 'name' && f !== 'cap' ? ` <span class="muted">${esc(r.exp)}</span>` : ''}` : `${r.near ? 'literówka?' : '✗'} poprawnie: <b>${esc(r.exp)}</b>${v.trim() ? ` <button type="button" class="btn sm" data-acc="${f}">uznaję</button>` : ''}`;
    const b = $('[data-acc]', el); if (b) b.onclick = () => { const key = `map:${cur.n}:${f}`; (S.acc[key] = S.acc[key] || []).push(nrm(v)); persist(); touch('meta'); showField(f, { ok: true, acc: 1, exp: r.exp }, v); const inp = $(`#mform input[data-f="${f}"]`); if (inp) inp.readOnly = true; const left = $$('#mform em.bad, #mform em.mid').length; if (!left && (cfg.mode !== 'click' || clicked === cur.n)) $('#mchk').hidden = true; const rec = MS[cur.n]; if (!left && rec && (cfg.mode !== 'click' || clicked === cur.n)) { rec.bad = Math.max(0, rec.bad - 1); rec.ok++; rec.last = 1; persist(); touch('meta'); } toast('Uznano – ta odpowiedź będzie odtąd zaliczana'); };
  }
  render();
}


/* ---------- SZUKAJ, WIĘCEJ, USTAWIENIA ---------- */
let IDX = null;
function vSzukaj(app) {
  app.innerHTML = `<div class="eyebrow">Wszystkie materiały</div><h1>Szukaj</h1><input type="search" id="q" placeholder="np. Huntington, weto, RPO, ordynacja, 1997, Jugosławia" autofocus><div id="sr" style="margin-top:14px"></div>`;
  if (!IDX) IDX = CARDS.map(c => [fold([c.q, c.a, (c.o || []).join(' '), c.e, c.u, c.src].join(' ')), c]);
  const run = () => {
    const q = fold($('#q').value.trim()); if (q.length < 2) { $('#sr').innerHTML = ''; return; }
    const ws = q.split(/\s+/);
    const les = D.lessons.filter(l => ws.every(w => fold(l.title + ' ' + l.h).includes(w))).slice(0, 8);
    const hits = IDX.filter(([t]) => ws.every(w => t.includes(w))).slice(0, 80).map(x => x[1]);
    $('#sr').innerHTML = (les.length ? `<h3>Lekcje</h3><div class="lst">${les.map(l => `<a href="#lekcja-${l.id}"><b>${esc(l.title)}</b></a>`).join('')}</div>` : '') + `<h3>Fiszki (${hits.length}${hits.length === 80 ? '+' : ''})</h3>` + hits.map(c => `<details class="card"><summary>${(c.k === 'qz' || c.k === 'bc' ? esc(c.q) : c.q).replace(/<img[^>]*>/g, '[obraz]').replace(/<br>/g, ' ')}</summary><div style="margin-top:8px">${c.img ? `<div class="qimg">${c.img}</div>` : ''}${c.k === 'mc' ? c.o.map((o, i) => `<div class="${c.ans.includes(LET[i]) ? 'chip ok' : 'chip'}" style="white-space:normal">${LET[i]}) ${o}</div>`).join('') : `<div class="ans">${keyHTML(c)}</div>`}${c.e ? `<div class="ex">${c.k === 'mc' ? c.e : esc(c.e)}</div>` : ''}${c.u ? `<div class="note">${c.k === 'mc' ? c.u : esc(c.u)}</div>` : ''}<div class="src">${esc(c.src || POOLS[c.pool].n)}</div></div></details>`).join('');
  };
  let tt; $('#q').oninput = () => { clearTimeout(tt); tt = setTimeout(run, 200); };
}
function vWiecej(app) {
  app.innerHTML = `<h1>Więcej</h1><div class="grid g2">${[['analiza', 'Analiza etapów', 'co i jakie zadania są na szkolnym, okręgowym i centralnym'], ['arkusze', 'Arkusze archiwalne', 'oryginalne strony arkuszy i kluczy'], ['program', 'Program tematyczny', 'wszystkie punkty i terminy z podziałem na stopnie'], ['quiz', 'Quiz finałowy', '10 pytań, 15 sekund na każde'], ['mapa', 'Mapa Europy', 'NATO, Układ Warszawski, UE, rozpad federacji, separatyzmy'], ['osoby', 'Osoby – kto jest kim', 'urzędy w Polsce, rząd, sądy, świat, autorzy pojęć; możesz dodać własne zdjęcia'], ['loga', 'Loga i symbole', 'godło, organy państwa, partie, organizacje międzynarodowe'], ['szukaj', 'Szukaj', 'we wszystkich fiszkach i lekcjach'], ['ustawienia', 'Ustawienia', 'limit nowych kart, kopia postępu']].map(([h, n, d]) => `<a class="tile" href="#${h}"><b>${n}</b><span>${d}</span></a>`).join('')}</div>`;
}
function vUstawienia(app) {
  app.innerHTML = `<h1>Ustawienia</h1><div class="card"><h3>Jak często wracają karty</h3>${srsModeHTML()}</div><div class="card"><label><span class="small muted">Nowe karty dziennie</span><input type="number" id="npd" min="5" max="300" value="${S.settings.newPerDay}"></label>${(() => { const ph = phase(), tg = examDates()[ph], lv = ph === 'szk' ? 0 : ph === 'okr' ? 1 : 2; const s = stats(c => lvlRank[c.lvl] <= lv); const left = s.total - s.seen, d = Math.max(1, daysTo(tg) - 3); return `<p class="small muted">Do najbliższego etapu zostało ${Math.max(0, daysTo(tg))} dni. W jego zakresie masz jeszcze ${left} nowych kart – to ok. ${Math.ceil(left / d)} dziennie, żeby skończyć 3 dni przed etapem.</p>`; })()}<button class="btn pri" id="sv">Zapisz</button></div>
  <div class="card"><h3>Kopia postępu</h3><p class="small">Postęp ${SY.db ? 'synchronizuje się z Twoim kontem Claude' : 'jest zapisany tylko w tej przeglądarce'}. Możesz zapisać go do pliku i wczytać na innym urządzeniu.</p><div class="row"><button class="btn" id="ex">Pobierz kopię</button><label class="btn">Wczytaj kopię<input type="file" id="im" accept=".json" hidden></label><button class="btn red" id="rs">Wyczyść postęp</button></div></div>`;
  srsModeBind();
  $('#sv').onclick = () => { S.settings.newPerDay = Math.max(5, Math.min(300, +$('#npd').value || 40)); save(); toast('Zapisano'); };
  $('#ex').onclick = async () => { const blob = new Blob([JSON.stringify(S)], { type: 'application/json' }); const name = `ow3rp-postep-${new Date().toISOString().slice(0, 10)}.json`; try { const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; if (dl) { await dl.save({ filename: name, data: blob }); return; } } catch (e) {} const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); };
  $('#im').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const s = JSON.parse(await f.text()); if (!s.cards) throw 0; S = Object.assign(blank(), s); persist(); for (let i = 0; i < NSH; i++) touch('c' + i); touch('meta'); toast('Wczytano kopię'); } catch (err) { toast('To nie jest plik kopii kursu'); } };
  $('#rs').onclick = () => ask('Na pewno usunąć cały postęp (fiszki, testy, lekcje)?', 'Usuń postęp', () => { S = blank(); persist(); for (let i = 0; i < NSH; i++) touch('c' + i); touch('meta'); toast('Wyczyszczono'); });
}

/* ---------- motyw, start ---------- */
function themeBtn() {
  const R = document.documentElement, B = $('#thm'); const mq = matchMedia('(prefers-color-scheme: dark)');
  const eff = () => (R.getAttribute('data-theme') === 'dark' || R.getAttribute('data-theme') === 'light' ? R.getAttribute('data-theme') : mq.matches ? 'dark' : 'light');
  const lab = () => { const d = eff() === 'dark'; B.innerHTML = svg(d ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>' : '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'); B.setAttribute('aria-label', d ? 'Jasny motyw' : 'Ciemny motyw'); };
  B.onclick = () => { const n = eff() === 'dark' ? 'light' : 'dark'; R.setAttribute('data-theme', n); try { localStorage.setItem('ow3rp-theme', n); } catch (e) {} lab(); };
  lab(); try { mq.addEventListener('change', lab); } catch (e) {}
}
async function boot() {
  themeBtn(); 
  try { D = window.__CONTENT || await (await fetch('content.json?v=20261210g')).json(); } catch (e) { $('#app').innerHTML = '<div class="empty">Nie udało się wczytać materiałów. Odśwież stronę.</div>'; return; }
  for (const t of D.topics) TOP[t.c] = t;
  if (!D.lc) D.lc = [];
  buildCards();
  rescoreTests(true);
  // filtr sesji „z arkusza”
  window.addEventListener('hashchange', route);
  const _vS = vSesja; vSesja = function (app, a, b) { if (a === 's' && b && !SESS) { const sid = b.replace(/-/g, '_'); const list = CARDS.filter(c => c.sid === sid); SESS = { q: list.slice(), i: 0, done: 0, ok: 0, back: false, sel: new Set(), typed: '', again: [], isNew: new Set(list.filter(c => !S.cards[c.id]).map(c => c.id)) }; } return _vS(app, a, b); };
  route(); syncInit();
}
boot();
