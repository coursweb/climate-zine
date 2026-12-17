# Contexte du projet (pour Claude Code)

Langue de travail : **français** (code commenté en français, messages de commit en français).
Ne pas ajouter de ligne Co-Authored-By aux commits.

## Objectif

Publication web-to-print « climate zine » pour un cours de web-design (Eracom). Seize élèves ont chacun **leur propre site Framer** (ex. `cz-amphibiens.framer.website`). Un bouton « Imprimer la publication » présent sur chaque site produit, depuis le navigateur, un PDF du zine complet :
- format fini **A5 vertical** ;
- **imposition en cahier piqué à cheval** : feuilles A4 paysage pliées en deux et emboîtées ;
- impression recto-verso bord court, puis pliage et agrafage.

## Architecture retenue (et pourquoi)

- **Pas d'assemblage direct dans le navigateur** : un script sur un site Framer ne peut pas lire les autres sites (domaines différents, Framer n'envoie pas `Access-Control-Allow-Origin`). Vérifié le 3.12.2026 : `fetch` depuis `climate-zine.framer.website` vers `cz-*.framer.website` → `TypeError: Failed to fetch` ; la même origine fonctionne.
- **GitHub Actions** (`.github/workflows/zine.yml`) exécute `scripts/miroir.mjs` : copie le HTML de chaque URL de `pages.json` dans `site/copies/NN.html` + `site/copies/index.json`, puis publie `site/` sur **GitHub Pages** (organisation `coursweb`, dépôt `coursweb/climate-zine` ; l’organisation a le domaine personnalisé `cours-web.ch`, donc URL réelle `https://cours-web.ch/climate-zine/` — `coursweb.github.io/…` y redirige). Déclencheurs : push, bouton manuel, toutes les heures (GitHub n’en exécute en pratique qu’environ 2 par jour). Deux jobs `construire` → `publier` : dans un seul job, `deploy-pages` ne trouvait parfois pas l’artefact tout juste envoyé (« No artifacts named github-pages », 10.12.2026).
- **Page d'impression** (`site/index.html` + `site/js/zine.js`) :
  1. lit `copies/index.json`, charge chaque copie, extrait le premier élément trouvé parmi `selecteurs` (par défaut `[data-framer-name="zine"]`, puis `main`, `#main`) ; rend absolues les URL (`src`, `srcset`, `href`) par rapport au **site d'origine** ; supprime `style`/`class`/scripts et aplatit les `<div>` Framer ; construit le sommaire depuis le premier `h1`/`h2` ;
  2. pagine en A5 avec **Paged.js 0.4.3** (`site/js/paged.js`, build UMD qui expose `window.Paged` ; le `.min.js` expose `PagedModule`, ne pas l'utiliser). Les styles A5 sont dans `<style id="zine-css" media="not all">` et passés à `Previewer.preview(html, [{ 'zine.css': texte }], conteneur)` — ainsi ça marche aussi en `file://` ;
  3. impose : fige les folios (`counter-reset: page N` inline), complète à un multiple de 4 avec des pages blanches **avant la dernière page** (4e de couverture), range les pages sur des `.feuille` A4 : feuille k recto `N−2k | 2k+1`, verso `2k+2 | N−2k−1` ;
  4. injecte `@page { size: 297mm 210mm; margin: 0 }` après les styles de Paged.js et appelle `window.print()`.
  Modes via l'URL : `#apercu`, `#planches`, `#imprimer`. Option `CONFIG.chasseParFeuille` (compensation de la chasse, mm).
- **Doubles pages** : une Frame `zine-double` (dans la Frame `zine`) → `marquerDoubles()` (avant `nettoyer`, qui aplatit les div) la remplace par `<figure data-double><img>`, puis `construireDoubles()` crée `.double-page.double-gauche` + `.double-droite` (même image). CSS : page nommée `double` (marge 0, déclarée aussi en `:left`/`:right`), `page: double` + `break-before: left` **sur le conteneur `.double`** (sur `.double-gauche`, le conteneur commençait seul sur une page vide → deux sauts), `break-before: right` sur `.double-droite`, hauteur 209 mm, img 296 × 210 mm en `object-fit: cover`, décalée de −148 mm à droite. Le reste du contenu de la Frame (texte) est gardé après la double page. Image dans le flux (pas d'absolu), `margin-left: −148mm` à droite. Testé avec `cz-guitare` (15.12.2026).
- **Folios** (17.12.2026) : plus de numéros dans les coins. `numeroterPages()` (après Paged.js, avant l'imposition) ajoute un `.folio` « gauche.droite » (1.2, 13.14…) dans `.pagedjs_sheet` des seules pages de droite, centré dans la marge extérieure (22 mm, `@page :right`) à 50 % de la hauteur. Numérotation **sans la couverture** (couverture = 0). Pas de folio sur couverture, double page, 4e, pages blanches ni pages sans contenu visible. Le sommaire affiche `attr(data-page)` (plus de `target-counter`), rempli par la même fonction avec la première page visible de l'article. Article qui s'ouvre sur une double page : `sortirDoublesDOuverture()` place la double page juste **avant** l'article (`data-article` la relie à lui pour le sommaire). Paged.js ne fusionne pas deux sauts (article + double page) et **ignore `break-before: auto`** ; et **jamais `break-before: avoid`** : après une image insécable, Paged.js boucle (« Layout repeated », mise en pages arrêtée — site champignons, 17.12.2026). Le sommaire cherche la première page où le morceau de l'article (même `data-ref`) a du contenu.
- **Articles non numérotés** (17.12.2026) : ni numéro en tête d'article, ni numéro devant les entrées du sommaire (seul le numéro de page reste). Les articles sans contenu visible (sites encore vides) sont ignorés : ni page ni entrée au sommaire ; leur nombre s'affiche dans la barre d'état.
- **`site/bouton.js`** : inclus dans chaque site Framer par `<script src=".../bouton.js" defer>` (Custom Code, fin de body). Ajoute un bouton flottant qui ouvre la page d'impression en `#planches`.
- Les articles de démonstration ont été supprimés (10.12.2026) : la page ne montre que les vrais contenus, chargés dès l'ouverture (aussi en mode « Site »). Sans copies, un message « Aucun article » s'affiche.

- **Marges de sécurité** (17.12.2026) : haut 20 mm, bas 22 mm, extérieur 18 mm (22 mm à droite des pages de droite, folio), pli 15 mm ; couverture et 4e : 16–18 mm. 4e de couverture : fond blanc, texte noir.

## Pièges Paged.js déjà rencontrés

- Bloc pleine page de 210 mm → déborde d'un pixel → page supplémentaire. Utiliser 209 mm et porter le fond par `.pagedjs_<nom>_page .pagedjs_sheet`.
- `@page dos { margin: 0 }` est écrasé par `@page :left/:right` → déclarer aussi `@page dos:left` et `@page dos:right`, **règles séparées** (les listes avec virgule ne sont pas supportées).
- `display: flex` + hauteur fixe sur un bloc → mal fragmenté par Paged.js.
- En mode planches, le padding écran de `.planches` doit être annulé en `@media print`, sinon une page A4 de trop.
- Les règles de Paged.js sur les éléments coupés (`[data-split-from]` : marge/padding haut annulés…) sont écrites `.pagedjs_pages > .pagedjs_page > …` ; `imposer()` remplace `.pagedjs_pages` par `.planches > .feuille`, elles sont donc **recopiées dans `site.css`** sous `.feuille > .pagedjs_page > …`. Sans elles (15.12.2026) : contenu décalé vers le bas dans les planches à l'écran, double page invisible (rangée dans la « colonne suivante » de Paged.js, écart 1000 px). Ne pas donner la classe `pagedjs_pages` aux feuilles : le CSS d'impression de Paged.js leur imposerait `display: block`.
- Une image plus haute que la zone de texte (168 mm) est rejetée hors de la page par Paged.js, dans tous les modes (image d'emmaüs, 15.12.2026) → `article img { width: auto; max-height: 158mm }` (`width: auto` annule l'attribut `width` de Framer, sinon l'image est déformée) ; `max-height: none` pour la double page.
- Pas de `position: absolute` débordant dans une page Paged.js (colonnes CSS) : préférer le flux normal + `overflow: hidden`.
- `site.css` n'est pas cloisonné (`article`, `figure`… s'appliquent aussi aux pages A5) : le filet au-dessus des articles en vient.

## Tests déjà faits (Playwright + Chrome headless)

- 16 articles démo → 34 pages A5 → 36 → 9 feuilles, 18 faces A4 paysage, ordre et folios corrects.
- 3 faux « sites Framer » sur 3 origines différentes → miroir → page d'impression : ordre respecté, menu exclu, images servies depuis les sites d'origine, site indisponible affiché « Page non chargée ».

## Pistes / à faire

- Tester avec les vrais sites Framer une fois remplis (structure réelle des pages, images, variantes responsives dupliquées éventuelles).
- Personnaliser couverture, sommaire et 4e de couverture (actuellement « Pli », démo).
- Éventuellement : traits de coupe/pli, compensation de la chasse, mode « aperçu » plus fidèle.
