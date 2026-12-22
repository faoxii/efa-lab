// Vérifications partagées : réparties sur plusieurs fichiers, que node --test lance en parallèle
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePanne, makeExo, gradeExo, suspects, LEVELS, KINDS } from '../src/engine/exam.js';
import { simulate, bodeCurve } from '../src/engine/bench.js';
import { term } from '../src/layout.js';
export const wires = l => l.map(([a, b, kind = 'wire', value], i) => ({ id: 'z' + i, a, b, kind, value }));
export const pannes = lv => test('Pannes, niveau ' + LEVELS[lv][0] + ' : visibles, désignables et réparables', () => {
  const types = {}; for (let n = 1000; n < 1050; n++) {
    const P = makePanne(n, lv), f = P.fault; types[f.t] = (types[f.t] || 0) + 1; for (const l of P.init.links) assert.ok(term(l.a) && term(l.b));
    const keys = suspects(P.init.links, P.modules).flatMap(g => g[1].map(x => x[0])); assert.ok(keys.includes(f.key), `${n}/${lv} ${f.t} ${f.key}`); assert.equal(new Set(keys).size, keys.length); assert.ok(f.why.length > 20);
    const bad = simulate(P.init.links, P.modules, P.init.S), ok = simulate(P.good, P.modules, { ...P.init.S, fault: null });
    assert.ok(!ok.chs.length ? Math.abs(ok.dmm - bad.dmm) > 0.1 * Math.abs(ok.dmm) : bad.chs.length !== ok.chs.length || ok.y.some((y, i) => y.some((v, j) => Math.abs(v - (bad.y[i][j] ?? 0)) > 0.05)), `${n}/${lv} invisible`);
  } assert.ok(Object.keys(types).length >= 4, JSON.stringify(types));
});

export const perfect = (E, v = 0) => { // copie d'un étudiant qui fait tout juste
  const S = { ...E.init.S, aux: E.ref.aux ?? 2, va: E.kind === 'pont' ? E.qs[0].a * 2 : 15 }, links = wires((E.variants || [E.links])[v]), b = { links, active: E.modules, S, v }, answers = Object.fromEntries(E.qs.map((q, i) => [i, q.m ? q.m(b) : q.a]));
  const points = E.bode ? bodeCurve(links, E.modules, S, 'ch2', 'ch1', E.f0 / 10, E.f0 * 10, true).filter((_, i) => i % 8 === 0) : []; return { ...b, answers, points };
};
export const ctp = i => { for (const k of KINDS[i]) test(`CTP ${k} : copie parfaite, copie blanche, montage faux`, () => {
  for (let n = 1; n <= 12; n++) {
    const E = makeExo(n, i, k); for (const [a, b] of E.links) assert.ok(term(a) && term(b), a + b); assert.ok(Math.abs(E.max - [7, 7, 6][i]) < 1e-9, 'barème ' + E.max);
    const c = perfect(E, E.variants ? 1 : 0), g = gradeExo(E, c); assert.ok(Math.abs(g.got - g.max) < 1e-9, n + JSON.stringify(g.items)); if (E.variants) assert.equal(gradeExo(E, perfect(E, 0)).items[0].got, E.wire);
    assert.equal(gradeExo(E, null).got, 0); const w = gradeExo(E, { ...c, links: c.links.filter(x => !['aop1:p6', 'bal:s1'].includes(x.a) && !['aop1:p6', 'bal:s1'].includes(x.b)) }); assert.ok(w.items[0].got < E.wire, 'montage faux accepté');
    for (const q of E.qs) assert.ok(isFinite(q.m ? q.m(c) : q.a), q.q);
  }
}); };
