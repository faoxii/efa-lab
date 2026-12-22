import { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useStore } from '../state.js';
import { INSTR, placements, sizeOf, isAop } from '../layout.js';
import { SMALL } from '../device.js';
import { Boards } from './Boards.jsx';
import { Shelf } from './Bench.jsx';
import { Wires, pointer } from './Wires.jsx';

const keys = new Set();
if (typeof window !== 'undefined') { // déplacement au clavier : flèches, ZQSD ou WASD
  const map = e => ({ ArrowUp: 'f', z: 'f', w: 'f', ArrowDown: 'b', s: 'b', ArrowLeft: 'l', q: 'l', a: 'l', ArrowRight: 'r', d: 'r' })[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  addEventListener('keydown', e => { if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.ctrlKey || e.metaKey) return; const k = map(e); if (k) { keys.add(k); if (e.key.startsWith('Arrow')) e.preventDefault(); } });
  addEventListener('keyup', e => keys.delete(map(e))); addEventListener('blur', () => keys.clear());
}
function Rig() {
  const { camera, controls, size } = useThree(), goal = useRef(null), cmd = useStore(s => s.camCmd), key = useStore(s => s.active.join());
  // recule jusqu'à ce que tout le banc tienne entre les barres du haut et du bas
  const home = top => {
    const act = useStore.getState().active, P = placements(act), v = (top ? new THREE.Vector3(0, 1, 0.01) : new THREE.Vector3(0, 0.74, 0.67)).normalize(), ty = Math.tan(17 * Math.PI / 180), tx = ty * size.width / size.height, pts = [];
    for (const m of act) { const p = P[m], w = sizeOf(m).w / 2; if (isAop(m) || m === 'bal') { for (const z of isAop(m) ? [-11.5, 11.5] : [-8, 12]) for (const x of [-w, w]) pts.push([p.x + x, 2, p.z + z]); } else { const h = INSTR[m].h / 2; for (const x of [-w, w]) for (const k of [-h, h]) pts.push([p.x + x, p.y + k * Math.cos(p.lean), p.z - k * Math.sin(p.lean)]); } }
    const q = pts.map(([x, y, z]) => ({ x: Math.abs(x), u: y * v.z - z * v.y, w: y * v.y + z * v.z })); let d = 20, a = 0, b = 0;
    for (; d < 330; d += 0.5) { if (q.some(o => o.x > (d - o.w) * tx * 0.96)) continue; a = Math.max(...q.map(o => o.u - (d - o.w) * ty * 0.86)); b = Math.min(...q.map(o => o.u + (d - o.w) * ty * 0.74)); if (a <= b) break; }
    const s = (a + b) / 2, t = new THREE.Vector3(0, s * v.z, -s * v.y); return { t, p: t.clone().addScaledVector(v, d) };
  };
  const front = m => { const p = placements(useStore.getState().active)[m]; if (!p) return home(); const I = INSTR[m], ty = Math.tan(17 * Math.PI / 180), d = Math.max(I.h / 2 / ty * 1.35, I.w / 2 / ty / (size.width / size.height) * 1.13) + 1, n = new THREE.Vector3(0, Math.sin(p.lean), Math.cos(p.lean)), t = new THREE.Vector3(p.x, p.y - I.h * 0.07, p.z); return { t, p: t.clone().addScaledVector(n, d) }; };
  // une maquette ou la balance, cadrée pour remplir l'écran
  const board = m => { const p = placements(useStore.getState().active)[m]; if (!p) return home(); const ty = Math.tan(17 * Math.PI / 180), a = size.width / size.height, w = sizeOf(m).w / 2 + 0.6, v = new THREE.Vector3(0, 0.86, 0.5).normalize(), d = Math.max(w / ty / a, 13 / ty * 1.3) + 5, t = new THREE.Vector3(p.x, 0, p.z); return { t, p: t.clone().addScaledVector(v, d) }; };
  const portrait = SMALL && size.width < size.height, fit = SMALL ? size.width : size.width + size.height / 1e4; // le clavier du téléphone ne doit pas recadrer la vue
  useEffect(() => { if (!controls) return; const m = portrait && useStore.getState().active.find(isAop); if (m) { useStore.setState({ camCmd: { type: 'board', m, n: Math.random() } }); goal.current = board(m); } else goal.current = home(); }, [key, controls, fit]); // eslint-disable-line
  useEffect(() => {
    if (!cmd || !controls) return; const t = controls.target.clone(), o = camera.position.clone().sub(t);
    if (cmd.type === 'home' || cmd.type === 'top') { goal.current = home(cmd.type === 'top'); return; }
    if (cmd.type === 'board') { goal.current = board(cmd.m); return; }
    if (cmd.type === 'face') { goal.current = front(cmd.m); return; }
    if (cmd.type === 'rot') o.applyAxisAngle(new THREE.Vector3(0, 1, 0), cmd.v); else o.multiplyScalar(cmd.v); goal.current = { p: t.clone().add(o), t };
  }, [cmd]); // eslint-disable-line
  useFrame((_, dt) => {
    if (!controls) return;
    if (keys.size) { const f = controls.target.clone().sub(camera.position).setY(0).normalize(), r = new THREE.Vector3(-f.z, 0, f.x), v = new THREE.Vector3(); if (keys.has('f')) v.add(f); if (keys.has('b')) v.sub(f); if (keys.has('r')) v.add(r); if (keys.has('l')) v.sub(r); v.multiplyScalar(camera.position.distanceTo(controls.target) * 0.8 * Math.min(dt, 0.05)); camera.position.add(v); controls.target.add(v); goal.current = null; }
    const g = goal.current; if (g) { const k = 1 - Math.exp(-dt * 9); camera.position.lerp(g.p, k); controls.target.lerp(g.t, k); if (camera.position.distanceTo(g.p) < 0.05) goal.current = null; }
    controls.update();
  });
  useEffect(() => { if (!controls) return; const stop = () => { goal.current = null; }; controls.addEventListener('start', stop); return () => controls.removeEventListener('start', stop); }, [controls]);
  useEffect(() => { window.__efacam = { camera, size, THREE, controls }; }, [camera, size, controls]);
  return null;
}
function Room() { // reflets d'une salle éclairée au plafond
  const { gl, scene } = useThree();
  useEffect(() => { const g = new THREE.PMREMGenerator(gl), t = g.fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = t; scene.environmentIntensity = 0.38; return () => { scene.environment = null; t.dispose(); g.dispose(); }; }, [gl, scene]);
  return null;
}
export default function Scene() {
  return (
    <Canvas shadows gl={{ toneMapping: THREE.NeutralToneMapping }} dpr={[1, SMALL ? 1.75 : 2]} camera={{ position: [0, 60, 50], fov: 34, near: 1, far: 500 }} onPointerMissed={() => useStore.setState({ pending: null, red: null, move: null, sel: null })}>
      <color attach="background" args={['#b9ac91']} /><fog attach="fog" args={['#b9ac91', SMALL ? 400 : 150, SMALL ? 900 : 330]} />
      <Room /><hemisphereLight args={['#fffaf0', '#b9a98a', 0.3]} />
      <directionalLight position={[-22, 52, 26]} intensity={1.75} castShadow shadow-mapSize={SMALL ? [2048, 2048] : [4096, 4096]} shadow-camera-left={-55} shadow-camera-right={55} shadow-camera-top={45} shadow-camera-bottom={-45} shadow-camera-far={130} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={5} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow onPointerMove={e => pointer.copy(e.point)}><planeGeometry args={[500, 500]} /><meshStandardMaterial color="#cdbf9f" roughness={0.62} envMapIntensity={0.6} /></mesh>
      <Shelf /><Boards /><Wires /><Rig />
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} minDistance={8} maxDistance={SMALL ? 330 : 190} touches={SMALL ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE } : undefined} maxPolarAngle={Math.PI / 2.1} />
    </Canvas>);
}
