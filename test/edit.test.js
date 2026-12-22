import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { useStore } from '../src/state.js';
import { replug, fits, full } from '../src/layout.js';
import { bodeXlsx, STEPS } from '../src/engine/xlsx.js';
const g = () => useStore.getState(), wait = ms => new Promise(r => setTimeout(r, ms)), P = async (...a) => { for (const x of a) g().pick(x); await wait(40); };
test('Annuler et refaire : câbles, réglages groupés, remise à zéro', async () => {
  g().load('suiveur', true); await wait(40); const n0 = g().links.length; assert.equal(g().nUndo, 0);
  await P('aop1:p6', 'aop1:p2'); await P('aop1:b_in1', 'aop1:b_in2'); assert.equal(g().links.length, n0 + 2); g().undo(); assert.equal(g().links.length, n0 + 1); g().undo(); assert.equal(g().links.length, n0); g().redo(); g().redo(); assert.equal(g().links.length, n0 + 2);
  const f = g().S.gbf.f; for (const k of [2, 3, 4]) { g().gbf({ f: f * k }); await wait(25); } g().undo(); assert.equal(g().S.gbf.f, f); assert.equal(g().links.length, n0 + 2);
  await wait(40); g().answer(0, 42); g().reset(); assert.equal(g().links.length, n0); g().undo(); assert.equal(g().links.length, n0 + 2); assert.equal(g().answers[0], 42);
  await wait(40); g().load('libre', true); assert.equal(g().nUndo, 0);
});
test('Alimenter la maquette ne compte que pour un geste', async () => { g().load('libre', true); await wait(40); g().power(); await wait(40); assert.ok(g().links.length > 2); g().undo(); assert.equal(g().links.length, 0); });
test('Déplacer une fiche garde le même câble', async () => {
  g().load('libre', true); await P('gbf:out', 'scope:ch1'); const l = g().links[0]; g().startMove(l.id, 'b'); assert.equal(fits(g(), 'scope:ch2'), true); assert.equal(fits(g(), 'aop1:b_in1'), false); assert.equal(fits(g(), 'aop1:p2'), false);
  g().pick('aop1:p2'); assert.ok(g().move); g().pick('scope:ch2'); assert.equal(g().move, null); assert.deepEqual([g().links[0].id, g().links[0].b], [l.id, 'scope:ch2']); assert.ok(full('scope:ch2', g().links));
  const y = { a: 'gbf:out', b: 'aop1:b_in1', c: 'aop1:b_g1', kind: 'wire' }; assert.equal(replug(y, 'c', 'aop1:b_g2').l.c, 'aop1:b_g2'); assert.ok(replug(y, 'c', 'aop1:b_in1').err); assert.ok(replug(y, 'a', 'aop1:p2').err);
});
test('Prises éclairées', async () => { g().load('libre', true); await P('aop1:p2'); assert.equal(fits(g(), 'aop1:p6'), true); assert.equal(fits(g(), 'scope:ch1'), false); useStore.setState({ pending: null }); assert.equal(fits(g(), 'aop1:p6'), null); });
test('Changer la valeur remplace le composant', async () => { g().load('libre', true); useStore.setState({ tool: { ...g().tool, kind: 'R' } }); await P('aop1:p2', 'aop1:p6'); const id = g().links[0].id; g().revalue(id, 4700); assert.equal(g().links[0].value, 4700); assert.notEqual(g().links[0].id, id); useStore.setState({ tool: { ...g().tool, kind: 'wire' } }); });
test('Un point de Bode garde Ve et Vs crête à crête', async () => {
  g().load('libre', true); await P('gbf:out', 'scope:ch1'); await P('gbf:out2', 'scope:ch2'); g().compute(); g().scope({ on: { ...g().S.scope.on, ch1: true, ch2: true } }); g().gbf({ on: true, shape: 'sine' }); g().compute(); g().note(); const p = g().points[0]; assert.ok(p, g().toast); assert.ok(Math.abs(p.ve / g().res.meas.ch1.vpp - 1) < 0.1, p.ve + ' / ' + g().res.meas.ch1.vpp);
});
test('Export Excel', () => {
  const pts = [10, 100, 1000, 1e4].map(f => { const h = 1 / Math.hypot(1, f / 500); return { f, ve: 2, vs: 2 * h, g: 20 * Math.log10(h), ph: -Math.atan(f / 500) * 57.3 }; }), a = bodeXlsx(pts), t = new TextDecoder().decode(a);
  assert.equal(t.slice(0, 2), 'PK'); assert.match(t, /20\*LOG10\(C2\/B2\)/); assert.match(t, /logBase val="10"/); assert.doesNotMatch(new TextDecoder().decode(bodeXlsx(pts, { answer: false })), /Corrigé/); assert.ok(STEPS.length > 5);
  if (process.env.XLSX_OUT) writeFileSync(process.env.XLSX_OUT, a);
});
