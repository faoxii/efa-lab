import * as psu from './psu.js'; import * as gbf from './gbf.js'; import * as dmm from './dmm.js'; import * as scope from './scope.js';
import { Pen, hit } from './kit.js'; import { INSTR } from '../layout.js';
export const FACES = { psu, gbf, dmm, scope };
// view = [x0, y0, px par mm] pour ne montrer qu'une partie de la façade
export function render(cv, m, s, press, view) { const { fw, fh } = INSTR[m], g = cv.getContext('2d'), [x0, y0, k] = view || [0, 0, cv.width / fw]; g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); g.clearRect(0, 0, fw, fh); const p = new Pen(g, press); FACES[m].draw(p, s); return p.hots; }
// Interaction commune à la façade 2D et à l'objet 3D. get() rend l'état courant, pos(ev) la position en mm ou null.
export function press(m, hots, x, y, ev, { get, onPress, pos, tap }) {
  const h = hit(hots, x, y); if (!h) return null; const F = FACES[m]; let acc = 0, moved = false, ly = ev.clientY, lx = ev.clientX;
  if (h.k === 'btn') { F.act(get(), h.id); onPress?.(h.id); } else if (h.k === 'lcd') F.act(get(), 'lcd', [x, y, 'down']);
  const mv = e => { if (h.k === 'knob') { acc += (ly - e.clientY) + (e.clientX - lx); ly = e.clientY; lx = e.clientX; const n = Math.trunc(acc / 7); if (n) { acc -= n * 7; moved = true; F.turn(get(), h.id, n); } } else if (h.k === 'lcd') { const q = pos?.(e); if (q) F.act(get(), 'lcd', [...q, 'move']); } };
  const end = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (h.k === 'btn') { F.up?.(get(), h.id); onPress?.(null); } else if (h.k === 'knob' && !moved) { const dx = x - h.cx; if (h.push && Math.abs(dx) < h.r * 0.45) F.act(get(), h.id + ':push'); else F.turn(get(), h.id, dx < 0 ? -1 : 1); } };
  if (tap) { end(); return h; } // toucher bref dans la vue 3D
  addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end); return h;
}
export { hit };
