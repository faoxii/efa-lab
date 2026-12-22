import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate, defaults } from '../src/engine/bench.js';
import { disturb, ideal, rnd } from '../src/engine/real.js';
import { LESSONS, applySet } from '../src/engine/lessons.js';
const wires = l => l.map(([a, b, kind = 'wire', value], i) => ({ id: 'z' + i, a, b, kind, value })), L = id => LESSONS.find(l => l.id === id);
const go = (id, real, m = {}) => { const S = { ...applySet(defaults(), L(id)), real, ...m }; return simulate(wires(L(id).links), L(id).modules, S); };

test('Défauts réels : dispersion reproductible, mode commun non nul, décalage de sortie', () => {
  const R = seed => ({ on: true, tol: 0.05, seed }); assert.equal(go('noninv', R(7)).meas.ch2.vpp, go('noninv', R(7)).meas.ch2.vpp); assert.notEqual(go('noninv', R(7)).meas.ch2.vpp, go('noninv', R(8)).meas.ch2.vpp);
  const g = [...Array(40)].map((_, i) => { const r = go('noninv', R(i)); return r.meas.ch2.vpp / r.meas.ch1.vpp; }); assert.ok(Math.min(...g) > 9.9 && Math.max(...g) < 12.2 && Math.max(...g) - Math.min(...g) > 0.5, g.join());
  const cm = tol => { let s = 0; for (let i = 0; i < 20; i++) { const S = { ...applySet(defaults(), L('diff')), real: { on: true, tol, seed: i } }, r = simulate(wires(L('diff').links.map(l => l[1] === 'aop1:g3' ? [l[0], 'aop1:h_bnc1'] : l)), L('diff').modules, S); s += r.meas.ch2.vpp / r.meas.ch1.vpp / 20; } return s; };
  const a = cm(0.05), b = cm(0.01); assert.ok(a > 0.02 && a < 0.2, 'CM 5 % : ' + a); assert.ok(b < a / 3, `1 % : ${b}, 5 % : ${a}`);
  assert.ok(Math.abs(go('gbw', R(3)).meas.ch2.mean) > 0.02, 'décalage × 101');
});
test('Bruit et 50 Hz : présents, puis réduits par le moyennage', () => {
  const S = { ...applySet(defaults(), L('noninv')), real: { on: true, tol: 0.01, seed: 5 } }, r = simulate(wires(L('noninv').links), L('noninv').modules, S), e = S => { const d = disturb(r, S); let s = 0; d.y[1].forEach((v, i) => { s += (v - r.clean.y[1][i]) ** 2; }); return Math.sqrt(s / d.y[1].length); };
  const n = e(S), m = e({ ...S, scope: { ...S.scope, acq: 'avg', navg: 64 } }); assert.ok(n > 0.01 && n < 0.05, n); assert.ok(m < n / 4, `${m} / ${n}`); assert.ok(Math.hypot(...r.hum[1]) > 1e-3); assert.equal(disturb(r, ideal(S)), r);
});
test('Tirage : uniforme et sans corrélation entre numéros voisins', () => { const v = [...Array(2000)].map((_, i) => rnd(i, 'x')), m = v.reduce((a, b) => a + b) / 2000; assert.ok(Math.abs(m - 0.5) < 0.03); let c = 0; for (let i = 1; i < 2000; i++) c += (v[i] - 0.5) * (v[i - 1] - 0.5); assert.ok(Math.abs(c / 2000) < 0.006); });

