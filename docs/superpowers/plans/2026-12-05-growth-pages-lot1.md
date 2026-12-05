# Lot H — premier lot de pages de croissance — plan d'exécution

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** six nouvelles pages d'atterrissage (pôle Nord, Europe, vents planétaires, trois pages
neige) plus trois champs optionnels réutilisables de `PageDef` (`sections`, `figure`, `pin`).

**Architecture :** tout part du registre `web/src/pages/registry.ts`. Le rendu statique
(`web/src/build/pages.ts`) apprend les intertitres et la figure. Le front pose une épingle de
tooltip « page » et une ligne live dans le résumé. Le routage garde `global-wind-patterns` quand
on bascule le vent.

**Tech Stack :** TypeScript, Vite, Vitest, Three.js (existant). Aucune dépendance nouvelle.

**Spec :** `docs/superpowers/specs/2026-12-05-growth-pages-lot1-design.md`

## Global Constraints

- Branche `feat/growth-pages-h` depuis `master`. Commits, commentaires et HISTORY en français ;
  textes du site en anglais.
- Déploiement visé **avant le 2026-12-20**.
- Le texte complet (intertitres, légende de la figure) doit figurer dans le HTML statique.
- `renderMoreBody` doit rendre à l'identique une page sans `sections` ni `figure`.
- Pages existantes : seuls changent le tiroir, les H1 de `arctic-temperature-map` (« Arctic
  temperature map ») et de `europe-heatwave-map` (« Europe heatwave map »), et des liens
  `related`. Leur `title` et leur `description` ne bougent pas.
- Ni texte rempli au modèle ni paragraphe dupliqué. Mots interdits : `track/tracker/tracking/alert(s)`
  (test existant).
- L'épingle de page ne réécrit jamais l'URL. Le comportement de la garde « ma position » et des
  épingles de ville ne change pas.
- Captures et navigateur : **accord de l'utilisateur requis** (RAM ≈ 1–2 Go).
- La CI bloque le déploiement si `history_check` échoue : HISTORY doit être à jour avant tout push.
- Commandes : depuis `web/`, `npm test` (vitest run) et `npm run build`.

## Review Focus

1. **Navigation depuis `global-wind-patterns`** (première page `kind: "layer"` avec une vue) vers
   une autre page couche par le tiroir : la vue de l'écran est gardée comme pour les autres pages,
   sans vol parasite → test de route en tâche 2.
2. **Épingle au pôle (latitude 90 exacte)** : l'échantillonnage renvoie une valeur finie et
   l'épingle se projette (pas de NaN) → test en tâche 3.
3. **Retour arrière du navigateur** (popstate) de `north-pole-temperature` vers une autre page :
   l'épingle de page disparaît ; en revenant en avant, elle réapparaît → test d'unité sur
   `syncPagePin` en tâche 3.
4. **Épingle de ville posée sur `north-pole-temperature`** : la recherche d'une ville remplace
   l'épingle de page, et quitter la page ne lève pas l'épingle de ville → test en tâche 3.
5. **Ligne live quand la couche change** (Temperature → Clouds sur la page pôle, qui bascule alors
   vers `/cloud-map/`) : la ligne disparaît et n'affiche jamais une valeur de nuages sous
   l'étiquette température → test en tâche 3.

---

### Task 1 : champs `sections`, `figure`, `pin` et leur rendu statique

**Files :**
- Modify : `web/src/pages/registry.ts` (interfaces)
- Modify : `web/src/build/pages.ts::renderMoreBody`
- Modify : `web/src/style.css` (styles `#more-body h3`, `#more-body figure`)
- Test : `web/tests/pages-render.test.ts`, `web/tests/pages-registry.test.ts`

**Interfaces :**
- Produces (dans `registry.ts`) :
  ```ts
  export interface PageSection { heading: string; paragraphs: string[] }
  export interface PageFigure { src: string; alt: string; caption: string; width: number; height: number; after: number }
  export interface PagePin { lon: number; lat: number; name: string }
  // PageDef gagne : sections?: PageSection[]; figure?: PageFigure; pin?: PagePin;
  /** Tous les paragraphes de la page : body puis sections. */
  export function pageParagraphs(p: PageDef): string[]
  ```

