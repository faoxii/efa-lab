// Chargeur mis en clair dans index.html : télécharge le simulateur en morceaux et recommence ceux qui sont coupés en route.
// PARTS (noms et tailles) est écrit par vite.config.js au moment du build.
(async () => {
  const el = document.getElementById('boot'), wait = ms => new Promise(r => setTimeout(r, ms)), total = PARTS.reduce((s, p) => s + p.n, 0), got = PARTS.map(() => 0);
  const show = () => { el.textContent = 'Chargement… ' + Math.min(99, Math.floor(got.reduce((a, b) => a + b, 0) / total * 100)) + ' %'; };
  const fail = m => { el.textContent = m; const b = document.createElement('button'); b.textContent = 'Réessayer'; b.style.cssText = 'display:block;margin:14px auto 0;padding:8px 16px;font:inherit;cursor:pointer'; b.onclick = () => location.reload(); el.append(b); };
  const once = async (p, i) => {
    const c = new AbortController(); let t; const alive = () => { clearTimeout(t); t = setTimeout(() => c.abort(), 10000); }; // 10 s sans rien recevoir : on recommence
    alive();
    try {
      const r = await fetch(p.f, { signal: c.signal }); if (r.status === 404) throw Object.assign(new Error('404'), { gone: true }); if (!r.ok) throw new Error(r.status);
      const rd = r.body.getReader(), out = new Uint8Array(p.n); let k = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; alive(); if (k + value.length > p.n) throw new Error('taille'); out.set(value, k); k += value.length; got[i] = k; show(); }
      if (k !== p.n) throw new Error('incomplet');
      return out;
    } finally { clearTimeout(t); }
  };
  const part = async (p, i) => { for (let n = 0; ; n++) { try { return await once(p, i); } catch (e) { got[i] = 0; if (e.gone || n >= 9) throw e; await wait(Math.min(3000, 200 * 2 ** n)); } } };
  const flag = v => { try { if (v === undefined) return sessionStorage.getItem('efalab.maj'); if (v) sessionStorage.setItem('efalab.maj', v); else sessionStorage.removeItem('efalab.maj'); } catch { return '1'; } };
  let code; show();
  try { code = await Promise.all(PARTS.map(part)); } catch (e) {
    if (e.gone && !flag()) { flag('1'); return location.reload(); } // une nouvelle version vient de sortir
    return fail('Le téléchargement est coupé à chaque fois. Vérifie ta connexion, ou essaie avec un autre réseau.');
  }
  flag(''); const url = URL.createObjectURL(new Blob(code, { type: 'text/javascript' }));
  try { await import(url); } catch (e) { console.error(e); fail('Le simulateur n\'a pas pu démarrer. Mets ton navigateur à jour, ou essaie avec un autre.'); }
})();
