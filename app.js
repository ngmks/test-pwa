'use strict';
// Noyau : navigation, verdicts, rapport. Les démos sont dans demos.js.
const nav = navigator, view = document.getElementById('view');
const installed = nav.standalone === true || matchMedia('(display-mode: standalone)').matches;
const wait = ms => new Promise(r => setTimeout(r, ms));
const n2 = (v, d = 2) => v == null || Number.isNaN(v) ? 'absent' : v.toFixed(d);
const LABEL = { ok: 'Fonctionne', ko: 'Échec ou refus', absent: 'Absent', warn: 'À confirmer' };
const VERSION = 4;
// Démos modifiées : un résultat obtenu avec une version plus ancienne est oublié.
const CHANGED = { 'gps-fond': 3, video: 3, pip: 3, dictee: 3 };
const DEMOS = [];
let results = {};
try { results = JSON.parse(localStorage.getItem('demo-pwa-resultats')) || {}; } catch {}
for (const id in CHANGED) if (results[id] && (results[id][3] || 1) < CHANGED[id]) delete results[id];

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v);
  e.append(...kids);
  return e;
}
class Absent extends Error {}
const need = (cond, what) => { if (!cond) throw new Absent(what + " n'existe pas dans ce navigateur."); };

function demo(cat, id, name, desc, setup) { DEMOS.push({ cat, id, name, desc, setup }); }

// Boîte à outils passée à chaque démo.
class Demo {
  constructor(d) {
    this.d = d; this.alive = true; this.cleanups = [];
    this.body = el('div');
    this.verdictBox = el('div', { className: 'verdict', role: 'status' });
    this.showVerdict();
  }
  showVerdict() {
    const r = results[this.d.id];
    this.verdictBox.replaceChildren(el('b', { className: r ? r[0] : '', textContent: r ? LABEL[r[0]] : 'Pas encore testé' }));
    if (r?.[1]) this.verdictBox.append(el('span', { className: 'sub', textContent: r[1] }));
  }
  set(kind, detail = '') { // « detail » part dans le rapport : jamais de donnée personnelle
    if (!this.alive) return;
    const old = results[this.d.id];
    if (old && old[0] === kind && old[1] === detail) return;
    results[this.d.id] = [kind, detail, installed ? 'app' : 'onglet', VERSION, Date.now()];
    try { localStorage.setItem('demo-pwa-resultats', JSON.stringify(results)); } catch {}
    this.showVerdict();
  }
  ok(d) { this.set('ok', d); }
  fail(e) { this.set(e instanceof Absent ? 'absent' : 'ko', e instanceof Absent ? e.message : `${e.name || 'Erreur'} : ${e.message || e}`); }
  // iOS peut accepter une demande sans effet visible : seul l'utilisateur peut trancher.
  ask(question) {
    this.set('warn', question);
    this.askBox?.remove();
    const end = (k, t) => { this.askBox.remove(); this.set(k, t); };
    this.askBox = this.add(el('div', { className: 'actions' },
      el('button', { className: 'alt', textContent: 'Oui', onclick: () => end('ok', 'Confirmé à l\'usage.') }),
      el('button', { className: 'alt', textContent: 'Non', onclick: () => end('ko', 'Demande acceptée, mais sans effet constaté.') })));
  }
  add(...nodes) { this.body.append(...nodes); return nodes[0]; }
  note(t) { return this.add(el('p', { className: 'mute', textContent: t })); }
  leave(fn) { this.alive ? this.cleanups.push(fn) : fn(); }
  on(target, evt, fn, opt) { target.addEventListener(evt, fn, opt); this.leave(() => target.removeEventListener(evt, fn, opt)); }
  every(ms, fn) { const t = setInterval(fn, ms); this.leave(() => clearInterval(t)); }
  frames(fn) { const loop = t => { if (this.alive) { fn(t); requestAnimationFrame(loop); } }; requestAnimationFrame(loop); }
  // fn démarre dans le geste de l'utilisateur, exigé par iOS pour les autorisations.
  buttons(...defs) {
    const box = this.add(el('div', { className: 'actions' }));
    return defs.map(([text, fn, alt]) => {
      const b = el('button', { textContent: text, className: alt ? 'alt' : '' });
      b.onclick = async () => { b.disabled = true; try { await fn(b); } catch (e) { this.fail(e); } b.disabled = false; };
      box.append(b); return b;
    });
  }
  vals(...names) {
    const g = this.add(el('div', { className: 'vals' })), out = {};
    for (const n of names) { const b = el('b', { textContent: '-' }); g.append(el('div', { className: 'val' }, el('span', { textContent: n }), b)); out[n] = b; }
    return o => { for (const k in o) out[k].textContent = o[k]; };
  }
  canvas(ratio = 0.6, cls = '') {
    const c = this.add(el('canvas', { className: cls })), w = Math.min(innerWidth, 640) - 32, k = Math.min(devicePixelRatio || 1, 3);
    c.width = w * k; c.height = w * ratio * k; c.style.aspectRatio = `1 / ${ratio}`;
    return c;
  }
  ctx2d(c) { const g = c.getContext('2d'), k = c.width / (Math.min(innerWidth, 640) - 32); g.scale(k, k); return [g, c.width / k, c.height / k]; }
  stream(s) { this.leave(() => s.getTracks().forEach(t => t.stop())); return s; }
  file(blob) { const u = URL.createObjectURL(blob); this.leave(() => URL.revokeObjectURL(u)); return u; }
  close() { this.alive = false; for (const f of this.cleanups) try { f(); } catch {} }
}
const color = n => getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim();