- [ ] **Step 1 : tests de rendu qui échouent** dans `pages-render.test.ts`, sur une page fictive
  `{ ...PAGES[1], sections: [{ heading: "A <b>", paragraphs: ["x & y"] }], figure: { src: "/figures/t.svg", alt: "alt \"q\"", caption: "cap", width: 800, height: 450, after: 0 } }` :
  - `renderMoreBody` contient dans l'ordre : `<h2 id="more-title">`, le `<p>` de `body[0]`,
    `<figure class="more-figure"><img src="/figures/t.svg" alt="alt &quot;q&quot;" width="800" height="450" loading="lazy" decoding="async"><figcaption>cap</figcaption></figure>`,
    le `<p>` de `body[1]`, …, `<h3>A &lt;b&gt;</h3><p>x &amp; y</p>`, puis `<ul class="more-related"`.
  - Test « inchangé » : pour chaque page de `PAGES` sans `sections` ni `figure`, la sortie de
    `renderMoreBody` est égale à la formule actuelle (`<h2>` + `<p>` du body + `<ul>`). Recopier
    cette formule dans le test comme référence.
  - `pin` n'apparaît pas dans le HTML statique (aucune valeur chiffrée).
- [ ] **Step 2 :** `npm test -- pages-render`. Attendu : FAIL.
- [ ] **Step 3 : implémenter** les interfaces, `pageParagraphs` et le rendu. Tout passe par
  `escapeHtml` ; `figure.after` est l'index du paragraphe de `body` après lequel insérer la
  figure ; si `after >= body.length`, la figure va après le body.
- [ ] **Step 4 : adapter `pages-registry.test.ts`.**
  - `mots` compte `pageParagraphs(p)`. Bornes : 150–300 mots pour une page sans `sections`,
    600–1 100 avec.
  - `textes` inclut les intertitres, les paragraphes des sections, `figure.alt`, `figure.caption`
    et `pin.name`.
  - Le test « textes distincts » porte sur `pageParagraphs`.
  - Nouveau test : `figure.src` commence par `/figures/` et le fichier existe sous `web/public` ;
    `pin` vérifie |lat| ≤ 90 et |lon| ≤ 180.
- [ ] **Step 5 : CSS.** `#more-body h3` est plus petit que le `h2` du panneau ; `.more-figure img`
  prend `max-width: 100%; height: auto` ; la légende est en petits caractères. Lisible à 360 px.
- [ ] **Step 6 :** `npm test`. Attendu : PASS, tous fichiers.
- [ ] **Step 7 : commit** `feat(pages): champs optionnels sections, figure et pin (lot H)`.

### Task 2 : routage — le vent ne fait pas quitter une page sans couche autre que `wind-map`

**Files :**
- Modify : `web/src/pages/route.ts::pageAfterLayerChange`, `web/src/main.ts` (commentaire du
  `windToggle`, ≈ l. 435)
- Test : `web/tests/pages-route.test.ts`

**Interfaces :**
- Consumes : `PageDef` (tâche 1).
- Produces : `pageAfterLayerChange(current, null, windOn)` renvoie `current` quand
  `current.layer === null && current.slug !== "wind-map"`. Les autres cas ne changent pas.

- [ ] **Step 1 : tests qui échouent.** Construire une page fictive
  `gwp = { ...page("wind-map"), slug: "x-wind", view: { lon: -35, lat: 25, d: 2.2 } }` (la vraie
  page n'arrive qu'en tâche 5).
  - `pageAfterLayerChange(gwp, null, false)` renvoie `gwp` (même objet) ; même chose avec `true`.
  - `pageAfterLayerChange(gwp, "temp", false).slug` vaut `"temperature-map"`.
  - Les tests existants restent verts : `wind-map` vent éteint → accueil, `rain-map` → `wind-map`.
  - Review Focus 1 : `searchWithShownView("?layer=none&wind=1&lon=-35&lat=25&d=2.2", gwp, page("temperature-map"), () => ({ lon: 10, lat: 20, d: 2 }))`
    rend la vue affichée (lon=10, lat=20, d=2), comme depuis une page régionale. Écrire
    l'assertion d'après le comportement actuel pour une page régionale avec la même entrée.
