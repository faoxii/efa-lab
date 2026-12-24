import test from 'node:test';
import assert from 'node:assert/strict';
import { makeExo, gradeExo, total } from '../src/engine/exam.js';
import { perfect } from './exam.shared.js';
test('CTP : autres barrettes acceptées, note sur 20', () => {
  const E = makeExo(3, 2, 'rep'), c = perfect(E), mv = { nc1a: 'nc2a', nc1b: 'nc2b' }, f = t => { const [m, p] = t.split(':'); return m + ':' + (mv[p] || p); }, links = c.links.map(l => ({ ...l, a: f(l.a), b: f(l.b) })); assert.equal(gradeExo(E, { ...c, links }).items[0].got, E.wire);
  const all = [0, 1, 2].map(i => { const e = makeExo(42, i); return gradeExo(e, perfect(e, e.variants ? 1 : 0)); }); assert.equal(total(all), 20); assert.equal(all.reduce((s, g) => s + g.max, 0), 20);
});
test('CTP pont : lecture arrondie acceptée, réponse un peu à côté à moitié, réponse fausse à zéro', () => {
  for (let n = 1; n <= 12; n++) {
    const E = makeExo(n, 1, 'pont').kind === 'pont' ? makeExo(n, 1, 'pont') : makeExo(n, 0, 'pont'), c = perfect(E), w = E.qs[2].a, A = E.qs[3].a;
    const got = (i, v) => gradeExo(E, { ...c, answers: { ...c.answers, [i]: v } }).items[i + 1].got;
    assert.equal(got(2, w * 50 / 53.5), 1.5); assert.equal(got(3, A * 53.5 / 50), 1.5); // 50 µV au lieu de 53,5, et le calcul qui en découle
    assert.equal(got(2, w * 1.15), 0.75); assert.equal(got(2, w * 1.3), 0); assert.equal(got(2, -w), 0); assert.equal(got(2, undefined), 0);
  }
});
