// Texte avec formules LaTeX : $…$ dans la ligne, $$…$$ centré. Le texte vient du projet, jamais de l'utilisateur.
import katex from 'katex';
import 'katex/dist/katex.min.css';
const cache = new Map();
function html(t) {
  if (!cache.has(t)) cache.set(t, t.split(/(\$\$[\s\S]+?\$\$|\$[^$]+\$)/).map(p => p.startsWith('$$') ? katex.renderToString(p.slice(2, -2), { displayMode: true, throwOnError: false }) : p.startsWith('$') ? katex.renderToString(p.slice(1, -1), { throwOnError: false }) : p).join(''));
  return cache.get(t);
}
export const Tex = ({ t, as: As = 'div', ...p }) => <As {...p} dangerouslySetInnerHTML={{ __html: html(t) }} />;
