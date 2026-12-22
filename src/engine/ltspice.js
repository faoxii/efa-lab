// Export du câblage vers un schéma LTspice (.asc). Même AOP que les fichiers du TP3 : UniversalOpAmp2.
// Pas de fils dessinés : chaque broche porte une étiquette, les étiquettes de même nom sont reliées.
import { build, modelOf, psuSet } from './bench.js';
import { ideal } from './real.js';
import { isAop } from '../layout.js';

const num = v => { const [k, p] = [[1e6, 'Meg'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'u'], [1e-9, 'n'], [1e-12, 'p']].find(([k]) => Math.abs(v) >= k * 0.9999) || [1, '']; return +(v / k).toPrecision(9) + p; };
export function toAsc(links, active, S, ac) {
  S = ideal(S); // un schéma porte les valeurs marquées
  const { net, kept } = build(links, active, S), psu = active.includes('psu') && S.psu, used = new Set(links.flatMap(l => l.c ? [l.a, l.b, l.c] : [l.a, l.b]));
  const amps = active.filter(m => isAop(m) && ['p2', 'p3', 'p6'].some(p => used.has(`${m}:${p}`)));
  const src = [];
  if (psu) for (const [k, [p, m]] of [['ap', 'am'], ['bp', 'bm'], ['cp', 'cm']].entries()) if (psuSet(S)[k].on && (used.has('psu:' + p) || used.has('psu:' + m) || (k < 2 && ['tracking', 'series'].includes(S.mode))) && net('psu:' + p) !== net('psu:' + m)) src.push({ a: net('psu:' + p), b: net('psu:' + m), v: num(psuSet(S)[k].v) });
  const gbf = used.has('gbf:out') || used.has('gbf:out2');
  if (gbf) {
    const g = S.gbf, o = g.offset, a = g.on ? g.amp : 0, T = 1 / g.f;
    const v = g.shape === 'sine' ? `SINE(${num(o)} ${num(a)} ${num(g.f)})` : g.shape === 'square' ? `PULSE(${num(o + a)} ${num(o - a)} ${num(T * (g.duty ?? 0.5))} ${num(Math.min(1e-7, T / 200))} ${num(Math.min(1e-7, T / 200))} ${num(T * (1 - (g.duty ?? 0.5)))} ${num(T)})` : `PULSE(${num(o - a)} ${num(o + a)} 0 ${num(T * (g.sym ?? 0.5))} ${num(T * (1 - (g.sym ?? 0.5)))} 0 ${num(T)})`;
    src.push({ a: net('gbf:out'), b: 'ref', v, ac: true });
  }
  // noms lisibles des nœuds
  const names = new Map(), taken = new Set(['0']); const name = (id, s) => { const k = net(id); if (!names.has(k) && !taken.has(s)) { names.set(k, s); taken.add(s); } };
  names.set('ref', '0');
  const earthed = gbf || [...used].some(t => net(t) === 'ref'); if (!earthed && psu) names.set(net('psu:am'), '0'); // montage flottant : le 0 V sert de référence
  if (gbf) name('gbf:out', 'Vin');
  for (const m of amps) { name(m + ':b_vp', 'V+'); name(m + ':b_vm', 'V-'); }
  for (const i of [1, 2, 3, 4]) if (used.has('scope:ch' + i)) name('scope:ch' + i, 'CH' + i);
  if (used.has('dmm:v')) name('dmm:v', 'DMM_V'); if (used.has('dmm:com')) name('dmm:com', 'DMM_COM');
  for (const m of amps) { name(m + ':p6', 'S' + m[3]); name(m + ':p3', 'EP' + m[3]); name(m + ':p2', 'EN' + m[3]); }
  let n = 0; const nm = k => { if (!names.has(k)) names.set(k, 'N' + String(++n).padStart(2, '0')); return names.get(k); };
  // retire les composants dont une patte est en l'air
  let comps = kept; for (;;) {
    const d = new Map(), hit = k => d.set(k, (d.get(k) || 0) + 1); for (const c of comps) { hit(c.a); hit(c.b); } for (const s of src) { hit(s.a); hit(s.b); }
    for (const m of amps) for (const p of ['p2', 'p3', 'p6', 'b_vp', 'b_vm']) hit(net(`${m}:${p}`)); hit('ref'); hit('ref');
    const next = comps.filter(c => d.get(c.a) > 1 && d.get(c.b) > 1); if (next.length === comps.length) break; comps = next;
  }
  const out = ['Version 4.1', 'SHEET 1 2000 1200'], sym = [], flag = (x, y, k) => out.push(`FLAG ${x} ${y} ${nm(k)}`);
  amps.forEach((m, i) => {
    const x = 160 + i * 320, y = 0, M = modelOf(S, m); flag(x - 32, y + 16, net(m + ':p3')); flag(x - 32, y - 16, net(m + ':p2')); flag(x, y - 32, net(m + ':b_vp')); flag(x, y + 32, net(m + ':b_vm')); flag(x + 32, y, net(m + ':p6'));
    sym.push(`SYMBOL OpAmps\\\\UniversalOpAmp2 ${x} ${y} R0`, `SYMATTR InstName U${i + 1}`, `SYMATTR Value2 Avol=${num(M.A0)} GBW=${num(M.gbw)} Slew=${num(M.sr)}`, `SYMATTR SpiceLine ilimit=25m rail=${M.drop} Vos=0 phimargin=90`);
  });
  const nb = { R: 0, C: 0 };
  comps.forEach((c, i) => {
    const x = 96 + (i % 6) * 176, y = 160 + Math.floor(i / 6) * 192, top = c.type === 'R' ? 16 : 0, bot = c.type === 'R' ? 96 : 64; flag(x + 16, y + top, c.a); flag(x + 16, y + bot, c.b);
    sym.push(`SYMBOL ${c.type === 'R' ? 'res' : 'cap'} ${x} ${y} R0`, `SYMATTR InstName ${c.type}${++nb[c.type]}`, `SYMATTR Value ${num(c.v)}`);
  });
  const ys = 160 + Math.ceil(comps.length / 6) * 192 + 32;
  src.forEach((s, i) => { const x = 96 + i * 256; flag(x, ys + 16, s.a); flag(x, ys + 96, s.b); sym.push(`SYMBOL voltage ${x} ${ys} R0`, `SYMATTR InstName ${s.ac ? 'GBF' : 'ALIM' + (i + 1)}`.replace('InstName GBF', 'InstName VGBF').replace('InstName ALIM', 'InstName VALIM'), `SYMATTR Value ${s.v}`); if (s.ac) sym.push('SYMATTR Value2 AC 1', 'SYMATTR SpiceLine Rser=50'); });
  const span = S.scope.tdiv * 10, T = 1 / S.gbf.f, t1 = Math.ceil(5 * span / T) * T, yt = ys + 160;
  const tran = `.tran 0 ${num(t1 + span)} ${num(t1)} ${num(span / 2000)}`, acl = `.ac dec 100 ${num(ac?.f1 ?? 10)} ${num(ac?.f2 ?? 1e5)}`;
  const txt = gbf ? (ac ? ['!' + acl, ';' + tran] : ['!' + tran, ';' + acl]) : ['!.op'];
  txt.forEach((t, i) => sym.push(`TEXT 96 ${yt + i * 32} Left 2 ${t}`));
  return [...out, ...sym].join('\n') + '\n';
}
