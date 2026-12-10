/* Czytnik lekcji – wspólny moduł dla kursów olimpijskich.
   Zamienia długą lekcję (HTML w jednym kontenerze) na części z postępem,
   osie czasu, karty pojęć, krótsze akapity i tryb „Sprawdzam się”.
   Użycie: Czytnik.enhance(element, { ns: 'kurs', id: 'L01', quiz: tytul => [{q, a}] })
   Niczego nie usuwa z treści; przy błędzie zostawia lekcję w pierwotnej postaci. */
(function () {
  'use strict';
  const CSS = `
.cz{--cz-fg:currentColor;--cz-a:var(--cz-fg);--cz-bg:Canvas;--cz-top:0px;--cz-line:color-mix(in srgb,var(--cz-fg) 15%,transparent);--cz-soft:color-mix(in srgb,var(--cz-fg) 4.5%,transparent);--cz-tint:color-mix(in srgb,var(--cz-a) 10%,transparent)}
.cz-bar{position:sticky;top:calc(var(--cz-top) + 6px);z-index:6;display:flex;flex-direction:column;gap:8px;padding:9px 12px 10px;margin:4px 0 20px;border:1px solid var(--cz-line);border-radius:14px;background:color-mix(in srgb,var(--cz-bg) 90%,transparent);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 6px 18px -14px color-mix(in srgb,var(--cz-fg) 60%,transparent);font-size:14px;line-height:1.3}
.cz-bar-r{display:flex;align-items:center;gap:8px;min-width:0}
.cz-where{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cz-where b{font-variant-numeric:tabular-nums;color:var(--cz-a);margin-right:6px}
.cz-btn{font:inherit;font-size:13px;font-weight:600;line-height:1.2;padding:6px 12px;margin:0;border-radius:99px;border:1px solid var(--cz-line);background:transparent;color:inherit;cursor:pointer;white-space:nowrap;flex:none}
.cz-btn:hover{border-color:var(--cz-a)}
.cz-btn[aria-pressed="true"],.cz-btn.cz-pri{background:var(--cz-a);color:var(--cz-bg);border-color:var(--cz-a)}
.cz :is(.cz-btn,.cz-seg,.cz-fold,.cz-ans):focus-visible{outline:2px solid var(--cz-a);outline-offset:2px}
.cz-segs{display:flex;gap:4px}
.cz-seg{flex:1;min-width:4px;height:7px;padding:0;margin:0;border:0;border-radius:99px;background:var(--cz-line);cursor:pointer;position:relative;transition:background .2s}
.cz-seg::before{content:"";position:absolute;inset:-9px 0}
.cz-seg.done{background:var(--cz-a)}
.cz-seg.cur{box-shadow:0 0 0 2px var(--cz-bg),0 0 0 4px var(--cz-a)}
.cz-hint{font-size:12.5px;opacity:.8}
.cz-hint[hidden]{display:none}
.cz-sec{border-top:1px solid var(--cz-line);scroll-margin-top:calc(var(--cz-top) + 92px)}
.cz-sec:last-of-type{border-bottom:1px solid var(--cz-line)}
.cz-sh{display:flex;align-items:center;gap:12px;padding:14px 0;cursor:pointer}
.cz-sh>:is(h1,h2,h3,h4){margin:0!important;padding:0!important;border:0!important;flex:1;min-width:0;text-wrap:balance}
.cz-sh>:is(h1,h2,h3,h4)::before,.cz-sh>:is(h1,h2,h3,h4)::after{display:none!important}
.cz-num{flex:none;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:14px;font-weight:700;line-height:1;background:var(--cz-tint);color:var(--cz-a);font-variant-numeric:tabular-nums}
.cz-sec.done .cz-num{background:var(--cz-a);color:var(--cz-bg)}
.cz-fold{flex:none;width:30px;height:30px;padding:0;margin:0;border:0;border-radius:50%;background:transparent;color:inherit;cursor:pointer;display:grid;place-items:center;opacity:.65}
.cz-fold svg{width:16px;height:16px;transition:transform .18s}
.cz-sec.shut .cz-fold svg{transform:rotate(-90deg)}
.cz-sec.shut .cz-sb{display:none}
.cz-sec.shut .cz-sh{padding:10px 0}
.cz-sec.shut .cz-sh>:is(h1,h2,h3,h4){font-size:1em!important;font-weight:600;opacity:.72}
.cz-sb{padding:0 0 6px}
.cz-sb>:first-child{margin-top:0}
.cz-sf{display:flex;justify-content:flex-end;align-items:center;gap:12px;margin:20px 0 16px}
.cz-sf .cz-btn{font-size:14px;padding:9px 16px}
.cz-end{margin:18px 0 6px;padding:14px 16px;border-radius:14px;background:var(--cz-tint);font-weight:600}
.cz-end[hidden]{display:none}
.cz-cap{font-size:11.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;opacity:.6;margin:16px 0 8px}
.cz-tl{list-style:none!important;margin:8px 0 20px!important;padding:0!important}
.cz-ti{display:grid;grid-template-columns:var(--cz-w,7.4em) minmax(0,1fr);margin:0!important;padding:0!important}
.cz-ti::before,.cz-ti::marker{content:none!important;display:none!important}
.cz-when{font-weight:700;font-variant-numeric:tabular-nums;color:var(--cz-a);text-align:right;padding:0 16px 14px 0;line-height:1.35}
.cz-what{position:relative;border-left:2px solid var(--cz-line);padding:0 0 16px 18px;min-width:0}
.cz-ti:last-child .cz-what{padding-bottom:2px}
.cz-what::before{content:"";position:absolute;left:-7px;top:5px;width:8px;height:8px;border-radius:50%;background:var(--cz-a);border:2px solid var(--cz-bg)}
.cz-ev{font-weight:600;line-height:1.4}
.cz-note{font-size:.94em;line-height:1.5;margin-top:4px;opacity:.88}
.cz-mem{position:relative;padding-left:12px}
.cz-mem::before{content:"";position:absolute;left:0;top:.3em;bottom:.3em;width:3px;border-radius:2px;background:var(--cz-a);opacity:.55}
.cz-nl{display:inline-block;font-size:.74em;font-weight:700;letter-spacing:.06em;text-transform:uppercase;opacity:.65;margin-right:7px}
.cz-defs{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:10px;margin:8px 0 20px}
.cz-defs.one{grid-template-columns:minmax(0,1fr)}
.cz-def{border:1px solid var(--cz-line);border-radius:12px;padding:11px 14px 12px;background:var(--cz-soft);min-width:0}
.cz-term{font-weight:700;line-height:1.35;margin-bottom:5px;color:var(--cz-a);text-align:left}
.cz-term>div{font-size:.86em;font-weight:500;opacity:.75;color:var(--cz-fg)}
.cz-desc{font-size:.96em;line-height:1.5}
.cz-desc+.cz-desc{margin-top:7px}
.cz-defs.one .cz-def{display:grid;grid-template-columns:minmax(0,15em) minmax(0,1fr);gap:4px 18px}
.cz-defs.one .cz-term{margin:0}
.cz-defs.one .cz-def>:not(.cz-term){grid-column:2}
.cz-scroll{overflow-x:auto;margin:8px 0 20px}
.cz-scroll>table{margin:0}
.cz-fact{margin:14px 0!important;padding:10px 14px 11px 16px;border-left:3px solid var(--cz-a);border-radius:0 12px 12px 0;background:var(--cz-tint)}
.cz-fact>p{margin:0!important}
.cz-lab{display:block;font-size:.8em;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--cz-a);margin-bottom:4px;line-height:1.35}
.cz-lab.cz-plain{text-transform:none;letter-spacing:0;font-size:.95em}
.cz-lab small{font-size:1em;font-weight:500;text-transform:none;letter-spacing:0;opacity:.8;color:inherit}
.cz-fact ul{margin:2px 0 0!important;padding-left:1.15em!important}
.cz-fact li{margin:3px 0!important}
:where(.cz) blockquote{margin:14px 0;padding:10px 14px;border-left:3px solid var(--cz-a);background:var(--cz-tint);border-radius:0 12px 12px 0}
:where(.cz) blockquote>:first-child{margin-top:0}
:where(.cz) blockquote>:last-child{margin-bottom:0}
.cz-chunks{margin:0 0 1.15em}
.cz-chunks>p{margin:0 0 .6em!important}
.cz-chunks>p:last-child{margin-bottom:0!important}
.cz-fact .cz-chunks{margin:0}
.cz li.cz-t>strong:first-child{color:var(--cz-a)!important}
.cz-quiz{margin:18px 0 4px;padding:12px 14px 6px;border:1px dashed var(--cz-line);border-radius:14px}
.cz-qh{font-size:11.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;opacity:.65;margin-bottom:6px}
.cz-q{border-top:1px solid var(--cz-line);padding:9px 0}
.cz-q:first-of-type{border-top:0}
.cz-q>summary{cursor:pointer;font-weight:600;line-height:1.4}
.cz-q>div{margin:6px 0 2px 1.1em;line-height:1.5}
.cz-recall .cz-ans:not(.cz-shown){color:transparent!important;background:repeating-linear-gradient(-45deg,var(--cz-soft) 0 6px,var(--cz-line) 6px 7px);border-radius:7px;cursor:pointer;-webkit-user-select:none;user-select:none;opacity:1}
.cz-recall .cz-ans:not(.cz-shown) *{color:transparent!important;pointer-events:none;border-color:transparent!important;background:none!important}
.cz-recall .cz-ans:not(.cz-shown) :is(img,svg,.cz-nl){visibility:hidden}
.cz-recall .cz-ans:not(.cz-shown)::before{display:none}
.cz-recall :is(.cz-ev,.cz-note,.cz-desc).cz-ans:not(.cz-shown){min-height:1.5em;margin-top:5px}
.cz-recall :is(strong,b).cz-ans:not(.cz-shown){background:var(--cz-line);border-radius:4px}
.cz-recall td.cz-ans:not(.cz-shown){border-radius:0}
.cz-recall .cz-ans.cz-shown{background:var(--cz-tint);border-radius:5px;cursor:default}
@media (max-width:560px){
 .cz-ti{display:block;position:relative;border-left:2px solid var(--cz-line);margin-left:5px!important;padding:0 0 14px 16px!important}
 .cz-ti:last-child{padding-bottom:2px!important}
 .cz-when{position:relative;text-align:left;padding:0 0 2px}
 .cz-when::before{content:"";position:absolute;left:-23px;top:.32em;width:8px;height:8px;border-radius:50%;background:var(--cz-a);border:2px solid var(--cz-bg)}
 .cz-what{border:0;padding:0}
 .cz-what::before{display:none}
 .cz-defs.one .cz-def{grid-template-columns:minmax(0,1fr)}
 .cz-defs.one .cz-def>:not(.cz-term){grid-column:1}
 .cz-bar{padding:8px 10px 9px;border-radius:12px}
 .cz-bar-r{flex-wrap:wrap;gap:6px 8px}
 .cz-where{flex:1 1 52%}
 .cz-btn{padding:6px 10px}
 .cz-sh{gap:10px}
}
@media (prefers-reduced-motion:reduce){.cz-seg,.cz-fold svg{transition:none}}
@media print{.cz-bar,.cz-sf,.cz-fold,.cz-quiz,.cz-end{display:none!important}.cz-sec.shut .cz-sb{display:block}}
`;
  const ABBR = new Set('np m in tzw tzn tj ok r w ww wg św prof dr mgr inż gen płk ppłk mjr kpt por ks bp abp kard art ust pkt lit poz nr s t vol ur zm zob red wyd im al ul pl godz min sek tys mln mld zł gr ang łac niem fr ros gr wł hiszp właśc tzw ds jw br ub cyt por ww pt n e p tzn m.in itd itp'.split(' '));
  const CONJ = /^(że|który|która|które|którzy|których|której|gdy|jeśli|jeżeli|aby|żeby|by|ponieważ|bo|ale|lecz|a|i|oraz|czyli|więc|co|kiedy|gdzie|jak|choć|chociaż|przy czym|zaś|natomiast|to|ten|ta|te|w tym|także|również|zwłaszcza|głównie|szczególnie|a także|np\.|tj\.|tzn\.|m\.in\.)\s/i;
  const DATE_H = /^(data|daty|rok|lata|kiedy|okres|czas|termin|wiek|dzień)\b/i;
  const DATE_P = /^\(?\s*(?:ok\.|od|do|po|przed|koniec|początek|połowa|wiosna|lato|jesień|zima|w)?\s*/i;
  const DATE_A = [/^\d{1,2}(\s*[–\-]\s*\d{1,2})?\s+[IVX]{1,4}(\s+\d{3,4})?(?![\p{L}\d])/u, /^[IVX]{1,4}\s+\d{3,4}(?![\p{L}\d])/u, /^(1\d{3}|20\d{2})(?!\d)(?!\s*(osób|os\.|posłów|senatorów|członków|sędziów|gmin|zł|tys|mln|mld|pkt|podpisów|głosów|dni|lat\b|km|kg|m\b|ha|%|[.,]\d))/, /^[IVX]{1,5}(\s*[–\-\/]\s*[IVX]{1,5})?\s*(w\.|wiek|tys\.)/, /^\d{1,2}\s+(stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia)/i];
  const DATE_B = /^\d{3}\s*(r\.|p\.\s?n\.\s?e|n\.\s?e|[–\-]\s*\d{3,4}|$)/;
  const isDate = (s, strict) => { const t = s.replace(DATE_P, ''); return DATE_A.some(r => r.test(t)) || (!strict && DATE_B.test(t)); };
  const CHEV = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6"/></svg>';

  const T = el => (el.textContent || '').replace(/\s+/g, ' ').trim();
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const safe = (fn, ...a) => { try { return fn(...a); } catch (e) { if (window.console) console.warn('[czytnik]', e); } };

  function store(ns) {
    const key = 'cz:' + ns;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { all = {}; }
    return { get: id => all[id] || {}, set(id, v) { all[id] = v; try { localStorage.setItem(key, JSON.stringify(all)); } catch (e) { } } };
  }

  /* --- kolory gospodarza: akcent z linku albo zmiennych, tło z najbliższego nieprzezroczystego przodka --- */
  function parseRgb(c) { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function tokens(root, opts) {
    const cs = getComputedStyle(root);
    let acc = opts.accent || '';
    if (!acc) {
      for (const v of ['--accent', '--acc', '--pri', '--primary', '--brand', '--a', '--c-accent', '--link', '--ink-accent']) { const x = cs.getPropertyValue(v).trim(); if (x && !/^var\(/.test(x)) { acc = x; break; } }
    }
    if (!acc) {
      const a = document.createElement('a'); a.href = '#'; a.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'; root.appendChild(a);
      const c = getComputedStyle(a).color; a.remove();
      if (c && c !== cs.color) acc = c;
    }
    let bg = '';
    for (let e = root; e; e = e.parentElement) { const b = parseRgb(getComputedStyle(e).backgroundColor); if (b && b.a > .6) { bg = `rgb(${b.r},${b.g},${b.b})`; break; } }
    root.style.removeProperty('--cz-fg'); const fg = getComputedStyle(root).color; if (fg) root.style.setProperty('--cz-fg', fg);
    if (acc) root.style.setProperty('--cz-a', acc); else root.style.removeProperty('--cz-a');
    if (bg) root.style.setProperty('--cz-bg', bg); else root.style.removeProperty('--cz-bg');
  }
  function topOffset(root) {
    let b = 0;
    const pts = [[innerWidth / 2, 4], [40, 4], [innerWidth - 40, 4], [innerWidth / 2, 18], [innerWidth / 2, 36], [60, 30]];
    for (const [x, y] of pts) for (const el of document.elementsFromPoint(x, y)) {
      for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
        if (e.classList && e.classList.contains('cz-bar')) break;
        const p = getComputedStyle(e).position;
        if (p === 'fixed' || p === 'sticky') { const r = e.getBoundingClientRect(); if (r.top <= 24 && r.bottom > 0 && r.height < 180 && r.width > innerWidth * .45 && !root.contains(e)) b = Math.max(b, r.bottom); break; }
      }
    }
    return Math.round(b);
  }

  /* --- dzielenie listy węzłów na części po separatorach leżących poza nawiasami --- */
  function splitNodes(nodes, isSep) {
    const parts = [[]]; let depth = 0;
    nodes.forEach((n, idx) => {
      if (n.nodeType !== 3) { parts[parts.length - 1].push(n); return; }
      const s = n.nodeValue; let start = 0;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === '(' || ch === '[') depth++;
        else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
        else if (depth === 0) {
          const L = isSep(s, i, nodes[idx + 1], nodes[idx - 1]);
          if (L) { const keep = L.keep || 0, len = L.len || L; parts[parts.length - 1].push(document.createTextNode(s.slice(start, i + keep))); parts.push([]); start = i + len; i = start - 1; }
        }
      }
      parts[parts.length - 1].push(document.createTextNode(s.slice(start)));
    });
    return parts.filter(p => p.some(n => (n.textContent || '').trim()));
  }
  const partText = p => p.map(n => n.textContent || '').join('').replace(/\s+/g, ' ').trim();
  function trimPart(p) {
    while (p.length && p[0].nodeType === 3 && !p[0].nodeValue.trim()) p.shift();
    while (p.length && p[p.length - 1].nodeType === 3 && !p[p.length - 1].nodeValue.trim()) p.pop();
    if (p.length && p[0].nodeType === 3) p[0].nodeValue = p[0].nodeValue.replace(/^\s+/, '');
    if (p.length && p[p.length - 1].nodeType === 3) p[p.length - 1].nodeValue = p[p.length - 1].nodeValue.replace(/\s+$/, '');
    return p;
  }
  const upper = ch => !!ch && ch !== ch.toLowerCase();
  function sentSep(s, i, next, prev) {
    const ch = s[i];
    if (ch !== '.' && ch !== '?' && ch !== '!') return 0;
    let j = i + 1; while (j < s.length && /[”"»)]/.test(s[j])) j++;
    const k = j; while (j < s.length && /\s/.test(s[j])) j++;
    if (j === k) return 0;
    if (j < s.length) { if (!(upper(s[j]) || s[j] === '„' || s[j] === '«')) return 0; }
    else { if (!next || next.nodeType !== 1 || !/^(STRONG|B|EM|I)$/.test(next.tagName) || !upper((next.textContent || '').trim()[0])) return 0; }
    if (ch === '.') {
      let w = (/([^\s(„"«\/–-]+)$/.exec(s.slice(0, i)) || [])[1] || '';
      if (!w && i === 0) { if (!prev || prev.nodeType !== 1) return 0; w = (/([^\s(„"«\/–-]+)$/.exec(prev.textContent || '') || [])[1] || ''; if (!w) return 0; }
      const lw = w.toLowerCase().replace(/\.$/, '');
      if (ABBR.has(lw) || ABBR.has(lw.split('.').pop()) || /^\d+$/.test(w) || /^[ivxlcdm]+$/i.test(w) && w === w.toUpperCase() || w.length === 1) return 0;
    }
    return { len: j - i, keep: k - i };
  }

  /* --- akapity --- */
  function labelOf(p) {
    const kids = [...p.childNodes]; let i = 0;
    while (i < kids.length && kids[i].nodeType === 3 && !kids[i].nodeValue.trim()) i++;
    const f = kids[i]; if (!f) return null;
    if (f.nodeType === 1 && /^(STRONG|B)$/.test(f.tagName)) {
      const ft = T(f); if (!ft || ft.length > 90) return null;
      const nx = kids[i + 1];
      if (/[:.]$/.test(ft) && !/\b(np|m\.in|tzw|ok|r|w|art|ust|św)\.$/i.test(ft)) {
        if (!nx || !(nx.textContent || '').trim()) return null;
        return { strong: f, extra: '', rest: kids.slice(i + 1), strip: 0 };
      }
      if (nx && nx.nodeType === 3) {
        const m = /^(\s*\([^()]{1,70}\))?\s*:\s+/.exec(nx.nodeValue);
        if (m) return { strong: f, extra: (m[1] || '').trim(), rest: kids.slice(i + 1), strip: m[0].length };
      }
      return null;
    }
    if (f.nodeType === 3) {
      const m = /^\s*([A-ZĄĆĘŁŃÓŚŹŻ][^:.;!?()]{2,58}):\s+/.exec(f.nodeValue);
      if (m && m[1].trim().split(/\s+/).length <= 7 && !/\d$/.test(m[1])) return { text: m[1].trim(), rest: kids.slice(i), strip: m[0].length, plain: true };
    }
    return null;
  }
  function factify(p) {
    const L = labelOf(p); if (!L) return false;
    const rest = L.rest.slice();
    if (L.strip && rest[0] && rest[0].nodeType === 3) rest[0] = document.createTextNode(rest[0].nodeValue.slice(L.strip));
    const restText = partText(rest);
    if (L.plain && restText.length < 60) return false;
    let parts = splitNodes(rest, (s, i) => s[i] === ';' ? 1 : 0).map(trimPart);
    if (parts.length < 3) {
      const multi = /[.!?]\s+[A-ZĄĆĘŁŃÓŚŹŻ„]/.test(restText.replace(/\b(np|m\.in|tzw|ok|r|w|art|ust|św)\.\s/gi, '$1_ '));
      const byComma = multi ? [] : splitNodes(rest.map(n => n.nodeType === 3 ? document.createTextNode(n.nodeValue) : n), (s, i) => s[i] === ',' && /\s/.test(s[i + 1] || ' ') ? 1 : 0).map(trimPart);
      const texts = byComma.map(partText);
      const allStrong = byComma.length >= 4 && byComma.filter(x => x[0] && x[0].nodeType === 1 && /^(STRONG|B)$/.test(x[0].tagName)).length >= byComma.length - 1;
      const shortList = byComma.length >= 4 && texts.every(t => t.length <= 48 && !CONJ.test(t + ' '));
      parts = (allStrong || shortList) ? byComma : [];
    }
    if (L.plain && L.text.split(/\s+/).length > 5 && parts.length < 3) return false;
    const box = mk('div', 'cz-fact'), lab = mk('span', 'cz-lab' + (L.plain ? ' cz-plain' : ''));
    if (L.strong) { L.strong.classList.add('cz-nomask'); lab.appendChild(L.strong); if (/[:.]$/.test(T(L.strong))) { const last = L.strong.lastChild; if (last && last.nodeType === 3) last.nodeValue = last.nodeValue.replace(/[:.]\s*$/, ''); } }
    else lab.textContent = L.text;
    if (L.extra) { lab.appendChild(document.createTextNode(' ')); const sm = mk('small'); sm.textContent = L.extra; lab.appendChild(sm); }
    box.appendChild(lab);
    if (parts.length >= 3) {
      const ul = mk('ul');
      parts.forEach((pt, k) => { const li = mk('li'); pt.forEach(n => li.appendChild(n)); if (k === parts.length - 1) { const l = li.lastChild; if (l && l.nodeType === 3) l.nodeValue = l.nodeValue.replace(/\.\s*$/, ''); } ul.appendChild(li); });
      box.appendChild(ul);
    } else {
      const np = mk('p'); rest.forEach(n => np.appendChild(n)); box.appendChild(np);
      if (T(np).length > 420) chunkify(np);
    }
    p.replaceWith(box);
    return true;
  }
  function chunkify(p) {
    if (T(p).length <= 400 || p.querySelector('br,img,table,ul,ol')) return false;
    const parts = splitNodes([...p.childNodes], sentSep);
    if (parts.length < 2) return false;
    const groups = []; let cur = [], len = 0;
    for (const pt of parts) { const l = partText(pt).length; if (cur.length && len + l > 300) { groups.push(cur); cur = []; len = 0; } cur.push(pt); len += l; }
    if (cur.length) groups.push(cur);
    if (groups.length < 2) return false;
    const last = groups[groups.length - 1];
    if (groups.length > 2 && last.reduce((a, pt) => a + partText(pt).length, 0) < 90) { groups[groups.length - 2].push(...groups.pop()); }
    const box = mk('div', 'cz-chunks');
    for (const g of groups) { const np = p.cloneNode(false); np.removeAttribute('id'); g.forEach((pt, k) => { if (k) np.appendChild(document.createTextNode(' ')); trimPart(pt).forEach(n => np.appendChild(n)); }); box.appendChild(np); }
    if (p.id) box.id = p.id;
    p.replaceWith(box);
    return true;
  }
  function splitLi(li) {
    if (li.querySelector('ul,ol,p,table')) return;
    const kids = [...li.childNodes].filter(n => !(n.nodeType === 3 && !n.nodeValue.trim()));
    const first = kids[0];
    if (!first || first.nodeType !== 1 || !/^(STRONG|B)$/.test(first.tagName)) return;
    li.classList.add('cz-t');
    const parts = splitNodes([...li.childNodes], (s, i, next) => (s[i] === '.' && !s.slice(i + 1).trim() && next && next.nodeType === 1 && /^(STRONG|B)$/.test(next.tagName) && upper(T(next)[0])) ? { len: s.length - i, keep: 1 } : 0);
    if (parts.length < 3) return;
    const frag = document.createDocumentFragment();
    for (const pt of parts) { const n = li.cloneNode(false); trimPart(pt).forEach(x => n.appendChild(x)); frag.appendChild(n); }
    li.replaceWith(frag);
  }

  /* --- tabele --- */
  function tableData(t) {
    if (t.querySelector('table,[colspan]:not([colspan="1"]),[rowspan]:not([rowspan="1"])')) return null;
    let head = [...t.querySelectorAll(':scope > thead > tr > th, :scope > thead > tr > td')];
    let rows = [...t.querySelectorAll(':scope > tbody > tr, :scope > tr')];
    if (!head.length && rows.length && [...rows[0].children].every(c => c.tagName === 'TH')) { head = [...rows[0].children]; rows = rows.slice(1); }
    rows = rows.map(r => [...r.children]);
    if (rows.length < 2) return null;
    const n = rows[0].length;
    if (n < 2 || rows.some(r => r.length !== n) || (head.length && head.length !== n)) return null;
    return { head: head.map(T), rows, n };
  }
  const move = (from, to) => { while (from.firstChild) to.appendChild(from.firstChild); return to; };
  function convertTable(t, opts) {
    const d = tableData(t); if (!d) return wideTable(t);
    if (d.n > 3) return wideTable(t, d);
    const col = k => { const a = d.rows.map(r => T(r[k])); return { a, avg: a.reduce((x, s) => x + s.length, 0) / a.length, mx: Math.max(...a.map(s => s.length)), dates: a.filter(s => isDate(s, k > 0 && !DATE_H.test(d.head[k] || ''))).length }; };
    const timeCol = c => (c.dates >= c.a.length * .7 && c.avg <= 26);
    let c0 = col(0), isTime = (DATE_H.test(d.head[0] || '') && c0.mx <= 46) || timeCol(c0);
    if (!isTime && !d.rows.some(r => r[0].tagName === 'TH' && r[1].tagName === 'TD' && !d.head.length)) {
      const c1 = col(1);
      if (timeCol(c1) && c1.a.every(Boolean) && (DATE_H.test(d.head[1] || '') || c1.dates === c1.a.length)) { /* daty w drugiej kolumnie: oś czasu z datą na początku */
        d.rows = d.rows.map(r => [r[1], r[0], ...r.slice(2)]); if (d.head.length) d.head = [d.head[1], d.head[0], ...d.head.slice(2)];
        c0 = c1; isTime = true;
      }
    }
    const first = c0.a, avg = c0.avg, mx = c0.mx;
    const rowHead = d.rows.every(r => r[0].tagName === 'TH') && mx <= 140;
    const isDef = !isTime && (rowHead || avg <= 36 && mx <= 80);
    if (!isTime && !isDef) return wideTable(t, d);
    const others = d.rows.map(r => r.slice(1).reduce((a, c) => a + T(c).length, 0));
    const avgO = others.reduce((a, b) => a + b, 0) / others.length;
    let out;
    if (isTime) {
      out = mk('ol', 'cz-tl');
      out.style.setProperty('--cz-w', Math.min(8.2, Math.max(3.4, mx * .58 + 1.6)).toFixed(1) + 'em');
      for (const r of d.rows) {
        const li = mk('li', 'cz-ti'), when = move(r[0], mk('div', 'cz-when')), what = mk('div', 'cz-what');
        r.slice(1).forEach((c, k) => { if (!T(c) && !c.querySelector('img')) return; const e = mk('div', (k === 0 ? 'cz-ev' : 'cz-note cz-mem') + ' cz-ans'); const lb = ''; if (lb) { const s = mk('span', 'cz-nl'); s.textContent = lb; e.appendChild(s); } move(c, e); what.appendChild(e); });
        li.appendChild(when); li.appendChild(what); out.appendChild(li);
      }
    } else {
      out = mk('div', 'cz-defs' + (avgO > 170 || d.rows.length < 3 ? ' one' : ''));
      for (const r of d.rows) {
        const card = mk('div', 'cz-def'), term = move(r[0], mk('div', 'cz-term'));
        term.querySelectorAll('strong,b').forEach(s => s.classList.add('cz-nomask'));
        card.appendChild(term);
        r.slice(1).forEach((c, k) => { if (!T(c) && !c.querySelector('img')) return; const e = mk('div', 'cz-desc' + (k > 0 ? ' cz-mem' : '') + ' cz-ans'); const lb = ''; if (lb) { const s = mk('span', 'cz-nl'); s.textContent = lb; e.appendChild(s); } move(c, e); card.appendChild(e); });
        out.appendChild(card);
      }
    }
    const frag = document.createDocumentFragment();
    if (d.head.length && d.head.some(Boolean)) { const cap = mk('div', 'cz-cap'); cap.textContent = d.head.filter(Boolean).join(' · '); frag.appendChild(cap); }
    frag.appendChild(out);
    let target = t;
    const par = t.parentElement;
    if (par && par.children.length === 1 && par.tagName === 'DIV' && !par.classList.contains('cz-sb') && !par.classList.contains('cz') && T(par) === T(t) && par !== opts.root) target = par;
    if (t.id) out.id = t.id;
    target.replaceWith(frag);
  }
  function wideTable(t, d) {
    const par = t.parentElement;
    if (par && !/auto|scroll/.test(getComputedStyle(par).overflowX) && par.scrollWidth <= par.clientWidth + 1 && t.scrollWidth > par.clientWidth + 1) { const w = mk('div', 'cz-scroll'); t.before(w); w.appendChild(t); }
    const rows = [...t.querySelectorAll(':scope > tbody > tr, :scope > tr')];
    rows.forEach(r => { const cells = [...r.children]; if (cells.length < 2 || cells.every(c => c.tagName === 'TH')) return; cells.slice(1).forEach(c => { if (c.tagName === 'TD' && T(c)) c.classList.add('cz-ans'); }); cells[0].querySelectorAll('strong,b').forEach(s => s.classList.add('cz-nomask')); });
  }

  /* --- podział na części --- */
  function sectionize(root, opts) {
    const kids = [...root.childNodes];
    let level = opts.level ? opts.level.toUpperCase() : '';
    /* nagłówek części: sam nagłówek albo blok (div/section), który się od niego zaczyna */
    const headOf = (n, l) => n.nodeType !== 1 || n.hidden ? null : n.tagName === l ? n : (/^(DIV|SECTION)$/.test(n.tagName) && n.firstElementChild && n.firstElementChild.tagName === l && !n.classList.contains('cz-bar')) ? n.firstElementChild : null;
    if (!level) for (const l of ['H2', 'H3']) { if (kids.filter(n => headOf(n, l)).length >= 2) { level = l; break; } }
    if (!level) return [];
    const secs = []; let cur = null;
    for (const n of kids) {
      const h = headOf(n, level);
      if (h) {
        const sec = mk('section', 'cz-sec'), sh = mk('div', 'cz-sh'), sb = mk('div', 'cz-sb');
        root.insertBefore(sec, n);
        const num = mk('span', 'cz-num'); num.setAttribute('aria-hidden', 'true');
        const fold = mk('button', 'cz-fold', CHEV); fold.type = 'button';
        sh.appendChild(num); sh.appendChild(h); sh.appendChild(fold); sec.appendChild(sh); sec.appendChild(sb);
        if (h !== n) sb.appendChild(n);
        cur = { el: sec, sh, sb, h, num, fold, title: T(h) }; secs.push(cur);
      } else if (cur) {
        if (opts.stop && n.nodeType === 1 && n.matches(opts.stop)) { cur = null; continue; }
        cur.sb.appendChild(n);
      }
    }
    return secs;
  }

  function enhance(root, opts) {
    opts = opts || {};
    if (!root || root.dataset.cz) return null;
    root.dataset.cz = '1';
    if (!document.getElementById('cz-css')) { const s = document.createElement('style'); s.id = 'cz-css'; s.textContent = CSS; document.head.appendChild(s); }
    root.classList.add('cz');
    opts.root = root;
    safe(tokens, root, opts);

    const skip = el => el.closest(opts.skip || '.cz-skip,[data-cz-skip]');
    /* 1. tabele */
    if (opts.tables !== false) [...root.querySelectorAll('table')].forEach(t => { if (!skip(t)) safe(convertTable, t, opts); });
    /* 2. listy i akapity */
    if (opts.prose !== false) {
      [...root.querySelectorAll('li')].forEach(li => { if (!skip(li) && !li.closest('.cz-tl')) safe(splitLi, li); });
      [...root.querySelectorAll('p')].forEach(p => { if (skip(p) || p.closest('td,th,li,blockquote,details,.cz-def,.cz-ti,.cz-fact') || !p.parentNode) return; if (!safe(factify, p)) safe(chunkify, p); });
    }
    /* 3. pogrubienia jako pola do zakrycia */
    [...root.querySelectorAll('strong,b')].forEach(s => { if (s.classList.contains('cz-nomask') || skip(s) || s.closest('.cz-ans,.cz-lab,.cz-term,.cz-when,th,h1,h2,h3,h4,summary,a,button,label,.cz-cap') || T(s).length < 2 || T(s).length > 90) return; const host = s.closest('p,li,dd,td'); if (!host) return; s.classList.add('cz-ans'); });

    /* 4. części */
    const secs = opts.sections === false ? [] : (safe(sectionize, root, opts) || []);
    const st = store(opts.ns || location.pathname), id = opts.id || 'lekcja';
    let state = st.get(id); if (!state || !Array.isArray(state.d)) state = { d: [] };
    const done = new Set(state.d.filter(i => i < secs.length));
    const save = () => st.set(id, { d: [...done], t: Date.now() });
    const hasAns = !!root.querySelector('.cz-ans');
    if (!secs.length && !hasAns) return { root };

    const bar = mk('div', 'cz-bar'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Postęp lekcji');
    const where = mk('div', 'cz-where'), row = mk('div', 'cz-bar-r'), segs = mk('div', 'cz-segs'), hint = mk('div', 'cz-hint', 'Odpowiedzi i pogrubione pojęcia są zakryte. Powiedz odpowiedź z pamięci, potem kliknij pole, żeby ją odsłonić.');
    hint.hidden = true;
    row.appendChild(where);
    let recallBtn = null, openBtn = null;
    if (hasAns) { recallBtn = mk('button', 'cz-btn'); recallBtn.type = 'button'; recallBtn.textContent = 'Sprawdzam się'; recallBtn.setAttribute('aria-pressed', 'false'); recallBtn.title = 'Zakrywa odpowiedzi i pogrubione pojęcia, żeby odtwarzać je z pamięci'; row.appendChild(recallBtn); }
    if (secs.length) { openBtn = mk('button', 'cz-btn'); openBtn.type = 'button'; openBtn.textContent = 'Rozwiń wszystko'; openBtn.hidden = true; row.appendChild(openBtn); }
    bar.appendChild(row); if (secs.length) bar.appendChild(segs); bar.appendChild(hint);
    root.insertBefore(bar, root.firstChild);
    const end = mk('div', 'cz-end'); end.hidden = true; end.textContent = opts.endText || 'Wszystkie części przerobione. Oznacz lekcję jako przeczytaną i sprawdź się na pytaniach z tematu.';
    if (secs.length) secs[secs.length - 1].el.after(end);

    let cur = 0;
    const setShut = (s, v) => { s.el.classList.toggle('shut', v); s.fold.setAttribute('aria-expanded', String(!v)); s.fold.setAttribute('aria-label', (v ? 'Rozwiń część: ' : 'Zwiń część: ') + s.title); };
    function paint() {
      secs.forEach((s, i) => {
        const d = done.has(i);
        s.el.classList.toggle('done', d); s.num.textContent = d ? '✓' : String(i + 1);
        s.seg.classList.toggle('done', d); s.seg.classList.toggle('cur', i === cur);
        s.next.textContent = d ? '✓ Przerobione' : (i === secs.length - 1 ? 'Umiem – koniec lekcji' : 'Umiem, dalej →');
        s.next.classList.toggle('cz-pri', !d); s.next.setAttribute('aria-pressed', String(d));
      });
      if (secs.length) {
        where.innerHTML = `<b>${cur + 1}/${secs.length}</b>${esc(secs[cur].title)}`;
        end.hidden = done.size < secs.length;
        openBtn.hidden = !secs.some(s => s.el.classList.contains('shut'));
      } else where.textContent = 'Tryb nauki';
    }
    const goTo = i => { const s = secs[i]; if (!s) return; setShut(s, false); cur = i; paint(); s.el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };

    secs.forEach((s, i) => {
      s.seg = mk('button', 'cz-seg'); s.seg.type = 'button'; s.seg.title = `${i + 1}. ${s.title}`; s.seg.setAttribute('aria-label', `Część ${i + 1}: ${s.title}`);
      s.seg.onclick = () => goTo(i); segs.appendChild(s.seg);
      if (opts.quiz) safe(() => {
        let qs = opts.quiz(s.title, i) || []; if (!qs.length) return;
        qs = qs.slice().sort(() => Math.random() - .5).slice(0, opts.quizN || 4);
        const box = mk('div', 'cz-quiz', `<div class="cz-qh">Sprawdź się z tej części</div>` + qs.map(q => `<details class="cz-q"><summary>${esc(q.q)}</summary><div>${esc(q.a)}${q.e ? `<br><span style="opacity:.75">${esc(q.e)}</span>` : ''}</div></details>`).join(''));
        s.sb.appendChild(box);
      });
      const sf = mk('div', 'cz-sf'); s.next = mk('button', 'cz-btn'); s.next.type = 'button'; sf.appendChild(s.next); s.sb.appendChild(sf);
      s.next.onclick = () => {
        if (done.has(i)) { done.delete(i); save(); paint(); return; }
        done.add(i); save(); setShut(s, true);
        const nx = secs.findIndex((x, k) => k > i && !done.has(k));
        if (nx >= 0) goTo(nx); else { cur = i; paint(); (done.size === secs.length ? end : s.el).scrollIntoView({ block: 'nearest' }); }
        if (done.size === secs.length && opts.onAllDone) safe(opts.onAllDone);
      };
      s.sh.onclick = e => { if (e.target.closest('a,button:not(.cz-fold),input,[data-open]')) return; setShut(s, !s.el.classList.contains('shut')); paint(); };
      setShut(s, done.has(i) && done.size < secs.length);
    });
    if (openBtn) openBtn.onclick = () => { secs.forEach(s => setShut(s, false)); paint(); };

    /* tryb „Sprawdzam się” */
    const setRecall = on => {
      root.classList.toggle('cz-recall', on); recallBtn.setAttribute('aria-pressed', String(on)); hint.hidden = !on;
      root.querySelectorAll('.cz-ans').forEach(a => { a.classList.remove('cz-shown'); if (on) { a.tabIndex = 0; a.setAttribute('role', 'button'); a.setAttribute('aria-label', 'Zakryta odpowiedź – odsłoń'); } else { a.removeAttribute('tabindex'); a.removeAttribute('role'); a.removeAttribute('aria-label'); } });
    };
    if (recallBtn) recallBtn.onclick = () => setRecall(!root.classList.contains('cz-recall'));
    const reveal = e => {
      if (!root.classList.contains('cz-recall')) return;
      const a = e.target.closest && e.target.closest('.cz-ans'); if (!a || !root.contains(a) || a.classList.contains('cz-shown')) return;
      if (e.type === 'keydown') { if (e.key !== 'Enter' && e.key !== ' ') return; }
      e.preventDefault(); e.stopPropagation(); a.classList.add('cz-shown'); a.removeAttribute('role'); a.removeAttribute('aria-label');
      a.querySelectorAll('.cz-ans').forEach(x => x.classList.add('cz-shown'));
    };
    root.addEventListener('click', reveal, true); root.addEventListener('keydown', reveal, true);

    /* położenie paska i bieżąca część */
    let raf = 0, top = 0;
    const measure = () => { top = safe(topOffset, root) || 0; root.style.setProperty('--cz-top', top + 'px'); };
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!root.isConnected) { off(); return; }
        if (!secs.length) return;
        const line = Math.max(top + 150, innerHeight * .38); let k = 0;
        secs.forEach((s, i) => { if (s.el.getBoundingClientRect().top <= line) k = i; });
        if (innerHeight + scrollY >= document.documentElement.scrollHeight - 6) { for (let i = secs.length - 1; i > k; i--) if (secs[i].el.getBoundingClientRect().top < innerHeight - 80) { k = i; break; } }
        if (k !== cur) { cur = k; paint(); }
      });
    };
    const onResize = () => { if (!root.isConnected) { off(); return; } measure(); onScroll(); };
    const mo = window.MutationObserver ? new MutationObserver(() => { if (!root.isConnected) { off(); return; } safe(tokens, root, opts); }) : null;
    function off() { removeEventListener('scroll', onScroll); removeEventListener('resize', onResize); if (mo) mo.disconnect(); }
    addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onResize);
    if (mo) { mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-skin', 'data-mode', 'style'] }); mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-skin'] }); }
    const first = secs.findIndex((s, i) => !done.has(i)); cur = first < 0 ? 0 : first;
    measure(); paint(); setTimeout(() => { if (root.isConnected) { measure(); safe(tokens, root, opts); } }, 400);
    return { root, sections: secs.length, goTo, setRecall };
  }

  window.Czytnik = { enhance(root, opts) { try { return enhance(root, opts); } catch (e) { if (window.console) console.warn('[czytnik]', e); return null; } }, version: '1.0' };
})();
