import { OPAMPS, OPAMPS_LTSPICE } from '../engine/circuit.js';
import { eng } from '../format.js';
import { Tex } from './Tex.jsx';
const C = ({ t, children }) => <div className="mc"><h4>{t}</h4>{children}</div>;
const T = String.raw, Rows = ({ r }) => <table><tbody>{r.map(([a, b], i) => <tr key={i}><Tex as="td" t={a} /><Tex as="td" t={b} /></tr>)}</tbody></table>;
const List = ({ l }) => <ul>{l.map((t, i) => <Tex as="li" key={i} t={t} />)}</ul>;
export default function Memo() {
  return <div className="memo"><div className="mgrid">
    <C t="Régime de l'AOP"><Rows r={[["Contre-réaction sur l'entrée −", T`linéaire : $v_+ = v_-$`], ["Contre-réaction sur l'entrée +", T`saturé : $v_s = \pm V_{sat}$`], ['Aucune contre-réaction', T`saturé : $v_s = \pm V_{sat}$`]]} /></C>
    <C t="Montages de base (amplification)"><Rows r={[['Suiveur', '$1$'], ['Inverseur', T`$-\dfrac{R_2}{R_1}$`], ['Non-inverseur', T`$1 + \dfrac{R_2}{R_1}$`], ['Différentiel', T`$\dfrac{R_2}{R_1}(v_{non} - v_{inv})$`], ['Instrumentation', T`$\left(1 + \dfrac{R_B}{R_A}\right)\dfrac{R_2}{R_1}$`]]} /></C>
    <C t="Fabriquer le ±15 V"><List l={["Mode Separate : relie le − de A au + de B. C'est le 0 V, à brancher sur la borne noire GND.", '+15 V : A (+). −15 V : B (−).', 'Mode Tracking : la liaison est interne et B copie la tension de A. Appuie ensuite sur Standby pour sortir la tension.', 'Ne relie pas les deux − ensemble : tu aurais deux fois +15 V et aucun −15 V.']} /></C>
    <C t="Bode expérimental"><Tex t={T`$$G_{dB} = 20\log\frac{V_{s,cc}}{V_{e,cc}} \qquad \varphi = -360\,\Delta t\, f$$`} /><List l={[T`$\Delta t$ est le retard de la sortie sur l'entrée, $V_{cc}$ la mesure « Cr-cr ».`, 'Coupure : le gain a baissé de 3 dB. Pente : 20 dB/décade par ordre.', 'Vérifie que la sortie reste sinusoïdale (ni saturation, ni slew rate).']} /></C>
    <C t="Bode sous LTspice"><List l={['Source : clic droit, Advanced, AC Amplitude = 1.', 'Directive (touche .) : <code>.ac dec 100 10 100k</code>, puis Run.', 'Clique sur le nœud de sortie : trait plein = gain, pointillés = phase.', 'Clique sur le nom de la courbe pour avoir un curseur, puis cherche −3 dB.', 'Temporel : <code>.tran 0 10m 0 1u</code>. « Meg » veut dire 10⁶ ; « M » veut dire milli !']} /></C>
    <C t="Filtres"><Tex t={T`1er ordre : $$f_0 = \frac{1}{2\pi RC} \qquad t_{95\,\%} = 3\tau = 3RC$$ Sallen-Key passe-bas : $$\omega_0 = \frac{1}{\sqrt{R_1R_2C_1C_2}} \qquad Q = \frac{1}{(R_1+R_2)\,C_1\,\omega_0} = \frac{1}{2m}$$ Dépassement si $m < 1$. Butterworth si $Q = 1/\sqrt{2}$.`} /></C>
    <C t="Limites de l'AOP"><Tex t={T`$$2\pi f V < SR \qquad f_c = \frac{GBW}{A}$$`} /><table><tbody><tr><th /><th>SR datasheet</th><th>GBW datasheet</th><th>SR LTspice</th><th>GBW LTspice</th></tr>{Object.keys(OPAMPS).map(k => <tr key={k}><td>{OPAMPS[k].name}</td><td>{eng(OPAMPS[k].sr / 1e6, '')}</td><td>{eng(OPAMPS[k].gbw, 'Hz')}</td><td>{eng(OPAMPS_LTSPICE[k].sr / 1e6, '')}</td><td>{eng(OPAMPS_LTSPICE[k].gbw, 'Hz')}</td></tr>)}</tbody></table><p>Slew rate en V/µs.</p></C>
    <C t="Schmitt non-inverseur"><Tex t={T`$$V_{H,B} = e\left(1 + \frac{R_1}{R_2}\right) \pm V_{sat}\frac{R_1}{R_2}$$`} /></C>
    <C t="Compte-rendu de TP"><List l={['Légende et numéro pour chaque figure et tableau, avec renvoi dans le texte.', 'Unités partout, virgule décimale, pas plus de 4 chiffres significatifs.', 'Bode : centre la plage de fréquences autour de la coupure.', "Oscilloscope : capture avec BenchVue, schéma du montage, et dis quelle couleur correspond à quelle tension.", T`Donne la formule de l'erreur : $\dfrac{V_{th} - V_{exp}}{V_{th}}$`, "Tableaux : pas de capture d'écran du tableur."]} /></C>
    <C t="Brochage DIP 8"><p>2 : entrée −, 3 : entrée +, 4 : −Vcc, 6 : sortie, 7 : +Vcc. Les broches 4 et 7 sont déjà reliées à l'alimentation sur la maquette.</p></C>
  </div></div>;
}