const version = (nav.userAgent.match(/Version\/([\d.]+)/) || [])[1] || 'non indiquée';
const CONTEXT = [
  ['Version de la démo', String(VERSION)],
  ['Mode', installed ? "App ajoutée à l'écran d'accueil" : 'Onglet du navigateur'],
  ['HTTPS', isSecureContext ? 'Oui' : 'Non, la plupart des démos échoueront'],
  ['Version de Safari annoncée', version],
  ['Navigateur (brut)', nav.userAgent],
];

function home() {
  const done = DEMOS.filter(d => results[d.id]).length;
  view.append(el('h1', { textContent: 'Démo PWA' }),
    el('p', { textContent: `Chaque démo utilise une vraie ressource de ton appareil. ${done} sur ${DEMOS.length} testées.` }));
  if (!installed) view.append(el('div', { className: 'verdict' }, el('b', { textContent: "Ajoute l'app à l'écran d'accueil" }),
    el('span', { className: 'sub', textContent: "Dans Safari : Partager, puis « Sur l'écran d'accueil ». Les notifications et la pastille n'existent que dans ce mode." })));
  for (const cat of new Set(DEMOS.map(d => d.cat))) {
    const box = el('div', { className: 'box' });
    for (const d of DEMOS.filter(d => d.cat === cat)) {
      const r = results[d.id];
      box.append(el('a', { className: 'row', href: '#/' + d.id },
        el('div', {}, el('div', { className: 'name', textContent: d.name }), el('div', { className: 'sub', textContent: d.desc })),
        el('div', { className: 'st ' + (r ? r[0] : ''), textContent: r ? LABEL[r[0]] : 'À tester' })));
    }
    view.append(el('h2', { textContent: cat }), box);
  }
}
function compat() {
  const box = el('div', { className: 'box' });
  for (const [name, here, mdn] of APIS) box.append(el('div', { className: 'row' },
    el('div', {}, el('div', { className: 'name', textContent: name }),
      here !== mdn ? el('div', { className: 'sub', textContent: `Écart : MDN l'indique ${mdn ? 'présente' : 'absente'}.` }) : ''),
    el('div', { className: 'st ' + (here ? 'ok' : 'ko'), textContent: here ? 'Présente' : 'Absente' })));
  box.append(el('div', { className: 'row' }, el('div', {}, el('div', { className: 'name', textContent: 'Données Santé' }),
    el('div', { className: 'sub', textContent: "Aucun test possible : HealthKit est documenté par Apple pour les apps natives, et aucune API web équivalente n'a été trouvée." }))));
  view.append(el('h1', { textContent: 'Compatibilité' }), el('p', { className: 'mute',
    textContent: "Relevé fait sur cet appareil, comparé aux données MDN du 17 décembre 2026 pour Safari iOS 27.3. « Présente » veut dire que l'interface existe, pas qu'elle fonctionne : les démos servent à le vérifier." }), box);
}
function reportText() {
  return ['DÉMO PWA, ' + new Date().toLocaleString('fr-FR'), ...CONTEXT.map(([k, v]) => `${k} : ${v}`), '', 'DÉMOS',
    ...DEMOS.map(d => { const r = results[d.id]; return `- ${d.name} : ${r ? `${LABEL[r[0]]} [${r[2]}${r[4] ? ', ' + new Date(r[4]).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''}]. ${r[1]}` : 'non testé'}`; }), '', 'API',
    ...APIS.map(([n, h, m]) => `- ${n} : ${h ? 'présente' : 'absente'}${h !== m ? ' (écart avec MDN)' : ''}`)].join('\n');
}
function rapport() {
  const out = el('p', { className: 'mute', role: 'status' }), t = el('textarea', { id: 'report', readOnly: true, value: reportText(), 'aria-label': 'Rapport' });
  const copy = el('button', { textContent: 'Copier le rapport', onclick: async () => {
    try { await nav.clipboard.writeText(t.value); out.textContent = 'Rapport copié.'; }
    catch { t.focus(); t.select(); out.textContent = 'Copie automatique refusée : le texte est sélectionné, copie-le à la main.'; }
  } });
  const reset = el('button', { className: 'alt', textContent: 'Effacer les résultats', onclick: () => {
    results = {}; try { localStorage.removeItem('demo-pwa-resultats'); } catch {} t.value = reportText(); out.textContent = 'Résultats effacés.';
  } });
  view.append(el('h1', { textContent: 'Rapport' }),
    el('p', { className: 'mute', textContent: 'Sans coordonnées GPS, image, son ni texte saisi. Il reste sur ton appareil tant que tu ne le copies pas.' }),
    el('div', { className: 'actions' }, copy, reset), out, t);
}

let current = null;
function route() {
  current?.close(); current = null;
  view.replaceChildren(); scrollTo(0, 0);
  const id = location.hash.slice(2), d = DEMOS.find(d => d.id === id);
  document.querySelectorAll('nav a').forEach(a => {
    const on = a.hash === '#/' + (d ? '' : id);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  if (d) {
    current = new Demo(d);
    view.append(el('a', { className: 'back', href: '#/', textContent: '‹ Démos' }), el('h1', { textContent: d.name }),
      el('p', { textContent: d.desc }), current.body, current.verdictBox);
    try { d.setup(current); } catch (e) { current.fail(e); }
  } else if (id === 'compat') compat();
  else if (id === 'rapport') rapport();
  else home();
}
function start() {
  addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in nav) nav.serviceWorker.register('sw.js').catch(() => {});
}
