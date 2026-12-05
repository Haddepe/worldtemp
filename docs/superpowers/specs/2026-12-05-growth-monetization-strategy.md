# Stratégie croissance & monétisation — GlobeLayers devient le projet principal

*Date : 2026-12-05. Statut : décisions validées par l'utilisateur, backlog de pages à concevoir
(brainstorming à faire avant tout code). Rédigé à partir de mesures, pas d'estimations, sauf mention.*

## 1. Contexte de la décision

L'utilisateur arbitrait entre ses deux projets : **pcsmithy.com** (générateur de configurations PC,
monétisé par affiliation) et **globelayers.com**. Mesures Google Search Console, 28 jours au
2026-12-05 :

| | pcsmithy | GlobeLayers |
|---|---|---|
| Impressions | 5 021 | 2 611 |
| Clics | 13 | **81** |
| CTR | 0,26 % | **3,1 %** |
| Tendance | plate depuis mi-octobre | ×7 en 4 semaines |

**Décision (utilisateur, 2026-12-05) : GlobeLayers devient le projet principal**, pcsmithy passe en
sommeil (site laissé en ligne, plus de développement). Pourquoi GlobeLayers :

- **coût marginal d'une page ≈ 0** : le pipeline horaire met les données à jour seul, une page de
  plus n'ajoute aucune maintenance (pcsmithy : catalogue, specs et prix à tenir à la main) ;
- **coût fixe ≈ 0** (Actions gratuit sur dépôt public, R2, Workers) ;
- **licences compatibles avec la publicité** : NOAA GFS et GEFS en domaine public, GeoNames et
  Hansen en CC BY (crédits déjà en place) ;
- **le CTR prouve l'adéquation** : la longue traîne visée n'a pas de concurrent installé.

## 2. Audience mesurée (Cloudflare Web Analytics, 2026-11-07 → 2026-12-05)

Requête GraphQL `rumPageloadEventsAdaptiveGroups`, `siteTag` du site, `bot: 0`. ⚠️ Données
**échantillonnées** (tous les comptes sont des multiples de 10) : ordres de grandeur, pas des
comptes exacts.

| Mesure | Valeur | Lecture |
|---|---|---|
| Visites totales | ≈ 2 240 | brut, robots non filtrés compris |
| dont **US, navigateur « Unknown », OS « Unknown », accès direct** | **≈ 910** | robots non déclarés presque sûrement (exécutent le JS, passent le filtre `bot`) : **à exclure** |
| **Visites humaines** | **≈ 1 330** (≈ 48/jour) | base réelle |
| Chargements de page | ≈ 16 000, dont ≈ 13 700 avec référent `globelayers.com` à 0 visite | navigations internes (changement de couche ou de page dans le site) : **≈ 10 vues par visite humaine**, signe d'un fort engagement |
| Moteurs de recherche | Bing ≈ 190, Google ≈ 100, DuckDuckGo 30, Yahoo 10, Ecosia 10 | **Bing apporte plus que Google** aujourd'hui |
| **`wayground.com`** (ex-Quizizz, plateforme de quiz scolaires) | **90 visites, toutes le 2026-11-18, US, `/wind-map/`** | une classe entière envoyée sur la carte du vent par un enseignant : explique le pic du 18 novembre (3 070 chargements). **Signal « éducation »** |
| Appareils | ordinateur 1 620, mobile 540, tablette 80 visites | les robots « Unknown » gonflent la part ordinateur |

Search Console, 60 jours : `/temperature-map/` 23 clics (position 49), `/arctic-temperature-map/`
11 (27), `/humidity-map/` 9 (**11**), `/cloud-map/` 6 (19), `/pressure-map/` 5 (11),
`/air-quality-map/` 5 (26). Les requêtes de tête (« global temperature map » position 70, « earth
temperature » 82) sont tenues par Ventusky, Zoom Earth et earth.nullschool ; la **longue traîne**
est libre : « humidity map » 12, « countries by humidity » 6, « north pole right now » 3,5,
« arctic weather map » 10.

**Non mesuré** : la durée de visite (Web Analytics ne la donne pas). Les volumes de recherche
non plus : l'API Bing Webmaster rend 0 même pour « temperature map » (limite déjà constatée sur
pcsmithy). **À valider dans Google Keyword Planner** (ciblage US, mondial) avant de prioriser.

## 3. Décisions

