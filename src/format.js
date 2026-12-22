// Écriture et lecture des valeurs à la française : 3,3 kΩ, 120 nF, 1,5 µF…
const P = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
export function eng(v, u = '', d = 3) {
  if (v === null || v === undefined || !isFinite(v)) return '—'; const a = Math.abs(v); if (a < 1e-13) return '0 ' + u;
  const [k, p] = P.find(([k]) => a >= k * 0.9995) || P[P.length - 1]; return String(+(v / k).toPrecision(d)).replace('.', ',') + ' ' + p + u;
}
export function parse(s) { // « 3,3k » « 4k7 » « 120 nF » « 1.5µ »
  s = String(s).trim().replace(/\s/g, '').replace(',', '.').replace(/(ohms?|Ω|F|Hz|V)$/i, ''); let m = s.match(/^(-?\d+)([kKMµunpm])(\d+)$/); if (m) s = `${m[1]}.${m[3]}${m[2]}`;
  m = s.match(/^(-?\d*\.?\d+(?:e-?\d+)?)([GMkKmµunp]?)$/); if (!m) return NaN; return +m[1] * ({ G: 1e9, M: 1e6, k: 1e3, K: 1e3, m: 1e-3, µ: 1e-6, u: 1e-6, n: 1e-9, p: 1e-12 }[m[2]] || 1);
}
export const dec = (v, d = 2) => v === null || v === undefined || !isFinite(v) ? '—' : v.toFixed(d).replace('.', ',');
const BAND = ['#111', '#6b3a16', '#c8201c', '#ee7a16', '#e8cc18', '#22873b', '#2350b8', '#7a3fa3', '#8c8c8c', '#f2f2f2'];
export function bands(v) { let e = Math.floor(Math.log10(v)) - 1, n = Math.round(v / 10 ** e); if (n >= 100) { n = Math.round(n / 10); e++; } return [BAND[Math.floor(n / 10)], BAND[n % 10], e < 0 ? '#c9a13b' : BAND[Math.min(9, e)], '#c9a13b']; }
// Séries normalisées (CEI 60063)
const E24 = [1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
export const SERIES = { E6: E24.filter((_, i) => i % 4 === 0), E12: E24.filter((_, i) => i % 2 === 0), E24 };
export const DECADES = { R: [0, 1, 2, 3, 4, 5, 6], C: [-12, -11, -10, -9, -8, -7, -6, -5, -4] };
export const norm = (kind, sr) => DECADES[kind].flatMap(e => SERIES[sr].map(m => +(m * 10 ** e).toPrecision(3)));
export const nearest = (kind, sr, v) => norm(kind, sr).reduce((a, b) => Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a);
