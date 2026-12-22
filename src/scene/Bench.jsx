// Instruments de mesure et balance. La façade 3D porte le même dessin interactif que le panneau.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { useStore } from '../state.js';
import { INSTR, K, SC, LEAN, SHELF_Z, placements, isAop } from '../layout.js';
import { SMALL, finger, tapped } from '../device.js';
import { FACES, render, press, hit } from '../faces/index.js';
import { M, mat, cm, V, Terminal } from './parts.jsx';

let ctl = null; // le temps d'un réglage, la caméra ne doit pas bouger
export const hold = () => { if (!ctl) return; ctl.enabled = false; setTimeout(() => { if (ctl && !busy) ctl.enabled = true; }, 0); };
let busy = false;
export const grab = () => { if (!ctl) return; busy = true; ctl.enabled = false; const f = () => { busy = false; ctl.enabled = true; removeEventListener('pointerup', f); removeEventListener('pointercancel', f); }; addEventListener('pointerup', f); addEventListener('pointercancel', f); };
const CASE = { psu: '#c9c6bb', gbf: '#8b8981', dmm: '#8b8981', scope: '#aaa598' }, PX = { psu: 5.2, gbf: 5.6, dmm: 5.6, scope: 6.4 };
const Q = SMALL ? 0.6 : 1; // mémoire limitée sur téléphone
const knobGeo = new THREE.CylinderGeometry(0.93, 1, 1, 40).rotateX(V).translate(0, 0, 0.5), markGeo = new THREE.BoxGeometry(0.12, 0.72, 0.04).translate(0, 0.52, 1);

