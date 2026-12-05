# Lot H — premier lot de pages de croissance (conception)

> Brainstorming du 2026-12-05. Suite de la stratégie
> `docs/superpowers/specs/2026-12-05-growth-monetization-strategy.md` (§4.1, §5 point 1).
> Modèle : lot G (`docs/superpowers/specs/2026-10-24-landing-pages-design.md`).

## 1. Intention

GlobeLayers doit passer d'≈ 1 330 à 5 000–10 000 visites humaines par mois avant toute
publicité (décision D3 de la stratégie). Le levier le moins cher est la page d'atterrissage : une
entrée du registre, sans pipeline ni maintenance. Ce lot ajoute **six pages** qui répondent à des
requêtes déjà vues en Search Console. Trois d'entre elles sont des pages neige, à mettre en ligne
**avant janvier** pour le pic saisonnier. Deux pages demandent des capacités nouvelles, construites
pour être réutilisées par les lots suivants : un **texte long illustré** et une **valeur live
épinglée**.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Six pages en ligne, indexables, dans le sitemap, envoyées par IndexNow au déploiement :
  `north-pole-temperature`, `europe-temperature-map`, `global-wind-patterns`,
  `scandinavia-snow-forecast`, `himalaya-snow-forecast`, `pyrenees-snow-forecast`.
- Déploiement **avant le 2026-12-20**, pour laisser aux moteurs le temps d'explorer les pages
  neige avant le pic de janvier.
- Trois champs optionnels réutilisables dans `PageDef` : `sections`, `figure`, `pin`.

**Non-objectifs**
- Volumes Keyword Planner : décision utilisateur, on avance sans. Les requêtes Search Console
  suffisent pour ce lot, et les volumes serviront au lot suivant.
