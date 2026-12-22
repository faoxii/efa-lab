import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS } from '../src/engine/lessons.js';
import { makeExo, KINDS } from '../src/engine/exam.js';
import { cable, full, repair, term } from '../src/layout.js';
import { nets, simulate, defaults } from '../src/engine/bench.js';
const wires = l => l.map(([a, b, kind = 'wire', value], i) => ({ id: 'c' + i, a, b, kind, value }));
const real = (name, l) => { const k = wires(l), done = []; for (const x of k) { if (x.kind === 'wire') assert.ok(!cable(x.a, x.b).err, `${name} : ${x.a} → ${x.b}`); else for (const t of [x.a, x.b]) assert.equal(term(t).kind, 'hdr', name + ' ' + t); for (const t of [x.a, x.b]) assert.equal(full(t, done), null, `${name} : ${t} déjà plein`); done.push(x); } assert.deepEqual(repair(k), k); };
for (const L of LESSONS) test('Câbles réalistes : leçon ' + L.id, () => real(L.id, L.links));
test('Câbles réalistes : exercices du CTP', () => { KINDS.forEach((l, i) => l.forEach(k => { for (const n of [1, 2, 3]) { const E = makeExo(n, i, k); for (const v of E.variants || [E.links]) real(k, v); } })); });
test('Types de câbles', () => {
  assert.equal(cable('gbf:out', 'scope:ch1').t, 'bnc'); assert.equal(cable('psu:ap', 'aop1:b_vp').t, 'ban'); assert.equal(cable('aop1:p2', 'aop1:p6').t, 'dup'); assert.equal(cable('gbf:out', 'aop1:b_in1').t, 'y'); assert.equal(cable('dmm:v', 'aop1:p2').t, 'probe');
  assert.match(cable('aop1:b_in1', 'aop1:p3').err, /barrette « IN1 »/); assert.match(cable('scope:ch1', 'aop1:p3').err, /prise BNC de la maquette/); assert.match(cable('psu:ap', 'aop1:p7').err, /borne banane/);
});
test('Cordon BNC vers 2 bananes : la fiche noire relie la masse', () => {
  const l = { id: 'y', a: 'gbf:out', b: 'aop1:b_in1', c: 'aop1:b_g1', kind: 'wire' }, n = nets([l], defaults()); assert.equal(n('aop1:g1'), 'ref'); assert.equal(n('aop1:h_in1'), n('gbf:out')); assert.notEqual(nets([{ ...l, c: undefined }], defaults())('aop1:g1'), 'ref');
  const r = simulate([l, { id: 's', a: 'gbf:out2', b: 'scope:ch1', kind: 'wire' }, { id: 'd', a: 'aop1:h_in1', b: 'aop1:h_bnc2', kind: 'wire' }, { id: 'e', a: 'aop1:bnc2', b: 'scope:ch2', kind: 'wire' }], ['aop1', 'gbf', 'scope'], defaults()); assert.ok(Math.abs(r.meas.ch2.vpp - r.meas.ch1.vpp) < 0.02);
});
test('Anciens câblages : liaisons impossibles réparées ou retirées', () => {
  const o = repair([{ a: 'aop1:bnc3', b: 'aop1:p6', kind: 'wire' }, { a: 'gbf:out', b: 'aop1:b_in1', kind: 'wire' }, { a: 'psu:ap', b: 'aop1:p7', kind: 'wire' }]); assert.equal(o.length, 2); assert.equal(o[0].a, 'aop1:h_bnc3'); assert.equal(o[1].c, 'aop1:b_g1');
});