- [ ] **Step 2 :** `npm test -- pages-route`. Attendu : FAIL sur les deux premiers cas.
- [ ] **Step 3 : implémenter** la garde dans `pageAfterLayerChange`, puis corriger le commentaire
  de `main.ts` : « Sans couche, le vent décide de la page (accueil ↔ /wind-map/), sauf sur une page
  sans couche dédiée, qui reste en place ».
- [ ] **Step 4 :** `npm test`. Attendu : PASS.
- [ ] **Step 5 : commit** `feat(pages): une page sans couche garde son adresse quand on bascule le vent`.

### Task 3 : épingle de page et ligne live du résumé

**Files :**
- Modify : `web/src/ui/tooltip.ts` (`Reading.origin` gagne `"page"`, méthode `pinOrigin`)
- Modify : `web/src/ui/summary.ts` (`setLive`)
- Modify : `web/src/ui/format.ts` (`pinLine`)
- Modify : `web/src/pages/route.ts` (`pinReading`)
- Modify : `web/src/main.ts` (`syncPagePin`, mise à jour de la ligne live)
- Modify : `web/src/style.css` (`#summary-live`)
- Test : `web/tests/tooltip.test.ts`, `web/tests/format.test.ts`, `web/tests/pages-route.test.ts`,
  `web/tests/sampling.test.ts`, `web/tests/summary.test.ts`

**Interfaces :**
- Consumes : `PagePin` (tâche 1), `sampleSource` (`data/sampling.ts`), `formatReading`
  (`ui/format.ts`), `CursorMode` (`time/cursor.ts`).
- Produces :
  ```ts
  // ui/tooltip.ts
  origin?: "user" | "city" | "locate" | "page";
  Tooltip.pinOrigin(): Reading["origin"] | null  // origine de la lecture épinglée, null sinon
  // pages/route.ts
  export function pinReading(p: PageDef): Reading | null // { lon, lat, name, origin: "page" } ou null
  /** Décision pure : que faire de l'épingle en arrivant sur `next`. */
  export function pagePinAction(currentOrigin: Reading["origin"] | null, next: PageDef): { clear: boolean; set: Reading | null }
  // ui/format.ts
  export function pinLine(name: string, value: string, mode: CursorMode): string
  // ui/summary.ts
  Summary.setLive(text: string | null): void // show() remet la ligne à null
  ```

- [ ] **Step 1 : tests qui échouent.**
  - `format.test.ts` : `pinLine("North Pole", "−31 °C", "live")` donne
    `"North Pole, right now: −31 °C"` ; en mode `"fixed"`, `"North Pole, at the selected time: −31 °C"`.
  - `pages-route.test.ts` (Review Focus 3 et 4), avec une page fictive `pole` qui a
    `pin: { lon: 0, lat: 90, name: "North Pole" }` :
    - `pagePinAction(null, pole)` donne `{ clear: false, set: { lon: 0, lat: 90, name: "North Pole", origin: "page" } }` ;
    - `pagePinAction("page", page("wind-map"))` donne `{ clear: true, set: null }` ;
    - `pagePinAction("city", page("wind-map"))` donne `{ clear: false, set: null }` (la ville reste) ;
    - `pagePinAction("city", pole)` donne `{ clear: false, set: <lecture page> }` (la page remplace
      à l'arrivée) ;
    - `pagePinAction("page", pole)` donne `{ clear: false, set: <lecture page> }` (idempotent).
  - `tooltip.test.ts` : après `setReading({ lon: 0, lat: 90, name: "North Pole", origin: "page" }, "pin")`,
    `pinOrigin()` vaut `"page"` et `pinned()` n'est pas null quand le point est visible (une
    épingle de page apparaît dans la capture, contrairement à « ma position »). Après
    `setReading(null, "pin")`, `pinOrigin()` vaut `null`. Suivre le gabarit DOM et caméra des
    tests existants du fichier.
  - `sampling.test.ts` (Review Focus 2) : `sampleSource` à `(0, 90)` et à `(123, 90)` renvoie une
    valeur finie, sur la fixture de grille déjà utilisée dans ce fichier.
  - `summary.test.ts` : si le fichier ne teste que les fonctions pures, extraire la décision en
    une fonction pure `liveLineText(pin: PagePin | undefined, pageLayer: string | null, defId: string | null, value: number | null, fmt: (v: number) => string, mode: CursorMode): string | null`
    (dans `ui/format.ts`) et la tester là (Review Focus 5) :
    - pas de `pin` → `null` ;
    - `defId !== pageLayer` → `null` ;
    - valeur `null` ou non finie → `null` ;
    - sinon, `pinLine(...)`.
