import { useEffect, useRef, lazy, Suspense, useState } from 'react';
import { useStore, LESSONS } from './state.js';
import Panel from './ui/Panel.jsx';
import Instruments, { Val, Zoom } from './ui/Instruments.jsx';
import { MOD_ORDER, POTS, titleOf, term, termLabel, NAMES, cable, endsOf, isAop } from './layout.js';
import { eng, bands, norm, nearest, SERIES, DECADES } from './format.js';
import { SMALL } from './device.js';
const Scene = lazy(() => import('./scene/Scene.jsx'));

const cmd = (type, v) => useStore.setState({ camCmd: { type, v, n: Math.random() } });
function Back() { // vue rapprochée d'un appareil : retour et plein écran
  const c = useStore(s => s.camCmd), on = useStore(s => s.active.includes(c?.m)); if (c?.type !== 'face') return null;
  return <div className="backv"><button className="btn sm" onClick={() => cmd('home')}>← Vue d'ensemble</button>{on && <button className="run fsb" onClick={() => useStore.setState({ zoom: c.m, inst: c.m })}>⤢ Plein écran</button>}</div>;
}
// Téléphone : aller d'un appareil à l'autre, même au milieu d'un câble
const SHORT = { psu: 'Alim', gbf: 'GBF', dmm: 'Multimètre', scope: 'Oscillo', bal: 'Balance' };
function Views() {
  const active = useStore(s => s.active), c = useStore(s => s.camCmd), many = active.filter(isAop).length > 1, go = (type, m) => useStore.setState({ camCmd: { type, m, n: Math.random() } }), on = (t, m) => c?.type === t && c.m === m;
  return <div className="views"><button className={'tgl' + (on('home') ? ' on' : '')} onClick={() => go('home')}>Tout</button>{active.map(m => { const t = isAop(m) || m === 'bal' ? 'board' : 'face'; return <button key={m} className={'tgl' + (on(t, m) ? ' on' : '')} onClick={() => go(t, m)}>{isAop(m) ? 'Maquette' + (many ? ' ' + m[3] : '') : SHORT[m]}</button>; })}</div>;
}
function Toolbar() { return <div className="toolbar card"><button title="Tourner à gauche" onClick={() => cmd('rot', -Math.PI / 6)}>↺</button><button title="Tourner à droite" onClick={() => cmd('rot', Math.PI / 6)}>↻</button><i /><button title="Dézoomer" onClick={() => cmd('zoom', 1.25)}>−</button><button title="Zoomer" onClick={() => cmd('zoom', 0.75)}>+</button><i /><button title="Vue de dessus" onClick={() => cmd('top')}>⊤</button><button title="Vue d'origine" onClick={() => cmd('home')}>⌂</button></div>; }
const setTool = p => useStore.setState({ tool: { ...useStore.getState().tool, ...p } });
const Bands = ({ v }) => <span className="bands">{bands(v).map((c, i) => <i key={i} style={{ background: c }} />)}</span>;
// Choix d'un composant dans les séries normalisées
function Picker({ k, value, on }) {
  const t = useStore(s => s.tool), v = value ?? t[k], sr = t.sr[k], u = k === 'R' ? 'Ω' : 'F', [e, setE] = useState(Math.floor(Math.log10(v) + 1e-9));
  return <div className="picker card" role="dialog" aria-label="Valeurs normalisées"><div className="row between"><b>{k === 'R' ? 'Résistance' : 'Condensateur'}</b><span className="row">{(k === 'R' ? ['E12', 'E24'] : ['E6', 'E12']).map(x => <button key={x} className={'tgl' + (sr === x ? ' on' : '')} onClick={() => setTool({ sr: { ...t.sr, [k]: x }, ...(on ? {} : { [k]: nearest(k, x, v) }) })}>Série {x}</button>)}</span></div>
    <div className="decs">{DECADES[k].map(d => <button key={d} className={'tgl' + (d === e ? ' on' : '')} title={`De ${eng(10 ** d, u)} à ${eng(SERIES[sr].at(-1) * 10 ** d, u)}`} onClick={() => setE(d)}>{eng(10 ** d, u)}</button>)}</div>
    <div className="vals">{SERIES[sr].map(m => { const x = +(m * 10 ** e).toPrecision(3); return <button key={m} className={'tgl' + (x === v ? ' on' : '')} onClick={() => { if (on) return on(x); setTool({ [k]: x }); useStore.setState({ pick_: false }); }}>{k === 'R' && <Bands v={x} />}{eng(x, u)}</button>; })}</div></div>;
}
function Tools() {
  const t = useStore(s => s.tool), open = useStore(s => s.pick_), k = t.kind, nudge = d => { const l = norm(k, t.sr[k]), i = l.indexOf(nearest(k, t.sr[k], t[k])); setTool({ [k]: l[Math.min(l.length - 1, Math.max(0, i + d))] }); };
  return <div className="tools card" role="group" aria-label="Boîte à composants">{[['wire', 'Fil'], ['R', 'Résistance'], ['C', 'Condensateur']].map(([q, n]) => <button key={q} title={q === 'wire' ? 'Le bon câble est choisi tout seul : Dupont, banane, BNC ou BNC vers bananes' : 'S\'enfiche entre deux barrettes noires'} className={'tgl' + (k === q ? ' on' : '')} onClick={() => { setTool({ kind: q }); useStore.setState({ pick_: q !== 'wire' && !(open && k === q) }); }}>{n}</button>)}
    {k !== 'wire' && <span className="row"><button className="ib" aria-label="Valeur normalisée précédente" onClick={() => nudge(-1)}>‹</button><button className="tgl valb" title="Choisir une valeur normalisée" aria-expanded={open} onClick={() => useStore.setState({ pick_: !open })}>{k === 'R' && <Bands v={t.R} />}{eng(t[k], k === 'R' ? 'Ω' : 'F')} ▾</button><button className="ib" aria-label="Valeur normalisée suivante" onClick={() => nudge(1)}>›</button></span>}
    {k !== 'wire' && open && <Picker key={k} k={k} />}</div>;
}
const INKS = ['#c4161c', '#26262a', '#1d56c9', '#e8b90c', '#1f9d63', '#e2711d', '#8a4fc7', '#f1efe8'];
function WireMenu() { // câble ou composant choisi en 3D
  const sel = useStore(s => s.sel), l = useStore(s => sel && s.links.find(l => l.id === sel.id)), [pick, setPick] = useState(false), st = useStore.getState(); if (!l) return null;
  const comp = l.kind !== 'wire', c = comp ? null : cable(l.a, l.b), ends = endsOf(l), keys = ['a', 'b', 'c'];
  return <div className="wmenu card" role="dialog" aria-label="Câble choisi" style={{ left: Math.max(8, Math.min(sel.x + 12, innerWidth - 320)), top: Math.max(8, Math.min(sel.y + 12, innerHeight - (comp && pick ? 440 : 230))) }}>
    <div className="row between"><b>{comp ? (l.kind === 'R' ? 'Résistance ' : 'Condensateur ') + eng(l.value, l.kind === 'R' ? 'Ω' : 'F') : c.name}</b><button className="lnk" aria-label="Fermer" onClick={() => useStore.setState({ sel: null })}>×</button></div>
    {ends.map((t, i) => <div key={i} className="row between small"><span>{termLabel(t)}</span><button className="tgl" onClick={() => st.startMove(l.id, keys[i])}>Déplacer</button></div>)}
    {c && ['dup', 'ban', 'probe'].includes(c.t) && <div className="row inks">{INKS.map(k => <button key={k} aria-label={'Couleur ' + k} className={l.color === k ? 'on' : ''} style={{ background: k }} onClick={() => st.recolor(l.id, k)} />)}</div>}
    <div className="row between">{comp ? <button className="tgl" aria-expanded={pick} onClick={() => setPick(!pick)}>Changer la valeur ▾</button> : <span />}<button className="btn sm del" onClick={() => st.unlink(l.id)}>Retirer (Suppr)</button></div>
    {comp && pick && <Picker key={l.kind} k={l.kind} value={l.value} on={v => { st.revalue(l.id, v); setPick(false); }} />}</div>;
}
function Undo() { const u = useStore(s => s.nUndo), r = useStore(s => s.nRedo), st = useStore.getState(); return <div className="undob"><button className="btn sm ghost" disabled={!u} title="Annuler (Ctrl+Z ou Cmd+Z)" aria-label="Annuler" onClick={() => st.undo()}><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4 3 8l4 4M3 8h8a4 4 0 0 1 0 8H8" /></svg></button><button className="btn sm ghost" disabled={!r} title="Refaire (Ctrl+Maj+Z ou Cmd+Maj+Z)" aria-label="Refaire" onClick={() => st.redo()}><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 4l4 4-4 4M17 8H9a4 4 0 0 0 0 8h3" /></svg></button></div>; }
function PotCard() { // réglage précis du potentiomètre choisi en 3D
  const p = useStore(s => s.pot), x = useStore(s => p ? s.S.pots?.[p.m]?.[p.id] ?? 0.5 : 0), on = useStore(s => p && s.active.includes(p.m)); if (!on) return null; const o = POTS[p.id], set = v => useStore.getState().setPot(p.m, p.id, v);
  return <div className="potcard card"><div className="row between"><b>Potentiomètre {o.t} · {titleOf(p.m)}</b><button className="lnk" aria-label="Fermer" onClick={() => useStore.setState({ pot: null })}>×</button></div>
    <input type="range" aria-label="Position du curseur" min={0} max={1} step={0.001} value={x} onChange={e => set(+e.target.value)} />
    <div className="row between"><label>A–curseur <Val v={o.v * x} u="Ω" min={0} max={o.v} w={86} on={r => set(r / o.v)} title="Résistance entre A et le curseur" /></label><label>curseur–B <Val v={o.v * (1 - x)} u="Ω" min={0} max={o.v} w={86} on={r => set(1 - r / o.v)} title="Résistance entre le curseur et B" /></label></div></div>;
}
function Lessons() {
  const id = useStore(s => s.lessonId), done = useStore(s => s.done), ref = useRef(), n = LESSONS.filter(l => done[l.id]).length;
  useEffect(() => { ref.current?.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [id]);
  const special = [['panne', '⚡', 'Mode panne', 'Trouve ce qui cloche'], ['ctp', '/20', 'CTP blanc', '3 exercices notés']], run = useStore(s => s.ctp && !s.ctp.res);
  const go = k => { const s = useStore.getState(); if (!s.lessonId.startsWith(k)) s.load(k === 'ctp' && s.ctp ? 'ctp0' : k); else useStore.setState({ tab: 'lecon' }); };
  return <div className="lessons"><div className="lhd">LEÇONS · {n}/{LESSONS.length - 1}</div><div className="lrow"><div className="lscroll" ref={ref}>{special.map(([k, ic, t, d]) => <button key={k} className={'lcard sp' + (id?.startsWith(k) ? ' on' : '')} onClick={() => go(k)}><span className="lic">{ic}</span><span className="lt"><em>{k === 'ctp' && run ? 'EN COURS' : d.toUpperCase()}</em>{t}</span></button>)}{LESSONS.map((L, i) => <button key={L.id} className={'lcard' + (L.id === id ? ' on' : '')} onClick={() => L.id !== id && useStore.getState().load(L.id)}><span className="lic">{L.icon}</span><span className="lt">{L.ch > 0 && <em>CHAP. {L.ch}</em>}{L.free ? '' : i + '. '}{L.title}</span>{done[L.id] && <span className="ok">✓</span>}</button>)}</div>
    <button className="arrow" aria-label="Leçons précédentes" onClick={() => ref.current.scrollBy({ left: -320, behavior: 'smooth' })}>‹</button><button className="arrow dark" aria-label="Leçons suivantes" onClick={() => ref.current.scrollBy({ left: 320, behavior: 'smooth' })}>›</button></div></div>;
}
function AddModules() {
  const active = useStore(s => s.active), open = useStore(s => s.addOpen);
  return <div className="addmod">{open && <div className="addlist card"><div className="k">SUR LA TABLE</div>{MOD_ORDER.map(m => <label key={m} className="addrow"><input type="checkbox" checked={active.includes(m)} onChange={() => useStore.getState().setActive(active.includes(m) ? active.filter(x => x !== m) : [...active, m])} />{titleOf(m)}</label>)}</div>}<button className={'addbtn' + (open ? ' on' : '')} title="Ajouter ou retirer des modules" onClick={() => useStore.setState({ addOpen: !open })}>{open ? '×' : '+'}</button></div>;
}
function Overlays() {
  const hover = useStore(s => s.hover), pending = useStore(s => s.pending), toast = useStore(s => s.toast), modal = useStore(s => s.modal), tool = useStore(s => s.tool), st = useStore.getState();
  const move = useStore(s => s.move), red = useStore(s => s.red), what = tool.kind === 'wire' ? red ? 'Cordon BNC vers 2 bananes' : pending && term(pending) ? NAMES[term(pending).kind] : 'Fil' : tool.kind === 'R' ? 'Résistance ' + eng(tool.R, 'Ω') : 'Condensateur ' + eng(tool.C, 'F');
  return <>{hover && <div className="tip" style={{ left: Math.min(hover.x + 14, innerWidth - 330), top: hover.y + 14 }}>{hover.text}</div>}
    {pending && term(pending) && <div className="hint card"><span className="pulse" /><span>{what} depuis <b>{termLabel(pending)}</b> {red ? <span>: rouge posée, clique où va la <b>fiche noire</b> (masse)</span> : <span>: clique sur la deuxième borne</span>}</span><button onClick={() => useStore.setState({ pending: null })}>Annuler<span className="esc"> (Échap)</span></button></div>}
    {move && <div className="hint card"><span className="pulse" /><span>{move.drag ? 'Lâche la fiche sur une prise éclairée' : 'Clique sur la nouvelle prise : les possibles sont éclairées'}</span><button onClick={() => useStore.setState({ move: null })}>Annuler<span className="esc"> (Échap)</span></button></div>}
    {toast && <div className="toast" role="status">{toast}</div>}
    {modal && <div className="modal" onClick={() => useStore.setState({ modal: null })}><div className="card mbox" role="dialog" onClick={e => e.stopPropagation()}><p>{modal === 'ctp' ? 'Rendre ta copie maintenant ? Les trois exercices seront notés, tu ne pourras plus les modifier.' : modal === 'solution' ? 'Remplacer ton câblage par celui de la solution ?' : 'Repartir de zéro sur cette leçon ? Le câblage, les points relevés et les réponses seront effacés. Tu pourras annuler avec Ctrl+Z.'}</p><div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn ghost" onClick={() => useStore.setState({ modal: null })}>Annuler</button><button className="run" onClick={() => modal === 'ctp' ? st.submitCtp() : modal === 'solution' ? st.solution() : st.reset()}>{modal === 'ctp' ? 'Rendre ma copie' : modal === 'solution' ? 'Câbler la solution' : 'Repartir de zéro'}</button></div></div></div>}</>;
}
export default function App() {
  const wide = useStore(s => s.wide), [m, setM] = useState('banc');
  useEffect(() => { const f = e => { const s = useStore.getState(), k = e.key.toLowerCase(), typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing && !s.modal && (k === 'z' || k === 'y')) { e.preventDefault(); return k === 'y' || e.shiftKey ? s.redo() : s.undo(); }
    if (['delete', 'backspace'].includes(k) && s.sel && !typing) { e.preventDefault(); return s.unlink(s.sel.id); }
    if (e.key === 'Escape') useStore.setState({ move: null, sel: null, red: null, pending: null, modal: null, addOpen: false, zoom: null, pick_: false, pot: null }); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => { // au doigt, l'infobulle ne disparaît pas toute seule
    let t; const up = e => { if (e.pointerType !== 'touch') return; clearTimeout(t); t = setTimeout(() => useStore.setState({ hover: null }), 1100); }; addEventListener('pointerup', up);
    if (SMALL) try { if (!localStorage.getItem('efalab.gestes')) { localStorage.setItem('efalab.gestes', '1'); useStore.getState().say('Un doigt : déplacer la vue. Deux doigts : zoomer et tourner.', 6000); } } catch { /* stockage indisponible */ }
    return () => { removeEventListener('pointerup', up); clearTimeout(t); };
  }, []);
  return <div className={'app' + (wide ? ' wide' : '') + (m === 'banc' ? '' : ' m-panel m-' + m)}>
    <div className="stage"><Suspense fallback={<div className="loading">chargement du banc 3D…</div>}><Scene /></Suspense>
      <div className="brand"><div><h1>EFA LAB</h1><div className="sub">MAQUETTE AOP · IG2I</div></div></div><button className="btn sm ghost resetb" onClick={() => useStore.setState({ modal: 'reset' })}>↺ Recommencer</button><Undo /><Tools /><Toolbar /><Views /><Back /><PotCard /><AddModules /><Lessons /></div>
    <div className="panel"><Panel /><Instruments /></div><Zoom /><WireMenu /><Overlays />
    <div className="mtabs">{['banc', 'lecon', 'mesures'].map(k => <button key={k} className={m === k ? 'on' : ''} onClick={() => setM(k)}>{{ banc: 'Banc', lecon: 'Leçon', mesures: 'Mesures' }[k]}</button>)}</div></div>;
}
