// ELC AL 936N
import { ns } from './kit.js';
import { psuSet } from '../engine/bench.js';
const MODES = [['separate', 'Separate', 72, '#ff3b30'], ['tracking', 'Tracking', 86, '#ff3b30'], ['series', 'Series', 100, '#ff3b30'], ['parallel', 'Parallel', 113, '#ff3b30']], INK = '#2b3142', RED = '#ff2a2a';
const three = v => { const a = Math.abs(v); return (v < -0.05 ? '-' : '') + (a.toFixed(1).length < 4 ? '0' : '') + a.toFixed(1); };
export function draw(p, s) {
  const S = s.S, on = S.psu, R = s.res?.psu, Q = psuSet(S), W = 285, H = 151, coupled = ['series', 'parallel'].includes(S.mode);
  p.rect(0, 0, W, H, '#cfcdc4', { r: 3 }); p.rect(2.2, 2.2, W - 4.4, H - 4.4, p.grad(0, 0, 0, H, '#f1f0ea', '#e5e3da'), { r: 2.5, stroke: '#b7b4a8', lw: 0.4 });
  p.text('elc', 27, 9.6, 13, { col: INK, w: 900, ls: 0.2 }); p.line([[6, 10.6], [15, 10.6]], INK, 1.4); p.line([[39, 10.6], [184, 10.6]], INK, 1.4); p.text('DC POWER SUPPLY', 211, 10.6, 5.2, { col: INK, w: 700 }); p.text('AL 936N', 258, 10.3, 8.6, { col: INK, w: 800 });
  const mod = (x, w, t) => { p.rect(x, 17, w, 122, null, { r: 3, stroke: INK, lw: 0.45 }); p.g.save(); p.g.beginPath(); p.g.roundRect(x, 17, w, 122, 3); p.g.clip(); p.rect(x, 17, w, 7.4, INK); p.g.restore(); p.text(t, x + w / 2, 21, 4.6, { col: '#f4f3ee', w: 600 }); };
  mod(5, 100, 'DC POWER SUPPLY A - MASTER'); mod(107, 98, 'DC POWER SUPPLY B - SLAVE'); mod(208, 72, 'AUXILIARY');
  const disp = (x, y, v, lit) => { p.rect(x, y, 36, 19, '#3b0a0c', { r: 1.4, stroke: '#1b0506', lw: 0.9 }); p.rect(x + 0.6, y + 0.6, 34.8, 7, 'rgba(255,255,255,.05)', { r: 1 }); if (on && lit) p.seg(v.padStart(3 + (v.includes('.') ? 1 : 0), '0'), x + (v.startsWith('-') ? 1 : 4.5), y + 3.6, 11.8, RED, { off: 'rgba(255,40,40,.07)', adv: v.startsWith('-') ? 0.74 : 0.84 }); };
  const icc = S.icc, U = i => { if (icc !== null && icc === i) return 0; const u = R?.[i]?.u ?? Q[i].v; return Q[i].on ? u : Q[i].v; }, I = i => icc === i ? Q[i].lim : Q[i].on ? R?.[i]?.i || 0 : 0, cc = i => icc === i || (Q[i].on && R?.[i]?.cc);
  const ua = S.mode === 'series' ? U(0) + U(1) : U(0);
  disp(11, 27, three(ua), true); disp(61, 27, I(0).toFixed(2), true); disp(111, 27, three(U(1)), !coupled); disp(163, 27, I(1).toFixed(2), !coupled);
  const xv = S.auxI ? I(2).toFixed(2) : U(2) < 5.5 ? U(2).toFixed(2) : three(U(2)); disp(226, 27, xv, true);
  for (const [i, x0, x1] of [[0, 39, 88], [1, 128, 179]]) { const l = on && !(i && coupled); p.text('U', x0, 49.5, 3.6, { col: INK }); p.text('I', x1, 49.5, 3.6, { col: INK }); p.led(x0, 54, 1.7, '#5dff3c', l && !cc(i)); p.led(x1, 54, 1.7, '#ff3b30', l && !!cc(i)); p.text('REGULATION', (x0 + x1) / 2, 54, 3.7, { col: INK, w: 600 }); p.line([[x0 + 4, 54], [x0 + 10, 54]], INK); p.line([[x1 - 10, 54], [x1 - 4, 54]], INK); }
  const arc = (x, y, r) => { const g = p.g; g.beginPath(); g.arc(x, y, r, -2.2, -0.75); g.arc(x, y, r + 1.6, -0.75, -0.8, true); g.strokeStyle = INK; g.lineWidth = 0.45; g.stroke(); };
  const an = (v, m) => -2.4 + 4.8 * v / m, K = (id, x, y, r, a, tip) => { arc(x, y, r + 2); p.knob(id, x, y, r, { a, tip, col: ['#77787c', '#3a3b3e'] }); };
  K('va', 46, 73, 8.6, an(co(S, 'a'), 30), 'Tension A : glisse ou molette'); K('ia', 87, 73, 8.6, an(S.ia, 3), 'Limite de courant A'); K('fa', 63, 98, 6.4, an((S.fa || 0) + 0.5, 1), 'Réglage fin de A'); p.text('fine', 63, 88.4, 3.4, { col: INK });
  K('vb', 128, 73, 8.6, an(co(S, 'b'), 30), 'Tension B'); K('ib', 180, 73, 8.6, an(S.ib, 3), 'Limite de courant B'); K('fb', 142, 98, 6.4, an((S.fb || 0) + 0.5, 1), 'Réglage fin de B'); p.text('fine', 142, 88.4, 3.4, { col: INK }); K('aux', 244, 73, 8.6, an(S.aux - 2, 13), 'Tension auxiliaire, 2 à 15 V');
  p.text('0 - 30V', 45, 86, 4.4, { col: INK, w: 600 }); p.text('Series', 43, 92, 3.2, { col: INK }); p.text('0 - 60V', 43, 95.6, 3.2, { col: INK }); p.text('0 - 3A', 90, 86, 4.4, { col: INK, w: 600 }); p.text('0 - 30V', 124, 86, 4.4, { col: INK, w: 600 }); p.text('0 - 3A', 178, 86, 4.4, { col: INK, w: 600 }); p.text('2 - 15V', 244, 51.5, 4.6, { col: INK, w: 600 }); p.text('Parallel', 82, 109, 3.2, { col: INK }); p.text('0 - 6A', 82, 112.6, 3.2, { col: INK });
  const G = ['#7b7c80', '#55565a']; p.btn('icca', 90, 97, 7.6, 7.6, { fill: G, r: 0.6, tip: 'Icc : en Standby, maintiens appuyé pour lire la limite de courant' }); p.text('Icc', 97.6, 97, 3.8, { col: INK }); p.btn('iccb', 169, 97, 7.6, 7.6, { fill: G, r: 0.6, tip: 'Icc : en Standby, maintiens appuyé pour lire la limite de courant' }); p.text('Icc', 176.6, 97, 3.8, { col: INK });
  p.rect(9, 52, 21, 5.6, INK, { r: 0.8 }); p.text('Mode', 19.5, 54.9, 4.2, { col: '#f4f3ee', w: 700 }); p.line([[34, 58], [34, 134]], INK, 0.35);
  for (const [id, t, y, c] of MODES) { p.text(t, 17.5, y - 5.8, 3, { col: INK }); p.btn(id, 24, y, 7.4, 7.8, { fill: G, r: 0.6, tip: 'Mode ' + t }); p.led(30.8, y - 6.6, 1.4, c, on && S.mode === id); const b = (x, l) => { p.rect(x, y - 2, 4, 3, null, { stroke: INK, lw: 0.3 }); p.line([[x + 1, y + 1], [x + 1, y + 2.6]], INK, 0.3); p.line([[x + 3, y + 1], [x + 3, y + 2.6]], INK, 0.3); if (l) p.text(l, x + 2, y - 3.4, 2, { col: INK }); }; b(8.4, 'A'); if (id !== 'parallel') { b(14, 'B'); if (id !== 'separate') p.line([[11.4, y + 1.6], [15, y + 1.6]], INK, 0.3); } }
  p.text('Standby', 18, 120, 3, { col: INK }); p.btn('standby', 24, 126, 7.4, 7.8, { fill: G, r: 0.6, tip: 'Standby : coupe ou rétablit les sorties A et B' }); p.led(30.8, 119.6, 1.4, S.standby ? '#ff3b30' : '#62d84a', on); p.text('outputs', 13, 127.6, 2.8, { col: INK });
  p.text('Voltage', 226, 89, 3.6, { col: INK }); p.led(236, 89, 1.5, '#ff3b30', on && !S.auxI); p.text('Current', 226, 100, 3.6, { col: INK }); p.led(236, 100, 1.5, '#ff3b30', on && S.auxI); p.text('Display', 256, 87, 3.6, { col: INK }); p.btn('disp', 256, 95, 7.6, 7.6, { fill: G, r: 0.6, tip: 'Affiche la tension ou le courant' });
  for (const [x0, x1] of [[57, 101], [134, 178], [217, 271]]) { p.line([[x0, 143], [x0, 121], [x0 + 5, 121]], INK, 0.5); p.line([[x1 - 3, 121], [x1, 121], [x1, 143]], INK, 0.5); const a = x0 + 9, b = x1 - 9; p.line([[a - 2.6, 121], [a + 2.6, 121]], INK, 1.2); p.line([[a, 118.4], [a, 123.6]], INK, 1.2); p.line([[b - 2.6, 121], [b + 2.6, 121]], INK, 1.2); p.line([[a + 6, 121], [b - 5, 121]], INK, 1.4); const m = (x0 + x1) / 2; p.line([[m, 131], [m - 2.8, 136], [m + 2.8, 136], [m, 131]], INK, 0.4); p.text('!', m, 134.2, 3.4, { col: INK }); }
  p.text('+ Series', 72, 144.6, 3, { col: INK }); p.text('− Series', 162, 144.6, 3, { col: INK }); p.text('Made in FRANCE', 38, 144.6, 2.8, { col: INK }); p.line([[6, 144.6], [26, 144.6]], INK, 1.1); p.line([[84, 144.6], [130, 144.6]], INK, 1.1); p.line([[196, 144.6], [212, 144.6]], INK, 1.1);
  for (const [x, c] of [[66, '#c4161c'], [92, '#1a1a1c'], [117, '#d8d820'], [143, '#c4161c'], [169, '#1a1a1c'], [227, '#c4161c'], [261, '#1a1a1c']]) p.jack(x, 133, 6.6, c);
  p.rect(181, 119, 14, 23, '#111113', { r: 1.2 }); p.rect(183, 121, 10, 19, p.grad(0, 121, 0, 140, ...(on ? ['#0c0c0d', '#4a4a4d'] : ['#4a4a4d', '#0c0c0d'])), { r: 0.8 }); p.line([[186, 126], [190, 126]], '#fff', 0.7); p.g.beginPath(); p.g.arc(188, 135, 1.6, 0, 7); p.g.strokeStyle = '#fff'; p.g.lineWidth = 0.6; p.g.stroke(); p.hot({ id: 'pow', k: 'btn', x: 181, y: 119, w: 14, h: 23, tip: 'Marche / arrêt' }); p.text('I', 188, 115.6, 3.6, { col: INK }); p.text('O', 188, 145.4, 3.4, { col: INK });
}
// tension affichée = gros bouton + fine (± 0,5 V) : les deux boutons sont indépendants
const co = (S, k) => cl(S['v' + k] - (S['f' + k] || 0), 0, 30);
const cl = (v, a, b, d = 2) => +Math.min(b, Math.max(a, v)).toFixed(d);
export function act(st, id) {
  const S = st.S;
  if (MODES.some(m => m[0] === id)) { if (S.mode !== id) { st.patch({ mode: id, standby: true }); st.say('Changement de mode : les sorties sont coupées, appuie sur Standby pour les rétablir.'); } }
  else if (id === 'standby') st.patch({ standby: !S.standby }); else if (id === 'pow') st.patch({ psu: !S.psu }); else if (id === 'disp') st.patch({ auxI: !S.auxI });
  else if (id === 'icca' || id === 'iccb') { if (S.standby) st.patch({ icc: id === 'icca' ? 0 : 1 }); else st.say('Icc ne fonctionne qu\'en Standby.'); }
  else if (!/^(v|i|f)[ab]$|^aux$/.test(id)) ns(st);
}
export function up(st, id) { if (id.startsWith('icc')) st.patch({ icc: null }); }
export function turn(st, id, n) { const S = st.S; if (/^[vf][ab]$/.test(id)) { const k = id[1], F = S['f' + k] || 0, c = cl(co(S, k) + (id[0] === 'v' ? n * 0.5 : 0), 0, 30), f = id[0] === 'f' ? cl(F + n * 0.05, -0.5, 0.5) : F; return st.patch({ ['v' + k]: cl(c + f, 0, 30), ['f' + k]: f }); } const f = { ia: ['ia', 0.05, 0, 3], ib: ['ib', 0.05, 0, 3], aux: ['aux', 0.1, 2, 15] }[id]; if (f) st.patch({ [f[0]]: cl(S[f[0]] + n * f[1], f[2], f[3]) }); }
