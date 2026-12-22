// Du câblage au circuit : fusionne les bornes reliées par un fil, puis pose les composants.
import { Circuit, OPAMPS, OPAMPS_LTSPICE } from './circuit.js';
import { acquire, waveform, bode, logspace, measure, phasor } from './acquire.js';
import { ideal, spread, flawed, MAINS } from './real.js';
import { SLOTS, POTS, term, isAop, endsOf } from '../layout.js';

export const SHUNT = 0.1; // résistance de l'entrée courant du multimètre
// cellule de pesée, d'après les relevés du TP1 sous 10 V : R0 = 1 kΩ, sc = 1,192 mV + 53,5 µV par rondelle
export const R0 = 1000, CELL = { zero: 1.192e-3 / 10, washer: 53.5e-6 / 10 }; // en V par volt d'alimentation
export const defaults = () => ({
  psu: true, mode: 'separate', standby: false, va: 15, vb: 15, fa: 0, fb: 0, ia: 3, ib: 3, aux: 2, auxI: false, icc: null, dmm: { fn: 'dcv', nul: null }, gbf: { z: 'hiz', duty: 0.5, sym: 0.5, on: true, shape: 'sine', f: 1000, amp: 1, offset: 0 }, washers: 0, models: 'real', real: { on: false, tol: 0.05, seed: 2468 }, fault: null,
  aop: { aop1: 'ua741', aop2: 'ua741', aop3: 'ua741' }, pots: {},
  scope: { tdiv: 2e-4, vdiv: { ch1: 0.5, ch2: 0.5, ch3: 5, ch4: 5 }, pos: { ch1: 0, ch2: 0, ch3: 0, ch4: 0 }, on: { ch1: true, ch2: true, ch3: true, ch4: true }, cpl: {}, inv: {}, probe: {}, vfine: {}, bw: {}, unit: {}, src: 'ch1', edge: 'up', level: 0, tpos: 0, tref: 'c', tfine: false, xy: false, zoom: false, tmode: 'auto', tcpl: 'dc', nrej: false, hfrej: false, hold: 4e-8, acq: 'normal', navg: 8, persist: 'off', ptime: 1, wint: 50, gint: 20, lang: 'fr', math: { on: false, op: 'sub', a: 'ch1', b: 'ch2', div: 1, pos: 0 }, curs: { mode: 'man', xu: 's', yu: 'base' }, meas: ['vpp:ch1', 'vpp:ch2'] },
});
// amplitude affichée par le 33220A : crête à crête, divisée par deux si le GBF croit débiter sur 50 Ω
export const vpp = g => g.amp * (g.z === '50' ? 1 : 2);
const key = id => { const [m] = id.split(':'); const n = term(id).net; return n === 'ref' ? 'ref' : m + '.' + n; };
export const modelOf = (S, m) => (S.models === 'ltspice' ? OPAMPS_LTSPICE : OPAMPS)[S.aop[m] || 'ua741'];
// Panne cachée S.fault : { t: 'cut', id } fil coupé, { t: 'comp', id, k } composant hors valeur (k = Infinity : coupé), { t: 'aop', m, stuck } AOP grillé.
// Un fil mal placé ou manquant se voit : il est directement dans le câblage.
const wiresOf = (links, S) => S?.fault?.t === 'cut' ? links.filter(l => l.id !== S.fault.id) : links;
const TOLC = 0.1, TOLP = 0.1;

