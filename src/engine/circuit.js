// Solveur de circuit (analyse nodale modifiée) : résistances, condensateurs, sources, AOP réels.
// Temporel : TR-BDF2 (implicite, ordre 2, L-stable). Fréquentiel : petits signaux autour du repos.
//
// Modèle d'AOP :  dVx/dt = 2π·GBW·(v+ − v−) − ω0·Vx,  limité à ±SR,  avec Vx borné par l'alimentation,
//                 ω0 = 2π·GBW / A0, puis résistance de sortie Rout.
// Défauts facultatifs (real.js) : décalage vos, réjection du mode commun cmrr, courant de polarisation ib.

export const OPAMPS = {
  ua741: { name: 'µA741', A0: 2e5, gbw: 1e6, sr: 0.5e6, rin: 2e6, rout: 75, drop: 1.5 },
  tl071: { name: 'TL071', A0: 2e5, gbw: 5.25e6, sr: 20e6, rin: 1e12, rout: 75, drop: 1.5 },
  op27: { name: 'OP27', A0: 1.8e6, gbw: 8e6, sr: 2.8e6, rin: 6e6, rout: 70, drop: 1.2 },
};
// Paramètres des fichiers .asc fournis pour le TP3 (OP27 : relevés sur le modèle du fabricant)
export const OPAMPS_LTSPICE = {
  ua741: { name: 'LM741 (LTspice)', A0: 100, gbw: 1.2e6, sr: 0.33e6, rin: 5e8, rout: 0.1, drop: 0 },
  tl071: { name: 'TL71 (LTspice)', A0: 230e3, gbw: 5e6, sr: 13e6, rin: 5e8, rout: 0.1, drop: 0 },
  op27: { name: 'OP27 (LTspice)', A0: 2.34e6, gbw: 8.15e6, sr: 3.2e6, rin: 5e8, rout: 0.1, drop: 0 },
};

const GMIN = 1e-12, TAU = 2 * Math.PI;
const LIN = 0, SLP = 1, SLN = -1, SATP = 2, SATN = -2, OFF = 9;

function luSolve(A, b, n) { // élimination de Gauss avec pivot partiel (A : lignes Float64Array), en place
  for (let k = 0; k < n; k++) {
    let p = k, m = Math.abs(A[k][k]);
    for (let i = k + 1; i < n; i++) { const v = Math.abs(A[i][k]); if (v > m) { m = v; p = i; } }
    if (m < 1e-30) return false;
    if (p !== k) { const t = A[p]; A[p] = A[k]; A[k] = t; const u = b[p]; b[p] = b[k]; b[k] = u; }
    const Ak = A[k], inv = 1 / Ak[k];
    for (let i = k + 1; i < n; i++) {
      const Ai = A[i]; if (Ai[k] === 0) continue;
      const f = Ai[k] * inv;
      for (let j = k + 1; j < n; j++) Ai[j] -= f * Ak[j];
      b[i] -= f * b[k];
    }
  }
  for (let i = n - 1; i >= 0; i--) { const Ai = A[i]; let s = b[i]; for (let j = i + 1; j < n; j++) s -= Ai[j] * b[j]; b[i] = s / Ai[i]; }
  return true;
}

export class Circuit {
  constructor() { this.names = new Map([['0', -1]]); this.R = []; this.C = []; this.V = []; this.U = []; }
  node(n) { n = String(n); if (!this.names.has(n)) this.names.set(n, this.count = (this.count ?? -1) + 1); return this.names.get(n); }
  r(a, b, v) { this.R.push({ a: this.node(a), b: this.node(b), g: 1 / Math.max(v, 1e-3) }); }
  c(a, b, v) { this.C.push({ a: this.node(a), b: this.node(b), c: v }); }
  // source de tension f(t), résistance interne rs ; ac = amplitude pour l'analyse fréquentielle
  v(a, b, f, rs = 0, ac = 0, name = '') { this.V.push({ a: this.node(a), b: this.node(b), f: typeof f === 'function' ? f : () => f, rs, ac, name }); }
  // AOP : entrées, sortie, alimentations
  u(p, n, o, vp, vm, model, name = '') { this.U.push({ p: this.node(p), n: this.node(n), o: this.node(o), vp: this.node(vp), vm: this.node(vm), m: model, name, reg: LIN, hi: 0, lo: 0, vos: model.vos || 0, kp: 1 + (model.cmrr ? 0.5 / model.cmrr : 0), kn: 1 - (model.cmrr ? 0.5 / model.cmrr : 0) }); this.r(p, n, model.rin); if (model.ib) { this.r(p, vm, 15 / model.ib); this.r(n, vm, 15 / model.ib); } return this.U[this.U.length - 1]; }

