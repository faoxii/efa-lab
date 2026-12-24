import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// KaTeX : on ne garde que les polices woff2, sinon le fichier unique embarque trois fois chaque police
const woff2Only = { name: 'katex-woff2', enforce: 'pre', transform: (code, id) => id.includes('katex') && id.endsWith('.css') ? { code: code.replace(/,url\([^)]*\.(woff|ttf)\) format\("[a-z]+"\)/g, ''), map: null } : null };
// Deux sorties : efa-lab.html (fichier unique, s'ouvre par double-clic) et, pour le site, un petit index.html qui charge le code en morceaux
const N = 5;
const split = {
  name: 'site-en-morceaux', enforce: 'post', generateBundle: { order: 'post', handler(_, bundle) {
    const page = bundle['index.html'], html = String(page.source); let css = '', js = '';
    const rest = html.replace(/<script type="module"[^>]*>([\s\S]*?)<\/script>/, (_, c) => { js = c; return ''; }).replace(/<style[^>]*>([\s\S]*?)<\/style>/g, (_, c) => { css += c; return ''; });
    if (!css || !js || rest.length > 5000) this.error(`index.html inattendu : découpage impossible (css ${css.length}, js ${js.length}, reste ${rest.length}, page ${html.length})`);
    this.emitFile({ type: 'asset', fileName: 'efa-lab.html', source: html });
    const all = Buffer.from(`document.head.append(Object.assign(document.createElement('style'),{textContent:${JSON.stringify(css)}}));\n${js}`), size = Math.ceil(all.length / N);
    const parts = Array.from({ length: N }, (_, i) => { const b = all.subarray(i * size, (i + 1) * size), f = `assets/${i}-${createHash('sha256').update(b).digest('hex').slice(0, 12)}.js`; this.emitFile({ type: 'asset', fileName: f, source: b }); return { f, n: b.length }; });
    const boot = '<div id="root"><div id="boot" style="position:fixed;inset:0;display:grid;place-content:center;text-align:center;padding:24px;background:#f2ebdc;color:#1f2a44;font:16px system-ui,sans-serif">Chargement…</div></div>';
    const code = readFileSync(new URL('./loader.js', import.meta.url), 'utf8').replace(/^\/\/.*\n/gm, '');
    page.source = rest.replace('<div id="root"></div>', () => `${boot}<script>const PARTS=${JSON.stringify(parts)};\n${code}</script>`);
  } },
};
export default defineConfig({ plugins: [woff2Only, react(), viteSingleFile(), split], build: { chunkSizeWarningLimit: 4000 } });