function Knob({ h, ang, on }) {
  const r = h.r * K, ref = useRef(), I = on.I; useFrame(() => { if (ref.current) ref.current.rotation.z = -(ang.current[h.id] ?? 0); });
  const body = useMemo(() => M(h.col[0], { roughness: 0.5 }), [h.col[0]]); // eslint-disable-line
  return <group position={[(h.cx - I.fw / 2) * K, (I.fh / 2 - h.cy) * K, 0.02]} {...on.knob(h)}><group ref={ref} scale={[r, r, Math.min(0.75, r * 1.15)]}><mesh geometry={knobGeo} material={body} castShadow /><mesh geometry={markGeo} material={cm(h.mark)} /></group></group>;
}
function FacePanel({ m }) {
  const I = INSTR[m], dirty = useRef(true), hots = useRef([]), ang = useRef({}), down = useRef(null), root = useRef(), [knobs, setKnobs] = useState([]);
  const { c, t, face } = useMemo(() => { const c = document.createElement('canvas'); c.width = Math.round(I.fw * PX[m] * Q); c.height = Math.round(I.fh * PX[m] * Q); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return { c, t, face: new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: '#fff', emissiveIntensity: 0.45, color: '#8c8c8c', transparent: true }) }; }, [I, m]);
  useEffect(() => { dirty.current = true; /* canvas neuf : à dessiner, même si rien n'a changé */ const un = useStore.subscribe((a, b) => { if (a.S !== b.S || (a.res !== b.res && (m === 'scope' || (m === 'psu' && a.res?.psu !== b.res?.psu) || (m === 'dmm' && ['dmm', 'dmmAc', 'ohm', 'dmmF'].some(k => a.res?.[k] !== b.res?.[k])))) || a.sui !== b.sui || a.gui !== b.gui || a.cursors !== b.cursors) dirty.current = true; }); return () => { un(); t.dispose(); face.dispose(); }; }, [t, face, m]);
  useFrame(() => { if (!dirty.current) return; dirty.current = false; hots.current = render(c, m, useStore.getState(), down.current); const k = hots.current.filter(h => h.k === 'knob'); for (const h of k) ang.current[h.id] = h.a; if (!knobs.length) setKnobs(k); t.needsUpdate = true; }); // texture canvas : mutation voulue
  const mm = e => { const q = root.current.worldToLocal(e.point.clone()); return [q.x / K + I.fw / 2, I.fh / 2 - q.y / K]; };
  const start = (h, x, y, e, tap) => { if (!tap) grab(); press(m, hots.current, x, y, e.nativeEvent, { tap, get: useStore.getState, onPress: id => { down.current = id; dirty.current = true; } }); };
  const tip = (h, e) => { if (finger()) return; document.body.style.cursor = h?.k === 'btn' ? 'pointer' : h?.k === 'knob' ? 'grab' : ''; const cur = useStore.getState().hover; if (h?.tip) { if (cur?.id !== m + h.id) useStore.setState({ hover: { id: m + h.id, text: h.tip, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); } else if (cur?.id?.startsWith(m)) useStore.setState({ hover: null }); };
  const out = () => { document.body.style.cursor = ''; if (useStore.getState().hover?.id?.startsWith(m)) useStore.setState({ hover: null }); };
  const on = { I, knob: h => { const go = (e, tap) => start(h, h.cx + Math.max(-1, Math.min(1, (mm(e)[0] - h.cx) / h.r)) * h.r * 0.95, h.cy, e, tap); return { onPointerDown: e => { if (finger()) return; e.stopPropagation(); go(e); }, onClick: e => { e.stopPropagation(); if (finger() && tapped(e)) go(e, true); }, onPointerMove: e => { e.stopPropagation(); tip(h, e); }, onPointerOut: out, onWheel: e => { e.stopPropagation(); hold(); FACES[m].turn(useStore.getState(), h.id, -Math.sign(e.deltaY) * (FACES[m].wheelDir?.(useStore.getState(), h.id) ?? 1)); } }; } };
  const wheel = e => { const st = useStore.getState(), h = hit(hots.current, ...mm(e)); if (m !== 'scope' || !h?.soft || st.sui.pop === null) return; e.stopPropagation(); hold(); FACES.scope.turn(st, 'entry', Math.sign(e.deltaY)); };
  const free = h => !h || (h.k === 'lcd' && !useStore.getState().cursors && useStore.getState().sui.pop === null);
  return <group ref={root}>
    <mesh position-z={0.012} material={face} receiveShadow onWheel={wheel} onPointerDown={e => { if (finger()) return; const [x, y] = mm(e), h = hit(hots.current, x, y); if (free(h)) return; e.stopPropagation(); start(h, x, y, e); }} onPointerMove={e => { e.stopPropagation(); tip(hit(hots.current, ...mm(e)), e); }} onPointerOut={out}
      onClick={e => { e.stopPropagation(); if (!tapped(e)) return; const [x, y] = mm(e), h = hit(hots.current, x, y); if (!free(h)) { if (finger()) start(h, x, y, e, true); return; } useStore.setState({ inst: m, selected: m, camCmd: { type: 'face', m, n: Math.random() } }); }}><planeGeometry args={[I.w, I.h]} /></mesh>
    {knobs.map(h => <Knob key={h.id} h={h} ang={ang} on={on} />)}</group>;
}
function Tee({ t }) { // T BNC : un embout sur la sortie, deux départs
  const y = t.out.y, x = (t.out.x + t.out2.x) / 2, z = 1.25;
  return <group position={[x, y, 0]}><mesh material={mat.steel} position-z={0.55} rotation-x={V} castShadow><cylinderGeometry args={[0.36, 0.36, 0.8, 28]} /></mesh><mesh material={mat.tubeM} position-z={1} rotation-x={V}><cylinderGeometry args={[0.24, 0.24, 0.6, 24]} /></mesh><mesh material={mat.steel} position-z={z} rotation-z={V} castShadow><cylinderGeometry args={[0.28, 0.28, 1.5, 24]} /></mesh>
    {['out', 'out2'].map((k, i) => <group key={k} position={[(i ? 1 : -1) * 0.55, 0, z]} rotation-z={i ? -V : V} scale={0.4}><Terminal id={'gbf:' + k} t={{ ...t[k], x: 0, z: 0 }} y0={0} /></group>)}</group>;
}
function Scale({ p }) {
  const I = INSTR.bal, n = useStore(s => s.S.washers), W = I.w, D = I.d, sel = () => useStore.setState({ tab: 'cablage', selected: 'bal' });
  const strip = useMemo(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 260; const g = c.getContext('2d'); g.fillStyle = '#131315'; g.fillRect(0, 0, 1200, 260); g.strokeStyle = '#e9e9e6'; g.lineWidth = 5; g.fillStyle = '#e9e9e6'; g.beginPath(); g.roundRect(50, 40, 210, 180, 22); g.fill(); g.fillStyle = '#17171a'; g.fillRect(128, 66, 18, 66); g.fillRect(164, 66, 18, 66); g.font = '700 46px Helvetica, Arial'; g.textAlign = 'center'; g.fillText('HOLD', 155, 192); g.fillStyle = '#e9e9e6'; g.beginPath(); g.roundRect(320, 40, 830, 180, 22); g.stroke(); g.beginPath(); g.moveTo(520, 40); g.lineTo(520, 220); g.moveTo(960, 40); g.lineTo(960, 220); g.stroke(); g.fillText('kg lb', 420, 146); g.beginPath(); g.arc(420, 130, 72, 0.5, 2.7); g.stroke(); g.beginPath(); g.arc(420, 130, 72, 3.6, 5.8); g.stroke(); g.fillStyle = '#26282a'; g.fillRect(540, 60, 400, 140); g.fillStyle = '#e9e9e6'; g.font = '700 66px Helvetica, Arial'; g.fillText('0.0', 1055, 128); g.font = '700 38px Helvetica, Arial'; g.fillText('TARE', 1055, 186); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return M('#fff', { map: t, roughness: 0.35 }); }, []);
  const wires = useMemo(() => Object.entries(I.terms).map(([k, t], i) => { const V3 = (x, y, z) => new THREE.Vector3(x, y, z); return [new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(t.x, 1.35, 4.5), V3(t.x - 0.3, 1.1, 3.2), V3(-1.8 - i * 0.25, 1.5, 1.5 + i * 0.2), V3(-2.6, 1.4, -0.7 - i * 0.12), V3(-1.4, 1.15, -1.1 + i * 0.14)]), 40, 0.055, 7), { gnd: '#222', s2: '#efeee9', s1: '#1c8a5a', vcc: '#c4201c' }[k]]; }), [I]);
  return <group position={[p.x, 0, p.z]} onClick={e => { e.stopPropagation(); if (tapped(e)) sel(); }}>
    <RoundedBox args={[W, 0.35, D]} radius={0.15} position-y={0.35} material={mat.black} receiveShadow castShadow />
    {[[0, D / 2 - 0.15, W, 0.3], [0, -D / 2 + 0.15, W, 0.3], [-W / 2 + 0.15, 0, 0.3, D], [W / 2 - 0.15, 0, 0.3, D]].map(([x, z, a, b], i) => <mesh key={i} material={mat.black} position={[x, 1.25, z]} castShadow receiveShadow><boxGeometry args={[a, 1.9, b]} /></mesh>)}
    {[-3, 0, 3, 6].map(x => <mesh key={x} material={mat.black} position={[x, 0.7, 0]}><boxGeometry args={[0.1, 0.4, D - 0.6]} /></mesh>)}{[-4, -1.5, 1.5].map(z => <mesh key={z} material={mat.black} position={[1.3, 0.7, z]}><boxGeometry args={[W - 3, 0.4, 0.1]} /></mesh>)}
    <group position={[-W / 2 + 1.55, 2.15, 0]} rotation-z={0.13}><RoundedBox args={[3.1, 0.5, D]} radius={0.2} material={mat.black} castShadow /><mesh material={strip} position-y={0.262} rotation={[-V, 0, V]}><planeGeometry args={[D - 0.7, 2.6]} /></mesh></group>
    <group position={[1.3, 1.05, -0.9]}><mesh material={M0.alu} castShadow><boxGeometry args={[5.4, 0.85, 0.95]} /></mesh><mesh material={M0.tape} position-x={-0.1}><boxGeometry args={[1.9, 0.88, 0.98]} /></mesh>{[-0.32, 0.32].map(k => <mesh key={k} material={mat.black} position={[k, 0, 0]} rotation-x={V}><cylinderGeometry args={[0.24, 0.24, 1, 20]} /></mesh>)}{[-2.3, 2.3].map(k => <mesh key={k} material={mat.steel} position={[k, 0.45, 0]}><cylinderGeometry args={[0.26, 0.26, 0.2, 6]} /></mesh>)}<mesh material={mat.steel} position={[2.3, 0.75, 0]} castShadow><cylinderGeometry args={[0.45, 0.6, 0.6, 24]} /></mesh></group>
    {wires.map(([g, c], i) => <mesh key={i} geometry={g} material={cm(c)} />)}
    <mesh material={M0.plexi} position={[1.6, 2.38, 0]}><boxGeometry args={[W - 3.4, 0.24, D - 0.2]} /></mesh>
    {Array.from({ length: n }, (_, i) => { const k = Math.floor(i / 5), a = [[0, 0], [2.1, 0.5], [-2, 0.6]][k]; return <mesh key={i} material={mat.metal} position={[2.6 + a[0], 2.6 + (i % 5) * 0.2, -0.8 + a[1]]} rotation-x={-V} geometry={washer} castShadow />; })}
    {Object.entries(I.terms).map(([id, t]) => <group key={id} position={[t.x, t.y, D / 2]} rotation-x={V}><mesh material={cm(t.color)} position-y={0.12} castShadow><cylinderGeometry args={[0.56, 0.6, 0.35, 28]} /></mesh><mesh material={cm(t.color)} position-y={-1.1}><cylinderGeometry args={[0.45, 0.45, 1.5, 24]} /></mesh><mesh material={mat.hole} position-y={0.3} rotation-x={-V}><circleGeometry args={[0.32, 24]} /></mesh><mesh material={mat.gold} position-y={0.31} rotation-x={-V}><ringGeometry args={[0.15, 0.22, 20]} /></mesh><group position-y={0.28}><Terminal id={'bal:' + id} t={t} flush /></group></group>)}
    <mesh material={mat.steel} position={[6.4, 1.35, D / 2 + 0.3]} rotation-x={V} castShadow><cylinderGeometry args={[0.72, 0.72, 0.7, 28]} /></mesh><mesh material={mat.black} position={[6.4, 1.35, D / 2 + 0.66]}><circleGeometry args={[0.55, 24]} /></mesh></group>;
}
const M0 = { alu: M('#d4d7d9', { metalness: 0.75, roughness: 0.35 }), tape: M('#f0eee8', { roughness: 0.8 }), plexi: new THREE.MeshPhysicalMaterial({ color: '#dfeefa', transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false }) };
const washer = new THREE.ExtrudeGeometry((() => { const s = new THREE.Shape(); s.absarc(0, 0, 0.95, 0, Math.PI * 2); const h = new THREE.Path(); h.absarc(0, 0, 0.42, 0, Math.PI * 2); s.holes.push(h); return s; })(), { depth: 0.17, bevelEnabled: false, curveSegments: 32 });
export function Instr({ m, p }) {
  const I = INSTR[m], body = useMemo(() => M(CASE[m] || '#999', { roughness: 0.6 }), [m]); if (m === 'bal') return <Scale p={p} />;
  return <group position={[p.x, p.y, p.z]} rotation-x={-p.lean}>
    <RoundedBox args={[I.w, I.h, I.d]} radius={0.35} smoothness={4} position-z={-I.d / 2} material={body} castShadow receiveShadow />
    {m !== 'psu' && [-1, 1].map(k => <mesh key={k} material={mat.black} position={[k * (I.w / 2 - 1.5), -I.h / 2 - 0.25, -1.5]}><boxGeometry args={[1.6, 0.5, 1.4]} /></mesh>)}
    <FacePanel m={m} />
    {m === 'gbf' ? <Tee t={I.terms} /> : Object.entries(I.terms).map(([id, t]) => <group key={id} position={[t.x, t.y, 0]} rotation-x={V} scale={m === 'dmm' ? 1 : SC}><Terminal id={m + ':' + id} t={{ ...t, x: 0, z: 0 }} y0={0} flush={m === 'dmm'} /></group>)}
  </group>;
}
// Étagère inclinée en bois verni sous les appareils
export function Shelf() {
  const { controls } = useThree(); useEffect(() => { ctl = controls; }, [controls]);
  const active = useStore(s => s.active), key = active.join();
  const g = useMemo(() => { const P = placements(active), l = active.filter(m => !isAop(m) && m !== 'bal'); if (!l.length) return null; const a = Math.min(...l.map(m => P[m].x - INSTR[m].w / 2)) - 0.8, b = Math.max(...l.map(m => P[m].x + INSTR[m].w / 2)) + 0.8, D = 11, y0 = D * Math.sin(LEAN) + 0.1, dz = D * Math.cos(LEAN); const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(-dz, 0); s.lineTo(-dz, 0.05); s.lineTo(0, y0); s.lineTo(0.7, y0); s.lineTo(0.7, 0); const e = new THREE.ExtrudeGeometry(s, { depth: b - a, bevelEnabled: false }); e.rotateY(-V); e.translate(b, 0, SHELF_Z); return e; }, [key]); // eslint-disable-line
  return g && <mesh geometry={g} castShadow receiveShadow material={wood} />;
}
const wood = M('#5b2a18', { roughness: 0.32 });
