// État global (zustand) : câblage, réglages des instruments, leçons, résultat de la simulation
import { create } from 'zustand';
import { LESSONS, applySet, check } from './engine/lessons.js';
import { defaults, simulate, nets, components, linkDone } from './engine/bench.js';
import { ideal, disturb, newSeed } from './engine/real.js';
import { makePanne, makeExo, gradeExo, total } from './engine/exam.js';
import { bind } from './faces/scope.js';
import { toAsc } from './engine/ltspice.js';
import { bodeXlsx } from './engine/xlsx.js';
import { term, termLabel, MOD_ORDER, cable, full, repair, endsOf, replug } from './layout.js';
export { LESSONS };

const mem = new Map(); // copie en mémoire : le CTP reste notable même si le navigateur refuse le stockage
const ls = {
  get(k, d) { if (mem.has(k)) return JSON.parse(mem.get(k)); try { const v = localStorage.getItem('efalab.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { const t = JSON.stringify(v); mem.set(k, t); try { localStorage.setItem('efalab.' + k, t); } catch { /* stockage indisponible */ } },
};
const COLORS = ['#e8b90c', '#1d56c9', '#d9342b', '#1f9d63', '#8a4fc7', '#e2711d', '#23a6b8', '#c43d83'];
const SUI = { menu: 'meas', src: 'ch1', type: 'vpp', cur: 'x1', stop: false, pop: null, ent: null, src2: 'ch2', e1: true, e2: true, ghosts: [] }, GUI = { menu: 'wave', param: 'freq', digit: 0, entry: '' };
let nid = Date.now();
const mk = (a, b, kind = 'wire', value) => {
  const net = [term(a).net, term(b).net], own = [term(a).color, term(b).color].find(c => c && !['#eceae4', '#17171a'].includes(c));
  const id = 'l' + (++nid); const color = kind === 'wire' && term(a).kind === 'bnc' && term(b).kind === 'bnc' ? '#1b1b1e' : net.some(n => ['ref', 'gnd', 'am', 'cm', 'dcom', 'scom'].includes(n)) ? '#26262a' : own || COLORS[nid % COLORS.length];
  return { id, a, b, kind, value, color };
};
const EMPTY = { modules: ['aop1', 'psu', 'gbf', 'scope', 'dmm'], links: [], set: {}, qs: [], steps: [], theory: '', goal: '', start: true };
export const lessonOf = (id, st) => {
  if (id === 'panne') { const p = st?.panne ?? ls.get('panne', null); return p ? makePanne(p.n, p.level) : { ...EMPTY, id, mode: 'panne', title: 'Mode panne' }; }
  if (id?.startsWith('ctp')) { const c = st?.ctp ?? ls.get('ctp', null), i = +id[3]; return c && i >= 0 ? makeExo(c.n, i) : { ...EMPTY, id: 'ctp', mode: 'ctp', title: 'CTP blanc' }; }
  return LESSONS.find(l => l.id === id) || LESSONS[0];
};
// aide coupée : panne pas encore trouvée, ou CTP en cours
export const blind = st => st.lessonId === 'panne' ? !!st.panne && !st.panne.found : !!st.lessonId?.startsWith('ctp') && !!st.ctp && !st.ctp.res;
// câblages enregistrés avec l'ancienne alimentation (+15 / 0 / −15 déjà reliés)
const OLD = { 'psu:p15': 'psu:ap', 'psu:gnd': 'psu:am', 'psu:m15': 'psu:bm', 'psu:aux': 'psu:cp', 'psu:gnd2': 'psu:cm' };
const migrate = l => { if (!l.some(k => OLD[k.a] || OLD[k.b])) return l; const o = l.map(k => ({ ...k, a: OLD[k.a] || k.a, b: OLD[k.b] || k.b })); o.push(mk('psu:am', 'psu:bp')); if (o.some(k => [k.a, k.b].includes('psu:cp'))) o.push(mk('psu:cm', 'psu:am')); return o; };
const paint = l => l.map(k => ({ ...mk(k.a, k.b, k.kind, k.value), id: k.id, ...(k.c ? { c: k.c } : {}) })); // couleurs des fils d'un montage tout prêt
let timer = 0, toastT = 0;
// Retour en arrière : on garde l'état d'avant chaque geste. Un réglage continu (molette, glisser) ne compte que pour un.
const past = [], next = []; let last = { at: 0, kind: '' }, quiet = false, tick = false; // tick : même geste, encore en cours d'exécution
const snap = s => ({ links: s.links, S: s.S, active: s.active, points: s.points, answers: s.answers, bode: s.bode });
const alike = (a, b) => ['links', 'S', 'active', 'points'].every(k => a[k] === b[k] || JSON.stringify(a[k]) === JSON.stringify(b[k]));
const counts = () => { const s = useStore.getState(); if (s.nUndo !== past.length || s.nRedo !== next.length) useStore.setState({ nUndo: past.length, nRedo: next.length }); };
const forget = () => { past.length = next.length = 0; last = { at: 0, kind: '' }; };
const save = (name, blob) => { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); };

export const useStore = create((set, get) => ({
  lessonId: null, active: [], links: [], S: defaults(), res: null, panne: ls.get('panne', null), ctp: ls.get('ctp', null), hist: ls.get('hist', []), stats: ls.get('stats', { found: 0, streak: 0 }), checks: [], done: ls.get('done', {}), answers: {},
  bode: { f1: 10, f2: 1e5, in: 'ch1', out: 'ch2', show: false }, points: [],
  tool: { kind: 'wire', R: 1e4, C: 1e-7, sr: { R: 'E24', C: 'E12' } }, pick_: false, pot: null, pending: null, red: null, move: null, sel: null, nUndo: 0, nRedo: 0, hover: null, selected: null, toast: null, modal: null, addOpen: false,
  tab: 'lecon', inst: 'scope', labels: true, camCmd: null, wide: false, cursors: null, zoom: null, sui: SUI, gui: GUI,

  say(m, ms = 3400) { set({ toast: m }); clearTimeout(toastT); toastT = setTimeout(() => set({ toast: null }), ms); },
  save() { const { lessonId, links, S, active, points, answers, bode } = get(); ls.set('bench.' + lessonId, { v: 3, links, S, active, points, answers, bode }); },
  refresh() { clearTimeout(timer); timer = setTimeout(() => get().compute(), 30); },
  compute() {
    const { links, active, S, lessonId } = get(); let res;
    const live = links.filter(l => endsOf(l).every(t => active.includes(t.split(':')[0])));
    try { res = simulate(live, active, S); } catch (e) { console.error(e); res = { chs: [], t: [], y: [], meas: {}, warn: [{ k: 'error', m: 'Ce câblage ne peut pas être simulé : ' + e.message }], sat: [], slew: [] }; }
    res = disturb(res, S);
    const net = nets(live, S), comps = components(live, active, ideal(S), net); const old = get().res;
    const sui = get().sui, sc = S.scope, wait = sc.tmode === 'normal' && !sui.stop && !sui.force && !res.triggered && res.chs.length > 0;
    if (wait) { const h = old?.t.length ? old : { t: [], y: res.chs.map(() => []), span: res.span, chs: res.chs, trigAt: res.trigAt }; res = { ...res, wait, t: h.t, y: h.y, span: h.span, chs: h.chs, trigAt: h.trigAt }; } // mode Normal sans déclenchement : pas de nouvelle acquisition
    if (sc.persist !== 'off' && !sui.stop && !wait) { const key = JSON.stringify([sc.tdiv, sc.vdiv, sc.pos, sc.tpos, sc.tref]), g = sui.gkey === key ? sui.ghosts : []; get().setSui({ gkey: key, ghosts: [...g, { t: res.t, y: res.y, chs: res.chs, trigAt: res.trigAt, at: Date.now() }].slice(-24) }); if (sc.persist === 'var') setTimeout(() => { const u = get().sui, lim = Date.now() - get().S.scope.ptime * 1000; if (get().S.scope.persist === 'var') get().setSui({ ghosts: u.ghosts.filter((q, i) => q.at > lim || i === u.ghosts.length - 1) }); }, sc.ptime * 1000 + 50); }
    if (get().sui.stop && old?.t.length) res = { ...res, t: old.t, y: old.y, span: old.span, chs: old.chs, meas: old.meas, ph: old.ph, trigAt: old.trigAt }; // Stop : l'écran reste figé
    res.net = net;
    set({ res, checks: lessonOf(lessonId, get()).links.map(L => L.slice(0, 2).every(t => active.includes(t.split(':')[0])) && linkDone(L, net, comps)) });
    get().save(); get().progress(); get().repaired();
  },
  progress() { const { lessonId, answers, done, S } = get(), L = lessonOf(lessonId, get()); if (L.free || L.mode || done[L.id]) return; if (L.qs.every((q, i) => answers[i] !== undefined && check(q, answers[i], S.models, S.real))) { const d = { ...done, [L.id]: true }; set({ done: d }); ls.set('done', d); get().say(`Leçon « ${L.title} » terminée ✓`); } },
  // ----- leçons -----
  load(id, fresh) {
    quiet = true; try { get().load_(id, fresh); } finally { quiet = false; } forget(); counts();
  },
  load_(id, fresh) {
    const L = lessonOf(id, get()), sv = fresh ? null : ls.get('bench.' + L.id, null), d = defaults(); if (sv && !(sv.v >= 3) && ['pesee', 'instru'].includes(L.id)) { sv.answers = {}; if (L.id === 'pesee') delete sv.S?.va; } /* cellule recalée sur les mesures du TP : anciennes réponses périmées */
    const S0 = applySet(d, L);
    const S = sv ? { ...S0, ...sv.S, gbf: { ...S0.gbf, ...sv.S.gbf }, scope: { ...S0.scope, ...sv.S.scope } } : { ...S0, models: get().S.models };
    if (L.mode) Object.assign(S, sv ? {} : L.init?.S, { models: 'real' }); else { S.fault = null; S.real = { ...S.real, ...ls.get('real', {}) }; }
    delete S.bode; S.icc = null;
    let links = []; try { links = migrate(sv?.links || paint(L.init?.links || [])).filter(l => term(l.a) && term(l.b)); const old = links; links = repair(links); if (old.length !== links.length || old.some((l, i) => l !== links[i])) setTimeout(() => get().say('Ton ancien câblage contenait des liaisons impossibles : je les ai corrigées ou retirées.'), 0); } catch { links = []; }
    set({ lessonId: L.id, S, active: sv?.active ? MOD_ORDER.filter(m => sv.active.includes(m) || (m === 'dmm' && !sv.v)) : L.modules, /* le multimètre est posé partout ; les anciens bancs le reçoivent une fois */ links, points: sv?.points || [], answers: sv?.answers || {}, bode: { f1: 10, f2: 1e5, in: 'ch1', out: 'ch2', show: false, ...L.set.bode, ...sv?.bode }, pending: null, move: null, sel: null, hover: null, selected: null, pot: null, cursors: null, sui: SUI, gui: GUI, tab: 'lecon', inst: L.modules.includes('scope') ? (L.set.bode && !L.mode ? 'bode' : 'scope') : 'dmm' });
    ls.set('lesson', L.id); get().compute();
  },
  solution() { if (get().S.fault) { set({ modal: null }); return get().reveal(); } const L = lessonOf(get().lessonId, get()); const active = [...new Set([...get().active, ...L.modules])]; set({ links: L.links.map(l => mk(...l)), active: MOD_ORDER.filter(m => active.includes(m)), modal: null, pending: null }); get().compute(); },
  // ----- composants réels -----
  setReal(p) { const real = { ...get().S.real, ...p }; ls.set('real', real); get().patch({ real }); },
  // ----- mode panne -----
  startPanne(level, n = newSeed()) { ls.set('bench.panne', null); const panne = { n, level, t0: Date.now(), tries: 0, wrong: [], found: false }; set({ panne }); ls.set('panne', panne); get().load('panne', true); },
  quitPanne() { set({ panne: null }); ls.set('panne', null); get().load('panne', true); },
  endPanne(how) { // how : 'diag' (désignée), 'fix' (réparée en recâblant), 'shown' (réponse demandée)
    const p = { ...get().panne, found: true, how, t1: Date.now() }, L = lessonOf('panne', get()), st = get().stats, stats = how === 'shown' ? { ...st, streak: 0 } : { found: st.found + 1, streak: st.streak + 1 };
    set({ panne: p, stats, ...(how === 'fix' ? {} : { links: paint(L.good) }), sel: null, move: null }); ls.set('panne', p); ls.set('stats', stats); get().patch({ fault: null }); forget(); counts();
  },
  diagnose(key) { const p = get().panne, L = lessonOf('panne', get()); if (!key || p.found) return; if (key === L.fault.key) return get().endPanne('diag'); const q = { ...p, tries: p.tries + 1, wrong: [...new Set([...p.wrong, key])] }; set({ panne: q }); ls.set('panne', q); },
  reveal() { get().endPanne('shown'); },
  repaired() { // l'élément fautif a été retiré et le câblage est de nouveau complet
    const { panne, lessonId, checks, links } = get(); if (lessonId !== 'panne' || !panne || panne.found || !checks.length || !checks.every(Boolean)) return; const f = lessonOf('panne', get()).fault;
    if (f.t === 'absent' || f.t === 'swap' || (f.t !== 'aop' && f.key.startsWith('p') && !links.some(l => l.id === f.key))) get().endPanne('fix');
  },
  // ----- CTP blanc -----
  startCtp(min, n = newSeed()) { for (const i of [0, 1, 2]) ls.set('bench.ctp' + i, null); const ctp = { n, min, t0: Date.now(), end: Date.now() + min * 6e4 }; set({ ctp }); ls.set('ctp', ctp); get().load('ctp0', true); },
  submitCtp() {
    const { ctp, lessonId } = get(); if (!ctp || ctp.res) return; if (lessonId?.startsWith('ctp')) get().save();
    const res = [0, 1, 2].map(i => gradeExo(makeExo(ctp.n, i), ls.get('bench.ctp' + i, null))), note = total(res), c = { ...ctp, res, note, t1: Math.min(Date.now(), ctp.end) }, hist = [{ n: ctp.n, note, at: Date.now() }, ...get().hist].slice(0, 20);
    set({ ctp: c, hist, modal: null }); ls.set('ctp', c); ls.set('hist', hist); get().load('ctp0'); get().say(`Copie rendue : ${String(note).replace('.', ',')} / 20`);
  },
  quitCtp() { set({ ctp: null }); ls.set('ctp', null); get().load('ctp', true); },
  reset() { const b = { ...snap(get()), all: true }; get().load(get().lessonId, true); past.push(b); counts(); set({ modal: null }); get().say('Remis à zéro. Ctrl+Z pour revenir en arrière.'); },
  // ----- retour en arrière -----
  travel(from, to) {
    if (get().pending || get().move) return set({ pending: null, red: null, move: null });
    let e; const now = snap(get()); do e = from.pop(); while (e && !e.all && alike(e, now)); if (!e) { counts(); return get().say(from === past ? 'Rien à annuler.' : 'Rien à refaire.'); }
    to.push({ ...now, all: e.all }); const { answers, bode, all, ...p } = e; quiet = true; set({ ...p, ...(all ? { answers, bode } : {}), sel: null, hover: null, pot: null }); quiet = false; last = { at: 0, kind: '' }; counts(); get().refresh();
  },
  undo() { get().travel(past, next); },
  redo() { get().travel(next, past); },
  answer(i, v) { set({ answers: { ...get().answers, [i]: v } }); get().save(); get().progress(); },
  // ----- réglages -----
  patch(p) { set({ S: { ...get().S, ...p } }); get().refresh(); },
  setPot(m, id, x) { const { S } = get(); get().patch({ pots: { ...S.pots, [m]: { ...S.pots?.[m], [id]: Math.min(1, Math.max(0, +x.toFixed(4))) } } }); },
  gbf(p) { get().patch({ gbf: { ...get().S.gbf, ...p } }); },
  setSui(p) { set({ sui: { ...get().sui, ...p } }); },
  setGui(p) { set({ gui: { ...get().gui, ...p } }); },
  setCursors(cursors) { set({ cursors }); },
  freeze(stop) { get().setSui({ stop }); if (!stop) get().refresh(); },
  scope(p) { get().patch({ scope: { ...get().S.scope, ...p } }); },
  setActive(active) { set({ active: MOD_ORDER.filter(m => active.includes(m)), pending: null }); get().refresh(); },
  // ----- câblage -----
  unlink(id) { set({ links: get().links.filter(l => l.id !== id), sel: null }); get().refresh(); },
  recolor(id, color) { set({ links: get().links.map(l => l.id === id ? { ...l, color } : l) }); },
  revalue(id, value) { const n = 'l' + (++nid), { links, sel } = get(); set({ links: links.map(l => l.id === id ? { ...l, id: n, value } : l), sel: sel && { ...sel, id: n } }); get().refresh(); }, // un autre composant prend sa place
  startMove(id, end) { set({ move: { id, end }, sel: null, pending: null, red: null, hover: null }); },
  drop(id) {
    const { move, links } = get(), l = links.find(l => l.id === move?.id); if (!l || l[move.end] === id) return set({ move: null });
    const r = replug(l, move.end, id), no = r.err || full(id, links); if (no) { if (move.drag) set({ move: null }); return get().say(no); }
    set({ links: links.map(x => x === l ? r.l : x), move: null }); get().refresh();
  },
  unplugAll() { set({ links: [], pending: null }); get().refresh(); },
  power() {
    const { active, links, S } = get(), net = nets(links, S), add = []; get().patch({ psu: true, standby: false, va: 15, vb: 15, fa: 0, fb: 0, ...(['series', 'parallel'].includes(S.mode) ? { mode: 'separate' } : {}) });
    for (const m of active) if (m.startsWith('aop')) for (const [a, b] of [['psu:ap', ':b_vp'], ['psu:am', ':b_g0'], ['psu:bm', ':b_vm']]) if (net(a) !== net(m + b)) add.push(mk(a, m + b));
    if (net('psu:am') !== net('psu:bp')) add.push(mk('psu:am', 'psu:bp'));
    if (!active.includes('psu')) set({ active: MOD_ORDER.filter(m => m === 'psu' || active.includes(m)) });
    set({ links: [...links, ...add] }); get().refresh(); get().say(add.length ? 'Maquettes alimentées en ±15 V.' : 'Les maquettes sont déjà alimentées.');
  },
  pick(id) {
    if (get().move) return get().drop(id); set({ sel: null });
    const { pending, red, links } = get(), B = term(id), no = full(id, links); let { tool } = get();
    // R et C ne vont que sur les barrettes : partir d'une autre prise reprend l'outil Fil
    if (tool.kind !== 'wire' && !pending && B.kind !== 'hdr') { tool = { ...tool, kind: 'wire' }; set({ tool, pick_: false }); }
    if (!pending) return no ? get().say(no) : set({ pending: id, red: null, hover: null });
    if (pending === id) return set({ pending: null, red: null });
    if (no) return get().say(no);
    const A = term(pending), kind = tool.kind;
    if (red) { // cordon BNC vers 2 bananes : il reste la fiche noire à poser
      if (B.kind !== 'ban' || id === red) return get().say('Pose la fiche noire (la masse) sur une autre borne banane.');
      set({ links: [...links, { ...mk(pending, red), c: id, color: '#c4161c' }], pending: null, red: null }); return get().refresh();
    }
    if (pending.split(':')[0] === id.split(':')[0] && A.net === B.net) { get().say('Ces deux bornes sont déjà reliées sur le circuit imprimé.'); return set({ pending: null }); }
    if (kind !== 'wire') {
      if (B.kind !== 'hdr') return get().say('Un composant s\'enfiche entre deux barrettes noires.');
      if (pending.split(':')[0] !== id.split(':')[0]) return get().say('Un composant se pose sur une seule maquette. Utilise un fil pour passer de l\'une à l\'autre.');
    } else { const c = cable(pending, id); if (c.err) return get().say(c.err, 6500); if (c.t === 'y') return set(A.kind === 'bnc' ? { red: id, hover: null } : { pending: id, red: pending, hover: null }); }
    if (kind === 'wire' && links.some(l => l.kind === 'wire' && ((l.a === pending && l.b === id) || (l.a === id && l.b === pending)))) return set({ pending: null });
    set({ links: [...links, mk(pending, id, kind, kind === 'wire' ? undefined : tool[kind])], pending: null }); get().refresh();
  },
  exportLt() {
    const { links, active, S, lessonId, inst, bode } = get(), live = links.filter(l => endsOf(l).every(t => active.includes(t.split(':')[0])));
    if (!live.length) return get().say('Câble d\'abord un montage.');
    save(`efa-${lessonId}.asc`, new Blob([toAsc(live, active, S, inst === 'bode' ? bode : null)], { type: 'text/plain' })); get().say(`efa-${lessonId}.asc est dans tes téléchargements : ouvre-le avec LTspice.`);
  },
  exportXl() {
    const { points, lessonId } = get(), exam = lessonId.startsWith('ctp') && blind(get()); if (points.length < 2) return get().say('Note d\'abord au moins deux points : règle la fréquence du GBF, puis « Noter ce point ».', 6000);
    save(`bode-${lessonId}.xlsx`, new Blob([bodeXlsx(points, { answer: !exam })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); get().say(`bode-${lessonId}.xlsx est dans tes téléchargements.`);
  },
  // ----- Bode expérimental -----
  note() {
    const { res, bode, S, points } = get(), a = res?.ph?.[bode.in], b = res?.ph?.[bode.out];
    if (!a || !b || Math.hypot(...a) < 1e-6) return get().say('Il faut le GBF en marche, avec l\'entrée et la sortie visibles sur l\'oscilloscope.');
    if (S.gbf.shape !== 'sine') return get().say('Un diagramme de Bode se relève avec un signal sinusoïdal.');
    if (S.gbf.f * S.scope.tdiv * 10 < 1) return get().say('Affiche au moins une période entière avant de noter le point.');
    let ph = (Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0])) * 180 / Math.PI; while (ph > 180.5) ph -= 360; while (ph < -179.5) ph += 360;
    const g = 20 * Math.log10(Math.hypot(...b) / Math.hypot(...a)); if (res.sat.length) get().say('Attention : la sortie sature, ce point est faussé.');
    set({ points: [...points.filter(p => Math.abs(p.f / S.gbf.f - 1) > 1e-3), { f: S.gbf.f, g, ph, ve: 2 * Math.hypot(...a), vs: 2 * Math.hypot(...b) }].sort((x, y) => x.f - y.f) }); get().save();
  },
}));
export const label = termLabel; bind(useStore.getState);
useStore.subscribe((s, o) => {
  if (quiet || (s.links === o.links && s.S === o.S && s.active === o.active && s.points === o.points)) return;
  if (alike(snap(s), snap(o))) return; // réécrit à l'identique : pas un geste
  const at = Date.now(), kind = s.S !== o.S ? 'S' : 'l', dt = at - last.at, was = last; last = { at, kind };
  const same = tick; if (!tick) { tick = true; queueMicrotask(() => { tick = false; }); }
  if (same || (kind === 'S' && was.kind === 'S' && dt < 600)) return;
  past.push(snap(o)); if (past.length > 100) past.shift(); next.length = 0; counts();
});
useStore.getState().load(ls.get('lesson', LESSONS[1].id));
// Bruit : l'écran vit sans relancer la simulation. Sert aussi à rendre la copie à la fin du temps.
if (typeof window !== 'undefined') setInterval(() => { const s = useStore.getState(); if (s.ctp && !s.ctp.res && Date.now() >= s.ctp.end) s.submitCtp(); if (!document.hidden && s.S.real?.on && s.res?.clean && !s.sui.stop && !s.res.wait) useStore.setState({ res: disturb(s.res, s.S) }); }, 220);
if (typeof window !== 'undefined') window.__efalab = useStore;
