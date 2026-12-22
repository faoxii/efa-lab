import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, delay, mathWave } from '../src/engine/meas.js';
import { simulate, defaults } from '../src/engine/bench.js';
import * as psu from '../src/faces/psu.js';
import * as scope from '../src/faces/scope.js';
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ''} ${a} au lieu de ${b}`);
const N = 4000, t = Array.from({ length: N + 1 }, (_, i) => i / N * 4e-3), sin = (A, off = 0, ph = 0) => t.map(x => off + A * Math.sin(2 * Math.PI * 1e3 * x + ph));
const W = (a, b, kind = 'wire', value) => ({ a, b, kind, value }), sc = p => ({ ...defaults(), ...p });

test('Mesures : sinus 1 kHz, 1 V crête, décalé de 0,5 V', () => {
  const a = analyse(t, sin(1, 0.5), 2e-3); near(a.vpp, 2, 1e-3); near(a.f, 1e3, 0.5); near(a.meanN, 0.5, 1e-3); near(a.acN, Math.SQRT1_2, 1e-3); near(a.rmsN, Math.sqrt(0.75), 1e-3); near(a.rise, 2 * Math.asin(0.8) / (2 * Math.PI * 1e3), 2e-6); near(a.duty, 50, 0.2);
});
test('Mesures : créneau 25 % avec dépassement', () => {
  const y = t.map(x => { const p = (x * 1e3) % 1; return p < 0.25 ? 3 + (p < 0.02 ? 0.3 : 0) : 0; }), a = analyse(t, y, 2e-3); near(a.top, 3, 0.05, 'Top'); near(a.base, 0, 0.05, 'Base'); near(a.duty, 25, 0.3); near(a.over, 10, 1, 'Dépassement'); near(a.pw, 0.25e-3, 2e-6); near(a.max, 3.3, 1e-9);
});
test('Retard et phase : la source 2 en retard donne une valeur positive', () => { const d = delay(analyse(t, sin(1), 2e-3), analyse(t, sin(1, 0, -Math.PI / 4), 2e-3)); near(d.v, 0.125e-3, 1e-6); });
test('Signal nul : pas de front, pas de plantage', () => { const a = analyse(t, t.map(() => 0)); assert.equal(a.f, null); assert.equal(a.vpp, 0); assert.equal(analyse([], []), null); });
test('Math : dérivée et intégrale', () => { const d = mathWave('diff', t, sin(1)); near(Math.max(...d), 2 * Math.PI * 1e3, 10); const i = mathWave('int', t, sin(1)); near(Math.max(...i), 1 / (Math.PI * 1e3), 1e-6); });

test('Alim : le gros bouton et le fin sont indépendants', () => {
  let S = { va: 15, vb: 15, fa: 0, fb: 0 }; const st = { get S() { return S; }, patch: p => { S = { ...S, ...p }; } };
  for (let i = 0; i < 4; i++) psu.turn(st, 'fa', 1); near(S.fa, 0.2, 1e-9); near(S.va, 15.2, 1e-9);
  psu.turn(st, 'va', 6); near(S.fa, 0.2, 1e-9, 'fin'); near(S.va, 18.2, 1e-9); psu.turn(st, 'va', -99); near(S.va, 0.2, 1e-9); near(S.fa, 0.2, 1e-9); psu.turn(st, 'fa', 99); near(S.fa, 0.5, 1e-9); assert.equal(S.vb, 15);
});
test('Multimètre : courant, Ω 4 fils', () => {
  const act = ['aop1', 'psu', 'dmm'], r = [W('psu:ap', 'dmm:i'), W('dmm:com', 'aop1:p2'), W('aop1:p2', 'aop1:p6', 'R', 1000), W('aop1:p6', 'psu:am')];
  near(simulate(r, act, sc({ dmm: { fn: 'dci' } })).dmm, 15 / 1000.1, 2e-5);
  const o = [W('dmm:v', 'aop1:p2'), W('dmm:com', 'aop1:p6'), W('aop1:p2', 'aop1:p6', 'R', 1000)], q = [W('dmm:sv', 'aop1:p2'), W('dmm:scom', 'aop1:p6')];
  near(simulate(o, ['aop1', 'dmm'], sc({ dmm: { fn: 'ohm' } })).ohm, 1000, 0.5); near(simulate([...o, ...q], ['aop1', 'dmm'], sc({ dmm: { fn: 'ohm4' } })).ohm, 1000, 0.5); assert.equal(simulate(o, ['aop1', 'dmm'], sc({ dmm: { fn: 'ohm4' } })).ohm, Infinity);
});
test('Oscilloscope : inversion, sonde 10:1, couplage AC et déclenchement', () => {
  const act = ['gbf', 'scope'], l = [W('gbf:out', 'scope:ch1')], run = (p, g) => { const S = sc({}); return simulate(l, act, { ...S, gbf: { ...S.gbf, ...g }, scope: { ...S.scope, ...p } }); };
  near(run({ probe: { ch1: 10 } }).meas.ch1.vpp, 20, 0.05); const v0 = r => { const i = r.t.findIndex(x => x >= r.trigAt); return [r.y[0][i], r.y[0][i + 5] - r.y[0][i]]; };
  let [a, d] = v0(run({ inv: { ch1: true }, level: 0.5 })); near(a, 0.5, 0.05); assert.ok(d > 0, 'front montant à l\'écran'); [a, d] = v0(run({ cpl: { ch1: 'AC' } }, { offset: 3 })); near(a, 0, 0.05); assert.ok(d > 0);
  assert.equal(run({ level: 9 }).triggered, false);
});
test('Oscilloscope : chaque menu se construit, dans les deux langues, et chaque touche répond', () => {
  const S0 = defaults(); for (const lang of ['fr', 'en']) for (const menu of ['ch1', 'probe:ch1', 'meas', 'mset', 'mclr', 'trig', 'mode', 'curs', 'cunit', 'horiz', 'acq', 'disp', 'math', 'save', 'help', 'auto', null]) for (const type of ['vpp', 'del']) {
    const s = { S: { ...S0, scope: { ...S0.scope, lang } }, sui: { menu, src: 'ch1', src2: 'ch2', type, cur: 'x1', pop: null, ent: null, ghosts: [] }, cursors: null, res: simulate([W('gbf:out', 'scope:ch1')], ['gbf', 'scope'], S0), setSui() {}, setCursors() {}, scope() {}, say() {}, refresh() {} };
    const K = scope.menuOf(s)[1]; assert.ok(K.length <= 6, menu); K.forEach((k, i) => { if (k && !k.act) scope.act(s, 's' + i); }); scope.turn(s, 'entry', 1);
  }
  for (const m in scope.MEAS) if (m !== 'snap') assert.equal(typeof scope.value({ S: S0, sui: {}, res: simulate([W('gbf:out', 'scope:ch1')], ['gbf', 'scope'], S0) }, m + ':ch1'), 'string');
});
