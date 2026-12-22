// Géométrie du banc et table des bornes. Maquette « Module Amplificateur Opérationnel » relevée sur photo.
// Chaque borne : { x, z, net, kind: hdr|ban|bnc, dir, color, label }. Les bornes de même « net » sont reliées sur le circuit imprimé.
export const BOARD = { w: 24.4, d: 23 };
export const TOP = 0.6, HDR_H = 1.1, PITCH = 0.44;
const px = (x, y) => [(x - 560) / 42, (y - 815) / 42];
const T = {};
const add = (id, X, Y, net, kind, label, o = {}) => { const [x, z] = px(X, Y); T[id] = { x, z, net, kind, label, dir: 'h', ...o }; };

// bornes bananes
add('b_in1', 240, 440, 'in1', 'ban', 'IN1 (blanc)', { color: '#eceae4' }); add('b_g1', 250, 575, 'gnd', 'ban', 'GND (IN1)', { color: '#17171a' });
add('b_in2', 262, 710, 'in2', 'ban', 'IN2 (orange)', { color: '#f0561d' }); add('b_g2', 262, 850, 'gnd', 'ban', 'GND (IN2)', { color: '#17171a' });
add('b_in3', 270, 990, 'in3', 'ban', 'IN3 (jaune)', { color: '#eec60a' }); add('b_g3', 270, 1128, 'gnd', 'ban', 'GND (IN3)', { color: '#17171a' });
add('b_vp', 482, 425, 'vp', 'ban', '+Vcc (rouge)', { color: '#dc2a26' }); add('b_g0', 645, 425, 'gnd', 'ban', 'GND (alimentation)', { color: '#17171a' }); add('b_vm', 812, 425, 'vm', 'ban', '−Vcc (bleu)', { color: '#1b46a0' });
add('b_out', 665, 1068, 'out', 'ban', 'OUT (vert)', { color: '#2fae3f' }); add('b_g4', 885, 1068, 'gnd', 'ban', 'GND (OUT)', { color: '#17171a' });
// barrettes des entrées et de la sortie
add('h_in1', 362, 440, 'in1', 'hdr', 'IN1', { dir: 'v' }); add('h_in2', 372, 708, 'in2', 'hdr', 'IN2', { dir: 'v' }); add('h_in3', 380, 976, 'in3', 'hdr', 'IN3', { dir: 'v' }); add('h_out', 768, 1052, 'out', 'hdr', 'OUT', { dir: 'v' });
// composants soudés : deux barrettes chacun
export const SLOTS = {};
const slot = (id, type, value, A, B, dir) => { SLOTS[id] = { type, value, a: id + 'a', b: id + 'b', dir }; const nm = type === 'NC' ? 'Emplacement libre NC' : (type === 'R' ? 'Résistance ' : 'Condensateur ') + { 1e4: '10 kΩ', 1000: '1 kΩ', 4700: '4,7 kΩ', 1e5: '100 kΩ', 1e-6: '1 µF' }[value]; const s = dir === 'v' ? ['haut', 'bas'] : ['gauche', 'droite']; add(id + 'a', ...A, id + 'a', 'hdr', `${nm} (${s[0]})`, { dir }); add(id + 'b', ...B, id + 'b', 'hdr', `${nm} (${s[1]})`, { dir }); };
slot('nc1', 'NC', 0, [420, 680], [420, 812], 'v'); slot('r1', 'R', 1e4, [465, 660], [465, 828], 'v'); slot('r2', 'R', 1e4, [509, 660], [509, 828], 'v'); slot('r3', 'R', 1000, [553, 660], [553, 828], 'v');
slot('nc2', 'NC', 0, [428, 948], [428, 1080], 'v'); slot('r4', 'R', 1e4, [473, 928], [473, 1093], 'v'); slot('r5', 'R', 1000, [517, 928], [517, 1093], 'v'); slot('r6', 'R', 4700, [561, 928], [561, 1093], 'v');
slot('c1', 'C', 1e-6, [648, 550], [818, 550], 'h'); slot('r7', 'R', 1e5, [648, 595], [818, 595], 'h'); slot('r8', 'R', 1e4, [648, 640], [818, 640], 'h'); slot('nc3', 'NC', 0, [664, 687], [804, 687], 'h');
// AOP (DIP 8). Les broches 4 et 7 sont reliées aux alimentations sur la carte.
const IC = [['p1', 672, 762, 'p1', '1 · offset'], ['p2', 672, 803, 'p2', '2 · entrée −'], ['p3', 672, 844, 'p3', '3 · entrée +'], ['p4', 672, 885, 'vm', '4 · −Vcc'], ['p8', 818, 762, 'p8', '8 · NC'], ['p7', 818, 803, 'vp', '7 · +Vcc'], ['p6', 818, 844, 'p6', '6 · sortie'], ['p5', 818, 885, 'p5', '5 · offset']];
for (const [id, X, Y, net, l] of IC) add(id, X, Y, net, 'hdr', 'Broche ' + l);
add('g1', 666, 950, 'gnd', 'hdr', 'GND'); add('g2', 832, 950, 'gnd', 'hdr', 'GND'); add('g3', 300, 1218, 'gnd', 'hdr', 'GND'); add('g4', 822, 1218, 'gnd', 'hdr', 'GND');
// potentiomètres : curseur seul en haut, extrémités en bas
export const POTS = { p5k: { v: 5e3, y: 475, t: '5K' }, p10k: { v: 1e4, y: 667, t: '10K' }, p50k: { v: 5e4, y: 855, t: '50K' } };
for (const [id, p] of Object.entries(POTS)) { add(id + 'w', 953, p.y - 65, id + 'w', 'hdr', `Potentiomètre ${p.t} · curseur`); add(id + 'a', 921, p.y + 62, id + 'a', 'hdr', `Potentiomètre ${p.t} · extrémité A`); add(id + 'b', 998, p.y + 62, id + 'b', 'hdr', `Potentiomètre ${p.t} · extrémité B`); [p.x, p.z] = px(956, p.y); }
// BNC et leurs barrettes
[[155, 1], [415, 2], [682, 3], [955, 4]].forEach(([X, i]) => { add('bnc' + i, X, 1262, 'bnc' + i, 'bnc', 'BNC ' + i); add('h_bnc' + i, X, 1172, 'bnc' + i, 'hdr', 'BNC ' + i); });
export const AOP_TERMS = T;
// prises micro (présentes sur la carte, non simulées) : x, z, z des deux barrettes, numéro, côté
export const MICRO = [[85, 515, 455, 583, 1, -1], [90, 785, 720, 855, 2, -1], [95, 1050, 975, 1122, 3, -1], [1022, 1050, 967, 1133, 4, 1]].map(([x, y, a, b, n, sd]) => { const [X, Z] = px(x, y); return [X, Z, px(0, a)[1], px(0, b)[1], n, sd]; });

