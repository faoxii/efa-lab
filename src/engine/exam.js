// Mode panne et CTP blanc. Un numéro suffit à refaire exactement le même tirage : deux personnes peuvent s'échanger un sujet.
import { LESSONS, applySet, sup, A, IN, OUT, base, sc } from './lessons.js';
import { simulate, defaults, bodeCurve, modelOf } from './bench.js';
import { rnd, pickOf, ideal, flawed } from './real.js';
import { SLOTS, isAop, term, titleOf, endsOf } from '../layout.js';
import { eng } from '../format.js';

const wires = l => l.map(([a, b, kind = 'wire', value], i) => ({ id: 'p' + i, a, b, kind, value }));
const fr = v => String(v).replace('.', ',');
const merge = (S, m = {}) => ({ ...S, ...m, gbf: { ...S.gbf, ...m.gbf }, scope: { ...S.scope, ...m.scope } });
const rms = y => Math.sqrt(y.reduce((s, v) => s + v * v, 0) / (y.length || 1));
const NC = { nc1: 'NC en haut à gauche', nc2: 'NC en bas à gauche', nc3: 'NC au-dessus de l\'AOP' };
export const short = t => { const T = term(t), [m, p] = t.split(':'); return (isAop(m) ? 'M' + m[3] : titleOf(m).split(' ')[0]) + ' · ' + T.label.replace('Emplacement libre NC', NC[p.slice(0, 3)] || 'NC'); };

// ------------------------------------------------------------------ PANNES
export const LEVELS = [['Facile', ['suiveur', 'inverseur', 'noninv']], ['Moyen', ['diff', 'pb1', 'sk', 'pbande']], ['Difficile', ['instru', 'comp', 'schmitt']]];
const SWAP = { p2: 'p3', p3: 'p2', p6: 'p5', h_bnc1: 'h_bnc2', r7a: 'r8a', r1b: 'r2b', r4a: 'r5a' };
// composants soudés réellement utilisés par le câblage, repérés par ce à quoi ils sont reliés
export function soldered(links, active) {
  const out = []; for (const m of active) if (isAop(m)) for (const [id, s] of Object.entries(SLOTS)) {
    if (s.type === 'NC') continue; const at = t => links.filter(l => l.a === t || l.b === t).map(l => term(l.a === t ? l.b : l.a).label.replace('Broche ', 'broche ')), a = at(`${m}:${s.a}`), b = at(`${m}:${s.b}`);
    if (a.length && b.length) out.push({ id: `${m}:${id}`, type: s.type, label: `M${m[3]} · ${eng(s.value, s.type === 'R' ? 'Ω' : 'F')} soudée entre « ${a[0]} » et « ${b[0]} »` });
  } return out;
}
export function suspects(links, active) {
  const nm = l => `${l.kind === 'wire' ? '' : eng(l.value, l.kind === 'R' ? 'Ω' : 'F') + ' : '}${short(l.a)} → ${short(l.b)}${l.c ? ' et ' + short(l.c) : ''}`;
  return [['Fils et câbles', links.filter(l => l.kind === 'wire').map(l => [l.id, nm(l)]).concat([['absent', 'Il manque un fil']])],
    ['Composants', [...links.filter(l => l.kind !== 'wire').map(l => [l.id, nm(l)]), ...soldered(links, active).map(c => [c.id, c.label])]],
    ['AOP', active.filter(isAop).map(m => [m, 'AOP de la maquette ' + m[3]])]].filter(g => g[1].length);
}
function differs(h, f) { // la panne doit se voir à l'écran ou au multimètre
  if (h.chs.join() !== f.chs.join()) return true; if (h.chs.length) return h.y.some((y, i) => { const n = Math.min(y.length, f.y[i].length), d = []; for (let j = 0; j < n; j += 3) d.push(y[j] - f.y[i][j]); return rms(d) > 0.3 * Math.max(rms(y), 0.02); });
  return Math.abs(h.dmm - f.dmm) > 0.25 * Math.abs(h.dmm);
}
const memo = new Map(), once = (k, f) => { if (!memo.has(k)) { if (memo.size > 40) memo.clear(); memo.set(k, f()); } return memo.get(k); };
export const makePanne = (n, level) => once(`panne${n}/${level}`, () => {
  const L = LESSONS.find(l => l.id === pickOf(n, 'base', LEVELS[level][1])), good = wires(L.links), S = { ...applySet(defaults(), L), washers: L.id === 'instru' ? 10 : 0, real: { on: true, tol: 0.01, seed: n } }; delete S.bode;
  const ref = simulate(good, L.modules, S); let fault, links = good;
  for (let i = 0; i < 60; i++) {
    const u = k => rnd(n, k + i), of = (k, l) => pickOf(n, k + i, l), t = u('t'), w = good.filter(l => l.kind === 'wire'); links = good; fault = null;
    if (t < 0.32) { const l = of('l', w); fault = { t: 'cut', id: l.id, key: l.id, why: `Le fil ${short(l.a)} → ${short(l.b)} était coupé à l'intérieur : bien branché, mais sans continuité.` }; }
    else if (t < 0.6) {
      const l = of('c', [...good.filter(l => l.kind !== 'wire').map(l => ({ id: l.id, type: l.kind, label: `${eng(l.value, l.kind === 'R' ? 'Ω' : 'F')} (${short(l.a)} → ${short(l.b)})` })), ...soldered(good, L.modules), null]); if (!l) continue;
      const open = u('o') < 0.5, k = of('k', l.type === 'R' ? [0.1, 0.22, 4.7, 10] : [0.1, 0.22]); fault = { t: 'comp', id: l.id, key: l.id, open, k, why: `Composant ${l.label} : ${open ? 'il était coupé (circuit ouvert)' : `sa valeur réelle était ${k < 1 ? 'environ ' + fr(+(1 / k).toPrecision(2)) + ' fois trop petite' : fr(k) + ' fois trop grande'}`}.` };
    } else if (t < 0.75) { const m = of('m', L.modules.filter(isAop)), stuck = of('s', ['hi', 'lo', null]); fault = { t: 'aop', m, stuck, key: m, why: `L'AOP de la maquette ${m[3]} était grillé : ${stuck ? `sa sortie restait collée à ${stuck === 'hi' ? '+' : '−'}Vsat quelles que soient ses entrées` : 'sa sortie ne délivrait plus rien'}.` }; }
    else if (t < 0.88) { const l = of('l', w); links = good.filter(x => x !== l); fault = { t: 'absent', key: 'absent', why: `Il manquait le fil ${short(l.a)} → ${short(l.b)}.` }; }
    else {
      const l = of('l', w), e = ['a', 'b'].find(s => isAop(l[s].split(':')[0]) && SWAP[l[s].split(':')[1]]); if (!e) continue; const [m, p] = l[e].split(':'), to = `${m}:${SWAP[p]}`; if ([l.a, l.b].includes(to)) continue;
      links = good.map(x => x === l ? { ...l, [e]: to } : x); fault = { t: 'swap', id: l.id, key: l.id, why: `Un fil était branché sur « ${short(to)} » au lieu de « ${short(l[e])} ».` };
    }
    let r; try { r = simulate(links, L.modules, { ...S, fault }); } catch { continue; } if (differs(ref, r)) break; fault = null;
  }
  fault ||= { t: 'aop', m: 'aop1', stuck: 'hi', key: 'aop1', why: 'L\'AOP de la maquette 1 était grillé : sa sortie restait collée à +Vsat.' };
  return { ...L, id: 'panne', mode: 'panne', free: false, tp: `Panne n° ${n} · ${LEVELS[level][0]}`, title: L.title, qs: [], fault, good, init: { links, S: { ...S, fault } }, goal: 'Ce montage est déjà câblé, mais il ne marche pas. Trouve pourquoi.' };
});

