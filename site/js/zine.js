/* =========================================================
   zine.js — pagination A5 (Paged.js) + imposition en cahier
   piqué à cheval sur A4 paysage + impression.

   Principe :
   1. Paged.js découpe le contenu de #publication en pages A5
      (éléments .pagedjs_page), dans l'ordre de lecture.
   2. imposer() complète à un multiple de 4 avec des pages
      blanches, puis range les pages deux par deux sur des
      feuilles A4 paysage, dans l'ordre d'imposition.
   3. On remplace le format d'impression par A4 paysage et on
      ouvre la boîte d'impression → « Enregistrer en PDF ».
   ========================================================= */

(() => {
  const CONFIG = {
    // Compensation de la chasse (creep), en mm par feuille emboîtée.
    // 0 = aucune. Pour du papier 80 g, essayer 0.1 à 0.15.
    chasseParFeuille: 0,
    // Les pages blanches ajoutées vont avant la dernière page,
    // pour que la 4e de couverture reste au dos du zine.
    blancsAvantDerniere: true,
  };

  const $ = (s) => document.querySelector(s);
  const rendu = $('#rendu');
  const etatEl = $('.barre-etat');
  const etat = { pagine: false, impose: false, total: 0 };

  const message = (txt) => { etatEl.textContent = txt; };

  function setMode(mode) {
    document.body.classList.toggle('mode-pages', mode !== 'site');
    document.body.classList.toggle('mode-apercu', mode === 'apercu');
    document.body.classList.toggle('mode-planches', mode === 'planches');
    document.querySelectorAll('.barre [data-action]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.action === mode)));
  }

  function bloquer(bool) {
    document.querySelectorAll('.barre button').forEach((b) => (b.disabled = bool));
  }

  /* ---------- 0. Chargement des pages web (pages.js) ---------- */

  // Rend absolues les adresses d'images et de liens d'une page chargée,
  // sinon "/images/x.jpg" serait cherché sur la page du zine.
  function absolutiser(racine, base) {
    racine.querySelectorAll('[src]').forEach((el) =>
      el.setAttribute('src', new URL(el.getAttribute('src'), base).href));
    racine.querySelectorAll('[href]').forEach((el) =>
      el.setAttribute('href', new URL(el.getAttribute('href'), base).href));
    racine.querySelectorAll('[srcset]').forEach((el) => {
      const srcset = el.getAttribute('srcset').split(',').map((part) => {
        const [url, taille] = part.trim().split(/\s+/);
        return new URL(url, base).href + (taille ? ' ' + taille : '');
      });
      el.setAttribute('srcset', srcset.join(', '));
    });
  }

  // Images : pour l'impression, on veut la plus grande version proposée.
  // Framer fournit un srcset (ex. 710w, 765w…) avec sizes="max(100vw / 2, 1px)" :
  // le navigateur choisirait une petite image (≈ 500 px), trop faible pour le papier.
  function plusGrandesImages(racine) {
    racine.querySelectorAll('img[srcset]').forEach((img) => {
      let meilleure = null, max = -1;
      img.getAttribute('srcset').split(',').forEach((part) => {
        const [url, taille = '1x'] = part.trim().split(/\s+/);
        const valeur = parseFloat(taille) * (taille.endsWith('x') ? 10000 : 1);
        if (url && valeur > max) { max = valeur; meilleure = url; }
      });
      if (meilleure) img.setAttribute('src', meilleure);
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
    });
    // <picture> : les <source> imposeraient à nouveau leur srcset.
    racine.querySelectorAll('picture source').forEach((s) => s.remove());
  }

  // SVG vides : Framer dessine les formes vectorielles (filets, icônes) comme
  // <svg><use href="#svg-…"></svg>, le dessin étant rangé AILLEURS dans la page.
  // Hors de la Frame extraite, la référence ne mène à rien : il ne reste qu'un
  // blanc de 300 × 150 px. On supprime ces SVG.
  function retirerSvgVides(racine) {
    racine.querySelectorAll('svg').forEach((svg) => {
      const uses = [...svg.querySelectorAll('use')];
      if (!uses.length) return;
      const resolu = uses.some((u) => {
        const ref = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
        const id = ref.split('#')[1];
        return id && racine.querySelector(`[id="${CSS.escape(id)}"]`);
      });
      const autreDessin = svg.querySelector('path, rect, circle, ellipse, line, polyline, polygon, text, image');
      if (!resolu && !autreDessin) svg.remove();
    });
  }

  /* Doubles pages : une Frame nommée « zine-double » (dans la Frame « zine »)
     devient une image étalée sur deux pages A5 en vis-à-vis.
     Étape 1 (avant nettoyer, qui aplatit les <div> Framer) : on remplace la
     première image de la Frame par un simple <figure data-double>, placé en tête ;
     le reste du contenu de la Frame (texte…) est gardé et suit la double page. */
  function marquerDoubles(racine) {
    racine.querySelectorAll('[data-framer-name="zine-double"]').forEach((frame) => {
      const img = frame.querySelector('img');
      if (!img) { frame.replaceWith(...frame.childNodes); return; }
      const figure = document.createElement('figure');
      figure.dataset.double = '';
      const copie = document.createElement('img');
      copie.setAttribute('src', img.getAttribute('src'));
      copie.setAttribute('alt', img.getAttribute('alt') || '');
      figure.append(copie);
      // Retirer l'image d'origine, avec le conteneur Framer qui la porte (remplissage image)
      (img.closest('[data-framer-background-image-wrapper]') || img).remove();
      frame.replaceWith(figure, ...frame.childNodes);
    });
  }

  /* Étape 2 (après nettoyer) : deux pages, gauche puis droite, montrant chacune
     une moitié de l'image (styles .double-* dans index.html). Une fois le cahier
     plié, les deux moitiés se retrouvent côte à côte, quelle que soit la feuille. */
  function construireDoubles(racine) {
    racine.querySelectorAll('figure[data-double]').forEach((figure) => {
      const img = figure.querySelector('img');
      const bloc = document.createElement('div');
      bloc.className = 'double';
      for (const cote of ['gauche', 'droite']) {
        const page = document.createElement('div');
        page.className = `double-page double-${cote}`;
        const moitie = img.cloneNode();
        if (cote === 'droite') moitie.alt = '';   // même image : ne la décrire qu'une fois
        page.append(moitie);
        bloc.append(page);
      }
      figure.replaceWith(bloc);
    });
  }

  function nettoyer(racine) {
    racine.querySelectorAll('script, style, noscript, link, svg[aria-hidden], template')
      .forEach((el) => el.remove());
    [racine, ...racine.querySelectorAll('*')].forEach((el) => {
      el.removeAttribute('style');
      el.removeAttribute('class');
      // Framer ajoute ces attributs aux images : on garde l'image, pas le reste.
      el.removeAttribute('loading');
      el.removeAttribute('decoding');
    });
    // Framer emballe chaque bloc dans plusieurs <div> : on les aplatit
    // pour que Paged.js puisse couper les pages entre les paragraphes.
    racine.querySelectorAll('div').forEach((div) => div.replaceWith(...div.childNodes));
  }

  // entree = { url: adresse d'origine, fichier: copie à lire (ou null), ok, erreur }
  async function chargerUnePage(entree, i, selecteurs, nettoie) {
    const origine = new URL(entree.url, location.href);
    const article = document.createElement('article');
    article.id = `article-${String(i + 1).padStart(2, '0')}`;
    article.dataset.source = origine.href;
    try {
      if (entree.ok === false) throw new Error('copie impossible : ' + (entree.erreur || '?'));
      // On lit la copie (même domaine) mais on résout les liens par rapport au site d'origine.
      const rep = await fetch(new URL(entree.fichier || entree.url, location.href), { cache: 'no-cache' });
      if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
      const doc = new DOMParser().parseFromString(await rep.text(), 'text/html');
      let contenu = null;
      for (const sel of selecteurs) { contenu = doc.querySelector(sel); if (contenu) break; }
      if (!contenu) throw new Error('aucun élément trouvé pour ' + selecteurs.join(', '));
      retirerSvgVides(contenu);   // avant absolutiser : les href="#…" sont encore relatifs
      absolutiser(contenu, origine);
      plusGrandesImages(contenu);
      marquerDoubles(contenu);
      if (nettoie) nettoyer(contenu);
      construireDoubles(contenu);
      // Pas de numéro d'article : le contenu de la Frame, tel quel.
      article.innerHTML = contenu.innerHTML;
    } catch (err) {
      // Une page en erreur ne bloque pas les autres : elle apparaît dans le zine.
      console.error('Page non chargée :', origine.href, err);
      const msg = err instanceof TypeError
        ? 'lecture refusée par le navigateur (autre domaine)'
        : err.message;
      article.innerHTML = `<h2>Page non chargée</h2><p>${origine.href}<br>${msg}</p>`;
      etat.erreurs = (etat.erreurs || 0) + 1;
    }
    return article;
  }

  // Source des pages :
  //  1. window.ZINE_PAGES = { pages: [...] } si défini (pages du même domaine) ;
  //  2. sinon copies/index.json, produit par scripts/miroir.mjs (GitHub Actions) ;
  //  3. sinon : aucun article, un message l'indique.
  async function listeDesPages() {
    const cfg = window.ZINE_PAGES;
    if (cfg && cfg.pages && cfg.pages.length) {
      return { selecteurs: cfg.selecteurs, nettoyer: cfg.nettoyer,
               pages: cfg.pages.map((url) => ({ url })) };
    }
    try {
      const rep = await fetch('copies/index.json', { cache: 'no-cache' });
      if (rep.ok) return await rep.json();
    } catch (e) { /* pas de copies */ }
    return null;
  }

  // Appelée à l'ouverture ET avant la mise en pages : on garde la promesse
  // pour que le second appel attende le premier au lieu de recharger.
  function chargerPages() {
    etat.charge = etat.charge || chargerPagesUneFois();
    return etat.charge;
  }

  async function chargerPagesUneFois() {
    const liste = await listeDesPages();
    if (!liste || !liste.pages.length) {
      $('#articles').innerHTML =
        '<p class="aucun-article">Aucun article : les copies des sites Framer ' +
        '(copies/index.json) sont absentes. Lancer <code>node scripts/miroir.mjs</code> ' +
        'ou le workflow GitHub « Zine ».</p>';
      return;
    }
    const selecteurs = liste.selecteurs || ['[data-framer-name="zine"]', 'main', '#main'];
    const nettoie = liste.nettoyer !== false;
    message(`Chargement de ${liste.pages.length} pages…`);
    // En parallèle, mais l'ordre de la liste est conservé.
    const tous = await Promise.all(
      liste.pages.map((entree, i) => chargerUnePage(entree, i, selecteurs, nettoie)));
    // Sites encore vides (ni texte ni image) : ignorés, ni page blanche ni entrée au sommaire.
    // Une page en erreur (« Page non chargée ») a du texte : elle reste visible.
    const articles = tous.filter((a) => !articleVide(a));
    etat.vides = tous.filter(articleVide).map((a) => a.dataset.source);
    if (etat.vides.length) console.info('Sites sans contenu, ignorés :', etat.vides);
    $('#articles').replaceChildren(...articles);
    sortirDoublesDOuverture(articles);
    construireSommaire();
    if (liste.date) etat.copie = new Date(liste.date);
  }

  /* Article qui s'ouvre sur une double page : la double page est placée juste
     AVANT l'article (hors de lui). Sinon l'article (break-before: page) et la
     double page (break-before: left) font deux sauts : page vide + page blanche.
     Hors de l'article, elle suit directement le contenu précédent, et l'article
     reprend normalement après elle. data-article la relie à l'article (sommaire). */
  function sortirDoublesDOuverture(articles) {
    for (const article of articles) {
      const double = article.firstElementChild;
      if (!double?.classList.contains('double')) continue;
      double.dataset.article = article.id;
      article.before(double);
    }
  }

  const articleVide = (a) =>
    !a.textContent.trim() && !a.querySelector('img, svg, video, canvas, iframe');

  // Sommaire généré à partir du premier titre de chaque article.
  function construireSommaire() {
    const liste = $('#sommaire-liste');
    if (!liste) return;
    liste.replaceChildren(...[...document.querySelectorAll('#publication article')].map((a) => {
      const titre = a.querySelector('h1, h2');
      const li = document.createElement('li');
      li.innerHTML = `<a href="#${a.id}"><span class="t"></span></a>`;
      li.querySelector('.t').textContent = titre ? titre.textContent.trim() : a.id;
      return li;
    }));
  }

  /* ---------- 1. Pagination A5 ---------- */
  async function paginer() {
    if (etat.pagine) return;
    await chargerPages();
    message('Mise en pages A5…');
    // Charger les fontes AVANT la pagination : sinon Paged.js mesure le texte
    // avec la police de secours et les coupures de pages sont fausses.
    // (En cas d'échec, par ex. en file://, on continue avec les polices de repli.)
    await Promise.all([
      '400 1em Figtree', 'italic 400 1em Figtree', '700 1em Figtree', '700 1em "MFB Oldstyle"',
    ].map(f => document.fonts.load(f).catch(() => {})));
    // La zone de rendu doit être visible pendant le calcul.
    document.body.classList.add('mode-pages');
    const contenu = $('#publication').innerHTML;
    const css = $('#zine-css').textContent;
    const previewer = new Paged.Previewer();
    const flow = await previewer.preview(contenu, [{ 'zine.css': css }], rendu);
    etat.pagine = true;
    etat.total = flow.total;
    numeroterPages();
  }

  /* Folios et numéros du sommaire, posés une fois les pages connues
     (avant l'imposition, qui change l'ordre des pages dans le DOM).
     Numérotation sans la couverture : couverture = 0, puis 1, 2, 3…
     Seules les pages de droite portent un folio « gauche.droite » (1.2, 13.14…),
     sauf les pages pleines (couverture, double page, 4e) et les pages blanches. */
  // Page sans rien à voir : ni texte ni image. Cas d'un article qui s'ouvre sur une
  // double page : Paged.js y laisse le début (vide) de l'article avant de passer
  // à la page de gauche suivante ; elle n'est pas marquée « blank » par Paged.js.
  const pageVide = (page) => {
    const c = page.querySelector('.pagedjs_page_content');
    return !c.textContent.trim() && !c.querySelector('img, svg, video, canvas, iframe');
  };

  function numeroterPages() {
    const pages = [...rendu.querySelectorAll('.pagedjs_pages > .pagedjs_page')];
    const sansFolio = ['pagedjs_couverture_page', 'pagedjs_double_page',
                       'pagedjs_dos_page', 'pagedjs_blank_page'];
    pages.forEach((page, n) => {
      if (n < 2 || !page.classList.contains('pagedjs_right_page')) return;
      if (sansFolio.some((c) => page.classList.contains(c)) || pageVide(page)) return;
      const folio = document.createElement('div');
      folio.className = 'folio';
      folio.textContent = `${n - 1}.${n}`;
      page.querySelector('.pagedjs_sheet').append(folio);
    });
    // Sommaire : première page où l'article est visible (même numérotation).
    // Les morceaux d'un article coupé par Paged.js partagent le même data-ref.
    rendu.querySelectorAll('.sommaire a[href^="#"]').forEach((lien) => {
      const id = lien.getAttribute('href').slice(1);
      // Article ouvert par une double page (placée avant lui) : renvoyer à la double page.
      const double = rendu.querySelector(`.pagedjs_page [data-article="${CSS.escape(id)}"]`);
      if (double) { lien.dataset.page = pages.indexOf(double.closest('.pagedjs_page')); return; }
      const debut = rendu.querySelector(`.pagedjs_page [id="${CSS.escape(id)}"]`);
      if (!debut) return;
      const ref = debut.dataset.ref;
      // Première page où le morceau de l'article a lui-même du contenu
      // (son début peut être un morceau vide, en bas de la page précédente).
      const n = pages.findIndex((p) => {
        const morceau = ref ? p.querySelector(`[data-ref="${CSS.escape(ref)}"]`)
                            : (p.contains(debut) ? debut : null);
        return morceau && !articleVide(morceau);
      });
      if (n >= 0) lien.dataset.page = n;
    });
  }

  /* ---------- 2. Imposition ---------- */
  function pageBlanche() {
    const p = document.createElement('div');
    p.className = 'pagedjs_page page-blanche';
    return p;
  }

  /**
   * Ordre de la piqûre à cheval, pour N pages (N multiple de 4)
   * et la feuille k (0 = feuille extérieure) :
   *   recto : [N − 2k]  [2k + 1]
   *   verso : [2k + 2]  [N − 2k − 1]
   * Renvoie la liste des faces : { feuille, face, gauche, droite } (numéros 1..N)
   */
  function ordreImposition(N) {
    const faces = [];
    for (let k = 0; k < N / 4; k++) {
      faces.push({ feuille: k, face: 'recto', gauche: N - 2 * k, droite: 2 * k + 1 });
      faces.push({ feuille: k, face: 'verso', gauche: 2 * k + 2, droite: N - 2 * k - 1 });
    }
    return faces;
  }

  function imposer() {
    if (etat.impose) return;
    const conteneur = rendu.querySelector('.pagedjs_pages');
    const pages = [...conteneur.querySelectorAll(':scope > .pagedjs_page')];

    // Figer les folios : le compteur CSS « page » est recalculé selon
    // l'ordre du DOM, il faut donc fixer la valeur de chaque page
    // avant de les déplacer (sinon tous les folios deviennent 1 et 2).
    pages.forEach((p, i) => { p.style.counterReset = `page ${i}`; });

    // Compléter à un multiple de 4
    const manque = (4 - (pages.length % 4)) % 4;
    const blancs = Array.from({ length: manque }, pageBlanche);
    if (CONFIG.blancsAvantDerniere && pages.length > 1) {
      pages.splice(pages.length - 1, 0, ...blancs);
    } else {
      pages.push(...blancs);
    }

    const N = pages.length;
    const nbFeuilles = N / 4;
    const planches = document.createElement('div');
    planches.className = 'planches';

    for (const f of ordreImposition(N)) {
      const feuille = document.createElement('div');
      feuille.className = 'feuille';

      const etiquette = document.createElement('div');
      etiquette.className = 'etiquette';
      etiquette.textContent =
        `Feuille ${f.feuille + 1}/${nbFeuilles} · ${f.face} — pages ${f.gauche} | ${f.droite}`;

      const g = pages[f.gauche - 1];
      const d = pages[f.droite - 1];

      // Compensation de la chasse : les feuilles intérieures
      // sont décalées vers le pli.
      const decal = CONFIG.chasseParFeuille * f.feuille;
      if (decal) {
        g.style.transform = `translateX(${decal}mm)`;
        d.style.transform = `translateX(${-decal}mm)`;
      }

      feuille.append(g, d, etiquette);
      planches.append(feuille);
    }

    conteneur.replaceWith(planches);

    // Format d'impression : A4 paysage, sans marges.
    // Ce style est ajouté en dernier pour l'emporter sur celui de Paged.js (A5).
    const style = document.createElement('style');
    style.id = 'style-imposition';
    style.textContent = `
      @page { size: 297mm 210mm; margin: 0; }
      @media print {
        .barre, .etiquette { display: none !important; }
        html, body, body.mode-pages { background: #fff !important; }
        body.mode-pages #rendu { padding: 0 !important; }
        .planches { display: block !important; padding: 0 !important; gap: 0 !important; }
        .feuille {
          box-shadow: none !important; overflow: hidden;
          margin: 0 !important;
          break-after: page; page-break-after: always;
        }
        .feuille:last-child { break-after: auto; page-break-after: auto; }
        .feuille::after { display: none !important; }
        .feuille > .pagedjs_page {
          break-after: auto !important; page-break-after: auto !important;
          height: 210mm !important; min-height: 0 !important; max-height: none !important;
        }
      }`;
    document.head.append(style);

    etat.impose = true;
    etat.nbFeuilles = nbFeuilles;
    etat.N = N;
  }

  /* ---------- 3. Actions des boutons ---------- */
  async function afficherApercu() {
    if (etat.impose) { location.hash = 'apercu'; location.reload(); return; }
    await paginer();
    setMode('apercu');
    message(`${etat.total} pages A5 — ordre de lecture.` + avertissement());
  }

  async function afficherPlanches() {
    await paginer();
    imposer();
    setMode('planches');
    message(`${etat.N} pages sur ${etat.nbFeuilles} feuilles A4 (${etat.nbFeuilles * 2} faces). ` +
      `Impression : A4 paysage, marges aucune, recto-verso bord court.` + avertissement());
  }

  async function imprimer() {
    await afficherPlanches();
    await document.fonts.ready;
    // Laisser le navigateur peindre les planches avant d'ouvrir la boîte d'impression.
    requestAnimationFrame(() => setTimeout(() => window.print(), 100));
  }

  function retourSite() {
    if (etat.pagine) { location.hash = ''; location.reload(); return; }
    setMode('site');
    message('');
  }

  const avertissement = () =>
    (etat.copie ? ` Copie des pages : ${etat.copie.toLocaleString('fr-CH')}.` : '') +
    (etat.erreurs ? ` ⚠ ${etat.erreurs} page(s) non chargée(s), voir la console.` : '') +
    (etat.vides?.length ? ` ${etat.vides.length} site(s) encore vide(s), ignoré(s).` : '');

  const actions = { site: retourSite, apercu: afficherApercu, planches: afficherPlanches, imprimer };

  document.querySelector('.barre').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    bloquer(true);
    try { await actions[btn.dataset.action](); }
    catch (err) { console.error(err); message('Erreur : ' + err.message); }
    finally { bloquer(false); }
  });

  // Ouvrir directement un mode via l'adresse : #apercu, #planches ou #imprimer
  const mode = location.hash.slice(1);
  setMode('site');
  // Charger tout de suite les articles, pour qu'ils apparaissent aussi en mode « Site ».
  chargerPages().then(() => { if (!etat.pagine) message(avertissement().trim()); })
    .catch((err) => { console.error(err); message('Erreur : ' + err.message); });
  if (mode === 'apercu' || mode === 'planches' || mode === 'imprimer') {
    window.addEventListener('load', () => actions[mode]());
  }

  // Exposé pour le débogage dans la console
  window.zine = { chargerPages, paginer, imposer, ordreImposition, CONFIG, etat };
})();