  prepare() {
    this.nn = (this.count ?? -1) + 1; this.nv = this.V.length; this.nu = this.U.length;
    this.n = this.nn + this.nv + this.nu;
    this.base = this.static_();
    this.A = Array.from({ length: this.n }, () => new Float64Array(this.n));
    this.b = new Float64Array(this.n);
    this.x = new Float64Array(this.n);
    this.t = 0;
    this.ns = this.C.length + this.nu; // états : tensions des condensateurs puis Vx des AOP
    this.s = new Float64Array(this.ns); this.f = new Float64Array(this.ns);
    return this;
  }
  static_() { // partie constante de la matrice
    const n = this.n, A = Array.from({ length: n }, () => new Float64Array(n));
    const g = (a, b, v) => { if (a >= 0) A[a][a] += v; if (b >= 0) A[b][b] += v; if (a >= 0 && b >= 0) { A[a][b] -= v; A[b][a] -= v; } };
    for (let i = 0; i < this.nn; i++) A[i][i] += GMIN;
    for (const r of this.R) g(r.a, r.b, r.g);
    this.V.forEach((s, k) => { const j = this.nn + k; if (s.a >= 0) { A[s.a][j] += 1; A[j][s.a] += 1; } if (s.b >= 0) { A[s.b][j] -= 1; A[j][s.b] -= 1; } A[j][j] -= s.rs; });
    return A;
  }
  volt(i, x = this.x) { return i < 0 ? 0 : x[i]; }
  v_(name, x = this.x) { const i = this.names.get(String(name)); return i === undefined ? 0 : this.volt(i, x); }

  // Résout  s = K + a·f(s)  couplé au réseau, à l'instant t
  implicit(t, a, K, sOut, fOut) {
    const { nn, nv, nu, n, C, U, A, b, base } = this, nc = C.length;
    let last = null;
    for (let it = 0; it < 40; it++) {
      for (let i = 0; i < n; i++) { A[i].set(base[i]); b[i] = 0; }
      for (let k = 0; k < nc; k++) { const c = C[k], g = c.c / a, I = g * K[k]; if (c.a >= 0) { A[c.a][c.a] += g; b[c.a] += I; } if (c.b >= 0) { A[c.b][c.b] += g; b[c.b] -= I; } if (c.a >= 0 && c.b >= 0) { A[c.a][c.b] -= g; A[c.b][c.a] -= g; } }
      for (let k = 0; k < nv; k++) b[nn + k] = this.V[k].f(t);
      for (let k = 0; k < nu; k++) {
        const u = U[k], j = nn + nv + k, M = u.m, wt = TAU * M.gbw, w0 = wt / M.A0, Ks = K[nc + k];
        if (u.reg === OFF) { A[j][j] = 1; continue; }
        const go = 1 / M.rout; if (u.o >= 0) { A[u.o][u.o] += go; A[u.o][j] -= go; }
        if (u.reg === LIN) { A[j][j] = 1 + a * w0; if (u.p >= 0) A[j][u.p] -= a * wt * u.kp; if (u.n >= 0) A[j][u.n] += a * wt * u.kn; b[j] = Ks + a * wt * u.vos; const sc = 1 / (1 + a * wt); for (let q = 0; q < n; q++) A[j][q] *= sc; b[j] *= sc; }
        else { A[j][j] = 1; b[j] = u.reg === SLP ? Ks + a * M.sr : u.reg === SLN ? Ks - a * M.sr : u.reg === SATP ? u.hi : u.lo; }
      }
      if (!luSolve(A, b, n)) throw new Error('Circuit impossible à résoudre');
      let ok = true;
      for (let k = 0; k < nu; k++) {
        const u = U[k]; if (u.reg === OFF || u.stuck) continue;
        const M = u.m, wt = TAU * M.gbw, w0 = wt / M.A0, vx = b[nn + nv + k];
        const r = wt * ((u.p < 0 ? 0 : b[u.p]) * u.kp - (u.n < 0 ? 0 : b[u.n]) * u.kn + u.vos) - w0 * vx;
        const eps = M.sr * 1e-6;
        let reg = u.reg;
        if (reg === SATP) reg = r >= -eps ? SATP : it > 12 ? SLN : LIN;
        else if (reg === SATN) reg = r <= eps ? SATN : it > 12 ? SLP : LIN;
        else if (vx > u.hi + 1e-9 && (reg === SLP || r > -eps || it <= 12)) reg = SATP;
        else if (vx < u.lo - 1e-9 && (reg === SLN || r < eps || it <= 12)) reg = SATN;
        else if (r > M.sr + eps) reg = reg === SLN && it <= 12 ? LIN : SLP; // on repasse par le régime linéaire
        else if (r < -M.sr - eps) reg = reg === SLP && it <= 12 ? LIN : SLN;
        else if (reg !== LIN) reg = it > 12 ? reg : LIN;
        if (reg !== u.reg) { u.reg = reg; ok = false; }
      }
      last = b;
      if (ok || it === 39) break;
    }
    for (let k = 0; k < nc; k++) { const c = C[k]; const v = (c.a < 0 ? 0 : last[c.a]) - (c.b < 0 ? 0 : last[c.b]); sOut[k] = v; fOut[k] = (v - K[k]) / a; }
    for (let k = 0; k < nu; k++) {
      const u = U[k], vx = Math.min(u.hi, Math.max(u.lo, last[nn + nv + k]));
      sOut[nc + k] = vx; fOut[nc + k] = u.reg === SATP || u.reg === SATN || u.reg === OFF ? 0 : (vx - K[nc + k]) / a;
    }
    this.x.set(last);
  }
  // Tensions d'alimentation de chaque AOP (repos, AOP éteints)
  rails() {
    for (const u of this.U) { u.reg = OFF; u.hi = u.lo = 0; }
    const K = new Float64Array(this.ns), s = new Float64Array(this.ns), f = new Float64Array(this.ns);
    this.implicit(0, 1e6, K, s, f);
    for (const u of this.U) {
      const vp = this.volt(u.vp), vm = this.volt(u.vm); u.powered = !u.dead && vp - vm > 6;
      if (u.powered) { u.hi = vp - u.m.drop; u.lo = vm + u.m.drop; u.reg = u.stuck === 'hi' ? SATP : u.stuck === 'lo' ? SATN : LIN; } // stuck : AOP grillé, sortie collée
    }
  }
  // Point de repos : régime transitoire amorti, pas croissant (gère aussi les montages bistables)
  dc(t = 0) {
    this.rails(); this.s.fill(0); this.f.fill(0);
    const K = new Float64Array(this.ns);
    for (let h = 1e-7; h < 1e5; h *= 2) { K.set(this.s); this.implicit(t, h, K, this.s, this.f); }
    this.f.fill(0); this.t = t; return this;
  }
  step(h) {
    const ns = this.ns, G = 2 - Math.SQRT2;
    if (!this._k) { this._k = new Float64Array(ns); this._sg = new Float64Array(ns); this._fg = new Float64Array(ns); }
    const K = this._k, sg = this._sg, fg = this._fg, s = this.s, f = this.f;
    let a = G * h / 2;
    for (let i = 0; i < ns; i++) K[i] = s[i] + a * f[i];
    this.implicit(this.t + G * h, a, K, sg, fg);
    const c1 = 1 / (G * (2 - G)), c2 = (1 - G) * (1 - G) * c1;
    a = (1 - G) / (2 - G) * h;
    for (let i = 0; i < ns; i++) K[i] = c1 * sg[i] - c2 * s[i];
    this.implicit(this.t + h, a, K, s, f);
    this.t += h;
  }
  save() { return { t: this.t, s: this.s.slice(), f: this.f.slice(), x: this.x.slice(), reg: this.U.map(u => u.reg) }; }
  restore(q) { this.t = q.t; this.s.set(q.s); this.f.set(q.f); this.x.set(q.x); this.U.forEach((u, i) => { u.reg = q.reg[i]; }); }
  saturated() { return this.U.filter(u => Math.abs(u.reg) === 2); }