// ------------------------------------------------------------------ CTP BLANC
const near = (a, q, v, k = 1) => isFinite(v) && Math.abs(v - a) <= k * Math.max(Math.abs(a) * (q.tol || 0), q.abs || 0);
const seedS = (n, ref) => ({ ...merge(defaults(), ref), real: { on: true, tol: 0.05, seed: n } });
const gain = r => r.meas.ch2.vpp / r.meas.ch1.vpp;
const fcOf = p => { const m = Math.max(...p.map(q => q.g)) - 3.01; for (let i = p.length - 1; i > 0; i--) if (p[i].g < m && p[i - 1].g >= m) return p[i - 1].f * (p[i].f / p[i - 1].f) ** ((m - p[i - 1].g) / (p[i].g - p[i - 1].g)); return NaN; };
const curve = (b, f1, f2) => bodeCurve(b.links, b.active, b.S, 'ch2', 'ch1', f1, f2, true);
const kO = v => eng(v, 'Ω'), nF = v => eng(v, 'F'), sig = (v, d = 3) => fr(+v.toPrecision(d));
const until = (f, ok) => { for (let i = 0; i < 400; i++) { const v = f(i); if (ok(v)) return v; } throw new Error('tirage impossible'); };
const scopeFor = (f, v1, v2, o) => { const t = [1e-6, 2e-6, 5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 1e-2].find(t => t * 10 >= 2 / f) || 1e-2; return sc(t, v1, v2, o); };
const AOPS = ['ua741', 'op27', 'tl071'], AN = { ua741: 'µA741', op27: 'OP27', tl071: 'TL071' };

