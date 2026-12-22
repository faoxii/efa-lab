// Façades des instruments, Bode et réglage rapide du GBF
import { STEPS } from '../engine/xlsx.js';
import { useEffect, useRef, useState, useMemo } from 'react';
import { useStore, blind } from '../state.js';
import { eng, dec, parse } from '../format.js';
import { bodeCurve, vpp } from '../engine/bench.js';
import { INSTR, endsOf } from '../layout.js';
import Face from './Face.jsx';
import { TDS } from '../faces/scope.js';

// champ de saisie d'une valeur avec préfixes (« 3,3k », « 120n »)
export function Val({ v, u, on, w = 92, min = -Infinity, max = Infinity, title }) {
  const [t, setT] = useState(null); const go = () => { if (t === null) return; const x = parse(t); if (isFinite(x)) on(Math.min(max, Math.max(min, x))); setT(null); };
  return <input className="num" style={{ width: w }} title={title} aria-label={title} value={t ?? eng(v, u, 4)} onFocus={e => { setT(eng(v, '', 5).trim()); const el = e.target; setTimeout(() => el.select(), 0); }} onChange={e => setT(e.target.value)} onBlur={go} onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); }} />;
}
export function Gbf() {
  const g = useStore(s => s.S.gbf), on = useStore(s => s.active.includes('gbf')), set = useStore(s => s.gbf); if (!on) return null; const lf = Math.log10(g.f);
  return (
    <div className="gbfbar">
      <div className="row wrap"><button className={'tgl' + (g.on ? ' on' : '')} onClick={() => set({ on: !g.on })}>Output {g.on ? 'ON' : 'OFF'}</button>
        <select aria-label="Forme du signal" value={g.shape} onChange={e => set({ shape: e.target.value })}><option value="sine">Sinus</option><option value="square">Carré</option><option value="triangle">Triangle</option></select>
        <label>f <Val v={g.f} u="Hz" w={78} min={0.1} max={1e7} on={f => set({ f })} title="Fréquence" /></label><label title="Amplitude crête à crête, comme sur le 33220A">Ampl. <Val v={vpp(g)} u="Vpp" min={0} max={g.z === '50' ? 10 : 20} w={76} on={a => set({ amp: g.z === '50' ? a : a / 2 })} title="Amplitude crête à crête" /></label><label>Offset <Val v={g.z === '50' ? g.offset / 2 : g.offset} u="V" min={-10} max={10} w={54} on={o => set({ offset: g.z === '50' ? o * 2 : o })} title="Tension continue" /></label><button className={'tgl' + (g.z === '50' ? ' bad' : '')} title="Utility → Output Setup : charge supposée par le GBF" onClick={() => set({ z: g.z === '50' ? 'hiz' : '50' })}>Load {g.z === '50' ? '50 Ω' : 'High Z'}</button></div>
      <input type="range" aria-label="Fréquence du GBF" min={0} max={6.5} step={0.01} value={Math.max(0, lf)} onChange={e => set({ f: +(10 ** +e.target.value).toPrecision(3) })} />
    </div>);
}
function BodePlot({ curve, points, f1, f2 }) {
  const cv = useRef(), [cur, setCur] = useState(null), L = 46, R = 44, T0 = 10, B0 = 22;
  const all = [...(curve || []), ...points].filter(p => p.f >= f1 * 0.999 && p.f <= f2 * 1.001), rg = (k, st, d0, d1) => { if (!all.length) return [d0, d1]; let a = Math.min(...all.map(p => p[k])), b = Math.max(...all.map(p => p[k])); a = Math.floor((a - 1) / st) * st; b = Math.ceil((b + 1) / st) * st; if (b - a < 2 * st) { a -= st; b += st; } return [a, b]; };
  const [g0, g1] = rg('g', 10, -40, 10), [p0, p1] = rg('ph', 45, -180, 0), lx = Math.log10(f2 / f1);
  useEffect(() => {
    const c = cv.current, draw = () => {
      const r = c.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); if (!r.width) return; c.width = r.width * k; c.height = r.height * k; const g = c.getContext('2d'); g.scale(k, k); const W = r.width, H = r.height, w = W - L - R, h = H - T0 - B0;
      const X = f => L + Math.log10(f / f1) / lx * w, Y = v => T0 + (g1 - v) / (g1 - g0) * h, Z = v => T0 + (p1 - v) / (p1 - p0) * h;
      g.fillStyle = '#fffdf7'; g.fillRect(0, 0, W, H); g.font = '10px "JetBrains Mono", monospace'; g.textAlign = 'center';
      for (let e = Math.floor(Math.log10(f1)); e <= Math.ceil(Math.log10(f2)); e++) for (let m = 1; m < 10; m++) { const f = m * 10 ** e; if (f < f1 * 0.999 || f > f2 * 1.001) continue; g.strokeStyle = m === 1 ? '#c9bd9f' : '#ece4d2'; g.beginPath(); g.moveTo(X(f), T0); g.lineTo(X(f), T0 + h); g.stroke(); if (m === 1 || (lx <= 2.2 && (m === 2 || m === 5))) { g.fillStyle = '#6b6658'; g.fillText(f >= 1e6 ? f / 1e6 + 'M' : f >= 1e3 ? f / 1e3 + 'k' : +f.toPrecision(2), X(f), H - 8); } }
      const st = g1 - g0 > 80 ? 20 : 10; g.textAlign = 'right'; for (let v = g0; v <= g1; v += st) { g.strokeStyle = v === 0 ? '#9a8f73' : '#e2d9c4'; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(L + w, Y(v)); g.stroke(); g.fillStyle = '#178c80'; g.fillText(v + ' dB', L - 4, Y(v) + 3); }
      g.textAlign = 'left'; for (let v = p0; v <= p1; v += (p1 - p0 > 270 ? 90 : 45)) { g.fillStyle = '#e2552e'; g.fillText(v + '°', L + w + 5, Z(v) + 3); }
      g.save(); g.beginPath(); g.rect(L, T0, w, h); g.clip();
      if (curve) for (const [key, F, col, da] of [['ph', Z, '#e2552e', [5, 4]], ['g', Y, '#178c80', []]]) { g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(da); g.beginPath(); curve.forEach((p, i) => i ? g.lineTo(X(p.f), F(p[key])) : g.moveTo(X(p.f), F(p[key]))); g.stroke(); g.setLineDash([]); }
      for (const p of points) { g.fillStyle = '#178c80'; g.beginPath(); g.arc(X(p.f), Y(p.g), 4, 0, 7); g.fill(); g.strokeStyle = '#e2552e'; g.lineWidth = 2; g.beginPath(); g.arc(X(p.f), Z(p.ph), 3.5, 0, 7); g.stroke(); }
      if (cur) { g.strokeStyle = '#1f2a44'; g.lineWidth = 1; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(cur.f), T0); g.lineTo(X(cur.f), T0 + h); g.stroke(); g.setLineDash([]); } g.restore();
    }; draw(); const o = new ResizeObserver(draw); o.observe(c); return () => o.disconnect();
  }, [curve, points, f1, f2, g0, g1, p0, p1, lx, cur]);
  const move = e => { const src = curve || points; if (!src.length) return; const r = cv.current.getBoundingClientRect(), f = f1 * 10 ** ((e.clientX - r.left - L) / (r.width - L - R) * lx); setCur(src.reduce((a, b) => Math.abs(Math.log(b.f / f)) < Math.abs(Math.log(a.f / f)) ? b : a)); };
  return <><canvas ref={cv} className="bode" onPointerMove={move} onPointerLeave={() => setCur(null)} /><p className="small mut readout">{cur ? <>f = <b>{eng(cur.f, 'Hz', 4)}</b> · gain <b>{dec(cur.g)} dB</b> · phase <b>{dec(cur.ph, 1)}°</b></> : <><i style={{ background: '#178c80' }} /> gain <i style={{ background: '#e2552e' }} /> phase · survole le graphe pour lire les valeurs</>}</p></>;
}
function Bode() {
  const b = useStore(s => s.bode), points = useStore(s => s.points), links = useStore(s => s.links), active = useStore(s => s.active), S = useStore(s => s.S), res = useStore(s => s.res), exam = useStore(s => blind(s) && s.lessonId !== 'panne'), st = useStore.getState();
  const ok = res?.chs.includes(b.in) && res?.chs.includes(b.out), set = p => { useStore.setState({ bode: { ...b, ...p } }); useStore.getState().save(); };
  const curve = useMemo(() => { if (!b.show || !ok || exam) return null; try { return bodeCurve(links.filter(l => endsOf(l).every(t => active.includes(t.split(':')[0]))), active, S, b.out, b.in, b.f1, Math.max(b.f2, b.f1 * 10)); } catch { return null; } }, [b, ok, exam, links, active, S.models, S.aop, S.pots, S.psu, S.aux]); // eslint-disable-line
  const copy = () => { const t = 'f (Hz)\tVe (Vpp)\tVs (Vpp)\tGain (dB)\tPhase (°)\n' + points.map(p => [p.f, p.ve ? +p.ve.toPrecision(4) : '', p.vs ? +p.vs.toPrecision(4) : '', +p.g.toPrecision(4), +p.ph.toPrecision(4)].join('\t').replaceAll('.', ',')).join('\n'); navigator.clipboard?.writeText(t).then(() => st.say('Tableau copié : colle-le dans Excel.'), () => st.say('Copie refusée par le navigateur.')); };
  return (
    <div>
      <div className="scopectl"><button className="run" disabled={!ok} onClick={() => st.note()}>＋ Noter ce point ({eng(S.gbf.f, 'Hz')})</button>{!exam && <button className={'tgl' + (b.show ? ' on' : '')} title="Courbe théorique, avec des composants parfaits" onClick={() => set({ show: !b.show })}>Courbe simulée</button>}<button className="tgl" title="Télécharge le montage en .asc, analyse .ac déjà réglée" onClick={() => st.exportLt()}>Vers LTspice</button><button className="tgl" title="Tes mesures, la marche à suivre et le corrigé avec ses graphiques" onClick={() => st.exportXl()}>Vers Excel</button>
        <label>de <Val v={b.f1} u="Hz" w={70} min={0.01} max={1e7} on={f1 => set({ f1 })} title="Fréquence de début" /></label><label>à <Val v={b.f2} u="Hz" w={70} min={0.1} max={1e8} on={f2 => set({ f2 })} title="Fréquence de fin" /></label></div>
      {!ok && <div className="warnbox">Branche l'entrée sur CH1 et la sortie sur CH2 : le gain est le rapport CH2 / CH1.</div>}{curve?.sat?.length > 0 && <div className="warnbox">L'AOP est saturé au repos : ce diagramme n'a pas de sens pour ce montage.</div>}
      <BodePlot curve={curve} points={points} f1={b.f1} f2={Math.max(b.f2, b.f1 * 10)} />
      {points.length > 0 && <><div className="row between"><span className="k">POINTS RELEVÉS</span><span className="row"><button className="lnk" title="À coller dans un classeur déjà ouvert" onClick={copy}>Copier</button><button className="lnk" onClick={() => { useStore.setState({ points: [] }); st.save(); }}>Tout effacer</button></span></div>
        <table className="meas"><thead><tr><th>f</th><th>Gain</th><th>Phase</th><th /></tr></thead><tbody>{points.map(p => <tr key={p.f}><td><button className="lnk" title="Revenir à cette fréquence" onClick={() => st.gbf({ f: p.f })}>{eng(p.f, 'Hz', 4)}</button></td><td>{dec(p.g)} dB</td><td>{dec(p.ph, 1)}°</td><td><button className="lnk" aria-label="Supprimer ce point" onClick={() => { useStore.setState({ points: points.filter(q => q !== p) }); st.save(); }}>×</button></td></tr>)}</tbody></table></>}
      <details className="howto"><summary><b>Tracer ce Bode dans Excel</b></summary><ol className="notes">{STEPS.map(t => <li key={t}>{t}</li>)}</ol></details>
    </div>);
}
// Dans la carte, l'oscilloscope est coupé en deux (écran, puis commandes) pour rester lisible
const CROPS = { scope: [[3, 18, 221, 153], [230, 3, 148, 167]] };
function Appareil({ m }) {
  const on = useStore(s => s.active.includes(m)), wide = useStore(s => s.wide);
  if (!on) return <div className="warnbox">Cet appareil n'est pas sur la table. <button className="lnk" onClick={() => useStore.getState().setActive([...useStore.getState().active, m])}>L'ajouter</button></div>;
  return <>{(!wide && CROPS[m] || [null]).map((c, i) => <Face key={m + i} m={m} crop={c} />)}
    <div className="row between facebar"><span className="small mut">Boutons : clic. Molettes : glisse, molette de souris, ou clic à gauche ou à droite.</span></div></>;
}
export function Zoom() {
  const m = useStore(s => s.zoom), active = useStore(s => s.active); if (!m || !active.includes(m)) return null; const { fw, fh, title } = INSTR[m];
  return <div className="zoom" role="dialog" aria-label={title} onClick={e => e.target === e.currentTarget && useStore.setState({ zoom: null })}><div style={{ width: `min(100%, calc((100dvh - 130px) * ${fw / fh}))` }}><div className="row between zoomhd"><b>{title}</b><span className="row">{TABS.filter(([k]) => active.includes(k)).map(([k, t]) => <button key={k} className={'tgl' + (k === m ? ' on' : '')} onClick={() => useStore.setState({ zoom: k, inst: k })}>{t}</button>)}</span><button className="btn sm" onClick={() => useStore.setState({ zoom: null })}>Fermer (Échap)</button></div><Face key={m} m={m} /><p className="turn">Tourne ton téléphone pour voir plus grand.</p></div></div>;
}
const TABS = [['scope', 'OSCILLO'], ['gbf', 'GBF'], ['psu', 'ALIM'], ['dmm', 'MULTIMÈTRE'], ['bode', 'BODE']];
export default function Instruments() {
  const active = useStore(s => s.active), inst = useStore(s => s.inst), wide = useStore(s => s.wide), res = useStore(s => s.res), tdiv = useStore(s => s.S.scope.tdiv), off = useStore(blind);
  // onglet Bode : la base de temps suit la fréquence pour que les mesures restent possibles
  const f = useStore(s => s.S.gbf.f); useEffect(() => { if (inst === 'bode') { const t = TDS.find(x => x * 10 >= 2 / f); if (t && t !== tdiv) useStore.getState().scope({ tdiv: t }); } }, [inst, f]); // eslint-disable-line
  return (
    <div className="card inst-card">
      <div className="tabs">{TABS.map(([k, t]) => <button key={k} className={inst === k ? 'on' : ''} onClick={() => useStore.setState({ inst: k })}>{t}</button>)}{inst !== 'bode' && active.includes(inst) && <button className="fst" title="Afficher l'appareil en plein écran" onClick={() => useStore.setState({ zoom: inst })}>⤢ Plein écran</button>}<button className="ib widen" title={wide ? 'Réduire le panneau' : 'Agrandir le panneau'} onClick={() => useStore.setState({ wide: !wide })}>{wide ? '⇥' : '⇤'}</button></div>
      <div className="tabbody instbody">{inst === 'bode' ? <Bode /> : <Appareil key={inst} m={inst} />}
        <div className="msgs">{off ? <div className="msg info">Alertes coupées pendant l'épreuve : à toi de vérifier ton montage.</div> : (res?.warn || []).map(w => <div key={w.m} className={'msg ' + w.k}>{w.m}</div>)}</div></div>
      {inst === 'bode' && <Gbf />}
    </div>);
}
