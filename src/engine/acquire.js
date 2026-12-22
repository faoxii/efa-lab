// Acquisition façon oscilloscope : régime établi, déclenchement, puis fenêtre simulée finement.
export function waveform({ shape = 'sine', f = 1000, amp = 1, offset = 0, duty = 0.5, sym = 0.5 }) {
  const T = 1 / f, tr = Math.min(1e-7, T / 200), sy = Math.min(0.99, Math.max(0.01, sym));
  const fn = t => {
    let p = t / T; p -= Math.floor(p);
    if (shape === 'dc') return offset;
    if (shape === 'square') { const q = p * T; if (q < tr) return offset + amp * (2 * q / tr - 1); if (q < duty * T) return offset + amp; if (q < duty * T + tr) return offset + amp * (1 - 2 * (q - duty * T) / tr); return offset - amp; }
    if (shape === 'triangle') { const h = sy / 2; return offset + amp * (p < h ? p / h : p < 1 - h ? 1 - 2 * (p - h) / (1 - sy) : (p - 1) / h); }
    return offset + amp * Math.sin(2 * Math.PI * p);
  };
  // prochain point anguleux après t (les pas s'y arrêtent exactement)
  const marks = shape === 'square' ? [0, tr / T, duty, duty + tr / T] : shape === 'triangle' ? [sy / 2, 1 - sy / 2] : [];
  const next = t => { if (!marks.length) return Infinity; const k = Math.floor(t / T + 1e-9), e = T * 1e-9; let best = Infinity; for (let c = k; c <= k + 1; c++) for (const m of marks) { const x = (c + m) * T; if (x > t + e && x < best) best = x; } return best; };
  return { fn, next, T };
}

function advance(c, tEnd, dt, next, cb) {
  const eps = dt * 1e-6;
  while (c.t < tEnd - eps) {
    let h = Math.min(dt, tEnd - c.t); const e = next(c.t); if (e - c.t < h) h = Math.max(e - c.t, 1e-13);
    c.step(h); if (cb) cb();
  }
}

// nodes : nœuds à relever ; trig : {node, level, edge, pos (0..1)} ; span : durée de la fenêtre
export function acquire(c, wave, nodes, { span, trig, avg = [] }) {
  const { T, next } = wave;
  c.dc(0);
  const dtc = T / 400, eps = 1e-4;
  // régime établi : on avance par périodes jusqu'à ce que l'état se répète
  let prev = c.s.slice(), per = 0;
  for (; per < 80; per++) {
    advance(c, (per + 1) * T, dtc, next);
    let d = 0; for (let i = 0; i < c.ns; i++) d = Math.max(d, Math.abs(c.s[i] - prev[i]));
    prev = c.s.slice(); if (per >= 1 && d < eps) { per++; break; }
  }
  const periodic = per < 80;
  const start = c.save();
  // déclenchement sur une période
  let tt = start.t, found = false;
  const sum = avg.map(() => 0), last = avg.map(n => c.v_(n)); let sq = 0; const trg = trig && trig.node !== undefined && trig.node !== null;
  if (trg || avg.length) {
    const s = trig && trig.edge === 'down' ? -1 : 1; let v0 = trg ? c.v_(trig.node) : 0, tl = c.t;
    const look = mean => () => {
      if (trg) { const v = c.v_(trig.node); if (!found && s * (v0 - trig.level) < 0 && s * (v - trig.level) >= 0) { found = true; tt = tl + (trig.level - v0) / (v - v0) * (c.t - tl); } v0 = v; }
      if (mean && avg.length === 2) { const d0 = last[0] - last[1], d1 = c.v_(avg[0]) - c.v_(avg[1]); sq += (c.t - tl) * (d0 * d0 + d0 * d1 + d1 * d1) / 3; }
      if (mean) avg.forEach((n, i) => { const v = c.v_(n); sum[i] += (c.t - tl) * (v + last[i]) / 2; last[i] = v; });
      tl = c.t;
    };
    advance(c, start.t + T, T / 1000, next, look(true)); if (trg && !found) advance(c, start.t + 1.5 * T, T / 1000, next, look(false));
  }
  // la fenêtre commence avant le déclenchement : on la décale d'un nombre entier de périodes
  const pos = trig ? trig.pos ?? 0.5 : 0; let t0 = tt - pos * span; let shift = 0; while (t0 + shift * T < start.t) shift++; t0 += shift * T;
  c.restore(start);
  advance(c, t0, dtc, next);
  const dt = Math.max(Math.min(span / 1200, T / 120), span / 24000);
  const t = [], y = nodes.map(() => []);
  const rec = () => { t.push(c.t - t0); nodes.forEach((n, i) => y[i].push(c.v_(n))); };
  let sat = new Set(); const slew = new Set();
  rec(); advance(c, t0 + span, dt, next, () => { rec(); for (const u of c.U) { if (Math.abs(u.reg) === 2) sat.add(u.name); if (Math.abs(u.reg) === 1) slew.add(u.name); } });
  return { t, y, span, trigAt: pos * span, avg: sum.map(v => v / T), sq: sq / T, triggered: found, periodic, sat: [...sat], slew: [...slew] };
}