- [ ] **Step 2 :** `npm test`. Attendu : FAIL sur les nouveaux cas.
- [ ] **Step 3 : implémenter.**
  - `tooltip.ts` : ajouter `"page"` à l'union et implémenter `pinOrigin`. `pinned()` n'exclut
    toujours que `"locate"`.
  - `route.ts` : `pinReading` et `pagePinAction`.
  - `format.ts` : `pinLine` et `liveLineText`.
  - `summary.ts` : un `<p id="summary-live">` créé comme `noticeEl`, placé juste après
    `#summary-text`, caché quand le texte est `null`. Le DOM n'est écrit que si le texte change.
  - `main.ts` :
    - `const syncPagePin = (p: PageDef) => { const a = pagePinAction(tooltip.pinOrigin(), p); if (a.clear) tooltip.setReading(null, "pin"); if (a.set) tooltip.setReading(a.set, "pin"); tooltip.update(sceneHandle.camera, canvas.clientWidth, canvas.clientHeight); sceneHandle.requestRender(); }`.
    - L'appeler au démarrage (après la création du tooltip et de la scène), dans `switchPage` et
      dans `applyPage`.
    - Là où `tooltip.setData(data)` est appelé (≈ l. 771) :
      `summary.setLive(liveLineText(page.pin, page.layer, def.id, sampleSource(data, pin.lon, pin.lat), (v) => formatReading(def, v), s.mode))`,
      uniquement si `page.pin` existe.
    - Là où `tooltip.setData(null)` est appelé : `summary.setLive(null)`.
- [ ] **Step 4 :** `npm test`. Attendu : PASS. Puis `npm run build`. Attendu : succès, sans
  erreur TypeScript.
- [ ] **Step 5 : commit** `feat(pages): épingle de page et ligne live du résumé`.

### Task 4 : cinq pages standard, retouches des pages existantes

**Files :**
- Modify : `web/src/pages/registry.ts`, `web/index.html` (tiroir `#drawer-nav`),
  `web/public/_headers`
- Test : `web/tests/pages-registry.test.ts`, `web/tests/pages-render.test.ts`,
  `web/tests/seo.test.ts` (si un compte y est figé)

**Interfaces :**
- Consumes : `pin` (tâches 1 et 3).

Les cinq pages, en anglais, chacune avec 4 paragraphes de 150 à 300 mots au total, écrits selon
l'angle du §6 de la spec :

| Slug (insérer après) | layer | view | menuLabel | pin | related |
|---|---|---|---|---|---|
| `europe-temperature-map` (après `europe-heatwave-map`) | temp | `{12, 52, 1.9}` | `Europe` | — | `europe-heatwave-map`, `temperature-map`, `alps-snow-forecast`, `scandinavia-snow-forecast` |
| `north-pole-temperature` (après `arctic-temperature-map`) | temp | `{0, 89, 1.6}` | `North Pole now` | `{0, 90, "North Pole"}` | `arctic-temperature-map`, `antarctica-temperature-map`, `snow-map` |
| `scandinavia-snow-forecast` (après `japan-snow-forecast`) | snowfall | `{16, 63, 1.5}` | `Scandinavia snow` | — | `snow-map`, `alps-snow-forecast`, `europe-temperature-map` |
| `himalaya-snow-forecast` | snowfall | `{84, 30, 1.6}` | `Himalaya snow` | — | `snow-map`, `japan-snow-forecast`, `india-air-quality-map` |
| `pyrenees-snow-forecast` | snowfall | `{0.5, 42.7, 1.3}` | `Pyrenees snow` | — | `snow-map`, `alps-snow-forecast`, `europe-temperature-map` |

