// Relit le .asc exporté comme le ferait LTspice (broches des symboles + étiquettes), puis compare au banc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, applySet } from '../src/engine/lessons.js';
import { defaults, build } from '../src/engine/bench.js';
import { Circuit } from '../src/engine/circuit.js';
import { toAsc } from '../src/engine/ltspice.js';
const val = s => { const m = s.match(/^(-?[\d.]+(?:e[-+]?\d+)?)(Meg|k|m|u|n|p)?$/i); return +m[1] * ({ Meg: 1e6, k: 1e3, m: 1e-3, u: 1e-6, n: 1e-9, p: 1e-12 }[m[2]] || 1); };
const PINS = { res: [[16, 16], [16, 96]], cap: [[16, 0], [16, 64]], voltage: [[0, 16], [0, 96]], 'OpAmps\\\\UniversalOpAmp2': [[-32, 16], [-32, -16], [0, -32], [0, 32], [32, 0]] };
function parse(txt) {
  const flags = {}, syms = []; for (const l of txt.split('\n')) { const w = l.split(' '); if (w[0] === 'FLAG') { assert.ok(!flags[w[1] + ',' + w[2]], 'deux étiquettes au même point'); flags[w[1] + ',' + w[2]] = w[3]; } if (w[0] === 'SYMBOL') syms.push({ t: w[1], x: +w[2], y: +w[3], a: {} }); if (w[0] === 'SYMATTR') syms.at(-1).a[w[1]] = w.slice(2).join(' '); }
  const c = new Circuit(); let used = 0;
  for (const s of syms) {
    const p = PINS[s.t].map(([x, y]) => { const f = flags[(s.x + x) + ',' + (s.y + y)]; assert.ok(f, 'broche sans étiquette'); used++; return f; });
    if (s.t === 'res') c.r(p[0], p[1], val(s.a.Value)); else if (s.t === 'cap') c.c(p[0], p[1], val(s.a.Value)); else if (s.t === 'voltage') c.v(p[0], p[1], s.a.Value2 ? 0 : val(s.a.Value), s.a.SpiceLine ? 50 : 0.05, s.a.Value2 ? 1 : 0);
    else { const g = k => val(s.a.Value2.match(new RegExp(k + '=(\\S+)'))[1]); c.u(p[0], p[1], p[4], p[2], p[3], { A0: g('Avol'), gbw: g('GBW'), sr: g('Slew'), rin: 5e8, rout: 75, drop: +s.a.SpiceLine.match(/rail=(\S+)/)[1] }); }
  }
  assert.equal(used, Object.keys(flags).length); return c.prepare();
}
for (const l of LESSONS) if (!l.free) test('Export LTspice : ' + l.id, () => {
  const S = applySet(defaults(), l), k = l.links.map(([a, b, kind = 'wire', value]) => ({ a, b, kind, value })), txt = toAsc(k, l.modules, S, null);
  assert.ok(/^[\x20-\x7e\n]*$/.test(txt), 'caractères ASCII uniquement'); const c = parse(txt), { c: d, net } = build(k, l.modules, { ...S, gbf: { ...S.gbf, on: false } });
  c.dc(0); d.dc(0);
  if (l.modules.includes('dmm')) { const q = c.v_('DMM_V') - c.v_('DMM_COM'); const e = d.v_(net('dmm:v')) - d.v_(net('dmm:com')); assert.ok(Math.abs(Math.abs(q) - Math.abs(e)) < 0.02 * Math.abs(e) + 1e-6, q + ' / ' + e); return; }
  if (['comp', 'schmitt'].includes(l.id)) return;
  for (const f of [100, 1e3, 1e4]) { const [a] = c.ac(f, ['CH2']), [b] = d.ac(f, [net('scope:ch2')]); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02 * Math.hypot(...b) + 1e-6, f + ' Hz : ' + a + ' / ' + b); }
});
