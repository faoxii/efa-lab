import { useState } from 'react';
import { useStore, lessonOf, blind, label } from '../state.js';
import { check, answer } from '../engine/lessons.js';
import { INSTR, POTS, isAop, titleOf } from '../layout.js';
import { OPAMPS } from '../engine/circuit.js';
import { eng, parse } from '../format.js';
import { Val } from './Instruments.jsx';
import { Panne, Ctp } from './Exam.jsx';
import { newSeed } from '../engine/real.js';
import Memo from './Memo.jsx';
import { Tex } from './Tex.jsx';

function Question({ q, i }) {
  const v = useStore(s => s.answers[i]), models = useStore(s => s.S.models), real = useStore(s => s.S.real), [t, setT] = useState(v === undefined ? '' : String(v).replace('.', ',')), [show, setShow] = useState(false);
  const go = () => { const x = parse(t); if (isFinite(x)) useStore.getState().answer(i, x); }; const ok = v !== undefined && check(q, v, models, real), a = answer(q, models);
  return <div className="qrow"><div>{q.q}</div><div className="row"><input className="num" inputMode="decimal" aria-label={q.q} value={t} placeholder="ta mesure" onChange={e => setT(e.target.value)} onBlur={go} onKeyDown={e => e.key === 'Enter' && go()} /><span className="mono small">{q.u}</span>
    {v !== undefined && (ok ? <b className="good">✓ Juste</b> : <><b className="bad">À revoir</b><button className="lnk small" onClick={() => setShow(true)}>Voir la réponse</button></>)}{show && !ok && <span className="mono small">≈ {String(a).replace('.', ',')} {q.u}</span>}</div></div>;
}
function Lecon() {
  const id = useStore(s => s.lessonId), checks = useStore(s => s.checks), real = useStore(s => s.S.real?.on), L = lessonOf(id, useStore.getState()), n = checks.filter(Boolean).length;
  if (L.mode) return L.mode === 'panne' ? <Panne /> : <Ctp />;
  return <div><h2>{L.title}</h2>{L.tp && <span className="chip">{L.tp}</span>}<p className="goal">{L.goal}</p>
    {L.steps.length > 0 && <ol className="notes">{L.steps.map((s, i) => <Tex key={i} as="li" t={s} />)}</ol>}
    {!L.free && <button className="linkbar" onClick={() => useStore.setState({ tab: 'cablage' })}><span>Câblage {n}/{checks.length}</span><span className="bar"><i style={{ width: n / Math.max(1, checks.length) * 100 + '%' }} /></span></button>}
    {L.theory && <Tex className="howto" t={L.theory} />}
    {L.qs.length > 0 && <><div className="k qh">MESURES À RELEVER</div>{L.qs.map((q, i) => <Question key={id + i} q={q} i={i} />)}</>}
    {real && !L.free && <p className="small mut">Composants imparfaits activés : les réponses sont acceptées avec une marge plus large.{id === 'instru' ? ' Ici, le décalage des AOP est amplifié 1010 fois : calcule le gain sur des variations (avec et sans rondelles).' : ''}</p>}
    {L.free && <div className="howto">Clique sur une borne, puis sur une autre, pour poser un fil. Choisis R ou C dans la boîte à composants pour enficher un composant entre deux barrettes.</div>}</div>;
}
function Cablage() {
  const id = useStore(s => s.lessonId), checks = useStore(s => s.checks), S = useStore(s => s.S), active = useStore(s => s.active), sel = useStore(s => s.selected), off = useStore(blind), st = useStore.getState(), L = lessonOf(id, st), ctp = L.mode === 'ctp';
  const short = t => label(t).replace('Maquette AOP ', 'M').replace('Résistance', 'R').replace('Condensateur', 'C').replace('Emplacement libre ', '');
  return <div>
    <div className="row wrap">{!off && <button className="btn sm" onClick={() => st.power()}>⚡ Alimenter en ±15 V</button>}{!L.free && !L.start && !off && <button className="solbtn" onClick={() => useStore.setState({ modal: 'solution' })}>💡 Solution</button>}<button className="btn sm ghost" onClick={() => st.unplugAll()}>Tout débrancher</button><button className="btn sm ghost" title="Télécharge le montage en schéma .asc" onClick={() => st.exportLt()}>Vers LTspice</button></div>
    {active.includes('psu') && <div className={'set' + (sel === 'psu' ? ' sel' : '')}><b>Alimentation ELC · {S.psu ? S.standby ? 'Standby' : S.mode[0].toUpperCase() + S.mode.slice(1) : 'éteinte'}</b><div className="row wrap"><label>A <Val v={S.va} u="V" min={0} max={30} w={62} on={va => st.patch({ va })} title="Tension de l'alim A" /></label><label>B <Val v={S.vb} u="V" min={0} max={30} w={62} on={vb => st.patch({ vb })} title="Tension de l'alim B" /></label><label>AUX <Val v={S.aux} u="V" min={2} max={15} w={70} on={aux => st.patch({ aux })} title="Tension auxiliaire" /></label><button className="lnk" onClick={() => useStore.setState({ inst: 'psu' })}>Voir la façade</button></div></div>}
    {active.includes('bal') && <div className={'set' + (sel === 'bal' ? ' sel' : '')}><b>Rondelles sur la balance : {S.washers}</b><input type="range" aria-label="Nombre de rondelles" min={0} max={15} value={S.washers} onChange={e => st.patch({ washers: +e.target.value })} /></div>}
    {active.filter(isAop).map(m => <div key={m} className={'set' + (sel === m ? ' sel' : '')}><div className="row between"><b>{titleOf(m)}</b><select aria-label={'AOP de la ' + titleOf(m)} value={S.aop[m]} disabled={!!L.mode} onChange={e => st.patch({ aop: { ...S.aop, [m]: e.target.value } })}>{Object.entries(OPAMPS).map(([k, o]) => <option key={k} value={k}>{o.name}</option>)}</select></div>
      <details open><summary>Potentiomètres</summary>{Object.entries(POTS).map(([p, o]) => { const x = S.pots?.[m]?.[p] ?? 0.5; return <label key={p} className="potrow"><span>{o.t}</span><input type="range" min={0} max={1} step={0.01} value={x} onChange={e => st.setPot(m, p, +e.target.value)} /><span className="mono small">A–curseur {eng(o.v * x, 'Ω')}</span></label>; })}</details></div>)}
    {L.mode ? null : <div className="set"><div className="row between"><b>Composants</b><select aria-label="Tolérance des composants" value={S.real?.on ? S.real.tol : 0} onChange={e => st.setReal(+e.target.value ? { on: true, tol: +e.target.value } : { on: false })}><option value={0}>Parfaits</option><option value={0.01}>Réels, résistances ±1 %</option><option value={0.05}>Réels, résistances ±5 %</option></select></div>
      {S.real?.on && <p className="small mut">Condensateurs ±10 %, AOP avec décalage, courants d'entrée et mode commun, bruit et 50 Hz aux mesures. <button className="lnk" onClick={() => st.setReal({ seed: newSeed() })}>Changer de composants</button> (n° {S.real.seed})</p>}</div>}
    {!L.mode && <label className="set row between"><b>Paramètres des AOP</b><select value={S.models} onChange={e => st.patch({ models: e.target.value })}><option value="real">Datasheets</option><option value="ltspice">Fichiers LTspice du TP3</option></select></label>}
    {!L.free && L.links.length > 0 && !(ctp && off) && <><div className="k qh">LIAISONS ATTENDUES</div><table className="wt"><tbody>{L.links.map((l, i) => <tr key={i} className={checks[i] && !off ? 'ok' : ''}><td>{checks[i] && !off ? '✓' : '○'}</td><td>{short(l[0])} → {short(l[1])}{l[2] && l[2] !== 'wire' && <b> · {eng(l[3], l[2] === 'R' ? 'Ω' : 'F')}</b>}</td></tr>)}</tbody></table><p className="small mut">Seule la liaison électrique compte : tu peux passer par d'autres barrettes. Un composant soudé de même valeur convient aussi.</p></>}
  </div>;
}
function Infos() { const sel = useStore(s => s.selected); if (!sel) return null; const d = isAop(sel) ? { t: titleOf(sel), d: 'Reproduction de la maquette de TP : un AOP en boîtier DIP 8, huit composants soudés, trois emplacements libres (NC) et trois potentiomètres. Les trois trous d\'une même barrette sont reliés entre eux.' } : { t: INSTR[sel].title, d: INSTR[sel].desc }; return <div className="selcard"><div className="row between"><b>{d.t}</b><button className="lnk" aria-label="Fermer" onClick={() => useStore.setState({ selected: null })}>×</button></div><p className="small">{d.d}</p></div>; }
export default function Panel() {
  const tab = useStore(s => s.tab), exam = useStore(s => blind(s) && s.lessonId !== 'panne'), tall = useStore(s => !!s.lessonId && (s.lessonId === 'panne' || s.lessonId.startsWith('ctp')));
  return <div className={'card tabs-card' + (tall ? ' tall' : '')}><div className="tabs">{[['lecon', exam ? 'SUJET' : 'LEÇON'], ['cablage', 'CÂBLAGE'], ['memo', 'MÉMO']].filter(([k]) => !exam || k !== 'memo').map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => useStore.setState({ tab: k })}>{t}</button>)}</div><div className="tabbody">{tab === 'lecon' && <Lecon />}{tab === 'cablage' && <><Infos /><Cablage /></>}{tab === 'memo' && !exam && <Memo />}</div></div>;
}