Toutes ces pages sont `kind: "region"` et `windForced: false`. Pour l'instant `ogImage: "/og.jpg"`
(les captures viennent en tâche 6). Le `title` suit le gabarit du lot (« … : … on a 3D Globe »), et
la description fait 80 à 160 caractères. `north-pole-temperature` : titre « North Pole Temperature
Right Now: Live Map on a 3D Globe » ; son summary annonce la valeur live sans chiffre (« … the
live value at 90°N appears below and on the globe … »).

- [ ] **Step 1 : tests qui échouent.** Dans `pages-registry.test.ts`, les comptes passent à
  **30** pages (les 31 arrivent en tâche 5), 10 `layer` et 19 `region`, 30 titres uniques ; la liste
  de présence gagne les cinq slugs.
  - `north-pole-temperature` a `pin` ; aucune autre page n'en a.
  - H1 exacts : `arctic-temperature-map` vaut `"Arctic temperature map"` et `europe-heatwave-map`
    vaut `"Europe heatwave map"`.
  - Liens réciproques présents :
    - `arctic-temperature-map` → `north-pole-temperature` ;
    - `europe-heatwave-map` → `europe-temperature-map` ;
    - `alps-snow-forecast` → `pyrenees-snow-forecast`.

  Dans `pages-render.test.ts`, le nombre de liens du tiroir passe de 24 à **29**.
- [ ] **Step 2 :** `npm test`. Attendu : FAIL.
- [ ] **Step 3 : écrire les cinq entrées** et faire les retouches des trois pages existantes
  (H1, related). Ne pas toucher à leurs `title` et `description`.
