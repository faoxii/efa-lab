// Façade d'instrument en 2D : même dessin et mêmes commandes que sur l'objet 3D
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state.js';
import { INSTR } from '../layout.js';
import { FACES, render, press, hit } from '../faces/index.js';
export default function Face({ m, crop }) {
  const cv = useRef(), hots = useRef([]), down = useRef(null), [tip, setTip] = useState(null), { fw, fh } = INSTR[m], [x0, y0, w, h] = crop || [0, 0, fw, fh];
  useEffect(() => {
    const c = cv.current; let raf = 0;
    const paint = () => { raf = 0; const r = c.getBoundingClientRect(); if (!r.width) return; const k = r.width * Math.min(2, devicePixelRatio || 1) / w, W = Math.round(w * k), H = Math.round(h * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } hots.current = render(c, m, useStore.getState(), down.current, [x0, y0, k]); };
    const ask = () => { raf ||= requestAnimationFrame(paint); }; paint(); c._ask = ask; const un = useStore.subscribe((a, b) => { if (a.S !== b.S || a.res !== b.res || a.sui !== b.sui || a.gui !== b.gui || a.cursors !== b.cursors) ask(); }), o = new ResizeObserver(ask); o.observe(c); document.fonts?.ready.then(ask);
    const wheel = e => { const p = pos(e); let q = hit(hots.current, ...p); if (m === 'scope' && q?.soft && useStore.getState().sui.pop !== null) q = { k: 'knob', id: 'entry' }; if (q?.k === 'knob') { e.preventDefault(); acc += e.deltaY; const n = Math.trunc(acc / 25); if (n) { acc -= n * 25; FACES[m].turn(useStore.getState(), q.id, -Math.sign(n) * Math.min(4, Math.abs(n)) * (FACES[m].wheelDir?.(useStore.getState(), q.id) ?? 1)); } } }; let acc = 0;
    const touch = e => { const p = e.touches[0], q = p && hit(hots.current, ...pos(p)); if (q && (q.k !== 'lcd' || useStore.getState().cursors)) e.preventDefault(); }; // sur une molette le doigt tourne, ailleurs il fait défiler la page
    c.addEventListener('touchstart', touch, { passive: false }); c.addEventListener('wheel', wheel, { passive: false }); return () => { un(); o.disconnect(); cancelAnimationFrame(raf); c.removeEventListener('wheel', wheel); c.removeEventListener('touchstart', touch); };
  }, [m, x0, y0, w, h]); // eslint-disable-line
  const pos = e => { const r = cv.current.getBoundingClientRect(); return [x0 + (e.clientX - r.left) / r.width * w, y0 + (e.clientY - r.top) / r.height * h]; };
  return <canvas ref={cv} className="face" style={{ aspectRatio: `${w} / ${h}`, cursor: tip?.k === 'btn' ? 'pointer' : tip?.k === 'knob' ? 'grab' : 'default' }} title={tip?.tip || ''} role="img" aria-label={'Façade : ' + INSTR[m].title}
    onPointerMove={e => { const q = hit(hots.current, ...pos(e)); if (q?.id !== tip?.id) setTip(q); }}
    onPointerDown={e => { if (e.button) return; const q = press(m, hots.current, ...pos(e), e, { get: useStore.getState, pos, onPress: id => { down.current = id; cv.current?._ask(); } }); if (q) e.preventDefault(); }} />;
}