// Mesures automatiques sur une trace
export function measure(t, y) {
  if (!t.length) return null;
  let max = -Infinity, min = Infinity, sum = 0, sq = 0;
  for (let i = 0; i < y.length; i++) { if (y[i] > max) max = y[i]; if (y[i] < min) min = y[i]; if (i) { const h = t[i] - t[i - 1]; sum += h * (y[i] + y[i - 1]) / 2; sq += h * (y[i] ** 2 + y[i - 1] ** 2) / 2; } }
  const D = t[t.length - 1] - t[0], vpp = max - min, mid = (max + min) / 2, hyst = vpp * 0.1, up = [];
  let armed = false;
  if (vpp > 1e-4) for (let i = 1; i < y.length; i++) { if (y[i] < mid - hyst) armed = true; if (armed && y[i - 1] < mid && y[i] >= mid) { up.push(t[i - 1] + (mid - y[i - 1]) / (y[i] - y[i - 1]) * (t[i] - t[i - 1])); armed = false; } }
  const T = up.length > 1 ? (up[up.length - 1] - up[0]) / (up.length - 1) : null;
  return { max, min, vpp, mean: sum / D, rms: Math.sqrt(sq / D), T, f: T ? 1 / T : null };
}

// Fondamental (amplitude, phase) d'une trace, par projection sur un nombre entier de périodes
export function phasor(t, y, f) {
  const n = Math.floor((t[t.length - 1] - t[0]) * f + 1e-6); if (n < 1) return null;
  const end = t[0] + n / f, w = 2 * Math.PI * f; let re = 0, im = 0;
  for (let i = 1; i < t.length; i++) {
    let t1 = t[i], y1 = y[i]; const t0 = t[i - 1], y0 = y[i - 1]; if (t0 >= end) break;
    if (t1 > end) { y1 = y0 + (y1 - y0) * (end - t0) / (t1 - t0); t1 = end; }
    const h = (t1 - t0) / 2; re += h * (y0 * Math.cos(w * t0) + y1 * Math.cos(w * t1)); im -= h * (y0 * Math.sin(w * t0) + y1 * Math.sin(w * t1));
  }
  const k = 2 * f / n; return [re * k, im * k];
}
export const logspace = (a, b, perDec) => { const n = Math.max(2, Math.round(Math.log10(b / a) * perDec)); return Array.from({ length: n + 1 }, (_, i) => a * (b / a) ** (i / n)); };
export function bode(c, node, inNode, freqs) {
  c.dc(0); let prev = null;
  return freqs.map(f => { const [o, i] = c.ac(f, [node, inNode]); const d = i[0] ** 2 + i[1] ** 2 || 1e-30; const re = (o[0] * i[0] + o[1] * i[1]) / d, im = (o[1] * i[0] - o[0] * i[1]) / d; let ph = Math.atan2(im, re) * 180 / Math.PI; if (prev !== null) { while (ph - prev > 180) ph -= 360; while (ph - prev < -180) ph += 360; } prev = ph; return { f, g: 20 * Math.log10(Math.max(Math.hypot(re, im), 1e-9)), ph }; });
}
