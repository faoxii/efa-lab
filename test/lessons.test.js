import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, applySet, answer, check } from '../src/engine/lessons.js';
import { simulate, defaults, nets, components, linkDone, bodeCurve } from '../src/engine/bench.js';
import { term } from '../src/layout.js';
const L = id => LESSONS.find(l => l.id === id);
const links = l => l.links.map(([a, b, kind = 'wire', value]) => ({ a, b, kind, value }));
const run = (id, mod = {}, lk) => { const l = L(id); let S = applySet(defaults(), l); S = { ...S, ...mod, gbf: { ...S.gbf, ...mod.gbf }, scope: { ...S.scope, ...mod.scope } }; return { S, l, k: lk || links(l), r: simulate(lk || links(l), l.modules, S) }; };
const ok = (id, i, v, m = 'real') => assert.ok(check(L(id).qs[i], v, m), `${id} Q${i + 1} (${m}) : simulé ${v}, attendu ${answer(L(id).qs[i], m)}`);
const cross = (t, y, lv, dir) => { for (let i = 1; i < y.length; i++) if (dir * (y[i - 1] - lv) < 0 && dir * (y[i] - lv) >= 0) return t[i]; };
const fcs = p => { const m = Math.max(...p.map(q => q.g)) - 3.01; const o = []; for (let i = 1; i < p.length; i++) if ((p[i - 1].g - m) * (p[i].g - m) < 0) o.push(p[i - 1].f * (p[i].f / p[i - 1].f) ** ((m - p[i - 1].g) / (p[i].g - p[i - 1].g))); return o; };