  // Fonction de transfert complexe vers les nœuds demandés, à la fréquence f (dc() doit avoir été appelé)
  ac(freq, outs) {
    const { nn, nv, n } = this, w = TAU * freq, N = 2 * n; // système réel équivalent 2n × 2n
    const M = Array.from({ length: N }, () => new Float64Array(N)), b = new Float64Array(N);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = this.base[i][j]; if (v) { M[i][j] = v; M[i + n][j + n] = v; } }
    const jadd = (i, j, v) => { M[i][j + n] -= v; M[i + n][j] += v; };
    for (const c of this.C) { const y = w * c.c; if (c.a >= 0) jadd(c.a, c.a, y); if (c.b >= 0) jadd(c.b, c.b, y); if (c.a >= 0 && c.b >= 0) { jadd(c.a, c.b, -y); jadd(c.b, c.a, -y); } }
    this.V.forEach((s, k) => { b[nn + k] = s.ac; });
    this.U.forEach((u, k) => {
      const j = nn + nv + k;
      if (u.reg !== OFF) for (const d of [0, n]) { const go = 1 / u.m.rout; if (u.o >= 0) { M[u.o + d][u.o + d] += go; M[u.o + d][j + d] -= go; } }
      if (u.reg !== LIN && Math.abs(u.reg) !== 1) { M[j][j] = 1; M[j + n][j + n] = 1; return; }
      // Vx·(1/A0 + jf/GBW) − (v+ − v−) = 0
      for (const d of [0, n]) { M[j + d][j + d] += 1 / u.m.A0; if (u.p >= 0) M[j + d][u.p + d] -= u.kp; if (u.n >= 0) M[j + d][u.n + d] += u.kn; }
      jadd(j, j, freq / u.m.gbw);
    });
    if (!luSolve(M, b, N)) throw new Error('Circuit impossible à résoudre');
    return outs.map(o => { const i = this.names.get(String(o)); return i === undefined || i < 0 ? [0, 0] : [b[i], b[i + n]]; });
  }
}