// Instruments : façades à l'échelle (cotes en mm, relevées sur photo et notices), K = unités 3D par mm
export const K = 0.062, LEAN = 0.3;
const F = (fw, fh, title, desc, terms) => ({ face: true, fw, fh, w: fw * K, h: fh * K, d: 11, title, desc, terms: Object.fromEntries(terms.map(([id, fx, fy, net, kind, label, color]) => [id, { fx, fy, x: (fx - fw / 2) * K, y: (fh / 2 - fy) * K, z: 0, net, kind, label, color, dir: 'h' }])) });
export const INSTR = {
  psu: F(285, 151, 'Alimentation ELC AL 936N', 'Trois alimentations isolées : A (maître), B (esclave) et auxiliaire. En mode Separate, pour obtenir −15 V, relie le − de A au + de B : ce point devient ton 0 V, et le − de B est à −15 V. En mode Tracking, cette liaison est faite dans l\'appareil. Changer de mode coupe les sorties : appuie sur Standby pour les rétablir.', [['ap', 66, 133, 'ap', 'ban', 'A (+)', '#c4161c'], ['am', 92, 133, 'am', 'ban', 'A (−)', '#17171a'], ['pe', 117, 133, 'ref', 'ban', 'Terre', '#d8d820'], ['bp', 143, 133, 'bp', 'ban', 'B (+)', '#c4161c'], ['bm', 169, 133, 'bm', 'ban', 'B (−)', '#17171a'], ['cp', 227, 133, 'cp', 'ban', 'AUX (+)', '#c4161c'], ['cm', 261, 133, 'cm', 'ban', 'AUX (−)', '#17171a']]),
  gbf: F(261, 104, 'GBF Agilent 33220A', 'Générateur de signaux 20 MHz, sortie 50 Ω. Un T BNC est monté sur la sortie : un côté part vers la maquette, l\'autre vers l\'oscilloscope. La tresse du câble BNC transporte la masse, il n\'y a donc pas de fil de masse à ajouter. Pense à Utility → Output Setup → Load : High Z.', [['out', 233, 86, 'gbf', 'bnc', 'Output · T BNC, côté gauche'], ['out2', 253, 86, 'gbf', 'bnc', 'Output · T BNC, côté droit']]),
  scope: F(381, 204, 'Oscilloscope DSO-X 2004A', 'Quatre voies, 1 MΩ d\'entrée. Les masses des voies sont reliées entre elles et à la terre : on ne mesure que des tensions par rapport à la masse.', [1, 2, 3, 4].map(i => ['ch' + i, 232.4 + (i - 1) * 38.55, 180, 'ch' + i, 'bnc', 'Voie ' + i])),
  dmm: F(254, 104, 'Multimètre Agilent 34401A', 'Multimètre 6½ digits. Entrées Input HI et LO : il mesure la différence entre les deux, sans référence à la masse. En Ω, coupe l\'alimentation du montage avant de mesurer. Les deux bornes Sense, à gauche, servent en Ω 4W (Shift puis Ω 2W). La borne I sert à mesurer un courant (Shift puis DC V ou AC V) : elle se branche en série, avec LO.', [['v', 230, 27, 'dv', 'ban', 'Input HI', '#c4161c'], ['com', 230, 45, 'dcom', 'ban', 'Input LO', '#17171a'], ['sv', 209, 27, 'sv', 'ban', 'Ω4W Sense HI', '#c4161c'], ['scom', 209, 45, 'scom', 'ban', 'Ω4W Sense LO', '#17171a'], ['i', 230, 65, 'di', 'ban', 'Entrée courant I', '#c4161c']]),
  bal: { w: 18, h: 2.6, d: 12.5, title: 'Balance (cellule de pesée)', desc: 'Pèse-personne ouvert avec une cellule de charge en aluminium : quatre jauges (R0 = 1 kΩ) en pont de Wheatstone. Rouge et noir : alimentation du pont. Vert et blanc : bornes de mesure. Décalage et sensibilité viennent de tes relevés du TP1 sous 10 V : 1,19 mV à vide, puis 53,5 µV par rondelle. L\'ordre vert (1) / blanc (2) reste à vérifier.', terms: Object.fromEntries([['gnd', -3.4, 'bg', 'Noir · GND du pont', '#17171a'], ['s2', -1.1, 'b2', 'Blanc · borne (2)', '#e9e7e1'], ['s1', 1.2, 'b1', 'Vert · borne (1)', '#1d7a3c'], ['vcc', 3.5, 'bv', 'Rouge · Vcc du pont', '#c4161c']].map(([id, x, net, label, color]) => [id, { x, y: 1.35, z: 6.25, net, kind: 'ban', label, color, dir: 'h' }])) },
};
export const isAop = m => m.startsWith('aop');
export const termsOf = m => isAop(m) ? AOP_TERMS : INSTR[m].terms;
export const sizeOf = m => isAop(m) ? BOARD : INSTR[m];
export const titleOf = m => isAop(m) ? 'Maquette AOP ' + m[3] : INSTR[m].title;
export const term = id => { const [m, t] = id.split(':'); return termsOf(m)?.[t]; };
export const termLabel = id => { const [m] = id.split(':'); return `${titleOf(m)} · ${term(id).label}`; };
export const MOD_ORDER = ['aop1', 'aop2', 'aop3', 'psu', 'gbf', 'scope', 'dmm', 'bal'];

