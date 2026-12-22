import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useStore, label } from '../state.js';
import { term, isAop, PITCH, SHELF_Z, termPose, INSTR, cable, endsOf } from '../layout.js';
import { ResistorBody, mat } from './parts.jsx';
import { grab } from './Bench.jsx';
import { finger, sliding, tapped } from '../device.js';
import { eng } from '../format.js';
export const pointer = new THREE.Vector3();

const V3 = a => new THREE.Vector3(...a), UP = new THREE.Vector3(0, 1, 0);
// point de branchement : base de la fiche, axe d'enfichage, échelle, et point de départ du câble ; k empile les fiches d'une même borne
export function plug(id, active, k = 0, probe = false) {
  const q = termPose(id, active), t = term(id); if (!q) return null; const m = id.split(':')[0], n = V3(q.n), b = V3(q.p), s = isAop(m) ? 1 : 0.6, gap = m === 'gbf' && active.includes('dmm') ? b.x - t.x - n.x * 0.6 + INSTR.gbf.w / 2 + 1 : null; // le multimètre est dessous : les câbles du T descendent dans l'espace à droite
  if (t.kind === 'hdr') { const o = ((k + 1) % 3 - 1) * PITCH; b.x += t.dir === 'h' ? o : 0; b.z += t.dir === 'v' ? o : 0; } else b.addScaledVector(n, k * (t.kind === 'ban' ? BAN : 1.5) * s);
  return { probe: probe && t.kind === 'hdr', b, n, s, gap, kind: t.kind, face: !isAop(m), shelf: !isAop(m) && m !== 'bal', bal: m === 'bal', side: t.x < 0 ? -1 : 1, o: b.x - t.x, over: active.some(isAop), e: b.clone().addScaledVector(n, (t.kind === 'hdr' ? probe ? 4 : 0.55 : t.kind === 'ban' ? 1.9 : 2.1) * s) };
}
// Fiche banane : le câble sort sur le côté, vers sa destination (vers le bas sur un appareil), pour laisser la reprise du dessus libre
const BAN = 1.75;
function aim(P, to) {
  if (P.kind !== 'ban') return P; const d = P.face ? new THREE.Vector3(0, -1, 0) : to.clone().sub(P.b).setY(0); d.addScaledVector(P.n, -d.dot(P.n)); if (d.lengthSq() < 1e-4) d.set(0, 0, -1); d.normalize();
  return { ...P, d, e: P.b.clone().addScaledVector(P.n, 0.95 * P.s).addScaledVector(d, 1.15 * P.s), n: d.clone().multiplyScalar(0.9).addScaledVector(P.n, P.face ? 0.25 : 0.5) , up: P.n };
}
// Les câbles des appareils tombent devant l'étagère, courent sur la table, puis remontent : les façades restent lisibles.
function curve(A, B, seed = 0) {
  if ((B.shelf && !A.shelf) || B.gap) [A, B] = [B, A];
  const j = (seed % 6) * 0.45, d = A.e.distanceTo(B.e), P = [A.e], F = SHELF_Z + 2.4 + j, y = 0.3 + (seed % 3) * 0.12, sg = Math.sign(B.e.x - A.e.x) || 1, v = (x, y, z) => new THREE.Vector3(x, y, z), u = (Q, k = 1) => Q.e.clone().addScaledVector(Q.n, k * (Q.face ? 0.9 : 0.5 + (seed % 4) * 0.2));
  if (A.shelf && (A.gap || !(B.shelf && d < 7))) {
    const D = Math.abs(B.e.x - A.e.x), E = A.e; if (A.gap) { const X = A.gap, L = A.n.x < 0; if (L) P.push(v(E.x - 0.55, E.y - 0.5, E.z + 0.5), v(E.x + 0.4, E.y - 1.15, E.z + 0.9), v(X - 1.2, E.y - 1.3, E.z + 1)); else P.push(v(E.x + 0.35, E.y - 0.5, E.z + 0.2)); const q = L ? -0.3 : 0.25; P.push(v(X + q, E.y - 2.6, E.z + 0.9), v(X + q, 2.6, F - 0.3), v(X + q + sg * 0.6, y + 0.1, F + 0.3)); } else P.push(u(A), v(A.e.x, Math.max(1.6, A.e.y - 2.6), Math.max(F - 0.4, A.e.z + 0.8)), v(A.e.x + sg * Math.min(2, D * 0.15), y, F));
    if (B.shelf) P.push(v(B.e.x - sg * Math.min(2, D * 0.15), y, F), v(B.e.x, Math.max(1.6, B.e.y - 2.6), Math.max(F - 0.4, B.e.z + 0.8)));
    else if (B.bal) { const X = B.o + B.side * (11 + j * 0.8), h = B.over ? 4.4 : y; if (B.over) P.push(v(X, h, -2), v(X, h, 8)); P.push(v(X, y, B.e.z - 5), v((X + B.e.x) / 2, y, B.e.z + 4)); }
    else if (B.e.z < -5) { if (D > 5) P.push(v(B.e.x - sg * 2.5, y + 0.4, F + 0.3)); }
    else P.push(v(A.e.x + (B.e.x - A.e.x) * 0.45, 4.3 + j * 0.3, -9), v(A.e.x + (B.e.x - A.e.x) * 0.8, 5 + j * 0.3, B.e.z * 0.35));
  } else if (A.bal !== B.bal) { // balance ↔ maquette : on contourne le boîtier
    if (A.bal) [A, B] = [B, A]; const X = B.o + B.side * (10.5 + j * 0.8); P.length = 0; P.push(A.e, u(A), v(A.e.x + (X - A.e.x) * 0.7, 4.6 + j * 0.4, Math.min(9, A.e.z + 5)), v(X, y, B.e.z - 9), v(X, y, B.e.z - 2), v((X + B.e.x) / 2, y, B.e.z + 2.5));
  } else { const m = A.e.clone().lerp(B.e, 0.5); if (A.shelf) { m.y -= 1.6; m.z += 1.6; } else if (A.bal && B.bal) { m.z += 2; m.y = 0.5; } else m.y += 0.7 + Math.min(2.6, d * 0.1) + (seed % 5) * 0.25; P.push(u(A), m); }
  P.push(u(B), B.e);
  const pts = new THREE.CatmullRomCurve3(P, false, 'centripetal').getPoints(60); for (const p of pts) p.y = Math.max(0.24, p.y); return new THREE.CatmullRomCurve3(pts); // posé sur la table, jamais dessous
}
const plugMat = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.5 }), lead = new THREE.MeshStandardMaterial({ color: '#c4c7ca', metalness: 0.8, roughness: 0.3 }), cap = new THREE.MeshStandardMaterial({ color: '#d98b2b', roughness: 0.5 }), steel = new THREE.MeshStandardMaterial({ color: '#c3c5c8', metalness: 0.9, roughness: 0.28 });
const plugGeo = new THREE.BoxGeometry(0.34, 0.6, 0.34).translate(0, 0.26, 0), pinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.7, 14).translate(0, -0.25, 0);
const LV = l => l.map(p => new THREE.Vector2(...p));
const banGeo = new THREE.LatheGeometry(LV([[0, 0.06], [0.5, 0.06], [0.56, 0.14], [0.56, 0.36], [0.5, 0.42], [0.5, 1.42], [0.56, 1.48], [0.56, 1.6], [0.5, 1.66], [0.3, 1.66], [0.28, 1.1], [0, 1.1]]), 28), banRing = new THREE.LatheGeometry(LV([[0.29, 1.1], [0.29, 1.67], [0.2, 1.67], [0.2, 1.1]]), 20), banArm = new THREE.CylinderGeometry(0.17, 0.3, 0.8, 18).rotateX(Math.PI / 2).translate(0, 0.95, 0.76);
const probeGeo = new THREE.LatheGeometry(LV([[0, 0.7], [0.16, 0.7], [0.2, 1.2], [0.36, 1.35], [0.36, 1.5], [0.24, 1.6], [0.26, 3.5], [0.14, 4], [0, 4]]), 20), tipGeo = new THREE.CylinderGeometry(0.07, 0.03, 1, 10).translate(0, 0.3, 0), splitGeo = new THREE.CapsuleGeometry(0.3, 0.7, 4, 14);
const bncGeo = new THREE.LatheGeometry([[0, -0.75], [0.9, -0.75], [0.94, -0.7], [0.94, 0.25], [0.8, 0.35], [0.5, 0.5], [0.5, 0.95], [0, 0.95]].map(p => new THREE.Vector2(...p)), 32), bootGeo = new THREE.CylinderGeometry(0.24, 0.44, 1.2, 20).translate(0, 1.5, 0), knurl = new THREE.TorusGeometry(0.94, 0.045, 6, 32).rotateX(Math.PI / 2);
// Attraper une fiche et la glisser vers une autre prise ; un simple clic laisse la main à la borne dessous
const pull = (id, end) => e => {
  const st = useStore.getState(); if (e.button || finger() || st.pending || st.move) return; grab(); const x = e.nativeEvent.clientX, y = e.nativeEvent.clientY;
  const mv = q => { if (!useStore.getState().move && Math.hypot(q.clientX - x, q.clientY - y) > 6) { useStore.getState().startMove(id, end); useStore.setState({ move: { id, end, drag: true } }); } };
  const up = q => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); const s = useStore.getState(), h = s.hover?.id; if (!s.move?.drag) return; if (q.type === 'pointerup' && h && !h.startsWith('w:') && h.includes(':') && term(h)) s.drop(h); else useStore.setState({ move: null }); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
};
function Plug({ P, color, grip }) {
  const q = useMemo(() => { const y = P.up || P.n; if (!P.d) return new THREE.Quaternion().setFromUnitVectors(UP, y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(P.d).normalize(), y, P.d)); }, [P.n.x, P.n.y, P.n.z, P.d?.x, P.d?.y, P.d?.z]); // eslint-disable-line
  const paint = <meshStandardMaterial color={color} roughness={0.42} />;
  return <group position={P.b} quaternion={q} onPointerDown={grip} scale={P.kind === 'hdr' ? 1 : P.s}>{P.probe ? <><mesh geometry={tipGeo} material={steel} /><mesh geometry={probeGeo} castShadow>{paint}</mesh></>
    : P.kind === 'hdr' ? <mesh geometry={plugGeo} material={plugMat} /> : P.kind === 'bnc' ? <><mesh geometry={bncGeo} material={steel} castShadow />{[-0.45, -0.2, 0.05].map(y => <mesh key={y} geometry={knurl} material={steel} position-y={y} />)}<mesh geometry={bootGeo} material={plugMat} castShadow /></>
      : <><mesh geometry={pinGeo} material={steel} /><mesh geometry={banGeo} castShadow>{paint}</mesh><mesh geometry={banRing} material={steel} /><mesh geometry={banArm} castShadow>{paint}</mesh></>}</group>;
}
const tube = (a, b, seed, r) => new THREE.TubeGeometry(curve(a, b, seed), 110, r, 10);
// Brin court et direct, du séparateur à la fiche
const leg = (y, p, seed) => { if (p.shelf) return tube(y, p, seed, 0.12); const c = new THREE.CatmullRomCurve3([y.e, y.e.clone().addScaledVector(y.n, 0.5), p.e.clone().addScaledVector(p.n, 0.6), p.e], false, 'centripetal'); return new THREE.TubeGeometry(c, 40, 0.12, 10); };
// Cordon BNC vers 2 bananes : le coaxial se sépare en un brin rouge et un brin noir près des bornes
function split(a, b, c) {
  const m = b.e.clone().lerp(c.e, 0.5), n = a.e.clone().sub(m).setY(0).normalize(), e = b.shelf ? new THREE.Vector3(m.x, 1.4, SHELF_Z + 4) : m.clone().addScaledVector(n, 2.6).setY(b.bal ? 1 : m.y + 1.1); if (b.shelf) n.set(0, 0, 1);
  const o = { e, s: 1, kind: 'y', o: b.o, side: b.side, bal: b.bal, over: b.over, shelf: false };
  return { out: { ...o, n }, in: { ...o, n: n.clone().negate() }, q: new THREE.Quaternion().setFromUnitVectors(UP, n) };
}