- [ ] **Step 4 : régénérer le tiroir de `web/index.html`.** Il doit être égal à
  `renderDrawerNav(PAGES[0])` (test « l'accueil rendu égale index.html »). Ajouter les cinq chemins
  à `web/public/_headers`, au format des entrées existantes.
- [ ] **Step 5 :** `npm test` puis `npm run build`. Attendu : PASS, et `dist/` contient les cinq
  dossiers et un `sitemap.xml` à 30 URLs.
- [ ] **Step 6 : commit** `feat(pages): pôle Nord live, Europe et trois pages neige (lot H)`.

### Task 5 : `global-wind-patterns`, texte long et schéma SVG

**Files :**
- Create : `web/public/figures/global-wind-patterns.svg`
- Modify : `web/src/pages/registry.ts`, `web/index.html` (tiroir), `web/public/_headers`
  (chemin de la page et `/figures/*` en `public, max-age=86400`)
- Test : `web/tests/pages-registry.test.ts`, `web/tests/pages-render.test.ts`, `web/tests/seo.test.ts`

**Interfaces :**
- Consumes : `sections`, `figure` (tâche 1), la garde de routage (tâche 2).

Entrée : insérée **après `wind-map`**, avec `kind: "layer"`, `layer: null`, `windForced: true`,
`view: { lon: -35, lat: 25, d: 2.2 }`, `menuLabel: "Wind patterns"`, `h1: "Global wind patterns
explained"`. Liens `related` : `wind-map`, `pressure-map`, `atlantic-hurricane-map`,
`sahara-dust-forecast`. `wind-map` gagne `global-wind-patterns` dans ses `related`. Contenu :
- `body` : un paragraphe d'introduction ;
- `sections` : les six intertitres du §7 de la spec, dans cet ordre ;
- 600 à 1 100 mots au total, niveau collège et lycée ;
- `figure.after: 0`.

SVG : écrit à la main, `viewBox` fixe (largeur/hauteur = `figure.width`/`height`, proposé 800 × 520).
- Contenu : une coupe d'hémisphère nord et sud avec les trois cellules (Hadley, Ferrel, Polar),
  les ceintures de pression (H/L à 0°, 30°, 60°, 90°), les flèches des alizés, des vents d'ouest
  et des vents d'est polaires, et les étiquettes en anglais.
- Taille : moins de 30 Ko. Couleurs lisibles sur le fond sombre du panneau. Pas de texte
  plus petit que 12 px à 360 px de large : vérifier les tailles avec le `viewBox`.
- Hygiène : pas de `<script>` et pas de référence externe.

- [ ] **Step 1 : tests qui échouent.**
  - `pages-registry.test.ts` : 31 pages, 11 `layer`, 19 `region`, 31 titres uniques.
  - Liste des pages à vent forcé :
    `["wind-map", "global-wind-patterns", "pressure-map", "atlantic-hurricane-map", "pacific-typhoon-map"]`.
  - `global-wind-patterns` a 6 sections et une figure.
  - `pages-render.test.ts` : 30 liens dans le tiroir ; le HTML de la page contient 6 `<h3>` et un
    `<figure class="more-figure">`.
  - `seo.test.ts` : `/figures/*` est en cache d'un jour dans `_headers`. Le SVG fait moins de
    30 000 octets et ne contient ni `<script` ni `href="http`.
- [ ] **Step 2 :** `npm test`. Attendu : FAIL.
- [ ] **Step 3 : écrire** l'entrée, le SVG, le tiroir de `index.html` et `_headers`.
- [ ] **Step 4 :** `npm test` puis `npm run build`. Attendu : PASS, avec un sitemap à 31 URLs.
- [ ] **Step 5 : commit** `feat(pages): page pédagogique global-wind-patterns avec schéma (lot H)`.

### Task 6 : images OG et validation dans le navigateur (accord utilisateur)

**Files :**
- Create : `web/public/og/{north-pole-temperature,europe-temperature-map,global-wind-patterns,scandinavia-snow-forecast,himalaya-snow-forecast,pyrenees-snow-forecast}.jpg`
- Modify : `web/src/pages/registry.ts` (`ogImage` et `ogAlt` des six pages)

- [ ] **Step 1 : demander l'accord de l'utilisateur** pour lancer `vite preview` et ouvrir le
  navigateur (Brave, son navigateur).
- [ ] **Step 2 : capturer** chaque page en 1200 × 630, de la même façon que les images du lot G et
  du lot R5a (même réglage de fenêtre ; on peut s'appuyer sur la capture 📷 du site). Le vent doit
  être visible sur `global-wind-patterns`. Chaque image fait au plus 150 000 octets (test
  `seo.test.ts` existant).
- [ ] **Step 3 : vérifier** sur ordinateur et à 360–412 px :
  - les six pages s'ouvrent sur leur vue ;
  - l'épingle du pôle et la ligne live affichent la même valeur que le tooltip ;
  - le curseur temporel change la ligne live (« at the selected time ») ;
  - passer à Clouds sur la page pôle fait disparaître la ligne ;
  - le retour arrière lève l'épingle ;
  - le schéma est lisible ;
  - couper le vent sur `global-wind-patterns` laisse l'URL en place ;
  - trois pages existantes, prises au hasard, sont inchangées.

  Ajuster les vues (`d`, `lon`, `lat`) si besoin.
- [ ] **Step 4 :** `npm test`. Attendu : PASS.
- [ ] **Step 5 : commit** `feat(pages): images OG des six pages du lot H`.

### Task 7 : relecture des textes, HISTORY, merge

- [ ] **Step 1 :** l'utilisateur relit les textes anglais des six pages (spec §11) ; intégrer ses
  retouches.
- [ ] **Step 2 :** mettre HISTORY à jour avec le skill `updating-history` : §3 (fichiers), §5
  (décisions de la spec), §8 (lot H dans « Chantiers à venir », dettes éventuelles), §9 (entrée du
  jour, prochaine action : bilan des moteurs avec les impressions des six pages et la tenue de
  `/arctic-temperature-map/`, `/europe-heatwave-map/` et `/wind-map/`).
- [ ] **Step 3 :** `npm test` et `npm run build`, une dernière fois. Attendu : PASS.
- [ ] **Step 4 :** terminer la branche avec `superpowers:finishing-a-development-branch` (merge
  sur `master`, push = déploiement et IndexNow). Après le déploiement, envoyer le sitemap à Google
  par Search Console.
