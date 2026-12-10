# Climate zine — impression web-to-print

Chaque élève publie un article sur son propre site Framer. Ce dépôt rassemble les articles et produit un zine A5 (feuilles A4 pliées et emboîtées, imposition automatique) imprimable depuis le navigateur.

## Comment ça marche

```
Sites Framer des élèves ──(GitHub Actions, toutes les heures)──► copies HTML
                                                                     │
cours-web.ch/climate-zine/  ◄── lit les copies, pagine en A5 (Paged.js),
        ▲                               impose sur A4, ouvre l'impression
        │
bouton « Imprimer la publication » (bouton.js, inclus dans chaque site Framer)
```

Le navigateur interdit à une page de lire le contenu d'un autre domaine, et Framer n'envoie pas d'autorisation (CORS). On ne peut donc pas assembler les sites directement dans le navigateur. GitHub Actions copie les pages côté serveur, où cette restriction n'existe pas, puis publie copies et page d'impression sur GitHub Pages.

## Mise en place (une fois)

1. Créer le dépôt `climate-zine` sur le compte GitHub et y pousser ces fichiers.
2. **Settings → Pages → Build and deployment → Source : GitHub Actions.**
3. Onglet **Actions → Zine → Run workflow**. Après une minute, le site est en ligne sur `https://cours-web.ch/climate-zine/`.
4. Dans chaque site Framer : **Site Settings → General → Custom Code → End of `<body>` tag** :
   ```html
   <script src="https://cours-web.ch/climate-zine/bouton.js" defer></script>
   ```
5. Dans chaque site Framer, nommer **zine** (panneau Layers) le cadre qui contient l'article. Seul ce cadre est imprimé : menus, pieds de page, etc. sont ignorés. À défaut, tout le contenu de la page est pris.
6. Pour une image sur toute une **double page**, placer dans le cadre **zine** un cadre nommé **zine-double** qui contient l'image (image ou cadre avec un remplissage image). Elle occupe deux pages A5 en vis-à-vis (gauche puis droite), sans marge ; l'image est rognée au format 296 × 210 mm. Prévoir une image d'au moins 3500 px de large. Seule la première image du cadre est utilisée.

## Au quotidien

- **Liste et ordre des articles** : `pages.json` (l'ordre de la liste = l'ordre du zine).
- **Mise à jour** : automatique toutes les heures. Avant d'imprimer, lancer **Actions → Zine → Run workflow** pour avoir la dernière version des sites. La date de copie s'affiche dans la barre de la page d'impression.
- **Mise en page A5** : `<style id="zine-css">` dans `site/index.html`. Couverture, sommaire et 4e de couverture sont aussi dans `site/index.html`.
- **Impression** : Chrome ou Edge, marges « aucune », échelle 100 %, graphiques d'arrière-plan cochés ; imprimante : recto-verso, **bord court**.

## Fichiers

| Fichier | Rôle |
|---|---|
| `pages.json` | URL des sites des élèves + sélecteurs de contenu |
| `scripts/miroir.mjs` | Copie les pages dans `site/copies/` (Node 18+, sans dépendance) |
| `.github/workflows/zine.yml` | Copie + publication GitHub Pages (push, bouton, toutes les heures) |
| `site/index.html` | Page d'impression : couverture, sommaire, styles A5 |
| `site/js/zine.js` | Chargement des copies, pagination, imposition, impression |
| `site/js/paged.js` | Paged.js 0.4.3 (MIT) |
| `site/bouton.js` | Bouton à inclure dans les sites Framer |
| `site/css/site.css` | Styles écran de la page d'impression |

## Tester en local

```sh
node scripts/miroir.mjs          # copie les pages dans site/copies/
cd site && python3 -m http.server 8000
# ouvrir http://localhost:8000/
```

Sans `site/copies/`, la page affiche « Aucun article » : lancer d'abord `node scripts/miroir.mjs`.

## Pièges connus (Paged.js)

- Un bloc pleine page de exactement 210 mm de haut déborde d'un pixel et crée une page de trop : utiliser 209 mm, ou porter le fond par la page (`.pagedjs_dos_page .pagedjs_sheet`).
- Les pages nommées pleine page (`@page couverture`) doivent aussi être déclarées en `:left` et `:right`, sinon les marges de `@page :left / :right` l'emportent. Les listes de sélecteurs séparées par des virgules dans `@page` ne sont pas supportées.
- Éviter `display: flex` avec une hauteur fixe sur un bloc qui doit tenir sur une page : Paged.js le fragmente mal.
- Après imposition, le compteur CSS `page` est recalculé selon l'ordre du DOM : `zine.js` fige les folios avant de déplacer les pages.
