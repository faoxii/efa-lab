// Matériaux, géométries et bornes communs à la maquette et aux instruments
import * as THREE from 'three';
import { useStore, label } from '../state.js';
import { HDR_H, PITCH, POST, fits } from '../layout.js';
import { sliding, tapped } from '../device.js';
import { bands } from '../format.js';

export const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
export const mat = { black: M('#19191b', { roughness: 0.42 }), hole: new THREE.MeshBasicMaterial({ color: '#000' }), metal: M('#c9ccd0', { metalness: 0.85, roughness: 0.3 }), gold: M('#d6ae4c', { metalness: 0.8, roughness: 0.35 }), body: M('#d9b483'), cap: M('#3c8fd0'), blue: M('#1f55d6'), white: M('#f1efe8'), side: M('#0f3d2c'), clear: new THREE.MeshPhysicalMaterial({ color: '#cfd2cc', transparent: true, opacity: 0.38, roughness: 0.15 }), red: M('#a8231b', { roughness: 0.4 }), steel: M('#a9adb3', { metalness: 0.7, roughness: 0.35 }), hit: new THREE.MeshBasicMaterial({ visible: false }) };
const col = {}; export const cm = c => col[c] ||= M(c, { roughness: 0.4 });
export const G = { hdr: new THREE.BoxGeometry(PITCH * 3, HDR_H, PITCH), hole: new THREE.PlaneGeometry(0.2, 0.2), hit: new THREE.BoxGeometry(PITCH * 3 + 0.12, 1.25, PITCH + 0.24), base: new THREE.CylinderGeometry(1.22, 1.3, 0.75, 32), tube: new THREE.LatheGeometry([[0.98, 0.7], [0.9, 0.9], [0.84, 2.56], [0.8, 2.6], [0.66, 2.6], [0.64, 1.6], [0, 1.6]].map(p => new THREE.Vector2(...p)), 32), ringB: new THREE.LatheGeometry([[0.3, 1.6], [0.3, 2.5], [0.46, 2.5], [0.46, 1.6]].map(p => new THREE.Vector2(...p)), 28), clip: new THREE.TorusGeometry(1.24, 0.045, 6, 20, 1.5), bncBase: new THREE.BoxGeometry(1.7, 0.55, 1.7), bncTube: new THREE.LatheGeometry([[0.82, 0.5], [0.82, 0.8], [0.7, 0.84], [0.7, 1.68], [0.66, 1.75], [0.58, 1.75], [0.58, 0.6]].map(p => new THREE.Vector2(...p)), 32), bncIn: new THREE.CylinderGeometry(0.4, 0.4, 0.75, 20), lug: new THREE.CylinderGeometry(0.1, 0.1, 1.72, 10), pin: new THREE.CylinderGeometry(0.1, 0.1, 0.8, 8), rb: new THREE.CapsuleGeometry(0.2, 0.62, 4, 12), band: new THREE.CylinderGeometry(0.215, 0.215, 0.085, 14), lead: new THREE.CylinderGeometry(0.035, 0.035, 2, 6) };
mat.tubeM = M('#d4d6d9', { metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide });
export const V = Math.PI / 2;

export function Terminal({ id, t, y0, flush }) {
  const hov = useStore(s => s.hover?.id === id), from = useStore(s => s.pending === id), fit = useStore(s => fits(s, id));
  const ev = {
    onPointerOver: e => { e.stopPropagation(); if (sliding()) return; document.body.style.cursor = 'pointer'; useStore.setState({ hover: { id, text: label(id), x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); },
    onPointerOut: () => { document.body.style.cursor = ''; if (useStore.getState().hover?.id === id) useStore.setState({ hover: null }); },
    onClick: e => { e.stopPropagation(); if (tapped(e)) useStore.getState().pick(id); },
  };
  const c = from ? '#ffb020' : hov ? fit === false ? '#e2452e' : '#2fd4bd' : fit ? '#5df08c' : null, r = t.dir === 'v' ? V : 0;
  if (t.kind === 'hdr') return (
    <group position={[t.x, y0, t.z]} rotation-y={r}>
      <mesh geometry={G.hdr} material={mat.black} position-y={HDR_H / 2} castShadow />
      {[-1, 0, 1].map(i => <mesh key={i} geometry={G.hole} material={mat.hole} position={[i * PITCH, HDR_H + 0.003, 0]} rotation-x={-V} />)}
      {c && <mesh position-y={HDR_H / 2}><boxGeometry args={[PITCH * 3 + 0.1, HDR_H + 0.08, PITCH + 0.1]} /><meshBasicMaterial color={c} transparent opacity={hov || from ? 0.65 : 0.6} /></mesh>}
      <mesh geometry={G.hit} material={mat.hit} position-y={0.55} {...ev} />
    </group>);
  const ban = t.kind === 'ban', R = ban ? 1.05 : 1, H = POST[t.kind], dark = t.color === '#17171a';
  // flush : douille affleurante, déjà dessinée sur la façade
  if (flush) return <group {...ev}><mesh material={mat.hit} position-y={0.1}><cylinderGeometry args={[0.44, 0.44, 0.3, 20]} /></mesh>{c && <mesh position-y={0.06} rotation-x={-V}><ringGeometry args={[0.36, 0.48, 32]} /><meshBasicMaterial color={c} /></mesh>}</group>;
  return (
    <group position={[t.x, y0, t.z]} {...ev}>
      {ban ? <>
        <mesh geometry={G.base} material={cm(t.color)} position-y={0.37} castShadow /><mesh geometry={G.tube} material={cm(t.color)} castShadow /><mesh geometry={G.ringB} material={dark ? cm(t.color) : mat.red} /><mesh geometry={G.pin} material={mat.gold} position-y={1.9} scale={[2.6, 1, 2.6]} />
        {[0, 2].map(k => <mesh key={k} geometry={G.clip} material={mat.metal} position-y={0.72} rotation={[V, 0, k * V + 0.8]} />)}</>
        : <><mesh geometry={G.bncBase} material={mat.steel} position-y={0.27} castShadow /><mesh geometry={G.bncTube} material={mat.tubeM} castShadow /><mesh geometry={G.lug} material={mat.steel} position-y={1.3} rotation-z={V} /><mesh geometry={G.bncIn} material={mat.white} position-y={0.95} /><mesh geometry={G.pin} material={mat.gold} position-y={1.02} /></>}
      {c && <mesh position-y={H + 0.05} rotation-x={-V}><ringGeometry args={[R - 0.25, R, 32]} /><meshBasicMaterial color={c} /></mesh>}
    </group>);
}
export function ResistorBody({ v }) { return <group rotation-z={V}><mesh geometry={G.rb} material={mat.body} castShadow />{bands(v).map((c, i) => <mesh key={i} geometry={G.band} material={cm(c)} position-y={0.27 - i * 0.18} />)}</group>; }
