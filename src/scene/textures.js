// Sérigraphie de la maquette et marquages, dessinés sur canvas
import * as THREE from 'three';
import { SMALL } from '../device.js';
import { BOARD, AOP_TERMS, POTS, MICRO } from '../layout.js';
const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export function boardTexture(n) {
  const K = SMALL ? 36 : 56, { w, d } = BOARD, [c, g] = canvas(w * K, d * K);
  g.fillStyle = '#0f4634'; g.fillRect(0, 0, c.width, c.height);
  { const im = g.getImageData(0, 0, c.width, c.height), a = im.data; for (let i = 0; i < a.length; i += 4) { const k = (Math.random() - 0.5) * 7; a[i] += k; a[i + 1] += k; a[i + 2] += k; } g.putImageData(im, 0, 0); }
  const X = x => (x + w / 2) * K, Z = z => (z + d / 2) * K, T = AOP_TERMS;
  const txt = (s, x, z, size = 0.42, al = 'center', col = '#e8f0ea') => { g.fillStyle = col; g.font = `600 ${size * K}px "JetBrains Mono", ui-monospace, monospace`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, X(x), Z(z)); };
  g.strokeStyle = 'rgba(232,240,234,.75)'; g.lineWidth = 2.5;
  for (const t of Object.values(T)) { if (t.kind === 'ban') { g.beginPath(); g.arc(X(t.x), Z(t.z), 1.45 * K, 0, 7); g.stroke(); } if (t.kind === 'hdr') { const [a, b] = t.dir === 'h' ? [0.74, 0.3] : [0.3, 0.74]; g.strokeRect(X(t.x - a), Z(t.z - b), 2 * a * K, 2 * b * K); } }
  const at = (id, s, dx, dz, size, al) => txt(s, T[id].x + dx, T[id].z + dz, size, al);
  at('b_in1', 'IN1', -1.2, 1.75, 0.5); at('b_in2', 'IN2', -1.2, 1.75, 0.5); at('b_in3', 'IN3', -1.2, 1.75, 0.5);
  at('b_vp', '+Vcc', 0, -1.95, 0.42); at('b_g0', 'GND', 0, -1.95, 0.42); at('b_vm', '-Vcc', 0, -1.95, 0.42);
  txt('Module', -1.6, -6.2, 0.42); txt('Amplificateur Opérationnel', -1.6, -5.7, 0.42);
  for (const i of [1, 2, 3, 4]) at('p' + i, String(i), -1.05, 0, 0.4); for (const i of [5, 6, 7, 8]) at('p' + i, String(i), 1.05, 0, 0.4);
  for (const i of [1, 2, 3, 4]) at('g' + i, 'GND', 0, 0.62, 0.36);
  at('h_out', 'OUT', 0, 1.2, 0.5); txt('NC', T.nc1a.x, 1.6 + T.nc1a.z, 0.4); txt('NC', T.nc2a.x, 1.55 + T.nc2a.z, 0.4); txt('NC', (T.nc3a.x + T.nc3b.x) / 2, T.nc3a.z, 0.4);
  const mid = (a, b) => [(T[a].x + T[b].x) / 2, (T[a].z + T[b].z) / 2]; const lab = (s, a, b, dx, dz) => { const [x, z] = mid(a, b); txt(s, x + dx, z + dz, 0.27); };
  lab('1µF', 'c1a', 'c1b', 0, -0.66); lab('100k', 'r7a', 'r7b', 0, 0.42); lab('10k', 'r8a', 'r8b', 0, 0.42);
  for (const [r, s] of [['r1', '10k'], ['r2', '10k'], ['r3', '1k'], ['r4', '10k'], ['r5', '1k'], ['r6', '4k7']]) at(r + 'b', s, 0, 1.02, 0.28);
  for (const i of [1, 2, 3, 4]) at('h_bnc' + i, 'BNC' + i, 0, -0.55, 0.3);
  for (const p of Object.values(POTS)) txt(p.t, p.x + 1.75, p.z, 0.5);
  g.fillStyle = '#dfe5e6'; g.fillRect(X(-w / 2 + 1.7), Z(-d / 2 + 0.15), 2 * K, 1.3 * K); txt('N°', -w / 2 + 0.95, -d / 2 + 0.8, 0.8); txt(String(n), -w / 2 + 2.7, -d / 2 + 0.8, 0.9, 'center', '#1f2a44');
  g.font = `400 ${0.5 * K}px "Helvetica Neue", Arial`; g.textAlign = 'left'; g.fillStyle = '#eef4f0'; g.fillText('centrale', X(-1.45), Z(8.05)); { const wd = g.measureText('centrale').width; g.font = `700 ${0.5 * K}px "Helvetica Neue", Arial`; g.fillText('lille', X(-1.45) + wd, Z(8.05)); } txt('IG2I', 0.95, 8.5, 0.32); g.beginPath(); g.arc(X(-1.85), Z(8.05), 0.24 * K, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#eef4f0'; g.beginPath(); g.arc(X(-1.75), Z(8), 0.62 * K, 1.8, 4.6); g.stroke();
  for (const [x, z, a, b, n, sd] of MICRO) { g.strokeStyle = 'rgba(232,240,234,.6)'; g.lineWidth = 2; g.strokeRect(X(x - 1.25), Z(z - 1), 2.5 * K, 2 * K); txt(sd > 0 ? 'Left' : 'Right ' + n, x - sd * 1.75 + (sd < 0 ? 0.2 : 0), a, 0.3); txt(sd > 0 ? 'Right' : 'Left ' + n, x - sd * 1.6 + (sd < 0 ? 0.2 : 0), b, 0.3); }
  return tex(c);
}
export function panelScreen(w = 512, h = 256) { const [c, g] = canvas(w, h); return { c, g, t: tex(c) }; }