const row = (l, z, res, gap = 2.5) => { let W = -gap; for (const m of l) W += sizeOf(m).w + gap; let x = -W / 2; for (const m of l) { const w = sizeOf(m).w; res[m] = { x: x + w / 2, y: 0, z, lean: 0 }; x += w + gap; } return W; };
export const SHELF_Z = -14.5;
// place chaque module ; pour un instrument, le point donné est le centre de sa façade, penchée en arrière
export function placements(active) {
  const res = {}, on = l => l.filter(m => active.includes(m));
  row(on(['aop1', 'aop2', 'aop3']), 0, res, 3); row(on(['bal']), active.some(isAop) ? 19 : 1, res, 4);
  const cols = [on(['psu']), on(['dmm', 'gbf']), on(['scope'])].filter(c => c.length), W = cols.reduce((a, c) => a + INSTR[c[0]].w + 2, -2); let x = -W / 2;
  const up = [Math.cos(LEAN), -Math.sin(LEAN)], y0 = 11 * Math.sin(LEAN) + 0.4;
  for (const c of cols) { const w = Math.max(...c.map(m => INSTR[m].w)); let o = 0; for (const m of c) { const h = INSTR[m].h; res[m] = { x: x + w / 2, y: y0 + (o + h / 2) * up[0], z: SHELF_Z + (o + h / 2) * up[1], lean: LEAN }; o += h + 0.75; } x += w + 2; }
  return res;
}
// hauteur des bornes en 3D ; les bornes des appareils sont à l'échelle de leur façade
export const POST = { ban: 2.6, bnc: 1.75 }, SC = 0.52;
export const outOf = m => ({ psu: POST.ban * SC, dmm: 0.12, bal: 0.45, scope: POST.bnc * SC, gbf: 1.25 }[m]);
// position (monde) d'une borne et direction dans laquelle on enfiche
export function termPose(id, active) {
  const [m] = id.split(':'), t = term(id), p = placements(active)[m]; if (!p || !t) return null;
  if (isAop(m)) return { p: [p.x + t.x, TOP + (t.kind === 'hdr' ? HDR_H : POST[t.kind]), p.z + t.z], n: [0, 1, 0] };
  const out = outOf(m); if (m === 'bal') return { p: [p.x + t.x, t.y, p.z + t.z + out], n: [0, 0, 1] };
  const c = Math.cos(p.lean), s = Math.sin(p.lean), sx = m === 'gbf' ? (t.fx < 243 ? -1 : 1) : 0;
  return { p: [p.x + t.x + sx * 0.6, p.y + t.y * c + out * s, p.z - t.y * s + out * c], n: sx ? [sx, 0, 0] : [0, s, c] };
}

