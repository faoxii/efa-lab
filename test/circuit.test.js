import test from 'node:test';
import assert from 'node:assert/strict';
import { Circuit, OPAMPS, OPAMPS_LTSPICE as LT } from '../src/engine/circuit.js';
import { acquire, waveform, measure, bode, logspace, phasor } from '../src/engine/acquire.js';

const near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * tol + 1e-12, `${m} : obtenu ${a}, attendu ${b} (±${tol * 100} %)`);
const mk = (build, w = waveform({}), model = OPAMPS.ua741) => { const c = new Circuit(); c.v('vp', 0, 15, 0.1); c.v('vm', 0, -15, 0.1); c.v('in', 0, w.fn, 0, 1); let k = 0; build(c, (p, n, o, m = model) => c.u(p, n, o, 'vp', 'vm', m, 'U' + (++k))); return c.prepare(); };
const fc = pts => { const g0 = pts[0].g; const i = pts.findIndex(p => p.g < g0 - 3.0103); const a = pts[i - 1], b = pts[i]; return a.f * (b.f / a.f) ** ((g0 - 3.0103 - a.g) / (b.g - a.g)); };

// ----- comparaison aux relevés LTspice du TP3 (préparation, tableaux 5 et 6) -----
const follower = (c, u) => { u('in', 'o', 'o'); };
const x101 = (c, u) => { c.r('n', 0, 1e3); c.r('n', 'o', 100e3); u('in', 'n', 'o'); };
for (const [id, g0, f0] of [['ua741', -0.087, 1.207e6], ['tl071', 0, 4.98e6]]) test('Bode suiveur LTspice ' + id, () => {
  const p = bode(mk(follower, undefined, LT[id]), 'o', 'in', logspace(1e3, 1e8, 60)); assert.ok(Math.abs(p[0].g - g0) < 0.01, 'G0 ' + p[0].g); near(fc(p), f0, 0.02, 'f0');
});
for (const [id, g0, f0, tol] of [['ua741', 34.02, 23.8e3, 0.02], ['tl071', 40.08, 49.24e3, 0.02], ['op27', 40.09, 84.77e3, 0.06]]) test('Bode ×101 LTspice ' + id, () => {
  const p = bode(mk(x101, undefined, LT[id]), 'o', 'in', logspace(10, 1e7, 60)); assert.ok(Math.abs(p[0].g - g0) < 0.05, 'G0 ' + p[0].g); near(fc(p), f0, tol, 'f0');
});
for (const [id, f, amp, sr] of [['ua741', 100e3, 1, 0.33], ['op27', 700e3, 1, 3.2], ['tl071', 400e3, 10, 13]]) test('Slew rate LTspice ' + id, () => {
  const w = waveform({ f, amp }); const c = mk(follower, w, LT[id]); const a = acquire(c, w, ['o'], { span: 2 / f, trig: { node: 'in', level: 0, edge: 'up', pos: 0 } });
  let s = 0; for (let i = 1; i < a.t.length; i++) s = Math.max(s, Math.abs(a.y[0][i] - a.y[0][i - 1]) / (a.t[i] - a.t[i - 1])); near(s / 1e6, sr, 0.03, 'pente V/µs');
});

