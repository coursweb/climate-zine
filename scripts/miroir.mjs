// Copie les pages listées dans pages.json dans site/copies/,
// pour que la page d'impression puisse les lire depuis son propre domaine.
// (Le navigateur interdit de lire directement un autre site Framer : pas de CORS.)
// Usage : node scripts/miroir.mjs        — Node 18 ou plus, aucune dépendance.

import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';

const config = JSON.parse(await readFile(new URL('../pages.json', import.meta.url), 'utf8'));
const dossier = new URL('../site/copies/', import.meta.url);
await rm(dossier, { recursive: true, force: true });
await mkdir(dossier, { recursive: true });

const entrees = await Promise.all(config.pages.map(async (url, i) => {
  const fichier = `copies/${String(i + 1).padStart(2, '0')}.html`;
  try {
    const rep = await fetch(url, { headers: { 'User-Agent': 'zine-miroir (GitHub Actions)' } });
    if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
    await writeFile(new URL(fichier, new URL('../site/', import.meta.url)), await rep.text());
    console.log('ok    ', url);
    return { url, fichier, ok: true };
  } catch (err) {
    console.log('ÉCHEC ', url, '—', err.message);
    return { url, fichier: null, ok: false, erreur: err.message };
  }
}));

await writeFile(new URL('index.json', dossier), JSON.stringify({
  date: new Date().toISOString(),
  selecteurs: config.selecteurs,
  pages: entrees,
}, null, 2));

const echecs = entrees.filter((e) => !e.ok).length;
console.log(`\n${entrees.length - echecs}/${entrees.length} pages copiées.`);