// ---------- câbles : chaque prise n'accepte que sa fiche
// Barrette ou borne banane du même point électrique, sur la même maquette
export const twin = (id, kind = 'hdr') => { const [m] = id.split(':'), n = term(id)?.net; if (!isAop(m)) return null; const k = Object.keys(AOP_TERMS).find(k => AOP_TERMS[k].kind === kind && AOP_TERMS[k].net === n); return k ? `${m}:${k}` : null; };
// Type de câble entre deux bornes, ou { err } s'il n'existe pas
export function cable(a, b) {
  const A = term(a), B = term(b), k = [A.kind, B.kind].sort().join('-'), dmm = [a, b].some(t => t.startsWith('dmm:'));
  if (k === 'hdr-hdr') return { t: 'dup', name: 'Fil Dupont' }; if (k === 'ban-ban') return { t: 'ban', name: 'Câble banane' }; if (k === 'bnc-bnc') return { t: 'bnc', name: 'Câble BNC' }; if (k === 'ban-bnc') return { t: 'y', name: 'Cordon BNC vers 2 bananes' };
  if (k === 'ban-hdr' && dmm) return { t: 'probe', name: 'Pointe de touche' };
  const big = A.kind === 'hdr' ? b : a, w = twin(big), what = term(big).kind === 'bnc' ? 'Un câble BNC' : 'Une fiche banane';
  return { err: `${what} n'entre pas dans une barrette. ${w ? `« ${term(big).label} » est déjà reliée à la barrette « ${term(w).label} » : pars de là avec un fil Dupont.` : term(big).kind === 'bnc' ? 'Va d\'abord sur une prise BNC de la maquette, puis pars de sa barrette.' : 'Va d\'abord sur une borne banane de la maquette.'}` };
}
export const NAMES = { hdr: 'Fil Dupont', ban: 'Câble banane', bnc: 'Câble BNC' };
export const endsOf = l => l.c ? [l.a, l.b, l.c] : [l.a, l.b];
// Place restante : un seul câble par prise BNC, trois trous par barrette ; les fiches banane s'empilent
export function full(id, links) {
  const n = links.filter(l => endsOf(l).includes(id)).length, k = term(id).kind;
  return k === 'bnc' && n ? `Cette prise BNC est déjà occupée.${id.startsWith('gbf:') ? ' Utilise l\'autre côté du T.' : ' Retire d\'abord le câble en place.'}` : k === 'hdr' && n > 2 ? 'Les trois trous de cette barrette sont pris. Repars d\'une autre barrette reliée au même point.' : null;
}
// Remet d'aplomb un ancien câblage qui contenait des liaisons impossibles
export function repair(links) {
  const G = { b_in1: 'b_g1', b_in2: 'b_g2', b_in3: 'b_g3', b_out: 'b_g4' };
  return links.flatMap(l => {
    if (l.kind !== 'wire') return [l]; const c = cable(l.a, l.b);
    if (c.t === 'y') { if (l.c) return [l]; const [bnc, red] = term(l.a).kind === 'bnc' ? [l.a, l.b] : [l.b, l.a], [m, p] = red.split(':'); return isAop(m) && G[p] ? [{ ...l, a: bnc, b: red, c: `${m}:${G[p]}` }] : []; }
    if (!c.err) return [l]; const a = term(l.a).kind === 'hdr' ? l.a : twin(l.a), b = term(l.b).kind === 'hdr' ? l.b : twin(l.b); return a && b && term(a).net + a.split(':')[0] !== term(b).net + b.split(':')[0] ? [{ ...l, a, b }] : [];
  });
}

