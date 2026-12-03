/* =========================================================
   bouton.js — bouton « Imprimer la publication » pour les sites Framer
   =========================================================

   À coller dans chaque site Framer (Site Settings → General → Custom Code,
   « End of <body> tag ») :

   <script src="https://coursweb.github.io/climate-zine/bouton.js" defer></script>

   Le bouton ouvre la page d'impression (hébergée sur GitHub Pages, à côté de
   ce fichier), qui rassemble les pages de tous les sites et lance l'impression.

   Options (attributs de la balise <script>) :
     data-texte="…"   texte du bouton
     data-cible="…"   autre adresse pour la page d'impression
     data-position="bas-gauche" | "bas-droite" (défaut)
*/
(() => {
  const script = document.currentScript;
  if (!script || document.getElementById('zine-bouton')) return;

  const cible = script.dataset.cible || new URL('./', script.src).href;
  const texte = script.dataset.texte || 'Imprimer la publication';
  const gauche = script.dataset.position === 'bas-gauche';

  const style = document.createElement('style');
  style.textContent = `
    #zine-bouton {
      position: fixed; bottom: 16px; ${gauche ? 'left' : 'right'}: 16px; z-index: 2147483647;
      font: 600 14px/1 system-ui, sans-serif; color: #fff; background: #141414;
      padding: 12px 16px; border-radius: 999px; text-decoration: none;
      box-shadow: 0 2px 10px rgba(0,0,0,.25);
    }
    #zine-bouton:hover { background: #ff5a36; }
    @media print { #zine-bouton { display: none !important; } }`;

  const lien = document.createElement('a');
  lien.id = 'zine-bouton';
  lien.href = cible + '#planches';
  lien.target = '_blank';
  lien.rel = 'noopener';
  lien.textContent = texte;

  const poser = () => { document.head.append(style); document.body.append(lien); };
  if (document.body) poser(); else document.addEventListener('DOMContentLoaded', poser);
})();
