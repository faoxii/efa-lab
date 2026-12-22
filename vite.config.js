import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// KaTeX : on ne garde que les polices woff2, sinon le fichier unique embarque trois fois chaque police
const woff2Only = { name: 'katex-woff2', enforce: 'pre', transform: (code, id) => id.includes('katex') && id.endsWith('.css') ? { code: code.replace(/,url\([^)]*\.(woff|ttf)\) format\("[a-z]+"\)/g, ''), map: null } : null };
export default defineConfig({ plugins: [woff2Only, react(), viteSingleFile()], build: { chunkSizeWarningLimit: 4000 } });