const EXOS = {
  ampli(n) {
    const inv = rnd(n, 'inv') < 0.5, [R1, R2] = until(i => [pickOf(n, 'r1' + i, [1000, 1200, 2200, 4700]), pickOf(n, 'r2' + i, [10e3, 12e3, 22e3, 33e3, 47e3])], ([a, b]) => b / a >= 5 && b / a <= 40), K = inv ? -R2 / R1 : 1 + R2 / R1;
    const ref = { gbf: { f: 500, amp: 0.2 }, scope: scopeFor(500, 0.1, 2) }, m = b => simulate(b.links, b.active, merge(b.S, ref));
    return { ch: 1, icon: 'A', title: inv ? 'Ampli inverseur' : 'Ampli non-inverseur', modules: base, wire: 2, ref,
      links: [...sup(1), ...IN, ...(inv ? [A('h_bnc1', 'nc1a'), A('p3', 'g1')] : [A('h_bnc1', 'p3'), A('nc1a', 'g1')]), A('nc1a', 'nc1b', 'R', R1), A('nc1b', 'p2'), A('p2', 'nc3a'), A('nc3a', 'nc3b', 'R', R2), A('nc3b', 'p6'), ...OUT],
      steps: [`Réalise un amplificateur <b>${inv ? 'inverseur' : 'non-inverseur'}</b> d'amplification ${sig(K)}, avec R1 = ${kO(R1)} ${inv ? 'en entrée' : 'entre l\'entrée − et la masse'}.`, 'Choisis R2 dans la série E12, alimente en ±15 V, puis vérifie l\'amplification à 500 Hz.', 'Entrée sur la voie 1 de l\'oscilloscope, sortie sur la voie 2.'],
      theory: inv ? String.raw`$$\frac{v_s}{v_e} = -\frac{R_2}{R_1} \qquad v_{e,max} = \frac{2V_{sat}}{|A|}$$ avec $V_{sat} \approx 13{,}5\ \mathrm{V}$.` : String.raw`$$\frac{v_s}{v_e} = 1 + \frac{R_2}{R_1} \qquad v_{e,max} = \frac{2V_{sat}}{|A|}$$ avec $V_{sat} \approx 13{,}5\ \mathrm{V}$.`,
      qs: [{ q: 'Valeur de R2 calculée ?', u: 'kΩ', a: R2 / 1e3, tol: 0.04, pts: 1 }, { q: 'Amplification mesurée, avec son signe ?', u: '', m: b => Math.sign(K) * gain(m(b)), tol: 0.05, pts: 1.5 }, { q: 'Gain mesuré ?', u: 'dB', m: b => 20 * Math.log10(gain(m(b))), abs: 0.5, pts: 1 }, { q: 'Tension d\'entrée (crête à crête) à partir de laquelle la sortie sature ?', u: 'Vpp', a: 27 / Math.abs(K), tol: 0.1, pts: 1.5 }] };
  },
  diff(n) {
    const R2 = pickOf(n, 'r2', [22e3, 33e3, 47e3, 68e3]), ref = { gbf: { f: 200, amp: 1 }, scope: scopeFor(200, 0.5, 2) }, G = (b, amp) => gain(simulate(b.links, b.active, merge(b.S, { gbf: { ...ref.gbf, amp }, scope: ref.scope })));
    const links = [...sup(1), ...IN, A('r1a', 'g3'), A('r1b', 'p2'), A('p2', 'nc3a'), A('nc3a', 'nc3b', 'R', R2), A('nc3b', 'p6'), A('h_bnc1', 'r4a'), A('r4b', 'p3'), A('p3', 'nc2a'), A('nc2a', 'nc2b', 'R', R2), A('nc2b', 'g1'), ...OUT], cm = links.map(l => l[1] === 'aop1:g3' ? [l[0], 'aop1:h_bnc1'] : l);
    const alt = b => ({ ...b, links: wires(b.v === 1 ? links : cm) }), Ad = b => G(b.v === 1 ? alt(b) : b, 1), Ac = b => G(b.v === 1 ? b : alt(b), 5);
    return { ch: 1, icon: 'Δ', title: 'Mode commun, mode différentiel', modules: base, wire: 2, ref, links, variants: [links, cm],
      seedOk: S => Ac({ links: wires(cm), active: base, S, v: 1 }) > 0.03,
      steps: [`Câble un amplificateur différentiel avec R1 = 10 kΩ (déjà soudées) et R2 = ${kO(R2)}.`, 'Mode différentiel : signal sur l\'entrée non-inverseuse, l\'autre à la masse. Relève l\'amplification.', 'Mode commun : le même signal sur les deux entrées. Monte à 10 Vpp pour voir quelque chose.', '<b>Laisse le montage en mode commun</b> quand tu as fini.'],
      theory: String.raw`Avec des résistances parfaites, $A_{v,diff} = R_2/R_1$ et $A_{v,CM} = 0$. La tolérance des résistances déséquilibre le montage : $A_{v,CM} \neq 0$. $$CMRR = 20\log\left|\frac{A_{v,diff}}{A_{v,CM}}\right|$$ C'est pour cela qu'on apparie les résistances.`,
      qs: [{ q: 'Amplification différentielle théorique ?', u: '', a: R2 / 1e4, tol: 0.03, pts: 1 }, { q: 'Amplification différentielle mesurée ?', u: '', m: Ad, tol: 0.07, pts: 1 }, { q: 'Amplification de mode commun mesurée ?', u: '', m: Ac, tol: 0.15, abs: 0.01, pts: 1.5 }, { q: 'Taux de réjection du mode commun (CMRR) ?', u: 'dB', m: b => 20 * Math.log10(Ad(b) / Ac(b)), abs: 2.5, pts: 1.5 }] };
  },
  pont(n) {
    const V = pickOf(n, 'v', [5, 8, 10, 12]), out = pickOf(n, 'o', [2, 5, 10]), w = 53.5e-6 / 10 * V;
    return { ch: 1, icon: '◇', title: 'Pont de Wheatstone', modules: ['psu', 'bal', 'dmm'], wire: 2, ref: {}, dmm: true, links: [A('psu:ap', 'bal:vcc'), A('psu:am', 'bal:gnd'), A('dmm:v', 'bal:s1'), A('dmm:com', 'bal:s2')],
      steps: [`Alimente la cellule de pesée sous <b>${V} V</b>.`, 'Mesure la tension d\'une borne de mesure par rapport au 0 V, puis la tension différentielle sc, sans charge.', 'Ajoute des rondelles (onglet Câblage) et détermine la sensibilité.', 'Termine avec le multimètre branché sur sc : HI sur la borne verte, LO sur la blanche.'],
      theory: String.raw`$$s_c = V_{cc}\,\frac{\Delta R}{R_0} \qquad v_{w1} \approx v_{w2} \approx \frac{V_{cc}}{2}$$ La sensibilité se calcule sur la <b>variation</b> de sc, sans la tension de décalage. L'amplification cherchée vaut $\Delta V_{out} / (15 \times \text{sensibilité})$.`,
      qs: [{ q: 'Composante continue sur une borne de mesure ?', u: 'V', a: V / 2, tol: 0.02, pts: 1 }, { q: 'Tension de décalage sc à vide ?', u: 'mV', a: 0.1192 * V, tol: 0.04, pts: 1 }, { q: 'Sensibilité, par rondelle ?', u: 'µV', a: w * 1e6, tol: 0.1, pts: 1.5 }, { q: `Amplification nécessaire pour que 15 rondelles fassent varier la sortie de ${out} V ?`, u: '', a: out / (15 * w), tol: 0.12, pts: 1.5 }] };
  },
  pb1(n) {
    const [R1, R2, C] = until(i => [pickOf(n, 'a' + i, [2200, 3300, 4700, 6800]), pickOf(n, 'b' + i, [3300, 4700, 6800, 10e3, 15e3]), pickOf(n, 'c' + i, [22e-9, 47e-9, 68e-9, 100e-9, 220e-9])], ([a, b, c]) => b > a && 1 / (2 * Math.PI * b * c) > 150 && 1 / (2 * Math.PI * b * c) < 2500), f0 = 1 / (2 * Math.PI * R2 * C);
    const cv = b => curve(b, f0 / 50, f0 * 30);
    return { ch: 2, icon: '◺', title: 'Bode expérimental, 1er ordre', modules: base, wire: 2, f0, bode: 2, ref: { gbf: { f: +f0.toPrecision(3), amp: 1 }, scope: scopeFor(f0, 0.5, 0.5) },
      links: [...sup(1), ...IN, A('h_bnc1', 'nc1a'), A('nc1a', 'nc1b', 'R', R1), A('nc1b', 'p2'), A('p2', 'nc3a'), A('nc3a', 'nc3b', 'R', R2), A('nc3b', 'p6'), A('p2', 'p6', 'C', C), A('p3', 'g1'), ...OUT],
      steps: [`Câble un filtre passe-bas actif inverseur : R1 = ${kO(R1)} en entrée, R2 = ${kO(R2)} et C = ${nF(C)} en parallèle dans la contre-réaction.`, 'Relève son diagramme de Bode dans l\'onglet Bode : au moins 8 points, sur plus d\'une décade autour de la coupure.', 'Entrée sur la voie 1, sortie sur la voie 2.'],
      theory: String.raw`$$\underline{H} = -\frac{R_2}{R_1}\cdot\frac{1}{1 + jR_2C\omega} \qquad f_0 = \frac{1}{2\pi R_2C}$$ La coupure mesurée peut s'écarter de la théorie de 10 à 15 % : c'est la tolérance du condensateur et des résistances.`,
      qs: [{ q: 'Fréquence de coupure théorique ?', u: 'Hz', a: f0, tol: 0.03, pts: 1 }, { q: 'Fréquence de coupure mesurée à −3 dB ?', u: 'Hz', m: b => fcOf(cv(b)), tol: 0.07, pts: 1 }, { q: 'Gain mesuré à basse fréquence ?', u: 'dB', m: b => cv(b)[0].g, abs: 0.6, pts: 1 }] };
  },
  sk(n) {
    const [R1, R2, C1, C2] = until(i => [pickOf(n, 'a' + i, [1000, 1200, 1500, 2200]), pickOf(n, 'b' + i, [1000, 1200, 1500, 2200]), pickOf(n, 'c' + i, [47e-9, 68e-9, 100e-9, 150e-9]), pickOf(n, 'd' + i, [470e-9, 680e-9, 1e-6, 1.5e-6])], ([a, b, c, d]) => { const q = Math.sqrt(a * b * c * d) / (c * (a + b)); return q > 1.2 && q < 2.3; });
    const w = Math.sqrt(R1 * R2 * C1 * C2), f0 = 1 / (2 * Math.PI * w), Q = w / (C1 * (R1 + R2));
    return { ch: 2, icon: '∩', title: 'Bode expérimental, 2e ordre', modules: base, wire: 2, f0, bode: 2, ref: { gbf: { f: +f0.toPrecision(3), amp: 1 }, scope: scopeFor(f0, 1, 1) },
      links: [...sup(1), ...IN, A('h_bnc1', 'nc1a'), A('nc1a', 'nc1b', 'R', R1), A('nc1b', 'nc2a'), A('nc2a', 'nc2b', 'R', R2), A('nc2b', 'p3'), A('p3', 'g1', 'C', C1), A('nc1b', 'p6', 'C', C2), A('p6', 'p2'), ...OUT],
      steps: [`Câble un Sallen-Key passe-bas (AOP en suiveur) : R1 = ${kO(R1)} entre l'entrée et le nœud A, R2 = ${kO(R2)} entre A et l'entrée +.`, `C1 = ${nF(C1)} entre l'entrée + et la masse, C2 = ${nF(C2)} entre A et la sortie.`, 'Relève son diagramme de Bode dans l\'onglet Bode : au moins 8 points, sur plus d\'une décade autour de f0.', 'Entrée sur la voie 1, sortie sur la voie 2.'],
      theory: String.raw`$$\omega_0 = \frac{1}{\sqrt{R_1R_2C_1C_2}} \qquad Q = \frac{\sqrt{R_1R_2C_1C_2}}{C_1(R_1+R_2)}$$ À $f_0$, le gain vaut $20\log Q$ et la phase −90°. La résonance est un peu au-dessus de $20\log Q$ quand Q est faible.`,
      qs: [{ q: 'Fréquence propre f0 théorique ?', u: 'Hz', a: f0, tol: 0.03, pts: 1 }, { q: 'Facteur de qualité théorique ?', u: '', a: Q, tol: 0.05, pts: 1 }, { q: 'Gain maximal mesuré (à la résonance) ?', u: 'dB', m: b => Math.max(...curve(b, f0 / 30, f0 * 30).map(p => p.g)), abs: 0.8, pts: 1 }] };
  },
  slew(n) {
    const aop = pickOf(n, 'aop', AOPS), V = pickOf(n, 'v', [2, 5, 8]), sr = b => flawed(b.S, 'aop1', modelOf(b.S, 'aop1')).sr / 1e6;
    return { ch: 3, icon: '⟋', title: `Slew rate d'un ${AN[aop]}`, modules: base, wire: 1.5, aop, ref: { gbf: { f: 1000, amp: 1 }, scope: scopeFor(1000, 0.5, 0.5) }, links: [...sup(1), ...IN, A('h_bnc1', 'p3'), A('p6', 'p2'), ...OUT],
      steps: [`La maquette est équipée d'un <b>${AN[aop]}</b>. Câble un suiveur.`, 'Choisis un signal qui met en évidence le slew rate et mesure-le aux curseurs.', 'Entrée sur la voie 1, sortie sur la voie 2.'],
      theory: String.raw`$$SR = \frac{\Delta V}{\Delta t} \qquad f_{max} = \frac{SR}{2\pi V}$$ $V$ est l'amplitude crête, pas crête à crête. Un carré de grande amplitude donne la mesure la plus simple. La valeur mesurée peut s'écarter de 10 % de la datasheet.`,
      qs: [{ q: 'Slew rate mesuré ?', u: 'V/µs', m: sr, tol: 0.08, pts: 2 }, { q: `Fréquence maximale d'un sinus de ${2 * V} Vpp sans déformation, d'après ta mesure ?`, u: 'kHz', m: b => sr(b) * 1e3 / (2 * Math.PI * V), tol: 0.1, pts: 1.5 }, { q: 'Durée d\'une transition de −5 V à +5 V ?', u: 'µs', m: b => 10 / sr(b), tol: 0.1, pts: 1 }] };
  },
  gbw(n) {
    const aop = pickOf(n, 'aop', AOPS), R2 = pickOf(n, 'r2', [47e3, 68e3, 100e3]), K = 1 + R2 / 1e3, f1 = 1e6 * { ua741: 1, op27: 8, tl071: 5.25 }[aop] / K, cv = b => curve(b, f1 / 100, f1 * 30);
    return { ch: 3, icon: 'G·B', title: `Produit gain-bande d'un ${AN[aop]}`, modules: base, wire: 1.5, aop, ref: { gbf: { f: 1000, amp: 0.05 }, scope: scopeFor(1000, 0.05, 2) }, links: [...sup(1), ...IN, A('h_bnc1', 'p3'), A('p2', 'nc1b'), A('nc1a', 'nc1b', 'R', 1e3), A('nc1a', 'g1'), A('p2', 'nc3a'), A('nc3a', 'nc3b', 'R', R2), A('nc3b', 'p6'), ...OUT],
      steps: [`La maquette est équipée d'un <b>${AN[aop]}</b>. Câble un non-inverseur avec R1 = 1 kΩ à la masse et R2 = ${kO(R2)} en contre-réaction.`, 'Détermine sa fréquence de coupure. Garde une amplitude assez faible pour rester loin de la saturation et du slew rate.', 'Entrée sur la voie 1, sortie sur la voie 2.'],
      theory: String.raw`$$GBW = A \cdot f_c \qquad A = 1 + \frac{R_2}{R_1}$$ Attention au slew rate : il faut $2\pi f V_s < SR$ jusqu'à la coupure, donc une entrée de quelques dizaines de millivolts.`,
      qs: [{ q: 'Gain mesuré à basse fréquence ?', u: 'dB', m: b => cv(b)[0].g, abs: 0.7, pts: 1 }, { q: 'Fréquence de coupure mesurée ?', u: 'kHz', m: b => fcOf(cv(b)) / 1e3, tol: 0.08, pts: 1.5 }, { q: 'Produit gain-bande ?', u: 'MHz', m: b => { const c = cv(b); return fcOf(c) * 10 ** (c[0].g / 20) / 1e6; }, tol: 0.12, pts: 2 }] };
  },
  rep(n) {
    const [R, C] = until(i => [pickOf(n, 'r' + i, [2200, 3300, 4700, 6800, 10e3]), pickOf(n, 'c' + i, [22e-9, 47e-9, 100e-9, 150e-9])], ([r, c]) => r * c > 1e-4 && r * c < 1e-3), tau = R * C, f = +(1 / (20 * tau)).toPrecision(2), tm = b => 1 / (2 * Math.PI * fcOf(curve(b, 0.01 / tau, 10 / tau)));
    return { ch: 3, icon: '⎍', title: 'Temps de réponse', modules: base, wire: 1.5, ref: { gbf: { shape: 'square', f, amp: 2 }, scope: scopeFor(f, 1, 1) }, links: [...sup(1), ...IN, A('h_bnc1', 'nc1a'), A('nc1a', 'nc1b', 'R', R), A('nc1b', 'p2'), A('p2', 'nc3a'), A('nc3a', 'nc3b', 'R', R), A('nc3b', 'p6'), A('p2', 'p6', 'C', C), A('p3', 'g1'), ...OUT],
      steps: [`Câble un passe-bas actif inverseur : R = ${kO(R)} en entrée et en contre-réaction, C = ${nF(C)} en parallèle avec la contre-réaction.`, 'Envoie un signal carré assez lent pour que la sortie atteigne son palier, et mesure le temps de réponse à 95 %.', 'Entrée sur la voie 1, sortie sur la voie 2.'],
      theory: String.raw`$$\tau = RC \qquad t_{95\,\%} = 3\tau \qquad f_0 = \frac{1}{2\pi\tau}$$ 95 % se comptent sur la variation totale, d'un palier à l'autre.`,
      qs: [{ q: 'Constante de temps théorique ?', u: 'ms', a: tau * 1e3, tol: 0.03, pts: 1 }, { q: 'Temps de réponse à 95 % mesuré ?', u: 'ms', m: b => 3e3 * tm(b), tol: 0.08, pts: 2 }, { q: 'Fréquence de coupure déduite de ta mesure ?', u: 'Hz', m: b => 1 / (2 * Math.PI * tm(b)), tol: 0.1, pts: 1.5 }] };
  },
  schmitt(n) {
    const R2 = pickOf(n, 'r2', [47e3, 68e3, 100e3]), e = pickOf(n, 'e', [2, 2.5, 3]), ref = { aux: e, gbf: { shape: 'triangle', f: 50, amp: 9 }, scope: sc(5e-3, 5, 5) };
    const th = b => { const r = simulate(b.links, b.active, merge(b.S, { gbf: ref.gbf, scope: ref.scope })), [x, y] = r.y, o = []; for (let i = 1; i < y.length; i++) if (y[i - 1] * y[i] < 0) o[y[i] > 0 ? 0 : 1] = x[i]; return [o[0] ?? NaN, o[1] ?? NaN]; };
    return { ch: 3, icon: '⧈', title: 'Relation sortie-entrée', modules: base, wire: 1.5, ref, links: [...sup(1), ...IN, A('h_bnc1', 'r1a'), A('r1b', 'p3'), A('p3', 'nc3a'), A('nc3a', 'nc3b', 'R', R2), A('nc3b', 'p6'), A('psu:cp', 'b_in2'), A('psu:cm', 'b_g2'), A('h_in2', 'p2'), ...OUT],
      steps: [`Câble un comparateur de Schmitt non-inverseur : R1 = 10 kΩ entre le signal et l'entrée +, R2 = ${kO(R2)} entre l'entrée + et la sortie.`, `Référence de ${fr(e)} V sur l'entrée −, fournie par l'alimentation auxiliaire.`, 'Trace vs en fonction de ve avec un triangle de 50 Hz et relève les deux seuils.', 'Entrée sur la voie 1, sortie sur la voie 2.'],
      theory: String.raw`$$V_{H,B} = e\left(1 + \frac{R_1}{R_2}\right) \pm V_{sat}\frac{R_1}{R_2} \qquad V_H - V_B = 2V_{sat}\frac{R_1}{R_2}$$ avec $V_{sat} \approx 13{,}5\ \mathrm{V}$. Mode XY de l'oscilloscope : touche Horiz, puis Mode tps.`,
      qs: [{ q: 'Seuil haut mesuré ?', u: 'V', m: b => th(b)[0], tol: 0.06, abs: 0.2, pts: 1.5 }, { q: 'Seuil bas mesuré ?', u: 'V', m: b => th(b)[1], tol: 0.06, abs: 0.2, pts: 1.5 }, { q: 'Largeur du cycle d\'hystérésis ?', u: 'V', m: b => { const [h, l] = th(b); return h - l; }, tol: 0.08, abs: 0.2, pts: 1.5 }] };
  },
};
export const KINDS = [['ampli', 'diff', 'pont'], ['pb1', 'sk'], ['slew', 'gbw', 'rep', 'schmitt']];
export const makeExo = (n, i, kind = pickOf(n, 'kind' + i, KINDS[i])) => once(`ctp${n}/${i}/${kind}`, () => {
  const E = EXOS[kind](n), S0 = s => ({ ...seedS(s, {}), ...(E.aop ? { aop: { ...defaults().aop, aop1: E.aop } } : {}) }); let s = n; if (E.seedOk) while (!E.seedOk(S0(s))) s += 10000;
  return { ...E, id: 'ctp' + i, kind, mode: 'ctp', set: {}, max: E.wire + (E.bode || 0) + E.qs.reduce((a, q) => a + q.pts, 0), tp: `Exercice ${i + 1} sur 3 · chapitre ${E.ch}`, goal: '', init: { links: [], S: S0(s) } };
});

