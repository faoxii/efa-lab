// Maquette AOP et instruments en 3D
import { useMemo } from 'react';

import { useStore } from '../state.js';
import { BOARD, AOP_TERMS, SLOTS, POTS, TOP, HDR_H, MICRO, isAop, placements } from '../layout.js';
import { boardTexture, panelScreen } from './textures.js';
import { eng } from '../format.js';
import { Instr, hold, grab } from './Bench.jsx';
import { modelOf } from '../engine/bench.js';

import { finger, tapped } from '../device.js';
import { M, mat, G, V, Terminal, ResistorBody } from './parts.jsx';
function Soldered({ s }) {
  const a = AOP_TERMS[s.a], b = AOP_TERMS[s.b], p = [(a.x + b.x) / 2, 0.28, (a.z + b.z) / 2];
  return <group position={p} rotation-y={s.dir === 'v' ? -V : 0}>{s.type === 'R' ? <><mesh geometry={G.lead} material={mat.metal} rotation-z={V} /><ResistorBody v={s.value} /></> : <mesh material={mat.cap} position-y={0.12} castShadow><boxGeometry args={[1.2, 0.8, 0.62]} /></mesh>}</group>;
}
function Pot({ m, id, p }) {
  const x = useStore(s => s.S.pots?.[m]?.[id] ?? 0.5);
  const get = () => useStore.getState().S.pots?.[m]?.[id] ?? 0.5, set = v => useStore.getState().setPot(m, id, v);
  const turn = e => { e.stopPropagation(); hold(); set(get() - Math.sign(e.deltaY) * 0.01); };
  const down = e => { // glisser vers la droite ou vers le haut fait tourner ; le réglage précis s'ouvre en même temps
    if (e.button || finger()) return; e.stopPropagation(); grab(); useStore.setState({ pot: { m, id }, hover: null }); const x0 = e.nativeEvent.clientX, y0 = e.nativeEvent.clientY, v0 = get();
    const mv = q => { const d = q.clientX - x0 + y0 - q.clientY; if (Math.abs(d) > 2) set(v0 + d / 220); }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  const tip = e => !finger() && useStore.setState({ hover: { id: m + id, text: `Potentiomètre ${p.t} : A–curseur ${eng(p.v * x, 'Ω')}. Glisse pour tourner, clique pour régler précisément.`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } });
  return <group position={[p.x, TOP, p.z]} onWheel={turn} onPointerDown={down} onClick={e => { e.stopPropagation(); if (finger() && tapped(e)) useStore.setState({ pot: { m, id }, hover: null }); }} onPointerOver={() => { document.body.style.cursor = 'grab'; }} onPointerMove={tip} onPointerOut={() => { document.body.style.cursor = ''; useStore.setState({ hover: null }); }}><mesh material={mat.blue} position-y={0.4} castShadow><boxGeometry args={[1.7, 0.8, 1.7]} /></mesh><mesh material={mat.blue} position-y={1.05} castShadow><cylinderGeometry args={[0.55, 0.66, 0.6, 24]} /></mesh>{[1.42, 1.56, 1.7].map(y => <mesh key={y} material={mat.blue} position-y={y}><cylinderGeometry args={[0.46, 0.46, 0.08, 24]} /></mesh>)}
    <group position-y={2.05} rotation-y={-(x - 0.5) * 4.7}><mesh material={mat.white}><cylinderGeometry args={[0.24, 0.24, 1, 16]} /></mesh><mesh material={mat.black} position={[0, 0.51, 0]}><boxGeometry args={[0.07, 0.03, 0.44]} /></mesh></group></group>;
}
const Dec = ({ p }) => <mesh geometry={G.hdr} material={mat.black} position={[p[0], TOP + HDR_H / 2, p[1]]} castShadow />;
function Micro({ q: [x, z, a, b, , sd] }) { // prise jack transparente et ses deux barrettes
  return <group><group position={[x, TOP, z]} onPointerMove={e => useStore.setState({ hover: { id: 'mic', text: 'Prise jack audio : présente sur la carte, non simulée ici.', x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } })} onPointerOut={() => useStore.setState({ hover: null })}>
    <mesh material={mat.black} position={[-sd * 0.85, 0.65, 0]} castShadow><boxGeometry args={[0.7, 1.3, 1.9]} /></mesh><mesh material={mat.black} position={[sd * 0.1, 0.12, 0]}><boxGeometry args={[2.2, 0.24, 1.9]} /></mesh><mesh material={mat.clear} position={[sd * 0.32, 0.72, 0]}><boxGeometry args={[1.7, 1.1, 1.8]} /></mesh>
    {[-0.5, 0, 0.45].map((k, i) => <mesh key={i} material={mat.metal} position={[sd * 0.3, 0.45 + i * 0.22, k]} rotation-y={0.12 * (i - 1)}><boxGeometry args={[1.35, 0.06, 0.16]} /></mesh>)}<mesh material={mat.steel} position={[sd * 1.45, 0.72, 0]} rotation-z={V} castShadow><cylinderGeometry args={[0.52, 0.52, 0.6, 20]} /></mesh><mesh material={mat.hole} position={[sd * 1.76, 0.72, 0]} rotation-y={sd * V}><circleGeometry args={[0.26, 20]} /></mesh></group>
    <Dec p={[x + 0.1, a]} /><Dec p={[x - sd * 0.1, b]} /></group>;
}
const select = m => useStore.setState({ selected: m, tab: 'cablage' });
function Aop({ m, pos }) {
  const n = +m[3], tx = useMemo(() => boardTexture(n), [n]), S = useStore(s => s.S), nm = modelOf(S, m).name.replace(' (LTspice)', '');
  const mats = useMemo(() => [mat.side, mat.side, M('#fff', { map: tx, roughness: 0.6 }), mat.side, mat.side, mat.side], [tx]);
  const chip = useMemo(() => { const { c, g, t } = panelScreen(256, 160); g.fillStyle = '#1a1a1d'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#d6d6d6'; g.font = '700 66px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.fillText(nm, 128, 88); g.beginPath(); g.arc(226, 132, 11, 0, 7); g.fill(); void c; return t; }, [nm]);
  const ix = (AOP_TERMS.p1.x + AOP_TERMS.p8.x) / 2, iz = (AOP_TERMS.p1.z + AOP_TERMS.p4.z) / 2;
  return (
    <group position={pos}>
      <mesh position-y={TOP - 0.1} material={mats} castShadow receiveShadow><boxGeometry args={[BOARD.w, 0.2, BOARD.d]} /></mesh>
      {[-1, 1].flatMap(i => [-1, 1].map(j => <mesh key={i + ':' + j} material={mat.black} position={[i * (BOARD.w / 2 - 0.8), 0.25, j * (BOARD.d / 2 - 0.8)]}><cylinderGeometry args={[0.35, 0.35, 0.5, 12]} /></mesh>))}
      <group position-y={TOP}>{Object.values(SLOTS).filter(s => s.type !== 'NC').map(s => <Soldered key={s.a} s={s} />)}
        {[-2.2, 2.58].map(z => <mesh key={z} material={mat.cap} position={[ix, 0.5, iz + z]} castShadow><boxGeometry args={[1.43, 1, 0.78]} /></mesh>)}{/* découplage, à l'écart du boîtier comme sur la carte */}
        <group position={[ix, 0.35, iz]} onClick={e => { e.stopPropagation(); select(m); }} onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }}>
          <mesh material={mat.black} castShadow><boxGeometry args={[1.13, 0.5, 1.7]} /></mesh><mesh position-y={0.252} rotation-x={-V} rotation-z={V}><planeGeometry args={[1.6, 1]} /><meshBasicMaterial map={chip} toneMapped={false} /></mesh>
          {[-1, 1].flatMap(s => [0, 1, 2, 3].map(i => <mesh key={s + ':' + i} material={mat.metal} position={[s * 0.68, -0.12, -0.66 + i * 0.44]}><boxGeometry args={[0.24, 0.3, 0.16]} /></mesh>))}
        </group></group>
      {MICRO.map(q => <Micro key={q[4]} q={q} />)}
      {Object.entries(POTS).map(([id, p]) => <Pot key={id} m={m} id={id} p={p} />)}
      {Object.entries(AOP_TERMS).map(([id, t]) => <Terminal key={id} id={m + ':' + id} t={t} y0={TOP} />)}
    </group>);
}
export function Boards() { const active = useStore(s => s.active), P = placements(active); return active.map(m => isAop(m) ? <Aop key={m} m={m} pos={[P[m].x, 0, P[m].z]} /> : <Instr key={m} m={m} p={P[m]} />); }
