import test from 'node:test';
import assert from 'node:assert/strict';
import { makeExo, gradeExo, total } from '../src/engine/exam.js';
import { perfect } from './exam.shared.js';
test('CTP : autres barrettes acceptées, note sur 20', () => {
  const E = makeExo(3, 2, 'rep'), c = perfect(E), mv = { nc1a: 'nc2a', nc1b: 'nc2b' }, f = t => { const [m, p] = t.split(':'); return m + ':' + (mv[p] || p); }, links = c.links.map(l => ({ ...l, a: f(l.a), b: f(l.b) })); assert.equal(gradeExo(E, { ...c, links }).items[0].got, E.wire);
  const all = [0, 1, 2].map(i => { const e = makeExo(42, i); return gradeExo(e, perfect(e, e.variants ? 1 : 0)); }); assert.equal(total(all), 20); assert.equal(all.reduce((s, g) => s + g.max, 0), 20);
});
