// Mesures automatiques du DSO-X 2004A, avec les définitions du manuel (seuils 10 / 50 / 90 %, Top et Base par histogramme)
const memo = new WeakMap();
export function analyse(t, y, ref = 0) {
  if (!t?.length || !y?.length) return null; const old = memo.get(y); if (old && old.ref === ref) return old;
  const n = y.length; let max = -Infinity, min = Infinity, xmax = 0, xmin = 0; for (let i = 0; i < n; i++) { if (y[i] > max) { max = y[i]; xmax = t[i]; } if (y[i] < min) { min = y[i]; xmin = t[i]; } }
  const vpp = max - min, live = vpp > 1e-5; let top = max, base = min;
  if (live) { // mode de la moitié haute et de la moitié basse
    const N = 64, W = new Float64Array(N), Sm = new Float64Array(N); for (let i = 1; i < n; i++) { const v = (y[i] + y[i - 1]) / 2, b = Math.min(N - 1, Math.floor((v - min) / vpp * N)), h = t[i] - t[i - 1]; if (Math.abs(y[i] - y[i - 1]) > vpp * 0.3) continue; W[b] += h; Sm[b] += h * v; }
    const mode = (a, b, ext) => { let k = a, tot = 0; for (let i = a; i < b; i++) { tot += W[i]; if (W[i] > W[k]) k = i; } return k !== ext && W[k] > 5 * tot / (b - a) ? Sm[k] / W[k] : null; }; top = mode(N / 2, N, N - 1) ?? max; base = mode(0, N / 2, 0) ?? min;
  }
  const A = top - base, lv = [base + 0.1 * A, base + 0.5 * A, base + 0.9 * A], edges = []; let st = null, up = [], dn = [];
  if (live) { st = y[0] <= lv[0] ? 0 : y[0] >= lv[2] ? 1 : null; for (let i = 1; i < n; i++) { const a = y[i - 1], b = y[i], X = v => t[i - 1] + (v - a) / (b - a) * (t[i] - t[i - 1]); if (b > a) { for (const [k, v] of lv.entries()) if (a < v && b >= v) { up[k] = X(v); if (k === 2) { if (st === 0) edges.push({ up: true, a: up[0], m: up[1], b: up[2] }); st = 1; } } } else if (b < a) for (const k of [2, 1, 0]) if (a > lv[k] && b <= lv[k]) { dn[k] = X(lv[k]); if (k === 0) { if (st === 1) edges.push({ up: false, a: dn[2], m: dn[1], b: dn[0] }); st = 0; } } } }
  const U = edges.filter(e => e.up), D = edges.filter(e => !e.up), E = U.length >= D.length ? U : D, near = l => l.reduce((a, b) => !a || Math.abs(b.m - ref) < Math.abs(a.m - ref) ? b : a, null);
  const integ = (a, b) => { let s = 0, q = 0; for (let i = 1; i < n; i++) { let t0 = t[i - 1], t1 = t[i], y0 = y[i - 1], y1 = y[i]; if (t1 <= a || t0 >= b) continue; const f = x => y[i - 1] + (y[i] - y[i - 1]) * (x - t[i - 1]) / (t[i] - t[i - 1]); if (t0 < a) { y0 = f(a); t0 = a; } if (t1 > b) { y1 = f(b); t1 = b; } const h = t1 - t0; s += h * (y0 + y1) / 2; q += h * (y0 * y0 + y0 * y1 + y1 * y1) / 3; } const T = b - a; return { mean: s / T, rms: Math.sqrt(q / T), ac: Math.sqrt(Math.max(0, q / T - (s / T) ** 2)) }; };
  const full = integ(t[0], t[n - 1]), cyc = E.length > 1 ? integ(E[0].m, E[E.length - 1].m) : null, T = E.length > 1 ? (E[E.length - 1].m - E[0].m) / (E.length - 1) : null;
  const width = first => { const l = []; for (let i = 1; i < edges.length; i++) if (edges[i - 1].up === first) l.push([edges[i - 1].m, edges[i].m]); return l; }, P = width(true), N = width(false), nw = l => near(l.map(w => ({ m: (w[0] + w[1]) / 2, w })))?.w;
  const pw = nw(P), ng = nw(N), e0 = near(edges), i0 = edges.indexOf(e0), loc = (a, b, f) => { let v = -f * Infinity; for (let i = 0; i < n; i++) if (t[i] >= a && t[i] <= b) v = f > 0 ? Math.max(v, y[i]) : Math.min(v, y[i]); return v; };
  const nx = edges[i0 + 1]?.m ?? t[n - 1], pv = edges[i0 - 1]?.m ?? t[0], pc = v => Math.max(0, v / A * 100), d = l => l && l[1] - l[0];
  const o = { ref, vpp, max, min, ampl: A, top, base, over: e0 ? pc(e0.up ? loc(e0.m, nx, 1) - top : base - loc(e0.m, nx, -1)) : null, pre: e0 ? pc(e0.up ? base - loc(pv, e0.m, -1) : loc(pv, e0.m, 1) - top) : null, mean: full.mean, rms: full.rms, ac: full.ac, meanN: cyc?.mean ?? null, rmsN: cyc?.rms ?? null, acN: cyc?.ac ?? null,
    T, f: T ? 1 / T : null, cnt: T ? 1 / T : null, pw: d(pw) ?? null, nw: d(ng) ?? null, duty: T && pw ? d(pw) / T * 100 : null, nduty: T && ng ? d(ng) / T * 100 : null, br: P.length + N.length ? 1 / Math.min(...[...P, ...N].map(d)) : null, rise: near(U) ? near(U).b - near(U).a : null, fall: near(D) ? near(D).b - near(D).a : null, xmin: xmin - ref, xmax: xmax - ref, npp: P.length, nnp: N.length, nre: U.length, nfe: D.length, edges, live };
  // repères orange : ce que l'appareil mesure
  const cy = E.length > 1 ? (E.map((e, i) => [e, E[i + 1]]).filter(q => q[1]).reduce((a, b) => Math.abs(b[0].m + b[1].m - 2 * ref) < Math.abs(a[0].m + a[1].m - 2 * ref) ? b : a)).map(e => e.m) : [], u = near(U), w = near(D), all = [t[0], t[n - 1]], nc = E.length > 1 ? [E[0].m, E[E.length - 1].m] : [];
  o.marks = { vpp: { y: [min, max] }, max: { y: [max] }, min: { y: [min] }, ampl: { y: [base, top] }, top: { y: [top] }, base: { y: [base] }, over: { x: e0 ? [e0.a, e0.b] : [] }, pre: { x: e0 ? [e0.a, e0.b] : [] }, mean: { x: all, y: [full.mean] }, rms: { x: all, y: [full.rms] }, ac: { x: all }, meanN: { x: nc, y: cyc ? [cyc.mean] : [] }, rmsN: { x: nc, y: cyc ? [cyc.rms] : [] }, acN: { x: nc }, T: { x: cy, y: [lv[1]] }, f: { x: cy, y: [lv[1]] }, cnt: { x: cy }, pw: { x: pw || [], y: [lv[1]] }, nw: { x: ng || [], y: [lv[1]] }, duty: { x: cy, y: [lv[1]] }, nduty: { x: cy, y: [lv[1]] }, br: {}, rise: { x: u ? [u.a, u.b] : [], y: [lv[0], lv[2]] }, fall: { x: w ? [w.a, w.b] : [], y: [lv[0], lv[2]] }, xmin: { x: [xmin] }, xmax: { x: [xmax] }, npp: {}, nnp: {}, nre: {}, nfe: {} };
  memo.set(y, o); return o;
}
// retard entre les fronts choisis les plus proches de la référence ; positif si la source 2 est en retard
export function delay(a, b, up1 = true, up2 = true) { if (!a || !b) return null; const pick = (q, u) => q.edges.filter(e => e.up === u).reduce((m, e) => !m || Math.abs(e.m - q.ref) < Math.abs(m.m - q.ref) ? e : m, null), p = pick(a, up1), q = pick(b, up2); return p && q ? { v: q.m - p.m, x: [p.m, q.m] } : null; }
// forme d'onde calculée (touche Math)
export function mathWave(op, t, a, b) {
  const n = t.length, y = new Array(n); if (op === 'int') { y[0] = 0; for (let i = 1; i < n; i++) y[i] = y[i - 1] + (a[i] + a[i - 1]) / 2 * (t[i] - t[i - 1]); return y; }
  for (let i = 0; i < n; i++) y[i] = op === 'add' ? a[i] + b[i] : op === 'sub' ? a[i] - b[i] : op === 'mul' ? a[i] * b[i] : (() => { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); return (a[i1] - a[i0]) / (t[i1] - t[i0] || 1); })(); return y;
}