// Même câble (ou composant), une extrémité changée de place : { l } le nouveau lien, ou { err }
export function replug(l, end, id) {
  const n = { ...l, [end]: id }, [A, B] = [term(n.a), term(n.b)], same = (x, y) => x.split(':')[0] === y.split(':')[0] && term(x).net === term(y).net;
  if (l.kind !== 'wire') return A.kind !== 'hdr' || B.kind !== 'hdr' ? { err: 'Un composant s\'enfiche entre deux barrettes noires.' } : n.a.split(':')[0] !== n.b.split(':')[0] ? { err: 'Un composant se pose sur une seule maquette.' } : same(n.a, n.b) ? { err: 'Ces deux barrettes sont déjà reliées entre elles.' } : { l: n };
  const c = cable(n.a, n.b), was = cable(l.a, l.b), tips = ['ban', 'probe'];
  if (l.c ? A.kind !== 'bnc' || B.kind !== 'ban' || term(n.c).kind !== 'ban' : c.err || (c.t !== was.t && !(tips.includes(c.t) && tips.includes(was.t)))) return { err: `${was.name} : cette fiche n'entre pas ici. Choisis une prise éclairée.` };
  if (same(n.a, n.b) || (l.c && n.b === n.c)) return { err: 'Ces deux bornes sont déjà reliées entre elles.' };
  return { l: n };
}
// La borne id peut-elle recevoir le geste en cours ? null s'il n'y en a pas
export function fits(st, id) {
  const { pending, red, move, links, tool } = st, m = x => x.split(':')[0];
  if (move) { const l = links.find(l => l.id === move.id); return !l || endsOf(l).includes(id) ? null : !replug(l, move.end, id).err && !full(id, links); }
  if (!pending || !term(pending) || id === pending) return null; const B = term(id);
  if (red) return id !== red && B.kind === 'ban';
  if (full(id, links) || (m(pending) === m(id) && term(pending).net === B.net)) return false;
  return tool.kind !== 'wire' ? B.kind === 'hdr' && m(pending) === m(id) : !cable(pending, id).err;
}