for (const l of LESSONS) test('Leçon ' + l.id + ' : solution valide, sans alerte', () => {
  for (const [a, b] of l.links) { assert.ok(term(a), a); assert.ok(term(b), b); }
  const S = applySet(defaults(), l), k = links(l), n = nets(k), c = components(k, l.modules, S, n); for (const x of l.links) assert.ok(linkDone(x, n, c), 'liaison ' + x);
  const t0 = performance.now(), r = simulate(k, l.modules, S); assert.ok(performance.now() - t0 < 400, 'trop lent'); const bad = r.warn.filter(w => w.k === 'error' || (w.k === 'warn' && !['comp', 'schmitt'].includes(l.id))); assert.deepEqual(bad, []);
});
test('Réponses : statique', () => {
  let r = run('suiveur').r; ok('suiveur', 0, r.meas.ch2.vpp / r.meas.ch1.vpp);
  r = run('inverseur').r; ok('inverseur', 0, -r.meas.ch2.vpp / r.meas.ch1.vpp); assert.ok(!run('inverseur', { gbf: { amp: 1.25 } }).r.sat.length); assert.ok(run('inverseur', { gbf: { amp: 1.45 } }).r.sat.length);
  r = run('noninv').r; const g = r.meas.ch2.vpp / r.meas.ch1.vpp; ok('noninv', 0, g); ok('noninv', 1, 20 * Math.log10(g));
  r = run('diff').r; ok('diff', 0, r.meas.ch2.vpp / r.meas.ch1.vpp);
  r = run('diff', {}, links(L('diff')).map(k => k.b === 'aop1:g3' ? { ...k, b: 'aop1:h_bnc1' } : k)).r; ok('diff', 1, r.meas.ch2.vpp / r.meas.ch1.vpp);
});
test('Réponses : pesée et instrumentation', () => {
  const a = run('pesee').r.dmm, b = run('pesee', { washers: 10 }).r.dmm; ok('pesee', 1, a * 1e3); ok('pesee', 2, (b - a) * 1e5); ok('pesee', 0, run('pesee', {}, links(L('pesee')).map(k => k.b === 'bal:s2' ? { ...k, b: 'psu:am' } : k)).r.dmm);
  const c = run('instru').r.dmm, d = run('instru', { washers: 15 }).r; ok('instru', 0, c / a / 1.5); ok('instru', 1, (d.dmm - c) / 15 * 1e3); assert.equal(d.sat.length, 0);
  assert.ok(run('instru', {}, [...links(L('instru')), { a: 'aop1:nc1a', b: 'aop1:g1', kind: 'wire' }]).r.sat.length >= 2, 'point A à la masse : saturation');
});
for (const m of ['real', 'ltspice']) test('Réponses : fréquentiel (' + m + ')', () => {
  const B = (id, f1, f2) => { const { k, l, S } = run(id, { models: m }); return bodeCurve(k, l.modules, S, 'ch2', 'ch1', f1, f2); };
  ok('pb1', 0, fcs(B('pb1', 40, 4000))[0], m); const sk = B('sk', 40, 4000), q = sk.reduce((a, b) => Math.abs(b.ph + 90) < Math.abs(a.ph + 90) ? b : a); ok('sk', 0, q.f, m); ok('sk', 1, 10 ** (q.g / 20), m);
  const p = fcs(B('pbande', 1, 1e5)); ok('pbande', 0, p[0], m); ok('pbande', 1, p[1] / 1e3, m); const g = B('gbw', 100, 1e6), f = fcs(g)[0]; ok('gbw', 0, f / 1e3, m); ok('gbw', 1, f * 10 ** (g[0].g / 20) / 1e6, m);
});
for (const m of ['real', 'ltspice']) test('Réponses : temporel (' + m + ')', () => {
  [['ua741', {}], ['op27', { f: 7e5 }], ['tl071', { f: 4e5, amp: 10 }]].forEach(([id, g], i) => { const { r } = run('slew', { models: m, aop: { aop1: id }, gbf: g, scope: { tdiv: 2e-6 } }); let s = 0; const y = r.y[1]; for (let j = 5; j < y.length; j++) s = Math.max(s, Math.abs(y[j] - y[j - 5]) / (r.t[j] - r.t[j - 5])); ok('slew', i, s / 1e6, m); });
  let r = run('indicielle', { models: m }).r; const M1 = r.meas.ch2, t95 = cross(r.t, r.y[1], M1.min + 0.05 * M1.vpp, -1) - r.trigAt; ok('indicielle', 0, t95 * 1e3, m); ok('indicielle', 1, t95 / 3 * 1e3, m);
  r = run('comp', { models: m, scope: { edge: 'down', tpos: -4 } }).r; const i0 = r.t.findIndex(t => t >= r.trigAt); ok('comp', 0, (cross(r.t.slice(i0), r.y[2].slice(i0), 0, 1) - r.trigAt) * 1e3, m);
  r = run('comp', { models: m, scope: { src: 'ch3', tdiv: 2e-5 } }).r; const Y = r.y[2], hi = Math.max(...Y), lo = Math.min(...Y); ok('comp', 1, (cross(r.t, Y, hi - 0.05, 1) - cross(r.t, Y, lo + 0.05, 1)) * 1e6, m);
  r = run('schmitt', { models: m }).r; const [x, y] = r.y; for (let i = 1; i < y.length; i++) if (y[i - 1] * y[i] < 0) ok('schmitt', y[i] > 0 ? 0 : 1, x[i], m);
});
test('Alertes de câblage', () => {
  const k = links(L('suiveur')); const w = kk => run('suiveur', {}, kk).r.warn.map(x => x.m).join('|');
  assert.match(w(k.filter(l => l.b !== 'aop1:b_vp')), /non alimenté/); assert.match(w([...k, { a: 'psu:ap', b: 'psu:am', kind: 'wire' }]), /Court-circuit/);
  assert.match(w([...k, { a: 'psu:ap', b: 'psu:bm', kind: 'wire' }]), /Court-circuit/); assert.match(w(k.map(l => l.a === 'psu:ap' ? { ...l, a: 'psu:bm' } : l.a === 'psu:bm' ? { ...l, a: 'psu:ap' } : l)), /inversés/);
  assert.match(w(k.filter(l => l.b !== 'psu:bp')), /il manque le fil/); assert.match(w(k.map(l => l.b === 'psu:bp' ? { ...l, b: 'psu:bm' } : l)), /pas les deux − ensemble/);
});
test('Alimentation : modes et limite de courant', () => {
  const k = links(L('suiveur')), nb = k.filter(l => l.b !== 'psu:bp');
  assert.deepEqual(run('suiveur', { mode: 'tracking', vb: 3 }, nb).r.warn, []); assert.match(run('suiveur', { standby: true }).r.warn.map(w => w.m).join(), /Standby/);
  const s = [{ a: 'psu:ap', b: 'dmm:v', kind: 'wire' }, { a: 'psu:am', b: 'dmm:com', kind: 'wire' }], S = { ...defaults(), ia: 1 };
  let r = simulate([...s, { a: 'psu:ap', b: 'bal:vcc', kind: 'wire' }, { a: 'psu:am', b: 'bal:gnd', kind: 'wire' }], ['psu', 'dmm', 'bal'], S); assert.ok(Math.abs(r.dmm - 15) < 0.01); assert.ok(Math.abs(r.psu[0].i - 15 / 1000) < 1e-3);
  r = simulate([...s, { a: 'psu:ap', b: 'psu:am', kind: 'wire' }], ['psu', 'dmm'], S); assert.equal(r.psu[0].i, 1); assert.equal(r.psu[0].u, 0); assert.ok(r.psu[0].cc);
  r = simulate([{ a: 'psu:ap', b: 'dmm:v', kind: 'wire' }, { a: 'psu:bm', b: 'dmm:com', kind: 'wire' }], ['psu', 'dmm'], { ...S, mode: 'series', va: 20 }); assert.ok(Math.abs(r.dmm - 40) < 0.01);
  r = simulate([{ a: 'psu:ap', b: 'aop1:r3a', kind: 'wire' }, { a: 'psu:am', b: 'aop1:r3b', kind: 'wire' }], ['aop1', 'psu'], { ...S, ia: 0.005 }); assert.ok(Math.abs(r.psu[0].i - 0.005) < 1e-4 && Math.abs(r.psu[0].u - 5) < 0.1, JSON.stringify(r.psu[0]));
});
test('Multimètre : ohmmètre et alternatif', () => {
  const o = (a, b, S = {}) => simulate([{ a, b: 'dmm:v', kind: 'wire' }, { a: b, b: 'dmm:com', kind: 'wire' }], ['aop1', 'bal', 'dmm', 'gbf'], { ...defaults(), dmm: { fn: 'ohm' }, ...S });
  assert.ok(Math.abs(o('bal:vcc', 'bal:gnd').ohm - 1000) < 0.5); assert.ok(Math.abs(o('bal:s1', 'bal:gnd').ohm - 750) < 0.5); assert.ok(Math.abs(o('aop1:r1a', 'aop1:r1b').ohm - 1e4) < 5); assert.equal(o('aop1:r1a', 'aop1:nc1a').ohm, Infinity);
  const r = o('gbf:out', 'aop1:b_g1', { dmm: { fn: 'acv' } }); void r;
  const q = simulate([{ a: 'gbf:out', b: 'aop1:bnc1', kind: 'wire' }, { a: 'aop1:h_bnc1', b: 'dmm:v', kind: 'wire' }, { a: 'aop1:g1', b: 'dmm:com', kind: 'wire' }], ['aop1', 'gbf', 'dmm'], defaults()); assert.ok(Math.abs(q.dmmAc - Math.SQRT1_2) < 1e-3, q.dmmAc);
});

test('Cellule : les 16 relevés du TP1 sous 10 V', () => {
  [1.191, 1.245, 1.3, 1.354, 1.4, 1.461, 1.515, 1.568, 1.62, 1.674, 1.728, 1.781, 1.835, 1.886, 1.939, 1.994].forEach((v, n) => { const m = run('pesee', { washers: n }).r.dmm * 1e3; assert.ok(Math.abs(m - v) < 0.008, `${n} rondelles : ${m} au lieu de ${v}`); });
});
test('Cellule : alimentée par l\'autre diagonale, elle répond pareil', () => {
  const k = [['psu:ap', 'bal:s1'], ['psu:am', 'bal:s2'], ['dmm:v', 'bal:vcc'], ['dmm:com', 'bal:gnd']].map(([a, b]) => ({ a, b, kind: 'wire' })), f = washers => Math.abs(run('pesee', { washers }, k).r.dmm); assert.ok(Math.abs(f(15) - f(0) - 0.8025e-3) < 5e-6, f(15) - f(0));
});