// Le câblage est jugé sur ce qu'il fait, pas sur les barrettes utilisées
function judge(E, b) {
  const T = b.S, clean = ideal({ ...T, gbf: defaults().gbf, scope: defaults().scope, dmm: defaults().dmm }), S = merge(clean, { ...E.ref, aux: T.aux, ...(E.variants ? { vosTest: 0.01 } : {}) }), power = { ok: false, t: 'alimentation' }, input = { ok: false, t: 'signal d\'entrée sur la voie 1' }, output = { ok: false, t: 'montage et sortie sur la voie 2' };
  const at = l => { try { return simulate(l, b.active, S); } catch { return null; } }, r = at(b.links);
  if (E.dmm) { const want = simulate(wires(E.links), E.modules, { ...defaults(), va: T.va, washers: T.washers }).dmm; output.t = 'pont alimenté et multimètre sur sc'; output.ok = !!r && Math.abs(Math.abs(r.dmm) - want) < 0.05 * want && T.va > 1; return { v: output.ok ? 0 : -1, parts: [output], k: output.ok ? 1 : 0 }; }
  if (!r || !b.links.length) return { v: -1, parts: [power, input, output], k: 0 };
  power.ok = !r.warn.some(w => w.k === 'error'); let v = -1; const V = E.variants || [E.links], refS = merge({ ...defaults(), aop: T.aop, vosTest: S.vosTest }, E.ref); // en mode commun la sortie idéale est nulle : un décalage de 10 mV distingue un montage juste d'une sortie débranchée
  V.forEach((l, i) => { const h = simulate(wires(l), E.modules, refS), [a, c] = ['ch1', 'ch2'].map(ch => r.y[r.chs.indexOf(ch)]); const d = (y, z) => { if (!y || !z?.length) return 9; const e = []; for (let j = 0; j < z.length; j += 3) e.push((y[j] ?? 0) - z[j]); return rms(e) / Math.max(rms(z), 0.02); }; if (d(a, h.y[0]) < 0.12) input.ok = true; if (v < 0 && power.ok && d(c, h.y[1]) < 0.15) v = i; });
  output.ok = v >= 0; return { v, parts: [power, input, output], k: (power.ok ? 0.25 : 0) + (input.ok ? 0.25 : 0) + (output.ok ? 0.5 : 0) };
}
const at = (c, f) => { for (let i = 1; i < c.length; i++) if (c[i].f >= f) { const k = Math.log(f / c[i - 1].f) / Math.log(c[i].f / c[i - 1].f); return c[i - 1].g + k * (c[i].g - c[i - 1].g); } return NaN; };
// bench : { links, active, S, answers, points }. Si le montage est faux, les mesures sont comparées à celles du bon montage.
export function gradeExo(E, bench) {
  const B = { links: [], active: E.modules, answers: {}, points: [], ...bench, S: bench?.S || E.init.S }, live = B.links.filter(l => endsOf(l).every(t => B.active.includes(t.split(':')[0]))), W = judge(E, { ...B, links: live });
  const mine = W.v >= 0, ctx = mine ? { links: live, active: B.active, S: { ...B.S, dmm: defaults().dmm }, v: W.v } : { links: wires(E.links), active: E.modules, S: E.init.S && { ...merge(E.init.S, {}), aux: E.ref.aux ?? 2 }, v: 0 };
  const items = [{ t: 'Câblage', got: W.k * E.wire, max: E.wire, note: W.k === 1 ? 'Le montage fonctionne.' : 'À revoir : ' + W.parts.filter(p => !p.ok).map(p => p.t).join(', ') + '.' }];
  if (E.bode) {
    const c = curve(ctx, E.f0 / 100, E.f0 * 100), good = B.points.filter(p => Math.abs(p.g - at(c, p.f)) < 1.2), lo = good.some(p => p.f < E.f0 / 3), hi = good.some(p => p.f > E.f0 * 3), k = Math.min(1, good.length / 8) * (lo && hi ? 1 : 0.5);
    items.push({ t: 'Diagramme de Bode', got: k * E.bode, max: E.bode, note: `${good.length} point${good.length > 1 ? 's' : ''} juste${good.length > 1 ? 's' : ''} sur ${B.points.length} relevé${B.points.length > 1 ? 's' : ''}${good.length && !(lo && hi) ? ', mais il en faut des deux côtés de la coupure, sur plus d\'une décade' : ''}.` });
  }
  E.qs.forEach((q, i) => { let a = q.a; if (q.m) { try { a = q.m(ctx); } catch { a = NaN; } } const v = B.answers[i], ok = v !== undefined && near(a, q, v), half = !ok && v !== undefined && near(a, q, v, 2) && (!a || v * a > 0); /* un peu à côté (moins de deux fois la marge) : la moitié des points */ items.push({ t: q.q, half, got: ok ? q.pts : half ? q.pts / 2 : 0, max: q.pts, given: v ?? null, want: isFinite(a) ? a : null, u: q.u }); });
  return { title: E.title, items, got: items.reduce((s, i) => s + i.got, 0), max: E.max, mine };
}
export const total = g => { const a = g.reduce((s, e) => s + e.got, 0), b = g.reduce((s, e) => s + e.max, 0); return Math.round(a / b * 200) / 10; };
