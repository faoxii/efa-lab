// Panneaux du mode panne et du CTP blanc
import { useEffect, useState } from 'react';
import { useStore, lessonOf } from '../state.js';
import { LEVELS, suspects, makeExo } from '../engine/exam.js';
import { parse, dec } from '../format.js';
import { Tex } from './Tex.jsx';

const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), p = x => String(x).padStart(2, '0'); return (h ? h + ':' : '') + p(Math.floor(s / 60) % 60) + ':' + p(s % 60); };
function useNow(on) { const [t, setT] = useState(() => Date.now()); useEffect(() => { if (!on) return; setT(Date.now()); const i = setInterval(() => setT(Date.now()), 500); return () => clearInterval(i); }, [on]); return t; } // eslint-disable-line
const num = (v, d = 4) => v === null || v === undefined ? '—' : String(+v.toPrecision(d)).replace('.', ',');
const Num = ({ v, set }) => <label className="row small">N° de tirage <input className="num" inputMode="numeric" style={{ width: 80 }} value={v} placeholder="au hasard" onChange={e => set(e.target.value.replace(/\D/g, '').slice(0, 6))} /></label>;

export function Panne() {
  const p = useStore(s => s.panne), links = useStore(s => s.links), active = useStore(s => s.active), stats = useStore(s => s.stats), [key, setKey] = useState(''), [lv, setLv] = useState(p?.level ?? 0), [n, setN] = useState(''), now = useNow(p && !p.found), st = useStore.getState();
  const levels = txt => <><div className="k qh">{txt}</div><div className="row wrap">{LEVELS.map(([t], i) => <button key={t} aria-pressed={lv === i} className={'tgl' + (lv === i ? ' on' : '')} onClick={() => setLv(i)}>{t}</button>)}</div><div className="numrow"><Num v={n} set={setN} /></div><p><button className="run" onClick={() => { setKey(''); st.startPanne(lv, n ? +n : undefined); setN(''); }}>{p ? 'Nouvelle panne' : 'Commencer'}</button></p><p className="small mut">Avec le même numéro et le même niveau, un camarade obtient la même panne.</p></>;
  if (!p) return <div><h2>Mode panne</h2><p className="goal">Le montage est déjà câblé, mais il ne marche pas. À toi de trouver pourquoi, au multimètre et à l'oscilloscope.</p>
    <ul className="notes"><li>Fil coupé, manquant ou mal placé, composant hors valeur, AOP grillé : une seule panne à la fois.</li><li>Les alertes sont coupées, comme en salle.</li><li>Désigne l'élément fautif, ou répare en le remplaçant.</li></ul>{levels('CHOISIS UN NIVEAU')}{stats.found > 0 && <p className="small mut">Pannes trouvées : {stats.found}</p>}</div>;
  const L = lessonOf('panne', useStore.getState()), groups = suspects(links, active);
  return <div><h2>{L.title}</h2><span className="chip">{L.tp}</span>
    {p.found ? <><div className="verdict"><b>{p.how === 'shown' ? 'Réponse' : `Panne trouvée en ${mmss(p.t1 - p.t0)}${p.tries ? `, après ${p.tries} erreur${p.tries > 1 ? 's' : ''}` : ', du premier coup'}`}</b><p>{L.fault.why}</p><p className="small">Le montage est réparé : compare avec ce que tu voyais.</p></div>{levels('ENCORE UNE ?')}{stats.streak > 1 && <p className="small mut">{stats.streak} pannes trouvées d'affilée.</p>}</>
      : <><p className="goal">{L.goal}</p><div className="diag"><div className="row between"><b>Mon diagnostic</b><span className="mono small">{mmss(now - p.t0)}</span></div>
        <select aria-label="Élément en panne" value={key} onChange={e => setKey(e.target.value)}><option value="">Quel élément est en panne ?</option>{groups.map(([g, l]) => <optgroup key={g} label={g}>{l.map(([k, t]) => <option key={k} value={k} disabled={p.wrong.includes(k)}>{t}{p.wrong.includes(k) ? ' (non)' : ''}</option>)}</optgroup>)}</select>
        <div className="row"><button className="run" disabled={!key} onClick={() => { st.diagnose(key); setKey(''); }}>Valider</button><button className="lnk small" onClick={() => st.reveal()}>Voir la réponse</button>{p.tries > 0 && <b className="bad">{p.tries} erreur{p.tries > 1 ? 's' : ''}</b>}</div></div>
        <details className="howto"><summary><b>Par où commencer ?</b></summary><ul className="notes"><li>Les alimentations d'abord : +15 V, 0 V et −15 V sur les bornes de la maquette, par rapport à la masse.</li><li>Suis ensuite le signal : BNC d'entrée, broche 3 ou 2, puis broche 6.</li><li>En régime linéaire, v+ et v− doivent être égales. Sinon, la contre-réaction ou l'AOP est en cause.</li><li>Pour tester un fil ou une résistance : Standby sur l'alimentation, puis le multimètre en Ω ou en Cont.</li><li>Une résistance se mesure mal en circuit : débranche un de ses côtés.</li></ul></details></>}
    <div className="k qh">LE MONTAGE ATTENDU</div><ol className="notes">{L.steps.map((s, i) => <Tex key={i} as="li" t={s} />)}</ol><Tex className="howto" t={L.theory} />
    <p><button className="lnk small" onClick={() => st.quitPanne()}>Quitter le mode panne</button></p></div>;
}

function Answer({ q, i }) {
  const v = useStore(s => s.answers[i]), [t, setT] = useState(v === undefined ? '' : String(v).replace('.', ',')), go = () => { const x = parse(t); if (isFinite(x)) useStore.getState().answer(i, x); };
  return <div className="qrow"><div className="row between"><span>{q.q}</span><span className="small mut pts">{dec(q.pts, 1)} pt</span></div><div className="row"><input className="num" inputMode="decimal" aria-label={q.q} value={t} placeholder="ta réponse" onChange={e => setT(e.target.value)} onBlur={go} onKeyDown={e => e.key === 'Enter' && go()} /><span className="mono small">{q.u}</span>{v !== undefined && <span className="small mut">enregistré : {num(v, 6)}</span>}</div></div>;
}
function Tabs({ c }) { const id = useStore(s => s.lessonId); return <div className="row exos">{[0, 1, 2].map(i => <button key={i} className={'tgl' + (id === 'ctp' + i ? ' on' : '')} onClick={() => id !== 'ctp' + i && useStore.getState().load('ctp' + i)}>Exo {i + 1}{c.res ? ` · ${dec(c.res[i].got, 1)}/${c.res[i].max}` : ''}</button>)}</div>; }
export function Ctp() {
  const id = useStore(s => s.lessonId), c = useStore(s => s.ctp), hist = useStore(s => s.hist), [min, setMin] = useState(60), [n, setN] = useState(''), now = useNow(c && !c.res), st = useStore.getState();
  const start = <><div className="row wrap"><label className="row small">Durée <select value={min} onChange={e => setMin(+e.target.value)}>{[30, 45, 60, 90].map(m => <option key={m} value={m}>{m} min</option>)}</select></label><Num v={n} set={setN} /></div><p><button className="run" onClick={() => st.startCtp(min, n ? +n : undefined)}>Commencer un sujet</button></p><p className="small mut">Avec le même numéro, un camarade obtient le même sujet et les mêmes composants.</p></>;
  const past = hist.length > 0 && <><div className="k qh">TES NOTES</div><table className="wt"><tbody>{hist.slice(0, 8).map(h => <tr key={h.at}><td colSpan={2}>Sujet n° {h.n}</td><td>{new Date(h.at).toLocaleDateString('fr-FR')}</td><td><b>{dec(h.note, 1)}</b> / 20</td></tr>)}</tbody></table></>;
  if (!c) return <div><h2>CTP blanc</h2><p className="goal">Trois exercices tirés au hasard, un par chapitre, notés sur 20.</p>
    <ul className="notes"><li>Tu pars d'un banc vide : câblage, réglages et mesures sont à toi.</li><li>Pas d'aide, pas d'alerte, pas de solution avant d'avoir rendu ta copie.</li><li>Les composants ont ±5 % de tolérance : donne tes mesures, pas la théorie.</li><li>Les thèmes viennent de la liste « Méthodes à connaître pour le CTP ». Le barème et la durée sont les miens, pas ceux du prof.</li></ul>{start}{past}</div>;
  const i = +id[3] || 0, E = makeExo(c.n, i), R = c.res?.[i], left = c.end - now;
  return <div>{c.res ? <div className="verdict row between"><span><b className="note">{dec(c.note, 1)} / 20</b><br /><span className="small">Sujet n° {c.n} · {mmss(c.t1 - c.t0)}</span></span><button className="btn sm" onClick={() => st.quitCtp()}>Nouveau sujet</button></div>
    : <div className="row between clock"><span className={'mono' + (left < 3e5 ? ' bad' : '')}>{mmss(left)}</span><span className="small mut">Sujet n° {c.n}</span><button className="btn sm" onClick={() => useStore.setState({ modal: 'ctp' })}>Rendre ma copie</button></div>}
    <Tabs c={c} /><h2>{E.title}</h2><span className="chip">{E.tp}</span><ol className="notes">{E.steps.map((s, k) => <Tex key={k} as="li" t={s} />)}</ol>
    {R ? <><table className="wt corr"><tbody>{R.items.map((q, k) => <tr key={k} className={q.got >= q.max - 1e-9 ? 'ok' : ''}><td>{q.got >= q.max - 1e-9 ? '✓' : q.got > 0 ? '~' : '✗'}</td><td>{q.t}<div className="small mut">{q.note ?? <>Ta réponse : {num(q.given)} {q.given !== null && q.u} · attendu : <b>{num(q.want, 3)} {q.u}</b>{q.half && ' · presque : la moitié des points'}</>}</div></td><td className="mono small">{dec(q.got, 1)}/{dec(q.max, 1)}</td></tr>)}</tbody></table>
      {!R.mine && <p className="small mut">Ton montage étant faux, les mesures attendues sont celles du bon montage.</p>}<Tex className="howto" t={E.theory} /><p><button className="solbtn" onClick={() => useStore.setState({ modal: 'solution' })}>💡 Voir le montage corrigé</button></p>{past}</>
      : <><div className="small mut">Câblage : {dec(E.wire, 1)} pt{E.bode ? ` · Points relevés dans l'onglet Bode : ${dec(E.bode, 1)} pt` : ''}</div>{E.qs.map((q, k) => <Answer key={id + c.n + k} q={q} i={k} />)}</>}</div>;
}