function Link({ l, a, b, c, seed }) {
  const comp = l.kind !== 'wire', ct = comp ? {} : cable(l.a, l.b), big = ct.t !== 'dup', coax = ct.t === 'bnc' || ct.t === 'y', color = coax ? '#1b1b1e' : l.color;
  const { geo, fat, mid, rot, legs, y } = useMemo(() => { if (c) { const y = split(a, b, c); return { geo: tube(a, y.out, seed, 0.2), legs: [leg(y.in, b, 0), leg(y.in, c, 1)], y }; } const k = curve(a, b, comp ? 0 : seed), t = k.getTangent(0.5); return { fat: big ? null : new THREE.TubeGeometry(k, 40, 0.24, 6), geo: new THREE.TubeGeometry(k, 110, comp ? 0.04 : coax ? 0.2 : big ? 0.13 : 0.085, 10), mid: k.getPoint(0.5), rot: Math.atan2(-t.z, t.x) }; }, [a.e.x, a.e.y, a.e.z, b.e.x, b.e.y, b.e.z, c?.e.x, c?.e.y, c?.e.z, comp, big, coax, seed]); // eslint-disable-line
  const id = 'w:' + l.id, sel = useStore(s => s.sel?.id === l.id), hov = useStore(s => s.hover?.id === id) || sel, glow = sel ? '#ff9a1f' : hov ? '#ffffff' : '#000';
  const name = l.kind === 'wire' ? ct.name || 'Fil' : l.kind === 'R' ? 'Résistance ' + eng(l.value, 'Ω') : 'Condensateur ' + eng(l.value, 'F');
  const ev = {
    onPointerOver: e => { if (sliding() || useStore.getState().pending || useStore.getState().move) return; e.stopPropagation(); document.body.style.cursor = 'pointer'; useStore.setState({ hover: { id, text: `${name} : ${label(l.a)} → ${label(l.b)}${l.c ? ' et ' + label(l.c) : ''}. Clic : retirer, déplacer, modifier. ${comp ? '' : 'Tu peux aussi attraper une fiche.'}`, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); },
    onPointerOut: () => { document.body.style.cursor = ''; if (useStore.getState().hover?.id === id) useStore.setState({ hover: null }); },
    onClick: e => { if (useStore.getState().pending || useStore.getState().move || !tapped(e)) return; e.stopPropagation(); document.body.style.cursor = ''; useStore.setState({ hover: null, sel: { id: l.id, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY } }); },
  };
  return (
    <group>
      <group {...ev}>{fat && <mesh geometry={fat} material={mat.hit} />}<mesh geometry={geo} castShadow material={comp ? lead : undefined}>{!comp && <meshStandardMaterial color={color} roughness={0.42} emissive={glow} emissiveIntensity={sel ? 0.2 : hov ? 0.35 : 0} />}</mesh>
        {legs?.map((g, i) => <mesh key={i} geometry={g} castShadow><meshStandardMaterial color={i ? '#1b1b1e' : '#c4161c'} roughness={0.42} emissive={glow} emissiveIntensity={sel ? 0.2 : hov ? 0.35 : 0} /></mesh>)}{y && <mesh geometry={splitGeo} material={plugMat} position={y.out.e} quaternion={y.q} castShadow />}
        {comp && <group position={mid} rotation-y={rot} scale={hov ? 1.55 : 1.35}>{l.kind === 'R' ? <ResistorBody v={l.value} /> : <mesh material={cap} castShadow><boxGeometry args={[0.95, 0.75, 0.36]} /></mesh>}</group>}</group>
      {!comp && <><Plug P={a} color={color} grip={pull(l.id, 'a')} /><Plug P={b} color={c ? '#c4161c' : color} grip={pull(l.id, 'b')} />{c && <Plug P={c} color="#1b1b1e" grip={pull(l.id, 'c')} />}</>}
    </group>);
}
function Pending() {
  const id = useStore(s => { if (!s.move) return s.pending; const l = s.links.find(l => l.id === s.move.id); return l ? s.move.end === 'a' ? l.b : l.a : null; }), active = useStore(s => s.active), ref = useRef();
  useFrame(() => { if (!id || !ref.current) return; const a = plug(id, active); if (!a) return; const e = pointer.clone(); e.y = Math.max(2, e.y + 1.2); const b = { e, n: UP, s: 1, kind: 'free', o: 0, side: 1, bal: a.bal, over: a.over, shelf: false }; ref.current.geometry.dispose(); ref.current.geometry = new THREE.TubeGeometry(curve(a, b), 32, 0.09, 8); });
  return id ? <mesh ref={ref} raycast={() => null}><bufferGeometry /><meshBasicMaterial color="#ffb020" transparent opacity={0.85} /></mesh> : null;
}
export function Wires() {
  const links = useStore(s => s.links), active = useStore(s => s.active), n = {};
  const moving = useStore(s => s.move?.id);
  return <group>{links.map((l, i) => {
    if (l.id === moving) return null; // remplacé par le câble tendu vers le pointeur
    const probe = l.kind === 'wire' && cable(l.a, l.b).t === 'probe', P = endsOf(l).map(id => { const k = n[id] = (n[id] ?? -1) + 1; return plug(id, active, k, probe); }); if (P.some(p => !p)) return null;
    const [a, b, c] = P.map((p, j) => aim(p, P[j ? 0 : 1].b)); return <Link key={l.id} l={l} a={a} b={b} c={c} seed={i} />;
  })}<Pending /></group>;
}