- Widget à intégrer : brainstorming à part (stratégie §4.2).
- Autres pages du backlog (`us-*`, humidité, qualité de l'air) : lots suivants.
- Publicité : non.

**Anti-objectifs** (échec même si tout « marche »)
- **Contenu mince ou dupliqué** : chaque page dit quelque chose de propre à sa région ou à son
  sujet (règle de la stratégie §4.1). Aucun texte rempli au modèle.
- **Cannibalisation** : `north-pole-temperature` ne doit pas faire reculer
  `/arctic-temperature-map/` (11 clics en 60 j), ni `europe-temperature-map` faire reculer
  `/europe-heatwave-map/`.
- **Régression** sur les 25 pages existantes : HTML, ouverture du globe, capture, vue dans l'URL.
  Les champs nouveaux sont optionnels, et `renderMoreBody` rend à l'identique une page qui ne les
  a pas. Le HTML complet des pages existantes change forcément : le tiroir ☰ liste les nouvelles
  pages, et quatre pages sont retouchées (§6). Ce diff doit se limiter au tiroir, aux deux H1 et aux
  liens « related ».
- Ralentir l'ouverture du globe : le schéma SVG reste dans « Read more », hors du chemin de
  rendu.

## 3. Contraintes

- Le site est en anglais. Code, commits et HISTORY sont en français.
- Le texte complet, intertitres et légende du schéma compris, figure dans le **HTML statique**
  (robot sans JS, règle du lot G §4).
- Images OG : 1200 × 630, capturées dans un navigateur. **Demander l'accord de l'utilisateur
  avant** (RAM ≈ 1–2 Go). En attendant, une page peut pointer sur `og.jpg`.
- La CI bloque le déploiement si `history_check` échoue : HISTORY doit être à jour avant le push.
- « Ma position » n'entre jamais dans une URL ni dans une image (garde 5°). L'épingle de page est
  un lieu public fixe et n'est pas concernée, mais elle ne doit pas contourner la garde.

## 4. Approches envisagées

| | A — Champs génériques (**retenue**) | B — Cas particuliers |
|---|---|---|
| Texte long et schéma | `PageDef.sections?` (intertitre + paragraphes) et `PageDef.figure?` (SVG + alt + légende), rendus par `renderMoreBody` | Un bloc HTML écrit à la main, injecté pour la seule page des vents |
| Valeur live | `PageDef.pin?: { lon, lat, name }` : n'importe quelle page épingle un lieu au chargement | Code propre à `north-pole-temperature` dans `main.ts` |
| Coût | Un peu plus de code et de tests | Plus rapide |
| Ensuite | Réutilisable (`mount-everest-temperature`, pages pédagogiques sur le climat…) | Chaque nouveau cas refait le travail |

**Choix de l'utilisateur : A.** Le backlog va produire d'autres pages de ce genre, et des champs
optionnels ne changent rien aux pages existantes.

## 5. Décisions de l'utilisateur

1. **On avance sans les volumes Keyword Planner** ; les six pages partent ensemble.
2. **`global-wind-patterns`** : texte long avec intertitres et un **schéma SVG statique** des
   cellules de circulation et des vents dominants.
3. **`north-pole-temperature`** : la **température actuelle au pôle**, épinglée sur le globe et
   lue dans les données déjà chargées. Les textes portent sur ce chiffre.
4. **Approche A** (champs génériques).

## 6. Les pages

Textes à écrire en anglais : 4 paragraphes par page standard, comme le lot G, chacun propre à sa
région. Les vues ci-dessous sont des propositions, à ajuster à la validation.

| Slug | Kind | Couche | Vent | Vue proposée | Angle propre |
|---|---|---|---|---|---|
| `north-pole-temperature` | region | temp | non | `{0, 89, 1.6}` (plus près que l'Arctique, 2.2) | « right now at 90°N » : le chiffre, pourquoi le pôle est moins froid que l'Antarctique, la banquise sur l'océan, les redoux hivernaux, la nuit polaire, Noël (requête saisonnière). `pin` sur le pôle |
| `europe-temperature-map` | region | temp | non | `{12, 52, 1.9}` | **Toute l'année** : gradient nord-sud, douceur océanique de l'Atlantique et du Gulf Stream contre le froid continental de l'est, hiver/été, inversions dans les vallées. La chaleur extrême reste à `europe-heatwave-map` |
| `global-wind-patterns` | layer | null | **oui** | **Vue propre obligatoire** (choix de Claude) : Atlantique de l'équateur à 60° N environ, alizés et vents d'ouest visibles (proposition `{-35, 25, 2.2}`) ; jamais `null`, sinon c'est le globe de `/wind-map/` | Page pédagogique, voir §7 |
| `scandinavia-snow-forecast` | region | snowfall | non | `{16, 63, 1.5}` | Alpes scandinaves, effet de l'Atlantique sur le versant norvégien, neige de mer sur la Baltique, nuit polaire, saison longue |
| `himalaya-snow-forecast` | region | snowfall | non | `{84, 30, 1.6}` | Hiver sec (mousson = neige d'été en altitude), perturbations d'ouest sur le Karakoram et le Cachemire, limites du modèle à 28 km sur des reliefs à 8 000 m |
| `pyrenees-snow-forecast` | region | snowfall | non | `{0.5, 42.7, 1.3}` | Retours d'est (« retour d'Est ») contre flux d'ouest atlantique, versant français contre versant espagnol, Andorre ; chaîne étroite, donc lissée par la grille |

**Liens « related »** (proposition) : `north-pole-temperature` ↔ `arctic-temperature-map`,
`antarctica-temperature-map`, `snow-map` ; `europe-temperature-map` ↔ `europe-heatwave-map`,
`temperature-map`, `alps-snow-forecast` ; `global-wind-patterns` ↔ `wind-map`, `pressure-map`,
`atlantic-hurricane-map`, `sahara-dust-forecast` ; chaque page neige ↔ `snow-map` et deux autres
pages neige. Les pages existantes ajoutent un lien réciproque là où c'est naturel :
`arctic-temperature-map` → `north-pole-temperature`, `europe-heatwave-map` →
`europe-temperature-map`, `wind-map` → `global-wind-patterns`, `alps-snow-forecast` →
`pyrenees-snow-forecast`.

**Anti-cannibalisation** (choix de Claude) :
- `arctic-temperature-map` : son H1 « Arctic and North Pole temperature map » passe à
  « Arctic temperature map ». Titre et description restent orientés région (Groenland, Sibérie,
  banquise). `north-pole-temperature` prend les requêtes « north pole right now / current ».
- `europe-heatwave-map` : son H1 « Europe temperature and heatwave map » passe à « Europe
  heatwave map ». `europe-temperature-map` prend « europe temperature map / heat map europe ».
- `wind-map` reste la page « outil » (carte du vent du jour), `global-wind-patterns` la page
  « cours » (vents moyens, cellules). Vue différente (ci-dessus), H1 « Global wind patterns
  explained », et `wind-map` garde son titre. Suivre `/wind-map/` au bilan des moteurs.
- Ces pages ont déjà des impressions : ne toucher qu'au H1 et aux liens, et laisser `title`
  et `description` en l'état.

**Tiroir ☰** : les nouvelles pages entrent dans les sections existantes par `kind`. Libellés
courts (`menuLabel`) : « North Pole now », « Europe », « Wind patterns », « Scandinavia snow »,
« Himalaya snow », « Pyrenees snow ».

## 7. `global-wind-patterns` : texte long et schéma

**Contenu**, en anglais, visant un niveau collège et lycée (enseignants, Wayground) :
1. Introduction : pourquoi l'air bouge (soleil inégal, rotation de la Terre).
2. Intertitre « The three cells » : Hadley, Ferrel, polaire.
3. Intertitre « Trade winds and the doldrums » : alizés, ZCIT.
4. Intertitre « The westerlies and the jet stream ».
5. Intertitre « Polar easterlies ».
6. Intertitre « The Coriolis effect » : déviation à droite au nord, à gauche au sud.
7. Intertitre « Seeing it on the globe » : ce qu'il faut chercher avec le vent animé, comment
   utiliser la page en classe (le curseur temporel, la pression).

Soit 6 à 8 blocs, ≈ 700–1 000 mots.

**Schéma** : SVG statique écrit à la main (pas d'image matricielle), hémisphère en coupe ou
disque avec les trois cellules par hémisphère, les ceintures de pression (haute/basse) et les
flèches des vents dominants, étiquettes en anglais. Placé dans « Read more » après le premier
paragraphe. Fichier servi sous `web/public/figures/global-wind-patterns.svg`, appelé en `<img>`
avec `alt` descriptif et `<figcaption>`, `loading="lazy"`, dimensions fixées (pas de CLS). Le SVG
doit rester lisible en thème sombre (fond du panneau) et à 360 px de large.

## 8. Les champs génériques

```ts
interface PageSection { heading: string; paragraphs: string[] }
interface PageFigure { src: string; alt: string; caption: string; width: number; height: number;
                       /** Index du paragraphe de `body` après lequel insérer la figure. */
                       after: number }
interface PagePin { lon: number; lat: number; name: string }

interface PageDef {
  // … existant
  sections?: PageSection[];   // après `body`, chacune en <h3> + <p>
  figure?: PageFigure;
  pin?: PagePin;
}
```

**Rendu statique** (`web/src/build/pages.ts::renderMoreBody`) : `<h2>` (H1 de la page),
paragraphes de `body`, la figure au rang `after`, puis les `sections` (`<h3>` + `<p>`), puis les
liens « related ». Tout est échappé (`escapeHtml`). Une page sans ces champs produit le même
HTML qu'aujourd'hui (test d'instantané sur les 25 pages).

**Épingle live** (`pin`) : au chargement d'une page qui en a une, une fois la couche prête, le
front pose l'épingle de tooltip existante (mécanisme de la recherche de ville :
`tooltip.setReading({ lon, lat, name, origin: "city" }, "pin")`). La valeur suit le curseur
temporel comme pour une ville. En plus, le **résumé** de la page affiche une ligne live
(« Right now at the North Pole: −31 °C »), mise à jour avec l'instant affiché. Dans le HTML
statique, cette ligne porte un texte neutre sans chiffre (« Live temperature at 90°N on the
globe »).
- Pas de vol de caméra : la vue de la page cadre déjà le lieu.
- Elle disparaît au tap ailleurs (comportement existant) et, **code nouveau**, quand on quitte la
  page (changement de page, y compris par changement de couche). Seule l'épingle de page est
  levée : les épingles de ville gardent leur comportement actuel, qui les laisse survivre aux
  changements de page (choix de Claude après relecture, pour ne rien changer en production). Il
  faut pour cela distinguer l'origine, par exemple `origin: "page"`, traitée comme `"city"` pour
  la capture. Elle ne revient pas toute seule.
- Une vue partagée dans l'URL (`?lon=&lat=&d=`, `geo/params.ts::withView`) l'emporte sur la vue de la page, mais l'épingle est quand
  même posée (le lieu est fixe et public).
- Elle ne réécrit pas l'URL et n'apparaît dans la capture que comme une épingle de ville (lieu
  public, pas « ma position »).
- Latitude exacte 90° : à vérifier, la lecture de grille aux pôles. Repli possible sur 89.9° ;
  au constructeur.

**Bouton vent sur une page sans couche** (décision utilisateur) : aujourd'hui
`pages/route.ts::pageAfterLayerChange` envoie une page sans couche vers l'accueil quand on éteint
le vent, et vers `/wind-map/` quand on le rallume. Nouveau comportement : une page sans couche
**autre que `wind-map`** (donc `global-wind-patterns`) **garde son adresse** quand on bascule le
vent, comme les pages neige au changement de mode. Le choix d'une couche continue de mener à la
page de cette couche. `wind-map` et l'accueil ne changent pas. Tests de route à étendre.

## 9. Images OG

Six captures 1200 × 630 sur la vue de chaque page, `web/public/og/<slug>.jpg`, comme au lot G.
**Accord de l'utilisateur requis avant d'ouvrir le navigateur.** Pour `global-wind-patterns`, le
vent animé doit être visible sur la capture.

## 10. Vérification

- Tests : registre (slugs uniques, `related` valides, champs optionnels bien formés), rendu
  (`renderMoreBody` identique pour les pages sans champs nouveaux ; sections, figure et épingle
  rendues et échappées), route (épingle posée à l'ouverture d'une page `pin` et levée en la
  quittant, épingle de ville inchangée ; bascule du vent sur `global-wind-patterns`), SEO (sitemap
  à 31 URLs). Ajouter les nouvelles pages à `web/public/_headers` si elles y sont listées.
- Validation dans le navigateur (avec accord) : les six pages sur ordinateur et à 360–412 px ;
  valeur live au pôle cohérente avec le tooltip ; schéma lisible ; pas de régression sur 3 pages
  existantes prises au hasard.
- Après déploiement : IndexNow automatique, envoi du sitemap à Google ; au bilan des moteurs
  suivant, impressions des six pages et tenue de `/arctic-temperature-map/` et
  `/europe-heatwave-map/`.

## 11. Laissé au constructeur

- Rédaction finale des textes anglais (dans les angles du §6), relue par l'utilisateur avant le
  merge.
- Le dessin exact du SVG.
- Les réglages de vue (d, lon, lat) après essai.
- Où vit la ligne live du résumé dans le DOM (`#summary-text` ou un élément frère) et son format
  (`ui/format.ts`).
- La découpe en tâches.
