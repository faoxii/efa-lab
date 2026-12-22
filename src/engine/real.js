// Imperfections du banc réel : dispersion des composants, défauts des AOP, bruit et ronflement 50 Hz.
// Tout dépend d'un numéro de tirage (S.real.seed) : un même numéro redonne exactement le même banc.
import { measure, phasor } from './acquire.js';

export function rnd(seed, key = '') { // tirage uniforme dans [0, 1[, reproductible
  const s = seed + '|' + key; let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
export const pickOf = (seed, key, l) => l[Math.floor(rnd(seed, key) * l.length)];
export const newSeed = () => 1000 + Math.floor(Math.random() * 9000);
const isReal = S => !!S?.real?.on;
// Le même montage sans défaut ni panne : sert aux courbes théoriques, à l'export et à la vérification du câblage
export const ideal = S => isReal(S) || S?.fault ? { ...S, real: null, fault: null } : S;
export const spread = (S, key, tol) => isReal(S) ? 1 + tol * (2 * rnd(S.real.seed, key) - 1) : 1;

// Valeurs typiques des datasheets : tension de décalage, courant de polarisation, réjection du mode commun
export const FLAWS = { ua741: { vos: 1e-3, ib: 80e-9, cmrr: 90 }, tl071: { vos: 3e-3, ib: 65e-12, cmrr: 100 }, op27: { vos: 3e-5, ib: 10e-9, cmrr: 126 } };
export function flawed(S, m, M) {
  if (S.vosTest) return { ...M, vos: S.vosTest }; if (!isReal(S)) return M; const F = FLAWS[S.aop[m] || 'ua741'], u = k => rnd(S.real.seed, `${m}:${S.aop[m]}:${k}`);
  return { ...M, gbw: M.gbw * (0.9 + 0.2 * u('gbw')), sr: M.sr * (0.9 + 0.2 * u('sr')), vos: F.vos * (0.4 + 1.2 * u('vos')) * (u('sg') < 0.5 ? -1 : 1), ib: F.ib * (0.6 + 0.8 * u('ib')), cmrr: 10 ** (F.cmrr / 20) };
}
export const MAINS = { v: 230 * Math.SQRT2, c: 0.5e-12, f: 50 }; // secteur couplé par 0,5 pF sur chaque entrée d'AOP

let spare = null;
export function gauss() { if (spare !== null) { const v = spare; spare = null; return v; } let a, b, r; do { a = 2 * Math.random() - 1; b = 2 * Math.random() - 1; r = a * a + b * b; } while (r >= 1 || !r); const k = Math.sqrt(-2 * Math.log(r) / r); spare = b * k; return a * k; }

// Ajoute bruit et ronflement à une acquisition propre. Rappelée plusieurs fois par seconde pour faire vivre l'écran.
export function disturb(res, S) {
  const c = res.clean; if (!c || !isReal(S)) return res;
  const sc = S.scope, n = sc.acq === 'avg' ? Math.max(1, sc.navg || 1) : 1, w = 2 * Math.PI * MAINS.f, out = { ...res }, ph = Array.from({ length: Math.min(n, 64) }, () => 2 * Math.PI * Math.random());
  const pr = ph.reduce((s, p) => s + Math.cos(p), 0) / ph.length, pi = ph.reduce((s, p) => s + Math.sin(p), 0) / ph.length; // le moyennage efface ce qui n'est pas synchronisé
  out.y = c.y.map((y, i) => {
    const ch = res.chs[i], h = res.hum?.[i] || [0, 0], a = h[0] * pr - h[1] * pi, b = h[0] * pi + h[1] * pr;
    const s = (0.012 * (sc.vdiv[ch] || 1) + 1e-4) * (sc.bw?.[ch] ? 0.6 : 1) * (sc.acq === 'hres' ? 0.3 : 1) / Math.sqrt(n);
    return y.map((v, j) => v + a * Math.cos(w * res.t[j]) - b * Math.sin(w * res.t[j]) + s * gauss());
  });
  out.meas = Object.fromEntries(res.chs.map((ch, i) => [ch, measure(res.t, out.y[i])]));
  if (res.ph) out.ph = Object.fromEntries(res.chs.map((ch, i) => [ch, phasor(res.t, out.y[i], S.gbf.f)]));
  if (c.dmm !== undefined) {
    const amp = ['dci', 'aci'].includes(S.dmm?.fn); out.dmm = c.dmm + gauss() * (amp ? 5e-8 + 2e-5 * Math.abs(c.dmm) : 1e-6 + 4e-6 * Math.abs(c.dmm));
    const a = Math.hypot(c.dmmAc, amp ? 0 : res.humDmm || 0); out.dmmAc = Math.abs(a * (1 + 1e-4 * gauss()) + 2e-6 * gauss());
  }
  if (isFinite(c.ohm)) out.ohm = c.ohm * (1 + 1e-5 * gauss()) + 0.002 * gauss();
  return out;
}