| # | Décision | Pourquoi |
|---|---|---|
| D1 | **GlobeLayers = projet principal** ; pcsmithy en sommeil | §1 |
| D2 | **Croissance d'abord, publicité ensuite** | À ≈ 1 300 visites humaines par mois, la pub rapporterait quelques dollars par mois (estimation : 2 à 8 $ pour 1 000 sessions pour une audience mondiale science/météo, non mesuré) et coûterait des performances WebGL et des Core Web Vitals |
| D3 | **Seuil de la publicité : ≈ 5 000 à 10 000 visites humaines par mois** (robots « Unknown » exclus), ligne P4 rouverte à ce moment | Sous ce seuil le revenu ne couvre pas le coût en performances ; on mesure le seuil avec la requête du §2 |
| D4 | **Emplacement des pubs** : dans le texte des pages d'atterrissage (sous le globe, « Read more »), **jamais par-dessus la carte** ; mesurer l'effet sur les Core Web Vitals avant/après | Le mobile clique mieux (CTR 4,9 % contre 2 %) mais c'est là que le globe est le plus fragile |
| D5 | **Régie** : AdSense ou Ezoic pour démarrer, Raptive vers 25 000 pages vues par mois | Seuils d'entrée ; le rafraîchissement des annonces sur session engagée (≈ 10 vues/visite) est le levier d'un outil mono-page |
| D6 | **Revenus complémentaires, plus tard** : Premium (prévision longue, alertes, sans pub, historique) une fois une audience récurrente constatée ; exports premium (4K, time-lapse) ; widget payant en marque blanche | Modèle Windy (pub + Premium). Rien avant d'avoir des visiteurs qui reviennent |
| D7 | **Jalon** : revue commune des deux projets le **2027-03-01** (clics hors marque Google, visites humaines Cloudflare) | Une seule date pour décider, sur des chiffres |

## 4. Leviers de croissance, par ordre

### 4.1 Pages d'atterrissage supplémentaires (registre `web/src/pages/registry.ts`)

Le registre actuel compte 25 pages (accueil, 9 couches, 15 régions), chacune avec **4 paragraphes
écrits à la main**. Une nouvelle page coûte une entrée `PageDef` (vue caméra, couche, textes, image
OG) : pas de pipeline, pas de maintenance. ⚠️ **Pas de pages « remplies au modèle »** : Google
déclasse le contenu mince et dupliqué ; chaque page doit dire quelque chose de propre à sa région.

Backlog candidat, **appuyé sur les requêtes déjà vues en Search Console**, à valider en volumes
(Keyword Planner) puis à concevoir en brainstorming :

| Priorité | Page candidate | Couche | Preuve (Search Console, 60 j) | Note |
|---|---|---|---|---|
| 1 | `north-pole-temperature` | temp | « current temperature at the north pole » et 8 variantes, positions 36 à 60 ; « north pole right now » position 3,5 | requête d'actualité récurrente (et saisonnière à Noël) ; aujourd'hui servie par `/arctic-temperature-map/` |
| 1 | `europe-temperature-map` | temp | « europe heat map », « heat map europe », « europe temperature map », « european heat map » (≈ 30 impressions, positions 41 à 63) | `/europe-heatwave-map/` est saisonnière (été) ; une page non saisonnière couvre l'année |
| 1 | `global-wind-patterns` | vent | « global wind patterns map », « global wind currents map », visite de classe via Wayground | page **pédagogique** (alizés, vents d'ouest, cellules de Hadley) : programme de sciences au collège, cible les enseignants |
| 2 | Pages neige d'hiver : `scandinavia-snow-forecast`, `himalaya-snow-forecast`, `pyrenees-snow-forecast` | snowfall | « snow map japan » cliqué ; les 3 pages neige existantes ont des impressions | **à publier avant janvier** (pic saisonnier) |
| 2 | `us-temperature-map`, `us-snow-forecast` | temp, snowfall | États-Unis = 1er pays en Search Console | concurrence plus forte (NWS, Weather.com), à juger avec les volumes |
| 2 | `humidity-by-country` ou `europe-humidity-map` | humidity | « countries by humidity » position 6, « humidity world map » 15,5 | la couche humidité est la mieux classée du site |
| 3 | Pages qualité de l'air : `china-air-quality-map`, `bangladesh-air-quality-map` | pm25 | « aqi map india » ; audience Inde/Bangladesh | RPM publicitaire faible dans ces pays : intérêt de trafic, pas de revenu |
| 3 | Pages ouragans/typhons | rain | existent déjà | saison terminée : rien à faire avant mai |

### 4.2 Le widget à intégrer (levier « liens entrants » et « éducation »)

Un `<iframe>` ou un lien profond prêt à copier (« Embed this map ») avec un lien de crédit vers
GlobeLayers. Cibles : enseignants (le signal Wayground), blogs météo, stations de ski, médias.
Chaque intégration = un lien entrant, ce qui a manqué à pcsmithy. À concevoir : vue figée ou
interactive, poids (le globe complet en iframe est lourd), mention de crédit, mesure.

### 4.3 Bing

Bing apporte plus de visites que Google aujourd'hui : maintenir IndexNow (déjà au déploiement) et
surveiller l'index Bing aux bilans des moteurs.

## 5. Ce qui reste à décider avec l'utilisateur (prochain brainstorming)

1. Valider le backlog 4.1 avec les volumes Keyword Planner, choisir le premier lot (proposition :
   les trois priorités 1 + les pages neige, avant janvier).
2. Widget : forme (iframe interactive, image, lien profond), et s'il passe avant ou après les pages.
3. Faut-il exclure les robots « Unknown » dans le beacon, ou seulement dans la mesure ?