const PSU = [['ap', 'am'], ['bp', 'bm'], ['cp', 'cm']];
// AL 936N (notice) : Tracking et Series relient le − de A au + de B ; Parallel met A et B en parallèle
export const psuJoins = S => S && ['tracking', 'series'].includes(S.mode) ? [['psu:am', 'psu:bp']] : S && S.mode === 'parallel' ? [['psu:ap', 'psu:bp'], ['psu:am', 'psu:bm']] : [];
export const psuSet = S => { const s = S.mode === 'series', t = S.mode === 'tracking', p = S.mode === 'parallel', on = !S.standby; return [{ on, v: S.va, lim: p ? 2 * S.ia : S.ia }, { on: on && !p, v: s || t ? S.va : S.vb, lim: s ? S.ia : S.ib }, { on: true, v: S.aux, lim: S.aux > 5.5 ? 1 : 3 }]; };
const shell = x => { const m = x.split(':')[0]; return isAop(m) ? m + '.gnd' : 'ref'; }; // masse d'une prise BNC
export function nets(links, S) {
  const P = new Map(); const find = k => { let r = k; while (P.has(r)) r = P.get(r); return r; };
  const join = (a, b) => { a = find(a); b = find(b); if (a === b) return; if (a === 'ref') P.set(b, a); else P.set(a, b); };
  for (const [a, b] of psuJoins(S)) join(key(a), key(b));
  for (const l of links) if (l.kind === 'wire') {
    join(key(l.a), key(l.b));
    // un câble coaxial BNC–BNC relie aussi les masses
    const A = term(l.a), B = term(l.b); if (A.kind === 'bnc' && B.kind === 'bnc') { join(shell(l.a), shell(l.b)); }
    if (l.c) join(shell(l.a), key(l.c)); // cordon BNC vers 2 bananes : la fiche noire est la tresse
  }
  const net = id => find(key(id)); net.k = find; return net;
}
export function components(links, active, S, net = nets(links, S)) {
  const out = [], F = S.fault?.t === 'comp' ? S.fault : null;
  // valeur réelle : marquage × dispersion, puis panne éventuelle
  const val = (id, type, v, key = id) => { const r = v * spread(S, key, type === 'C' ? TOLC : S.real?.tol ?? 0.05); return !F || F.id !== id ? r : type === 'R' ? (F.open ? 1e12 : r * F.k) : F.open ? 1e-15 : r * F.k; };
  for (const m of active) if (isAop(m)) {
    for (const [sid, s] of Object.entries(SLOTS)) if (s.type !== 'NC') out.push({ id: `${m}:${sid}`, type: s.type, v: val(`${m}:${sid}`, s.type, s.value), a: net(`${m}:${s.a}`), b: net(`${m}:${s.b}`) });
    for (const [id, p] of Object.entries(POTS)) { const x = Math.min(0.999, Math.max(0.001, S.pots?.[m]?.[id] ?? 0.5)); const w = net(`${m}:${id}w`), pv = p.v * spread(S, `${m}:${id}`, TOLP); out.push({ type: 'R', v: pv * x, a: net(`${m}:${id}a`), b: w }, { type: 'R', v: pv * (1 - x), a: w, b: net(`${m}:${id}b`) }); }
  }
  for (const l of links) if (l.kind !== 'wire') out.push({ id: l.id, type: l.kind, v: val(l.id, l.kind, l.value, [l.a, l.b].sort().join() + l.value), a: net(l.a), b: net(l.b), link: true });
  return out;
}
export function build(links, active, S, opt = {}) {
  links = wiresOf(links, S); const net = nets(links, S), c = new Circuit(); c.names.set('ref', -1);
  // un composant qui n'est relié à rien (îlot flottant) est écarté : il ne joue aucun rôle et rendrait la matrice singulière
  const comps = components(links, active, S, net), G = new Map(); const root = k => { while (G.has(k)) k = G.get(k); return k; };
  const tie = (a, b) => { a = root(a); b = root(b); if (a !== b) { if (a === 'ref') G.set(b, a); else G.set(a, b); } };
  for (const k of comps) tie(k.a, k.b);
  for (const m of active) { const t = isAop(m) ? ['p2', 'p3', 'p6', 'b_vp', 'b_vm'] : { psu: [], gbf: ['out'], scope: ['ch1', 'ch2', 'ch3', 'ch4'], bal: [], dmm: [] }[m]; for (const x of t) tie(net(`${m}:${x}`), 'ref'); if (m === 'psu') for (const [x, y] of PSU) tie(net('psu:' + x), net('psu:' + y)); if (m === 'dmm') { tie(net('dmm:v'), net('dmm:com')); tie(net('dmm:com'), 'ref'); for (const x of ['sv', 'scom', 'i']) tie(net('dmm:' + x), 'ref'); } if (m === 'bal') for (const x of ['vcc', 's1', 's2']) tie(net('bal:' + x), net('bal:gnd')); }
  if (active.includes('psu')) for (const [, y] of PSU) tie(net('psu:' + y), 'ref'); // fuite vers la terre (voir plus bas)
  const kept = [], isl = new Map(), iroot = k => { while (isl.has(k)) k = isl.get(k); return k; };
  for (const k of comps) { if (root(k.a) !== 'ref') continue; if (k.a !== k.b) kept.push(k); if (k.a === k.b) continue; if (k.type === 'R') c.r(k.a, k.b, k.v); else c.c(k.a, k.b, k.v); }
  const n = id => net(id), short = [], live = new Set(['ref']);
  const src = (id, f, rs, ac, name) => { const k = n(id); if (k === 'ref') { short.push(name); return; } c.v(k, 'ref', f, rs, ac, name); if (rs < 1) live.add(k); };
  const wave = waveform(S.gbf.on ? S.gbf : { ...S.gbf, shape: 'dc', offset: 0 });
  if (active.includes('psu') && S.psu) { 
    PSU.forEach(([p, m], i) => {
      const P = n('psu:' + p), M = n('psu:' + m), name = ['alim A', 'alim B', 'alim AUX'][i];
      const q = psuSet(S)[i]; if (!q.on) return;
      if (P === M) { short.push(name); return; }
      c.v(P, M, q.v, opt.rs?.[name] ?? 0.05, 0, name); live.add(P); live.add(M); const a = iroot(P), b = iroot(M); if (a !== b) isl.set(a, b);
    });
    // montage sans aucun lien avec la terre : son 0 V sert de référence ; une alim isolée du reste n'a qu'une fuite
    const amp = active.find(m => isAop(m) && live.has(n(m + ':b_vp'))), an = amp && live.has(n(amp + ':b_g0')) ? n(amp + ':b_g0') : n('psu:am');
    PSU.forEach(([, m]) => { if (iroot(n('psu:' + m)) !== iroot('ref')) c.r(n('psu:' + m), 'ref', 1e10); });
    if (live.has(an) && iroot(an) !== iroot('ref')) c.r(an, 'ref', 1e-3);
  }
  if (active.includes('gbf')) src('gbf:out', wave.fn, 50, opt.hum ? 0 : 1, 'GBF');
  if (active.includes('scope')) for (let i = 1; i < 5; i++) c.r(n('scope:ch' + i), 'ref', 1e6);
  if (active.includes('dmm') && root(net('dmm:v')) === 'ref') { const [p, q] = [n('dmm:v'), n('dmm:com')]; if (p !== q) { if (opt.ohm) c.v(p, q, 10, 1e4, 0, 'ohm'); else c.r(p, q, 1e7); } if (q !== 'ref') c.r(q, 'ref', 1e10);
    const [a, b, i] = [n('dmm:sv'), n('dmm:scom'), n('dmm:i')]; if (a !== b) c.r(a, b, 1e10); if (b !== 'ref') c.r(b, 'ref', 1e10); // entrées Sense : haute impédance
    if (i !== q) { c.r(i, q, SHUNT); if (['dmm:i', 'dmm:com'].every(t => links.some(l => endsOf(l).includes(t)))) kept.push({ type: 'R', a: i, b: q, v: SHUNT }); } }
  if (active.includes('bal') && root(net('bal:gnd')) === 'ref') { // R11 et R22 augmentent, R12 et R21 diminuent
    const e = CELL.zero + CELL.washer * S.washers, d = R0 * e, [V, G, a, b] = ['vcc', 'gnd', 's1', 's2'].map(t => n('bal:' + t));
    kept.push(...[[V, a, R0 - d], [a, G, R0 + d], [V, b, R0 + d], [b, G, R0 - d]].map(([x, y, v]) => ({ type: 'R', a: x, b: y, v })));
    c.r(V, a, R0 - d); c.r(a, G, R0 + d); c.r(V, b, R0 + d); c.r(b, G, R0 - d);
  }
  for (const m of active) if (isAop(m)) c.u(n(m + ':p3'), n(m + ':p2'), n(m + ':p6'), n(m + ':b_vp'), n(m + ':b_vm'), flawed(S, m, modelOf(S, m)), m).dead = [':b_vp', ':b_vm'].some(t => !live.has(n(m + t))) || iroot(n(m + ':b_vp')) !== iroot(n(m + ':b_vm'));
  if (S.fault?.t === 'aop') for (const u of c.U) if (u.name === S.fault.m) { if (S.fault.stuck) u.stuck = S.fault.stuck; else u.dead = true; }
  if (opt.hum) { c.v('secteur', 'ref', 0, 0, MAINS.v, 'secteur'); for (const m of active) if (isAop(m)) for (const p of ['p2', 'p3']) if (n(`${m}:${p}`) !== 'ref') c.c('secteur', n(`${m}:${p}`), MAINS.c); }
  // nœuds de mesure toujours connus du circuit
  for (const m of active) if (isAop(m)) for (const p of ['p2', 'p3', 'p6']) c.node(n(`${m}:${p}`));
  c.prepare(); return { c, net, wave, short, kept, iroot };
}
export function simulate(all, active, S) {
  const links = wiresOf(all, S);
  let rs = {}, B = build(links, active, S); const lims = Object.fromEntries(psuSet(S).map((q, i) => [['alim A', 'alim B', 'alim AUX'][i], q])), cur = {}, cc = {};
  for (let k = 0; k < 4; k++) { // limitation de courant : la sortie passe en régulation de courant
    B.c.dc(0); let again = false;
    B.c.V.forEach((v, j) => { const q = lims[v.name]; if (!q) return; const i = Math.abs(B.c.x[B.c.nn + j]); cur[v.name] = i; if (i > q.lim * 1.002 + 1e-6) { rs = { ...rs, [v.name]: Math.max(0.05, q.v / Math.max(q.lim, 1e-4) - (q.v / i - v.rs)) }; cc[v.name] = again = true; } });
    if (!again) break; B = build(links, active, S, { rs });
  }
  const { c, net, wave, short, iroot } = B;
  const has = active.includes('scope'), chs = has ? ['ch1', 'ch2', 'ch3', 'ch4'].filter(ch => all.some(l => l.a === 'scope:' + ch || l.b === 'scope:' + ch)) : []; // un câble coupé reste branché : trace plate
  const nodes = chs.map(ch => net('scope:' + ch)), sc = S.scope, span = sc.tdiv * 10;
  const gain = ch => (sc.inv?.[ch] ? -1 : 1) * (sc.probe?.[ch] || 1), src = chs.includes(sc.src) ? net('scope:' + sc.src) : null, gk = gain(sc.src); let bias = 0;
  if (src && (sc.cpl?.[sc.src] === 'AC' || ['ac', 'lf'].includes(sc.tcpl))) bias = acquire(c, wave, [], { span: wave.T, avg: [src, 'ref'] }).avg[0]; // couplage AC : le niveau se compte autour de la moyenne
  const trig = { node: src, level: sc.level / gk + bias, edge: gk < 0 ? (sc.edge === 'down' ? 'up' : 'down') : sc.edge, pos: Math.min(1, Math.max(0, ({ l: 0.1, r: 0.9 }[sc.tref] ?? 0.5) + sc.tpos / 10)) };
  const dmm = active.includes('dmm') ? [net(['dci', 'aci'].includes(S.dmm?.fn) ? 'dmm:i' : 'dmm:v'), net('dmm:com')] : [];
  const a = acquire(c, wave, nodes, { span, trig, avg: dmm });
  const res = { ...a, chs, warn: [] };
  chs.forEach((ch, i) => { const k = gain(ch); if (k !== 1) a.y[i] = a.y[i].map(v => v * k); }); // Inverser et facteur de sonde
  res.meas = Object.fromEntries(chs.map((ch, i) => [ch, measure(a.t, a.y[i])]));
  if (S.gbf.on) res.ph = Object.fromEntries(chs.map((ch, i) => [ch, phasor(a.t, a.y[i], S.gbf.f)]));
  chs.forEach((ch, i) => { if (S.scope.cpl?.[ch] === 'AC') { const m = res.meas[ch].mean; a.y[i] = a.y[i].map(v => v - m); res.meas[ch] = measure(a.t, a.y[i]); } }); res.y = a.y;
  if (active.includes('psu')) res.psu = ['alim A', 'alim B', 'alim AUX'].map((nm, i) => { const q = lims[nm], sh = short.includes(nm), lim = sh || !!cc[nm], I = sh ? q.lim : Math.min(cur[nm] || 0, q.lim), v = c.V.find(x => x.name === nm); return { u: sh ? 0 : v ? c.volt(v.a) - c.volt(v.b) : q.v, i: I, cc: lim }; });
  if (dmm.length) {
    res.dmm = a.avg[0] - a.avg[1]; res.dmmAc = Math.sqrt(Math.max(0, a.sq - res.dmm ** 2)); if (res.dmmAc < 2e-6) res.dmmAc = 0; res.dmmF = res.dmmAc > 1e-3 ? S.gbf.f : 0;
    if (['dci', 'aci'].includes(S.dmm?.fn)) { res.dmm /= SHUNT; res.dmmAc /= SHUNT; if (Math.abs(res.dmm) < 1e-9) res.dmm = 0; }
    if (['ohm', 'ohm4', 'cont'].includes(S.dmm?.fn)) { const o = build(links, active, { ...S, gbf: { ...S.gbf, on: false } }, { ohm: true }); if (dmm[0] === dmm[1]) res.ohm = 0; else { o.c.dc(0); const k = o.c.V.findIndex(v => v.name === 'ohm'), i = Math.abs(o.c.x[o.c.nn + k]), w4 = S.dmm.fn === 'ohm4', v = w4 ? o.c.v_(net('dmm:sv')) - o.c.v_(net('dmm:scom')) : o.c.v_(dmm[0]) - o.c.v_(dmm[1]); res.ohm = i < 1.2e-8 || (w4 && !['dmm:sv', 'dmm:scom'].every(t => links.some(l => endsOf(l).includes(t)))) ? Infinity : Math.abs(v / i); } }
  }
  if (S.real?.on) { // ronflement 50 Hz capté par les entrées, vu à travers le montage
    const T = [...nodes, ...dmm]; let H = T.map(() => [0, 0]); try { const h = build(links, active, S, { hum: true }).c; h.dc(0); H = h.ac(MAINS.f, T); } catch { /* montage instable au repos : pas de ronflement */ }
    res.hum = chs.map((ch, i) => H[i].map(v => v * gain(ch))); if (dmm.length) { const [p, q] = H.slice(-2); res.humDmm = Math.hypot(p[0] - q[0], p[1] - q[1]) / Math.SQRT2; }
    res.clean = { y: res.y, dmm: res.dmm, dmmAc: res.dmmAc, ohm: res.ohm };
  }
  for (const n of short) res.warn.push({ k: 'error', m: `Court-circuit : le + et le − de l'${n} sont reliés ensemble.` });
  c.V.forEach((v, k) => { const i = Math.abs(c.x[c.nn + k]); if (v.name !== 'GBF' && (i > 0.5 || cc[v.name])) res.warn.push({ k: 'error', m: `Court-circuit sur l'${v.name} : elle passe en limitation de courant (${i.toFixed(2).replace('.', ',')} A). Vérifie tes fils.` }); });
  for (const u of c.U) {
    const used = links.some(l => [l.a, l.b].some(t => [':p2', ':p3', ':p6'].some(p => t === u.name + p))); if (!used) continue; const nm = 'Maquette ' + u.name[3], G0 = c.v_(net(u.name + ':b_g0'));
    if (!u.powered) { const vp = c.volt(u.vp), vm = c.volt(u.vm); res.warn.push({ k: 'error', m: vp < vm - 1 ? `${nm} : +Vcc et −Vcc sont inversés.` : iroot(net(u.name + ':b_vp')) !== iroot(net(u.name + ':b_vm')) && S.psu && !S.standby && links.some(l => (l.a + l.b).includes('psu:b')) ? `${nm} : AOP non alimenté. Les deux alims ne sont pas reliées : il manque le fil entre le − de A et le + de B (ou passe en mode Tracking).` : `${nm} : AOP non alimenté${S.psu && S.standby ? ' : les sorties sont coupées, appuie sur Standby' : ' (il faut +15 V, 0 V et −15 V)'}.` }); }
    else if (net(u.name + ':b_vm') === net(u.name + ':b_g0')) res.warn.push({ k: 'error', m: `${nm} : −Vcc est à 0 V. Pour avoir −15 V, relie le − de A au + de B (pas les deux − ensemble).` });
    else { if (a.sat.includes(u.name)) res.warn.push({ k: 'warn', m: `${nm} : la sortie sature (${(u.hi - G0).toFixed(1).replace('.', ',')} V ou ${(u.lo - G0).toFixed(1).replace('.', ',')} V).` }); if (a.slew.includes(u.name)) res.warn.push({ k: 'info', m: `${nm} : sortie limitée par le slew rate (${String(+(u.m.sr / 1e6).toPrecision(2)).replace('.', ',')} V/µs).` }); }
    if (u.powered && iroot(net(u.name + ':b_g0')) !== iroot(net(u.name + ':b_vp'))) res.warn.push({ k: 'error', m: `${nm} : la masse (borne noire GND) n'est pas reliée au 0 V de l'alimentation.` });
  }
  if (S.gbf.on && S.gbf.z === '50' && active.includes('gbf')) res.warn.push({ k: 'info', m: 'GBF réglé pour une charge de 50 Ω : la tension réelle est le double de celle affichée. Passe Load sur High Z.' });
  if (!a.periodic) res.warn.push({ k: 'info', m: 'Le régime établi n\'est pas atteint : le signal évolue encore.' });
  if (S.gbf.on && S.gbf.shape !== 'dc' && span * S.gbf.f > 200) res.warn.push({ k: 'info', m: 'Trop de périodes à l\'écran : réduis la base de temps.' });
  return res;
}
export function bodeCurve(links, active, S, outCh, inCh, f1, f2, asIs = false) { // courbe théorique : composants à leur valeur marquée, sauf asIs
  if (!asIs) S = ideal(S);
  const { c, net } = build(links, active, { ...S, gbf: { ...S.gbf, on: false } });
  const pts = bode(c, net('scope:' + outCh), net('scope:' + inCh), logspace(f1, f2, 40)); pts.sat = c.saturated().map(u => u.name); return pts;
}
// Une liaison attendue est-elle réalisée ? (équivalence électrique : le chemin des fils n'a pas d'importance)
export function linkDone(L, net, comps) {
  const [a, b, kind = 'wire', v] = L, A = net(a), B = net(b); if (kind === 'wire') return A === B;
  return A !== B && comps.some(k => k.type === kind && Math.abs(k.v / v - 1) < 0.06 && ((k.a === A && k.b === B) || (k.a === B && k.b === A)));
}