// ----- formules du cours -----
test('Passe-bas 1er ordre : Bode et t95 = 3RC', () => {
  const R = 3300, C = 120e-9, w = waveform({ shape: 'square', f: 100, amp: 5 });
  const lp = (c, u) => { c.r('in', 'n', R); c.r('n', 'o', R); c.c('n', 'o', C); u('0', 'n', 'o'); };
  const c = mk(lp, w); near(fc(bode(c, 'o', 'in', logspace(1, 1e5, 60))), 1 / (2 * Math.PI * R * C), 0.01, 'fc');
  const a = acquire(c, w, ['o'], { span: 5e-3, trig: { node: 'in', level: 0, edge: 'up', pos: 0 } }); const y = a.y[0]; const i = y.findIndex(v => v < 5 - 9.5); near(a.t[i], 3 * R * C, 0.01, 't95');
});
test('Sallen-Key : ω0, Q et dépassement', () => {
  const R1 = 1e3, R2 = 1.1e3, C1 = 100e-9, C2 = 1.5e-6, w0 = 1 / Math.sqrt(R1 * R2 * C1 * C2), m = C1 * (R1 + R2) * w0 / 2;
  const w = waveform({ shape: 'square', f: 20, amp: 0.5 });
  const c = mk((c, u) => { c.r('in', 'a', R1); c.c('a', 'o', C2); c.r('a', 'b', R2); c.c('b', 0, C1); u('b', 'o', 'o'); }, w, { ...OPAMPS.ua741, rout: 1 });
  const p = bode(c, 'o', 'in', [w0 / 2 / Math.PI])[0]; near(10 ** (p.g / 20), 1 / (2 * m), 0.02, 'Q'); assert.ok(Math.abs(p.ph + 90) < 2, 'phase ' + p.ph);
  const a = acquire(c, w, ['o'], { span: 20e-3, trig: { node: 'in', level: 0, edge: 'up', pos: 0 } }); near(measure(a.t, a.y[0]).max, 0.5 + Math.exp(-Math.PI * m / Math.sqrt(1 - m * m)), 0.01, 'dépassement');
});
test('Mesure temporelle = Bode', () => {
  const f = 1000, w = waveform({ f, amp: 1 }); const c = mk((c, u) => { c.r('in', 'n', 3300); c.r('n', 'o', 3300); c.c('n', 'o', 120e-9); u('0', 'n', 'o'); }, w);
  const a = acquire(c, w, ['in', 'o'], { span: 5e-3, trig: { node: 'in', level: 0, edge: 'up', pos: 0 } }); const i = phasor(a.t, a.y[0], f), o = phasor(a.t, a.y[1], f);
  near(20 * Math.log10(Math.hypot(...o) / Math.hypot(...i)), bode(c, 'o', 'in', [f])[0].g, 0.005, 'gain');
});
test('Saturation de l\'inverseur', () => { const w = waveform({ f: 100, amp: 2 }); const c = mk((c, u) => { c.r('in', 'n', 1e3); c.r('n', 'o', 1e4); u('0', 'n', 'o'); }, w); const a = acquire(c, w, ['o'], { span: 0.02, trig: null }); const M = measure(a.t, a.y[0]); near(M.max, 13.5, 0.03); near(M.min, -13.5, 0.03); assert.deepEqual(a.sat, ['U1']); });
test('Schmitt inverseur et non-inverseur : seuils', () => {
  const R1 = 1e3, R2 = 1e4, w = waveform({ shape: 'triangle', f: 5, amp: 10 }), M = { ...OPAMPS.ua741, rout: 1 };
  { // non-inverseur
    const c = mk((c, u) => { c.r('in', 'p', R1); c.r('p', 'o', R2); u('p', '0', 'o'); }, w, M);
    const a = acquire(c, w, ['in', 'o'], { span: 0.4, trig: null }); const [x, y] = a.y; const th = []; for (let i = 1; i < x.length; i++) if (y[i - 1] * y[i] < 0) th.push(x[i]); assert.ok(th.length >= 2); for (const v of th) assert.ok(Math.abs(Math.abs(v) - 13.5 * R1 / R2) < 0.08, 'seuil ' + v); // 1 pas = 67 mV
  }
  const c = mk((c, u) => { c.r('p', 0, R1); c.r('p', 'o', R2); u('p', 'in', 'o'); }, w, M); const a = acquire(c, w, ['in', 'o'], { span: 0.4, trig: null }); const [x, y] = a.y; const th = []; for (let i = 1; i < x.length; i++) if (y[i - 1] * y[i] < 0) th.push([x[i], y[i]]); assert.ok(th.length >= 2); for (const [v, s] of th) { near(Math.abs(v), 13.5 * R1 / (R1 + R2), 0.04, 'seuil inv'); assert.ok(v * s < 0); }
});
test('Comparateur : montée limitée par le slew rate', () => { const w = waveform({ shape: 'square', f: 100, amp: 5 }); const c = mk((c, u) => { u('in', '0', 'o'); }, w); const a = acquire(c, w, ['o'], { span: 100e-6, trig: { node: 'in', level: 0, edge: 'up', pos: 0.1 } }); const M = measure(a.t, a.y[0]); near(M.vpp, 27, 0.02); const i = a.y[0].findIndex(v => v >= 13.4); near(a.t[i] - a.trigAt, 54e-6, 0.03, 'durée'); });
test('Ampli d\'instrumentation', () => {
  const c = mk((c, u) => { c.v('a', 0, 7.5045); c.v('b', 0, 7.4955); u('a', 'n1', 'o1'); u('b', 'n2', 'o2'); c.r('n1', 'A', 1e3); c.r('n2', 'A', 1e3); c.r('n1', 'o1', 1e5); c.r('n2', 'o2', 1e5); c.r('o2', 'm', 1e3); c.r('m', 'o', 1e4); c.r('o1', 'q', 1e3); c.r('q', 0, 1e4); u('q', 'm', 'o'); });
  c.dc(0); near(c.v_('o'), 0.009 * 101 * 10, 0.01);
});
test('AOP non alimenté : pas de sortie', () => { const c = new Circuit(); c.v('in', 0, 1); c.u('in', 'o', 'o', 'vp', 'vm', OPAMPS.ua741); c.r('o', 0, 1e4); c.prepare().dc(0); assert.ok(Math.abs(c.v_('o')) < 0.01); });
