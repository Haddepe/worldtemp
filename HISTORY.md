# HISTORY — Globe 3D des températures mondiales

> Trace de continuité du projet. Se met à jour **après chaque session**, **chaque
> exécution de plan** et **chaque modification du site** — voir §10.
>
> 💡 Ne pas lire ce document en entier. Passer par le sommaire, puis n'ouvrir que
> la section utile.

## Sommaire

1. [Résumé du projet](#1-résumé-du-projet)
2. [Stack technique](#2-stack-technique)
3. [Structure du dépôt](#3-structure-du-dépôt)
4. [Architecture & principe directeur](#4-architecture--principe-directeur)
5. [Décisions de développement (quoi + pourquoi)](#5-décisions-de-développement-quoi--pourquoi)
6. [Problèmes rencontrés & solutions](#6-problèmes-rencontrés--solutions)
7. [Historique par plan (chronologie)](#7-historique-par-plan-chronologie)
8. [Dette technique connue](#8-dette-technique-connue)
9. [État actuel & prochaine action](#9-état-actuel--prochaine-action)
10. [Comment maintenir ce document](#10-comment-maintenir-ce-document)

---

## 1. Résumé du projet

Site web public, **https://globelayers.com**, en **anglais** : un **globe 3D interactif** de la
météo mondiale, vu depuis l'espace (ciel étoilé, halo d'atmosphère). *(Résumé remis à jour le
2026-09-27 ; le plan d'origine, `docs/PLAN.md`, prévoyait un relief en displacement map et une
seule heatmap de température — voir §8 « Chantiers à venir » pour ce qui en reste.)*

- **sept couches météo** au choix (température, nuages, pluie, pression avec isobares, humidité,
  PM2.5, poussière) plus le **vent animé** en surimpression, issues des modèles **GFS** et
  **GEFS-Aerosols** (NOAA), grille 0,25°, régénérées chaque heure par un pipeline automatisé
  (GitHub Actions → Cloudflare R2) ; un **curseur temporel** (lot E, 2026-09-27) parcourt une
  frise de **48 h de prévision par pas de 3 h**, avec lecture automatique et retour à l'instant
  courant ;
- un **fond de carte en tuiles** (satellite de loin, carte avec relief ombré et frontières de
  près), des **étiquettes** de villes et de pays portant la valeur de la couche active, les
  **fleuves**, un tooltip au survol ou au toucher ;
- un **panneau About** indexable, le référencement (Open Graph, JSON-LD, sitemap) et une mesure
  d'audience sans cookie ;
- une **recherche de ville** hors ligne (~140 000 villes GeoNames en plus des 7 332 du socle,
  affichées de près par tuiles) et un bouton **« ma position »**, amenant la caméra par un vol
  animé (lot F, 2026-09-26).

Contrainte transverse : **navigation fluide y compris sur mobile modeste**, via
deux niveaux de subdivision de sphère choisis selon le GPU détecté.

Les données GFS sont du **domaine public** (NOAA), donc compatibles avec une
monétisation par publicité. Un run GFS n'est disponible que plusieurs heures après son heure
de référence : c'est une propriété du modèle, compensée par une frise de 20 échéances (f003 à
f060, pas de 3 h) publiée par run et parcourue par le curseur temporel (lot E) ; le bandeau
montre toujours la source, le run et sa fraîcheur, l'instant choisi vivant dans le libellé de
la frise elle-même.

## 2. Stack technique

| Couche | Choix | Note |
|---|---|---|
| Pipeline de données | Python (**3.12 sur Actions**, venv local **3.14**) | `eccodes` (bindings Python, décodage GRIB direct par clés — plus de `xarray`/`cfgrib` dans le code, §5), `numpy`, `Pillow`, `requests`, `boto3` (client S3 pour R2, §5) |
| Dépendances pipeline | `pipeline/requirements.txt` (numpy, Pillow, requests, boto3 — installe sur **Windows**) vs `pipeline/requirements-grib.txt` (`cfgrib`, `eccodeslib`, `xarray` — **Actions seulement**, pas de roue Windows) | `eccodes` seul est appelé (`pipeline/grib_adapter.py::_message_keys` sur `import eccodes`) depuis la spec couches (2026-09-12) ; `cfgrib`/`xarray` ne sont plus référencés dans `pipeline/`/`tests/` mais restent listés dans `requirements-grib.txt` pour fournir `eccodeslib` — élagage possible, dette n° 30 (§8) |
| Sources de données | NOMADS / **GFS 0,25°** (NOAA, 5 couches, horaire) ; NOMADS / **GEFS-Aerosols 0,25°** (NOAA, `pm25`/`dust`, 4 cycles/jour, pas 3 h) | GFS : script de filtrage `filter_gfs_0p25_1hr.pl`, run+échéance à l'heure courante (§5) ; GEFS-chem : `filter_gefs_chem_0p25.pl`, retenu contre CAMS/GEOS-CF (§5, spec couches 2026-09-12) ; lot R5a (2026-10-31) : **troisième source `gfs_snow`** (secondaire, même script `filter_gfs_0p25_1hr.pl` que `gfs` mais téléchargement séparé de `APCP`/`CPOFP`/`SNOD` seuls), état flottant du cumul `layers/<run>/gfs_snow_state.npz` sur R2 (§3, §5) |
| Repères géographiques *(lot C, mergé 2026-09-19)* | **Natural Earth v5.1.2** (domaine public) : `populated_places` 10 m, `admin_0_countries` 50 m, `rivers_lake_centerlines` 10 m | transformés **à la main** par `tools/build_geo.py` (stdlib seule, cache git-ignoré `tools/.geo-cache/` ; noms **anglais** `name_en` depuis le lot D) en trois fichiers statiques commités sous `web/public/geo/` ; ni R2, ni CI, ni pipeline horaire |
| Langue et référencement *(lot D, 2026-09-19)* | **Site en anglais seul** : chaînes d'interface dans `web/src/i18n/en.ts`, noms Natural Earth `name_en` ; **Cloudflare Web Analytics** (sans cookie, beacon injecté au build de production, jeton public dans `web/src/build/beacon.ts`) ; Google Search Console + Bing Webmaster | aucun service payant, aucune dépendance npm ajoutée (pas de `@types/node` : `web/tests/node-shims.d.ts`) ; balises, `robots.txt`, `sitemap.xml`, manifeste, `og.jpg` écrits à la main et commités ; lot G (2026-10-24) : `sitemap.xml` généré au build (17 URLs) par le plugin `worldtemp:pages`, images `og/<slug>.jpg` par page |
| Villes de détail et recherche *(lot F, 2026-09-26)* | **GeoNames** `cities1000` (> 1 000 hab.) + `admin1CodesASCII` (régions) + `countryInfo` (pays) — **CC BY 4.0**, crédit dans `#attribution` et le panneau About | téléchargés/cache dans `tools/.geo-cache/` (git-ignoré, comme Natural Earth) par `tools/geonames.py` ; transformés par `tools/build_geo.py` en tuiles de détail (`web/public/geo/cities/5/`) et index de recherche (`web/public/geo/search/`), commités avec le site (pas de R2) ; socle Natural Earth (`places.json`) inchangé |
| Signalement aux moteurs *(2026-10-03, `feat/indexnow`)* | **IndexNow** (`api.indexnow.org`, relayé à Bing, Yandex, Naver, Seznam, Yep ; Google ne le lit pas) + soumission manuelle à **Brave Search** (`search.brave.com/submit-url`, faite par l'utilisateur le 2026-10-03) | `tools/indexnow.py` lancé par le job `deploy` ; clé publique `web/public/0e7c671bd5f632c5d0a560cb6667c6b6.txt` ; Google et Bing restent suivis dans Search Console et Bing Webmaster |
| Frontend | Vite 8, TypeScript 5.9, Three.js 0.185, Vitest 4, Wrangler 4, Node 24 (Actions et local) | vanilla, shaders GLSL custom, pas de framework lourd ; `web/` livré le 2026-09-02 (branche `feat/globe-heatmap`, §3) |
| Sortie | Fichiers statiques (PNG + JSON) | **aucun serveur applicatif** ; manifeste v3 `layers/forecast.json` (lot E, 2026-09-27, remplace `layers/latest.json` v2) porte `encoding`, `grid` et la frise de 20 échéances par couche ; PNG sous `layers/<run>/<couche>_f<fh>.png`, cache `immutable` (§5) |
| Hébergement | **GitHub Actions** (pipeline lancé chaque heure à :55 par le Worker Cloudflare `worldtemp-cron` via `workflow_dispatch` depuis le 2026-10-02 ; cron GitHub minute 12 en secours, Linux) → **Cloudflare R2** (textures + tuiles) + **Cloudflare Workers Static Assets** (site) | tranché le 2026-08-29 (§5) ; **R2 en service depuis le 2026-09-02** : bucket `worldtemp` (WEUR) ; **domaine personnalisé Cloudflare Registrar `globelayers.com`** (acheté 2026-09-05) : site sur `https://globelayers.com` (Worker, `custom_domain`, `www` redirigé 301), données/tuiles sur `https://data.globelayers.com` (R2 custom domain + Cache Rule « cache tout, TTL origine ») ; anciens `worldtemp.geoviz.workers.dev` et `pub-….r2.dev` encore actifs, à couper après le merge (§8, §9) ; **Workers Static Assets remplace Cloudflare Pages** (2026-09-02, §5) : déploiement par le job `deploy` de `.github/workflows/test.yml`, sur push `master` uniquement, après `test` et `web` verts ; `eccodeslib` s'installe en pip sur Linux, pas sur Windows ; repo passé **public** le 2026-08-30 (§5) |
| Déclenchement du pipeline *(2026-10-02, dette n° 62)* | **Cloudflare Workers cron trigger** `55 * * * *` (Worker `worldtemp-cron`, dossier `cron/`, plan gratuit : 1 cron sur 5, 10 ms de CPU) → API REST GitHub `workflow_dispatch` (version `2026-03-10` épinglée) | secret `GITHUB_TOKEN` = token fine-grained (dépôt `worldtemp` seul, *Actions : Read and write*), posé par l'utilisateur dans le dashboard Cloudflare, **expire le 2027-10-02** (dette n° 63) ; TypeScript 5.9, Vitest 4, Wrangler 4 comme `web/` |
| Génération des tuiles | **GDAL CLI** (`gdaldem`, `gdalwarp`, `gdal_rasterize`, `ogr2ogr` — Actions seulement, absent du venv Windows) + **rclone** (upload R2) | orchestré par `.github/workflows/tiles.yml` (`workflow_dispatch`, 9 jobs `map`/`sat` + `index`) ; sources : **GEBCO 2026** (bathymétrie/relief), **OSM land polygons** (ODbL, masque terre + lacs), **Natural Earth 10 m** (frontières), **NASA Blue Marble (BMNG) 21600×10800** (satellite) — §5 |
| Couche forêt *(lot R5b, 2026-11-01, branche `feat/forest`)* | **Hansen et al., Global Forest Change GFC-2024-v1.12** (Université du Maryland, Google, USGS, NASA), **CC BY 4.0** : `treecover2000` (% de canopée en 2000) et `lossyear` (1–24 = 2001–2024), dalles GeoTIFF 10° × 10° sur `storage.googleapis.com/earthenginepartners-hansen/` ; **repli GFC-2023-v1.11** pour le `lossyear` de 4 dalles absentes (404) en v1.12 (`00N_070E`, `10S_180W`, `20N_120W`, `20S_040W` : pertes 2001–2023, inscrit au manifeste) | générées par `.github/workflows/forest-tiles.yml` (manuel, 8 boîtes de 90° + index, GDAL `gdalwarp` sur Actions) ; publiées sur R2 sous **`tiles/forest/v1.12/`** (`manifest.json`, `index.bin`, `forest/z/x/y.png`) : 21 086 tuiles, 3,795 Go ; crédit dans `#attribution` (Forest active) et le panneau About |
| Zoom forêt profond *(lot R5c, 2026-11-07, branche `feat/forest-deep`)* | **Hugging Face** (dépôt dataset public `Haddepe/globelayers-forest`, gratuit « best effort », licence CC BY 4.0, fiche README) ; `huggingface_hub==2.4.0` (workflow seulement, `tiler/requirements.txt`) ; secret `HF_TOKEN` (jeton fine-grained écriture sur ce seul dépôt), variable de dépôt `HF_REPO` | niveaux profonds (z9 partout, z8 hors bande tropicale) générés par `.github/workflows/forest-deep.yml` et regroupés en **266 archives WTPK** d'une cellule de 10° (117 615 tuiles, 15,92 Go) sous `v1.12/` à la révision **`dac8a22`** ; lus par Range via `resolve/<sha>/…` (302 → CDN `us.aws.cdn.hf.co`, 206, CORS ouvert, ≈ 0,4–1 s par lecture, 3 000 résolutions / 5 min / IP) ; le manifeste R2 `tiles/forest/v1.12/manifest.json` porte le champ `deep` |
| CI | `.github/workflows/test.yml` : job `test` (pytest + `history_check` + dry-run NOMADS réel `--max-frames 1`, **installe GDAL** pour tester réellement `tiler/gdal_adapter.py`), job `web` (npm ci, typecheck, vitest, build), job `deploy` (`wrangler deploy`, push `master` seulement, après `test`+`web`) ; job `cron` (npm ci, typecheck, vitest, bundle `wrangler deploy --dry-run` de `cron/`) ; job `deploy-cron` (`wrangler deploy` de `cron/`, push `master`, après `test`+`web`+`cron`, séparé de `deploy` : un échec ne bloque pas le site) ; `pipeline.yml` (cron GitHub minute 12 en secours + `workflow_dispatch` lancé par `worldtemp-cron`, `timeout-minutes: 30` depuis le lot E — frise de 20 échéances, ~40 téléchargements par run neuf ; ≈ 60 depuis le lot R5a — trois sources —, jusqu'à ≈ 80 au premier déploiement) ; `tiles.yml` (génération manuelle des tuiles, doit résider sur `master` pour `workflow_dispatch`, §6) | jobs `web`/`deploy` ajoutés le 2026-09-02 ; GDAL ajouté à `test.yml` le 2026-09-05 ; `pipeline.yml` passé de 15 à 30 min et `--max-frames` ajouté au dry-run le 2026-09-27 (lot E) ; jobs `cron`/`deploy-cron` ajoutés le 2026-10-02 |
| Outillage dépôt | Python stdlib seule | `tools/history_check.py` (`CODE_ROOTS` inclut désormais `tiler`), tests `unittest` |

## 3. Structure du dépôt

> ⚠️ Cette section décrit **ce qui existe**, jamais ce qui est prévu. L'arbre
> cible du projet vit dans `docs/PLAN.md`. Un fichier planifié écrit ici est un
> fichier fantôme, et `tools/history_check.py` le signale.

```
.claude/skills/updating-history/
  SKILL.md                     # procédure de mise à jour de ce document
docs/
  PLAN.md                      # plan d'implémentation en 7 phases (arbre cible inclus)
  superpowers/
    specs/2026-08-30-pipeline-gfs-design.md   # contrat pipeline (spec)
    specs/2026-09-02-globe-heatmap-design.md  # contrat globe + heatmap (spec 2)
    specs/2026-09-05-tiles-design.md          # pyramide de tuiles, filtre, domaine (spec 3, §11 audit Ventusky)
    specs/2026-09-06-navigation-design.md     # zoom ancré sur l'altitude, pincement, tooltip, fondu (spec 4 lot A)
    specs/2026-09-12-layers-design.md         # 7 couches scalaires, pipeline à deux sources, manifeste v2 (spec 4 lot B1)
    specs/2026-10-24-landing-pages-design.md  # lot G : 16 pages couche/région indexables, résumé, tiroir ☰ (exécutée, merge `964b001`)
    specs/2026-12-05-growth-monetization-strategy.md  # stratégie : GlobeLayers projet principal, audience mesurée, croissance avant pub, backlog de pages (pas de code)
    plans/2026-08-30-pipeline-gfs.md          # plan d'exécution (12 tâches)
    plans/2026-09-02-globe-heatmap.md         # plan d'exécution (10 tâches)
    plans/2026-09-05-tiles.md                 # plan d'exécution (20 tâches)
    plans/2026-09-06-navigation.md            # plan d'exécution (10 tâches)
    plans/2026-09-12-layers.md                # plan d'exécution (16 tâches)
    plans/2026-10-24-landing-pages.md         # lot G : plan d'exécution (6 tâches, subagent-driven)
tiler/                          # génération des tuiles, Actions seulement (dépend de GDAL)
  __init__.py
  grid.py                       # pyramide géodésique 512 px : tile_at, tile_bounds, tile_range, box_for_job
  encode.py                     # index binaire WTIX (canaux R/G/B), compose_channels, TileIndex.from_bytes ; lot R5b : `write_forest_manifest` (version, niveaux, bande tropicale alignée, canaux, `year_base`, seuil, dalles repliées)
  cut.py                        # cut_block : découpe un bloc raster en tuiles
  borders.py                    # frontières GeoJSON → lignes rasterisées (canal B)
  gdal_adapter.py                # GdalBackend : hillshade (-alt 30 -s 111120), land_mask, ocean_only, clip_vector, extract_gebco_tile
  sat.py                         # pyramide satellite découpée dans la Blue Marble (open_source, sat_tile, iter_sat_tiles)
  forest.py                      # NOUVEAU lot R5b : `aggregate` (blocs f × f → couvert moyen des pixels ≥ 30 %, année de perte la plus récente, part de forêt perdue), `encode_tile` (R couvert, G année, B part), `is_empty_tile`
  pack.py                        # NOUVEAU lot R5c : archives WTPK — `cell_of` (cellule 10° du centre de tuile), `is_deep` (z9, ou z8 hors bande `tropical_bounds(TROPICS, 7)`), `write_archive` (en-tête 16 o + répertoire trié 16 o/tuile + PNG concaténés, en flux, offsets u32), `read_directory`, `pack_deep` (une archive par cellule + fragment de catalogue)
  hansen.py                      # NOUVEAU lot R5b : `HansenBackend` — listes des dalles, téléchargement entier avec reprises (`_download`, `_with_retries`), cache LRU dimensionné au parcours, `read_block` (gdalwarp au facteur entier, nearest) ; 404 sur dalle listée : vide si elle ne peut cacher de forêt, sinon repli `lossyear` v1.11, sinon erreur (R6/R7)
  main.py                        # orchestration blocs → tuiles → index, CLI (extract-gebco/map/sat/merge-index), build_level0 ; lot R5b : commandes `forest` (une boîte : niveau fin lu chez Hansen — 8 sous ±30°, `--max-level-outside` ailleurs —, niveaux réduits 2 × 2, `--sample` d'estimation jamais publiable) et `merge-forest-index` (fusion stricte des 8 index, niveau 0, manifeste) ; lot R5c : `forest_factor(9) = 3`, commandes `pack-deep`, `merge-deep-catalog` (refuse une cellule en double), `add-deep-manifest` (ajoute `deep` sans toucher aux autres champs)
  requirements.txt               # numpy, Pillow (+ GDAL CLI, hors pip, installé par apt sur Actions)
pipeline/
  config.py                    # clés R2 layers/, délais par source, versions de schéma ; legacy `gfs/latest.*`/`LEGACY_SCHEMA_VERSION` retirés (spec vent, dette n° 31 résolue) ; lot E (2026-09-27) : `FRAME_FIRST/LAST/STEP_HOURS`/`FRAME_HOURS` (f003→f060 tous les 3 h, 20 échéances), `CACHE_IMMUTABLE`, `FORECAST_KEY`/`FORECAST_SCHEMA_VERSION` (v3, clé R2 `layers/forecast` en JSON) remplacent l'ancienne clé `layers/latest` (v2)
  layers.py                    # registre LayerSpec des 9 couches (spec couches 2026-09-12 + `wind_u`/`wind_v` UGRD/VGRD 10 m, spec vent 2026-09-13, `Encoding(-60, 60, "linear")`), LAYERS, by_source ; lot R5a (2026-10-31) : 11 couches, `snowfall` (source `gfs_snow`, décode l'APCP continu `startStep=0`, valeur dérivée par `snow.py`, `Encoding(0, 500, "sqrt")` cm) et `snow_depth` (SNOD m → cm, `missing` = 9999 m → 0 cm hors contrôle de plage, `Encoding(0, 1000, "sqrt")`) ; champ `LayerSpec.missing`
  sources.py                   # NOUVEAU : SourceSpec des 2 sources NOMADS (GFS, GEFS-chem), SOURCES ; lot R5a : 3ᵉ source `GFS_SNOW` (`replace(GFS)`, secondaire), ordre gfs, gefs_chem, gfs_snow
  snow.py                      # NOUVEAU lot R5a (2026-10-31) : `CPOFP` (entrée jamais publiée), `frozen_fraction` (borne 0..100 %, sentinelle −50 → 0), `SnowState` (fh, APCP, cumul, run), `start`/`advance` (cumul 10:1 depuis l'heure du run), `encode_state`/`decode_state` (npz), `state_key` (`layers/<run>/gfs_snow_state.npz`, effacé avec le dossier du run)
  run_selection.py             # lot E (2026-09-27) : `Candidate(run, forecast_hour)`, `runs(now, delay, max_candidates)` (runs candidats du plus récent au plus ancien, un run n'est retenu qu'après son délai de disponibilité NOMADS), `frame_hours()` (f003→f060, pas 3 h) — remplace `candidates()`/`candidates_for()`
  nomads.py                    # build_url(source, candidate, specs) multi-variables, téléchargement, retry sur 429
  grib_adapter.py              # seul module dépendant d'eccodes ; decode_fields(data, specs) par clés (bindings eccodes directs, plus de cfgrib/xarray) ; lot R5a : `startStep` dans les clés de correspondance, doublons strictement égaux tolérés (APCP répété à f003/f006), sinon `DecodeError`
  texture.py                   # validate_grid/validate_range, convert, quantize(min,max,scale) linéaire ou racine, layer_pixels ; lot R5a : `values_pixels` (valeurs déjà dérivées), `validate_range(..., missing)` (valeurs manquantes exclues, champ tout manquant rejeté)
  metadata.py                  # manifeste R2 `layers/forecast` v3 (lot E, 2026-09-27, remplace `build_manifest` schéma v2) : `frame_entry`, `forecast_entry`, `build_forecast`, `progress_key`, `stats_of`, `cited_runs`, `frame_key`, `run_dir` (dossier R2 `YYYYMMDDTHHZ`), `iso_utc` — pur
  publish.py                   # Object (dont `cache_control`), interface `Store` (`R2Store`, `LocalStore`, lot E 2026-09-27) : écrit les PNG d'échéance en `immutable`, le fichier de progression par run (reprise d'un passage coupé) et le manifeste v3 ; retient les dossiers de run non cités par l'ancien ni le nouveau manifeste et plus anciens que le plus récent cité (noms validés d'abord, progression supprimée avant les PNG, erreurs de `DeleteObjects` remontées en `PublishError`) ; lot R5a : `get_bytes` (lecture de l'état neige) sur `Store`, `R2Store`, `LocalStore`
  main.py                      # orchestration à deux sources (primaire GFS, secondaire GEFS-chem tolérante), report chem ; lot E (2026-09-27) : sélection du run le plus récent + frise f003→f060 par source, chaque échéance publiée dès qu'elle est prête (passage interrompu reprend au suivant via le fichier de progression), manifeste v3 R2 `layers/forecast` basculé seulement à frise complète, `--max-frames` (dry-run seulement) ; lot R5a (2026-10-31) : trois sources, protocole `Deriver` + `SnowDeriver` (`DERIVERS`), reprise depuis l'état si son run et son échéance égalent la progression, sinon recalcul depuis f003 ; un seul `put` par échéance, dans l'ordre PNG → état → progression ; neige isolée (un échec ne touche que `snowfall`/`snow_depth`)
  requirements.txt             # Windows OK : numpy, Pillow, requests, boto3
  requirements-grib.txt        # Actions seulement : cfgrib, eccodeslib, xarray (non référencés dans le code, dette n° 30 §8)
tools/
  history_check.py             # contrôle mécanique de HISTORY.md contre le dépôt
  indexnow.py                  # 2026-10-03 : sitemap du build → POST IndexNow (stdlib) ; vérifie le fichier-clé dans `dist/` ; lancé après `wrangler deploy` (étape `continue-on-error`) ; sortie 0 sur 200/202
  prepare_bluemarble.py        # télécharge/redimensionne la texture Blue Marble NASA (source, licence)
  build_geo.py                 # lot C : Natural Earth → web/public/geo/ (villes triées par priorité, pays avec rang majoré pour les micro-États et écartés au-delà de `MAX_COUNTRY_RANK` = 7 (jamais affichables), fleuves simplifiés Douglas-Peucker + format binaire WTRV) ; `fit_budget` borné à 40 itérations ; lot F (2026-09-26) : appelle `geonames.py`, écrit `geo/cities/5/{x}/{y}.json` (tuiles de détail) et `geo/search/{pp}.json` (index de recherche), `_write_tree` remplace chaque arbre en entier (pas d'orphelin) ; lancé à la main, déterministe à cache GeoNames égal
  geonames.py                   # lot F : GeoNames (cities1000 > 1 000 hab.) → villes de détail + index de recherche ; `normalize`/`prefix_of` MIROIR de `web/src/search/normalize.ts` (cas partagés `tests/fixtures/geo_normalize_cases.json`) ; `drop_sections` écarte les PPLX et les sections numérotées d'une ville du socle à < 10 km ; `match_socle` dédoublonne à 10 km (buckets 1°) ; `build_search_index` sépare clés primaires (nom affiché, ASCII, nom du socle) et clés alternatives (`alternatenames` latins, villes ≥ 100 000 hab. seulement)
tests/
  test_history_check.py        # 30 tests unittest de la logique du contrôle
  test_indexnow.py             # 2026-10-03 : 11 tests unittest (extraction du sitemap, refus d'hôte étranger/http/sitemap vide, requête, fichier-clé ; lot G : le sitemap testé est celui du build, `web/dist/sitemap.xml`, test sauté sans build — le job `test` de la CI ne construit pas)
  test_build_geo.py            # lot C : 22 tests pytest (dont `_name` : `name_en` puis `name`, lot D) — logique pure de build_geo (tri, arrondi, repli NAME_FR, DP, WTRV) et validité des trois fichiers commités (schéma, ordre, budgets)
  test_geonames.py             # lot F : filtre de population, `drop_sections` (PPLX + sections numérotées), `match_socle` (dédoublonnage à 10 km), rangement par tuile, tri, normalisation, découpage par préfixe, format des deux fichiers ; test sur les fichiers commités (Épinal dans `cities/5/33/7.json` et `search/ep.json`)
  fixtures/geo_normalize_cases.json  # lot F : cas de normalisation partagés Python (`tools/geonames.py`)/TypeScript (`web/src/search/normalize.ts`)
  fixtures/gfs_tmp2m.grib2     # fixture GRIB legacy (~514 Ko, test_grib_adapter.py), exception au .gitignore
  fixtures/gfs_layers.grib2    # NOUVEAU (spec couches) : fixture réelle filtrée, 5 variables GFS (≈ 5,7 Mo), exception au .gitignore
  fixtures/gefs_chem.grib2     # NOUVEAU : fixture réelle filtrée, PMTF + PMTC surface GEFS-Aerosols (≈ 3,1 Mo), exception au .gitignore
  fixtures/gfs_wind.grib2      # NOUVEAU (spec vent) : fixture réelle NOMADS, UGRD/VGRD 10 m (1,9 Mo), exception au .gitignore
  fixtures/gfs_snow_f006.grib2, fixtures/gfs_snow_f009.grib2  # lot R5a : fixtures réelles NOMADS APCP/CPOFP/SNOD (1,8 Mo et 0,7 Mo), exception au .gitignore
  fixtures/tiler/borders.geojson  # fixture frontières pour test_tiler_borders.py
  pipeline/                    # tests pytest des modules ci-dessus (1 fichier par module, dont test_layers.py, test_sources.py) ; lot R5a : `test_snow.py` (cumul, état, sérialisation) et tests neige de `test_main.py` (reprise exacte, état absent/autre run/illisible/en avance, isolement)
  tiler/                       # tests pytest de tiler/ (1 fichier par module ; GDAL skip sous Windows)
    test_tiler_grid.py
    test_tiler_encode.py
    test_tiler_cut.py
    test_tiler_borders.py
    test_tiler_gdal_adapter.py  # dont test_ocean_only_catches_subpixel_islet (all_touched)
    test_tiler_sat.py
    test_tiler_main.py
    test_forest.py              # NOUVEAU lot R5b : agrégation (seuil 30 %, année max, part, composition), encodage, tuile vide
    test_hansen.py              # NOUVEAU lot R5b : noms de dalles, listes, téléchargements (serveur local), cache, 404 R6, repli v1.11 R7 ; tests GDAL sautés sous Windows
    test_forest_build.py        # NOUVEAU lot R5b : boîte forêt sur faux Hansen (niveaux, bande tropicale, boîte vide, échantillon), fusion des index, manifeste
    test_pack.py                # NOUVEAU lot R5c : `cell_of`, `is_deep`, aller-retour d'archive, archive > 4 Gio, `pack_deep`, catalogue, `add-deep-manifest` sur la fixture `fixtures/r2-forest-manifest.json` (copie du manifeste R2 de R5b)
.github/workflows/
  test.yml                     # jobs test (pytest+history_check+dry-run, installe GDAL), web (npm/vitest/build), cron (typecheck/vitest/bundle de cron/), deploy (wrangler, master, puis IndexNow en `continue-on-error`), deploy-cron (wrangler de cron/, master)
  pipeline.yml                 # workflow_dispatch (lancé chaque heure à :55 par cron/, Worker worldtemp-cron) + cron GitHub minute 12 en secours
  tiles.yml                    # génération manuelle des tuiles : 8 jobs map (matriciel) + sat + index ; doit résider sur master (§6)
  forest-tiles.yml             # NOUVEAU lot R5b (reporté seul sur master le 2026-10-31) : tuiles forêt — 8 boîtes en parallèle puis index/niveau 0/manifeste ; entrées `version`, `max_level_outside` (7 par défaut = production), `sample` (estimation, jamais d'envoi), `boxes`, `upload` (faux par défaut) ; mesure RAM/disque/durée par boîte ; lot R5c : toutes les entrées passent par `env:` (dette n° 72)
  forest-deep.yml              # NOUVEAU lot R5c (reporté seul sur master le 2026-11-07) : niveaux forêt profonds — job `garde` (version figée `v1.12`, `patch_manifest` exige `upload_hf`, avertissement si envoi demandé sur un run partiel, aucune écriture R2 autre que le manifeste), `deep` (8 boîtes, `forest --min-level 8 --max-level 9`, `pack-deep`, `sample` = estimation, envoi HF par boîte avec reprises 409/412/429/5xx/transport), `catalog` (catalogue + README, vérifie chaque archive, sha HF figé), `manifest` (relit le manifeste R2, `add-deep-manifest`, réécrit le même objet, garde l'ancien en artefact 90 j)
pytest.ini                     # testpaths = tests
HISTORY.md                     # ce document
.gitattributes                 # LF partout, quelle que soit la config git locale
.gitignore                    # `web/public/dev-data/` ignoré (spec vent T11a : données dry-run CI pour la validation navigateur)
cron/                         # Worker Cloudflare worldtemp-cron (2026-10-02, dette n° 62) : déclenche pipeline.yml par workflow_dispatch chaque heure à :55 UTC ; indépendant de web/
  wrangler.jsonc               # name worldtemp-cron, triggers.crons ["55 * * * *"], workers_dev false, aucune route (pas d'URL publique), observability
  package.json                 # scripts test/typecheck/deploy ; devDeps @types/node, typescript, vitest, wrangler (versions de web/)
  package-lock.json
  tsconfig.json                # strict, lib ES2022 + DOM (fetch/Response), types node (tests) ; pas de @cloudflare/workers-types (conflit de types globaux)
  src/index.ts                 # `dispatch(env, fetchFn, log)` : POST workflow_dispatch, 200/204 = succès (log « déclenché : run <id> »), sinon erreur levée → exécution « failed » ; token trim, masqué `***` avant troncature à 200 car. ; handler `scheduled`
  tests/dispatch.test.ts       # 20 tests vitest (fetch injecté) : appel exact, succès, refus HTTP, réseau/délai, token jamais dans un message, secret absent
  tests/config.test.ts         # 3 tests : garde de wrangler.jsonc (cron :55, aucune URL publique, nom, logs)
web/                          # frontend (branche feat/globe-heatmap, 2026-09-02) : web/src/, web/tests/, web/public/
  index.html                   # squelette DOM : canvas, overlay (bandeau/statut/légende/bouton), #tooltip + #marker hors overlay, #fatal ; `#layers-menu` + `#wind-toggle` (spec vent §9) remplacent l'ancien `#controls` générique ; lot D : `lang="en"`, `<head>` complet (Open Graph, Twitter, JSON-LD WebApplication, canonical, icônes), bouton `#about-open` dans le bandeau, `<dialog id="about">` avec le texte anglais indexable ; lot F : `#search-open` (🔍) et `#locate` (📍) à côté de `#about-open`, panneau `#search-panel` (champ, liste, `#search-message`), GeoNames dans `#attribution` et le texte About ; lot E (2026-09-27) : panneau `#timeline` (`#timeline-play`, `#timeline-range` 0–48, `#timeline-label`, `#timeline-now`), `aria-controls` du bouton de repli étendu à `timeline`, textes « 48-hour forecast » (meta description/OG/Twitter/JSON-LD, panneau About) ; 2026-10-03 : bouton `#capture` (📷) dans `#banner`, entre `#locate` et `#about-open` ; menu `#capture-menu` (« Share… » / « Save image », caché par défaut, sous le bandeau) ; lot G (2026-10-24) : **gabarit** des 17 pages (le plugin `worldtemp:pages` y remplace titre, métas, canonical, JSON-LD, résumé, « Read more », tiroir ; test d'idempotence : l'accueil rendu égale ce fichier) — `#drawer-open` (☰) en tête du bandeau, `section#summary` (`h1#summary-title`, `#summary-text`, `#more-open`, `#summary-close`), `dialog#more`, `dialog#drawer` (accueil, How to use, `#drawer-nav`, About) ; le titre du panneau About passe de h1 à h2 ; lot R5b : crédit Hansen (About) et entrée Forest de la liste des couches ; lot H (2026-12-05) : tiroir régénéré (30 liens)
  package.json                 # scripts (dev/build/test/typecheck/deploy), deps three/vite/vitest/wrangler
  package-lock.json
  tsconfig.json                # strict, noUncheckedIndexedAccess, cible ES2022/bundler ; `allowImportingTsExtensions` (lot D : vite.config.ts importe `./src/build/*.ts` avec l'extension, exigée par le futur chargeur de config de Vite)
  vite.config.ts                # config Vitest (fichiers de tests sous web/tests/) ; server.strictPort (spec 3) ; lot D : plugins `worldtemp:glsl-strip` (`enforce: "pre"`, tous modes : dev, test, build) et `worldtemp:cloudflare-beacon` (`apply: "build"`) ; lot G : `worldtemp:pages` (`enforce: "post"`) — `generateBundle` émet `<slug>/index.html` × 16 et `sitemap.xml` depuis `index.html` déjà transformé ; en dev, un middleware sert `/` pour les chemins de pages
  wrangler.jsonc                # Worker Static Assets ; routes: globelayers.com (custom_domain), workers_dev: true (§8)
  public/
    _headers                   # cache : /assets immutable 1 an, /textures 1 jour, / et /index.html no-cache ; lot D : 1 jour pour og.jpg, favicon, icône, manifeste, robots, sitemap ; lot G : un bloc no-cache par page (`/<slug>/`), `/og/*` 1 jour ; lot R5a : 4 blocs no-cache des pages neige ; lot R5b : 4 blocs no-cache des pages forêt ; lot H (2026-12-05) : 6 blocs no-cache des nouvelles pages, `/figures/*` 1 jour
    robots.txt                 # lot D : tout autorisé + lien du sitemap (`sitemap.xml` n'est plus commité : généré au build, lot G)
    BingSiteAuth.xml           # lot D : preuve de propriété pour Bing Webmaster (code de compte, public par nature) ; ne pas supprimer, Bing le relit
    0e7c671bd5f632c5d0a560cb6667c6b6.txt  # 2026-10-03 : clé IndexNow (publique par conception), lue par les moteurs pour valider les envois ; doit rester égale à `KEY` de `tools/indexnow.py` (test)
    favicon.svg, apple-touch-icon.png, site.webmanifest  # lot D : globe à méridiens (SVG), icône 180 px générée depuis le SVG, manifeste minimal (`display: browser`, pas de service worker)
    og.jpg                     # lot D : image Open Graph 1200 × 630 (139 Ko), capture réelle du build local (température + vent, Atlantique/Europe), à refaire à la main si le look change ; reste l'image de l'accueil
    og/<slug>.jpg              # lot G (2026-10-24) : 16 images Open Graph 1200 × 630 (31–142 Ko), captures `vite preview` bandeau masqué ; pages couche cadrées sur une région parlante (dust : Sahara, PM2.5/pluie : Asie…), pages région sur leur vue ; vent visible seulement sur vent/pression/ouragans/typhons ; lot R5a (2026-10-31) : + 4 images neige (`snow-map`, `alps-snow-forecast`, `rocky-mountains-snow-forecast`, `japan-snow-forecast`, 89–130 Ko, frise +48 h) ; lot R5b (2026-11-01) : + 4 images forêt (`deforestation-map` 112 Ko, `amazon-deforestation-map` 144 Ko, `borneo-deforestation-map` 142 Ko, `congo-basin-deforestation-map` 148 Ko, recapturée après le correctif des lacs) ; lot H (2026-12-05) : + 6 images (`north-pole-temperature` 45 Ko, `europe-temperature-map` 62 Ko, `global-wind-patterns` 129 Ko avec vent, `scandinavia-`/`himalaya-`/`pyrenees-snow-forecast` 78–106 Ko, frise +48 h), JPEG qualité 55 dans Brave, UI masquée sauf l'attribution
    figures/global-wind-patterns.svg  # NOUVEAU lot H (2026-12-05) : schéma SVG écrit à la main (560 × 650, 6,8 Ko, sans script ni référence externe) — cellules de Hadley, Ferrel, polaire par hémisphère, ceintures H/L, vents de surface ; lisible à 12 px sur 360 px ; servi en `<img loading="lazy">` dans « Read more » de `/global-wind-patterns/`
    geo/                       # lot C : données statiques Natural Earth, commitées, servies avec le site (cache 1 jour) — places.json (7 332 villes, 251 Ko), countries.json (206 pays, 6 Ko), rivers.bin (2 365 lignes, 45 663 segments, 202 Ko) ; lot F (2026-09-26) : cities/5/{x}/{y}.json (644 tuiles de détail GeoNames, niveau 5 seul, ~138 500 villes > 1 000 hab. après filtres PPLX/sections numérotées) et search/{pp}.json (701 fichiers d'index de recherche par préfixe de 2 caractères, format v2 clés primaires/alternatives) — geo/ pèse 17,03 Mo au total (1 348 fichiers)
    textures/blue-marble-4k.jpg  # texture couleur NASA Blue Marble, domaine public (repli si les tuiles échouent)
  src/
    main.ts                    # bootstrap + câblage multi-couches (spec couches 2026-09-12) : ManifestLoader, LayerCache LRU, createLayersMenu, activate(id, fromUser), applyData() ; tiles loader, tier GPU, vue par URL, overlay, tooltip, crochet `window.__worldtemp` en dev ; câblage vent (spec vent §11) : `applyWind` recalcule `present`/`windFailedNow`/`usable` après l'attente réseau et conserve l'ancien champ (jamais coupé sur un second échec au même `generated_at`), `windNotice` = « Vent indisponible » posé dès que `windOn && windFailedNow` (switch laissé actif dans ce cas, déviation assumée de la spec §11) ; `let stopWind` déclaré avant le gestionnaire `webglcontextlost` (plus de TDZ) ; crochet dev `window.__worldtempWind` ; repères géographiques délégués à `geo/wiring.ts` (`setupGeo`, dette n° 42 : 495 → 411 lignes) ; `createAbout` (panneau About, lot D) ; `createStarsLayer` et `createHaloLayer` ajoutés à la scène, `halo.setView` dans `onViewChange` ; lot F (2026-09-26) : câble `search/ui.ts` (résultat choisi → `render/fly.ts` + marqueur/tooltip + `withView`), `#locate` → `ui/locate.ts` (succès → vol sans réécriture d'URL ; échec → statut 5 s), tooltip épinglé à l'arrivée protégé du survol souris ; lot E (2026-09-27) : `ManifestLoader` relit le manifeste `forecast` (v3), `TimeCursor` (live/fixed/lecture) piloté par `createTimeline` (frise DOM), `applyData`/`applyWindTime` recalent les jeux d'échéances (`FrameSet`, `Limiter`) sur la paire courante (`framePair`/`resolvePair`) et re-clés au changement de run avant tout usage (garde `FrameSet.key`), `FrameTextures` pousse `uLayerA`/`uLayerB`/`uMix` au shader, repli sur l'échéance voisine si une échéance échoue (échec expirant après `RETRY_AFTER_MS`), contrat v2 retiré (`parseManifest`, `LayerLoader`, `isStale`, `STALE_AFTER_MS`) ; lot G (2026-10-24) : page lue sur le chemin (`pageForPath`), paramètres de démarrage complétés par `pageDefaultsSearch` ; l'adresse suit la couche (`switchPage`, pushState/replaceState) ; liens du tiroir et de « Read more » sans rechargement (`navigate`, `applyPage`) ; `popstate` relit couche, vent et vue de l'entrée ; vue affichée gardée dans l'adresse vers une page sans vue (`searchWithShownView` + `viewGuard`) ; avis reduced-motion (`windNoticeFor`) ; `applyShift` tient compte du résumé (ResizeObserver) ; lot R5a (2026-10-31) : entrées du menu par `menuEntries`, sélecteur de mode (`ui/modes.ts`) qui garde l'instant, la caméra et le vent, note « since » de la légende, repli sur le mode voisin ; lot R5b (2026-11-01) : jeu `forest` chargé à part (`loadForest`, ne lève jamais), attendu au démarrage seulement si la page/l'URL demande Forest (`bootAwaitsForest`), sinon menu refait à son arrivée (`rebuildMenu`) ; Forest joignable sans manifeste météo ; frise masquée sous Forest (`timelineAfterLayerChange`) ; légende double, crédit, tooltip par `createTileReader`, capture par `captureRequest` ; lot R5c : `DeepCatalog` créé si le manifeste forêt a `deep`, limite basse Forest (`deepCamera`) posée seulement avec des données profondes, remontée en vol en quittant Forest (`leaveDeepCamera`, limite normale posée après le vol ou à son annulation) ; lot H (2026-12-05) : `syncPagePin` (épingle de page au démarrage, dans `switchPage` et `applyPage`) ; ligne live du résumé recalculée là où `tooltip.setData` est appelé, et par `applyTime` en arrivant sur une page à épingle de même couche
    config.ts                  # DATA_BASE_URL (data.globelayers.com/layers) /TILES_BASE_URL, REFRESH_MS (relecture du manifeste `forecast`) ; lot E (2026-09-27) : `STALE_RUN_AFTER_MS` (remplace `STALE_AFTER_MS` : âge du run, pas de l'échéance), `LABELS_REFRESH_MS` ; lot R5b : `FOREST_TILES_BASE_URL` (`tiles/forest/v1.12`)
    i18n/                       # lot D : langue du site (anglais seul aujourd'hui)
      en.ts                       # `STRINGS` : toutes les chaînes d'interface (couches, interrupteurs, statuts, erreurs fatales, bandeau, vent + rose 16 points, légende, sources) ; les messages console/exception restent en ligne dans leur module ; lot F : `status.locationUnavailable`, `search.noMatches`/`search.unavailable` ; 2026-10-03 : bloc `capture` (textes du bandeau, jours/mois, sources « NOAA GFS »/« NOAA GEFS-Aerosols », messages) ; lot G : `pages.windReducedMotion` ; lot R5a : `layers.snow`, `snowModes`, `legend.since` ; lot R5b : `layers.forest`, légende forêt, tooltip (couvert, perte), crédit Hansen ; lot H (2026-12-05) : `STRINGS.pages` (`pinLive`, `pinFixed`) pour la ligne live
      index.ts                    # `export { STRINGS } from "./en"` — ajouter une langue = un fichier + ce choix
    build/                      # lot D : modules de build, importés par vite.config.ts seulement (jamais dans le bundle) — sauf `pages.ts` (lot G), aussi utilisé à l'exécution, donc sans import Node
      pages.ts                    # lot G : `renderPageHtml(template, page)` (remplacements par regex qui doivent toucher exactement une fois, sinon lèvent ; échappement HTML ; JSON-LD `WebPage` + `isPartOf` pour les sous-pages, `<` échappé), `renderSitemap`, `renderDrawerNav`, `renderMoreBody` ; lot H (2026-12-05) : `renderMoreBody` rend la figure après `body[after]` et les `sections` en `<h3>` + `<p>` ; sortie identique pour une page sans ces champs
      beacon.ts                   # `CF_BEACON_TOKEN`, `beaconTag(token)` (jeton validé 32 hex, sinon lève), `injectBeacon(html, tag)` (lève si `</body>` absent)
      glsl.ts                     # `stripGlslComments` : retire `//…` et `/*…*/` des shaders importés en `?raw`, nombre de lignes conservé (les commentaires français restent dans les sources, rien n'en part dans le bundle)
    style.css                  # mise en page overlay (grille 4 lignes en mobile, panneaux), menu de couches (rangée défilable ≤ 600 px), attribution avec lien OSM, #tooltip/#marker fixes ; interrupteur « Vent » (spec vent §9) ; lot D : panneau About (`<dialog>`, `::backdrop`), boutons du bandeau à 1,75 rem (cible tactile 24 px), légende mobile en `border-box` (elle débordait de 11 px) ; lot F : `#search-open`/`#locate` de même taille que `#about-open`, champ + liste de recherche dépliables sous le bandeau (cibles ≥ 40 px), `#search-message`/`#status` sans se déplacer l'un l'autre dans la grille ; lot E (2026-09-27) : `#timeline` (lecture/curseur/libellé/retour à maintenant), masqué avec `#controls` au repli ; entre 601 et 900 px `#timeline` en `grid-row: 5` sous `#legend`/`#controls` (`grid-row: 4`), largeur `min(30rem, 100%)` — correctif de validation T13 (`9d84799`, la frise se dessinait au milieu du globe) ; ≤ 600 px : `#timeline` en `calc(100vw - 1.5rem)`, boutons/curseur ≥ 44 px ; 2026-10-03 : sur mobile (≤ 600 px) légende verticale à gauche et frise verticale à droite (`writing-mode: vertical-lr`, rangée du milieu de la grille), couches en bas ; dégradé de légende par `--stops` (`to right` / `to top`), graduations par `--pct` ; légende et frise collées aux bords sur mobile (marge négative = rembourrage de #overlay, encoche respectée) ; lot G : `#summary` en rangée 2 colonne 1 (pleine largeur, texte limité à 3 lignes sur mobile), masqué par `:has()` quand la recherche ou le menu capture occupent la place, tiroir `#drawer` (animation coupée sous reduced-motion), cibles du tiroir ≥ 44 px ; lot R5a : `#layer-modes` sous la légende, note « since » au-dessus (visible sur mobile) ; lot R5b : légende Forest à deux barres (`.part`, titres long/court) ; lot H (2026-12-05) : `#more-body h3`, `.more-figure`, `#summary-live`
    controls/
      zoom.ts                    # zoom maison sur l'altitude a = d − 1 : normalizeWheel, nextAltitude, pinchAltitude, keepAnchor, anchorRotate, PinchTracker, attachZoom (OrbitControls garde la rotation) ; lot R5c : `ZoomControl.setRange(aMin, aMax)` (ré-borne la cible d'une molette en cours)
    layers/                     # NOUVEAU (spec couches 2026-09-12) : registre et sélection de couche, indépendants du chargement réseau
      registry.ts                 # LayerDef (label, unit, format, palette RGBA, isolignes, `soften` = σ du flou de rendu — nuages 1,2 seulement) des 7 couches, ordre du menu ; lot R5a (2026-10-31) : `snowfall` et `snow_depth` (`modeOf`, `modeLabel`, `tickLabel`), Depth : dégradé froid 1 cm → 1,5 m puis bande « neige profonde » 1,5 → 10 m ; lot R5b : `kind: "tiles"` (`layerKind`), Forest — `stops` couvert 30 → 100 % (vert), `lossStops` années 2001 → 2024 (jaune → rouge)
      select.ts                   # pur : orderedLayers, parseLayerParam, withLayerParam ; lot R5a : modes de couche — `menuLayers`, `menuKey`, `layerModes`, `menuTarget`, `availableModes`, `menuEntries` (Snow joignable avec Depth seule), `failureFallback` ; lot R5b : couches tuiles listées selon leur jeu chargé (`tiles`), `availableLayerIds`, `layerIdsBeforeManifest`
      cache.ts                    # LayerCache : LRU générique à capacité fixe, dispose à l'éviction, id épinglé jamais évincé ; lot E (2026-09-27) : tient des `FrameSet<ScalarFrame>` par couche (1 en `low`, 2 en `high`, `CACHED_LAYERS`) au lieu de `LayerLoader`
    pages/                      # NOUVEAU lot G (2026-10-24, spec `2026-10-24-landing-pages-design.md`) : pages d'entrée indexables
      registry.ts                 # `PAGES` (accueil + 8 pages couche + 8 pages région : couche, `windForced`, vue, titre, description, h1, résumé, corps « Read more », libellé de menu, image et alt OG, liens liés), `SITE`, `pagePath` ; textes anglais relus par l'utilisateur ; lot R5a (2026-10-31) : 21 pages (+ `snow-map`, `alps-snow-forecast`, `rocky-mountains-snow-forecast`, `japan-snow-forecast`, textes relus par l'utilisateur) ; lot R5b (2026-11-01) : 25 pages (+ `deforestation-map`, `amazon-deforestation-map`, `borneo-deforestation-map`, `congo-basin-deforestation-map`, textes relus par l'utilisateur) ; lot H (2026-12-05) : 31 pages (+ `north-pole-temperature` avec `pin`, `europe-temperature-map`, `global-wind-patterns` avec `sections` et `figure`, `scandinavia-`, `himalaya-`, `pyrenees-snow-forecast`) ; champs optionnels `sections`, `figure`, `pin` et `pageParagraphs` ; H1 de `arctic-temperature-map` et `europe-heatwave-map` resserrés (anti-cannibalisation) ; textes relus par l'utilisateur
      route.ts                    # pur : `pageForPath`, `pageDefaultsSearch` (couche ; vent allumé si `windForced` hors reduced-motion, éteint sur les autres pages d'entrée, défaut du site à l'accueil ; vue), `pageAfterLayerChange`, `searchForPageChange`, `searchForPageState` (une adresse par combinaison couche/vent), `searchWithShownView` ; lot R5a : `pageAfterModeChange` (changer de mode garde la page) ; lot R5b : `bootAwaitsForest` (le démarrage attend le jeu forêt seulement si `?layer=forest` après les défauts de la page) ; lot H (2026-12-05) : `pageAfterLayerChange` garde une page sans couche autre que `wind-map` quand on bascule le vent ; `pinReading`, `pagePinAction` (l'épingle de page remplace à l'arrivée, n'est levée qu'en quittant la page ; une épingle de ville n'est jamais levée)
    data/
      manifest.ts                # contrat manifeste `layers/forecast` v3 (lot E, 2026-09-27, remplace le schéma v2) : `parseForecast`, `Frame.valid_ms`, `ForecastEntry` (frise d'échéances par couche), `Grid`
      encoding.ts                # encode/decode linéaire et racine (miroir exact de pipeline/texture.py::quantize)
      sampling.ts                # sampleValue générique : lecture bilinéaire CPU, decode par couche (stride 1 canal R seul ou 4 RGBA) ; lot E (2026-09-27) : `ValueSource`/`sampleSource` mélangent deux échéances (A, B, facteur `f`) après décodage séparé — exact aussi en encodage racine
      loader.ts                  # ManifestLoader (manifeste v3, non réentrant, relit le manifeste `forecast`), `browserDeps` (délai 60 s sur `fetchBitmap`, spec lot E), `isRunStale` ; `LayerLoader` par couche retiré (lot E, remplacé par `data/frames.ts`)
      pixels.ts                  # bitmapPixels : ImageBitmap → RGBA nord en haut via canvas 2D réutilisé (null si impossible)
      blur.ts                    # blurRedChannel : flou gaussien séparable du canal R (bouclage en longitude, bornage en latitude, `flipRows` pour l’ordre texture), logique pure
      frames.ts                  # NOUVEAU lot E (2026-09-27) : échéances de la frise, canal R seul (1 Mo/échéance au lieu de 4) — `Limiter` (3 téléchargements simultanés, tiré par rang dans l'ordre voulu de chaque source, priorité à égalité de rang : la couche n'affame pas le vent), `FrameSet<T>` (jeu d'échéances par couche, `ensure`/`want`/`clear`, échecs journalisés, réessai après `RETRY_AFTER_MS`), `loadScalarFrame`/`loadWindFrame`, `CACHED_LAYERS`
    gpu/
      tier.ts                    # detectTier : faisceau d'indices (renderer, cœurs, UA, pixel ratio, ?tier=) ; 2026-10-03 : `isBrave` (`"brave" in navigator`) — le nombre de cœurs, brouillé par Brave, est ignoré
    tiles/                       # spec 3 : pyramide géodésique de tuiles (miroir TS de tiler/)
      grid.ts                    # miroir de tiler/grid.py : tileBounds, tileSpan, children, parent, tileKey, subRect
      manifest.ts                # lecture du manifeste JSON des tuiles (TilesManifest {sat, map}) ; lot R5b : `parseForestManifest` (`ForestManifest` : niveaux, bande tropicale, canaux, `yearBase`, seuil, replis) ; lot R5c : `ForestManifest.deep` (`DeepInfo` : URL de base, niveau max, catalogue, format `wtpk1`), absent → `null`
      index.ts                   # lecture de l'index binaire WTIX (isOcean par ancêtre le plus profond couvert)
      lod.ts                     # selectTiles (frustum, horizon, taille projetée en px CSS), mapStyleFor (MAP_FADE_START/END 1,20 → 1,14), ViewState
      loader.ts                  # chargeur de tuiles : priorité, concurrence par tier, tentatives, LRU par budget mémoire ; lot R5b : jeu `forest` (`ForestSource`, `configureForest`, `setForestOn` : requêtes annulées et textures rendues à l'extinction), `forestTileFor` (tuile bornée au niveau publié, `null` si vide à l'index : aucune 404), `forestTileUrl` ; lot R5c : `ForestSource.deep` (`DeepCatalog`) et `deepMaxLevel`, `forestTileFor(t, src)` (un seul niveau profond essayé : present → tuile, absent → null, pending → règle R2), `forestTileRequest` (URL + plage Range), `fetchBitmap(url, signal, range)` exige 206
      deep.ts                    # NOUVEAU lot R5c : `cellOf` (miroir de `tiler/pack.py`), `parseCatalog`, `parseDirectory`, `DeepCatalog` (catalogue chargé une fois, un répertoire par cellule lu en une Range de 16 + 16·count octets, `lookup` present/absent/pending, refroidissement 30 s après échec, délai 20 s, `onChange` → nouveau rendu)
      patch.ts                   # géométrie des patches (quadtree) avec jupes orientées vers l'extérieur, lonLatToVec3
      reader.ts                  # NOUVEAU lot R5b : `createTileReader` — texel exact de la tuile forêt la plus fine à l'index pour le tooltip (jamais interpolé) ; LRU 6 tuiles, 1 décodage à la fois + une seule demande en attente (la plus récente), cache négatif 10 s après un échec ; `browserDecodeTile` ; lot R5c : part de `tileAt(deepMaxLevel)`, tuiles profondes décodées par Range (clé `url#offset`)
    wind/                       # NOUVEAU (spec vent 2026-09-13) : simulation CPU du vent, indépendante du rendu
      sim.ts                      # WindSim : advection U/V, tampon slot-major [K][N][xyz] glissant (copyWithin), respawn (pickSphere), WIND_PROFILE par tier (high 5000/K9, low 1500/K5, `stride` 3 : la traînée ne glisse qu’un tick sur trois, la tête suit chaque tick ; P = 3 px/s par m/s — révisé le 2026-09-18) ; WindField `{ uv: Uint8Array entrelacé [u,v], grid, encU, encV }` (2 Mo) et `sampleUV` fusionné sans allocation (revue finale + vague de correction, `e4b4d6a`) remplacent deux appels `sampleValue` par particule/tick ; seuil d'horizon `isVisible` exact au rayon 1,002 (`73b3687`) ; lot E (2026-09-27) : `WindField.uvB?`/`f` (échéance B optionnelle et facteur de mélange, interpolés entre deux échéances comme les couches scalaires) ; le chargeur dédié `WindLoader` (module `wind/loader`) est retiré, les deux PNG U/V passent désormais par `data/frames.ts` ; 2026-10-03 : `WIND_PROFILE.particles` devient un plafond (8 500 high, 1 500 low), `windParticles(tier, w, h)` = `WIND_DENSITY` 0,0133 particule par px CSS² (ancien rendu téléphone en high : 5 000 sur 412 × 915), plancher 300, fixé au démarrage
      select.ts                   # pur : parseWindParam (`?wind=1|0`, défaut par tier, reduced-motion), withWindParam
      controller.ts               # WindController : step cadencé à TICK_MS (30 Hz), dt borné MAX_DT_S et égal au temps réellement consommé par le tick (le reste d'accumulateur est reporté sans être recompté, `a68d44b`), inscrit sur SceneHandle.onFrame seulement quand le vent est actif
    capture/                    # NOUVEAU 2026-10-03 (chantier audience ②, spec `2026-10-03-capture-design.md`) : image partageable + vue caméra dans l'URL
      naming.ts                   # pur : `captureWhen` (« Sat 3 Oct 2026, 13:24 UTC », UTC à la minute), `captureRun` (« NOAA GFS run 3 Oct 06Z »), `captureFileName` (nom `globelayers-<couche>-<AAAA-MM-JJ>-<HH>UTC`, extension PNG)
      privacy.ts                  # pur : `ViewGuard` — après « ma position », aucune vue écrite à ≤ 5° (`PRIVACY_RADIUS_DEG`, haversine) ; levée définitive hors du rayon ou à l'arrivée d'une ville
      compose.ts                  # pur : `composeCapture(input, measure)` → `DrawOp[]` en px d'image (étiquettes aux règles de `.label`, épingle et cartouche comme `#marker`/`#tooltip`, bandeau couche/légende/date/run/site) ; `bandHeight` = clamp(64, 0,12 × min, 120) px CSS × DPR, blocs empilés sous 600 px CSS ; `FONT_STACK` sans « sans-serif » (garde-fou anglais) ; lot R5a : `CaptureLayer.note` (« since … » dans la légende capturée) ; lot R5b : `CaptureLayer` Forest (deux barres côte à côte + crédit CC BY 4.0)
      paint.ts                    # exécute les `DrawOp` sur un canvas 2D (`save`/`restore` par ordre, halo = contour arrondi) ; repli `rect` sans `roundRect` (iOS < 16, Firefox < 112)
      capture.ts                  # `captureImage(scene, state)` : `renderer.render` puis `drawImage` du canvas WebGL dans la même tâche (pas de `preserveDrawingBuffer`), composition, `toBlob` PNG
      input.ts                    # NOUVEAU lot R5b : `captureRequest` (pur) — ce que capture la vue : couche météo (légende, run, instant), Forest (deux barres, crédit, instant présent) ou rien
      share.ts                    # `shareData`, `captureChoices` (`["share", "save"]` si tactile (`pointer: coarse`) ET `canShare({files})`, sinon `["save"]`), `shareImage` (`AbortError` → rien, autre rejet → enregistrement), `saveImage` (`<a download>` ; Android : `Download/`, visible dans la Galerie) ; environnement injectable (testé)
      view-url.ts                 # `attachViewUrl` : `lon`/`lat`/`d` écrits par `replaceState` 400 ms après le dernier mouvement caméra (comparé à chaque `onViewChange`), armé au premier `pointerdown`/`wheel`, jamais pendant un vol (`busy`), filtré par `ViewGuard`
    time/                       # NOUVEAU lot E (2026-09-27) : curseur temporel, logique pure (spec lot E §5.1)
      timeline.ts                  # `HOUR_MS`, `HORIZON_MS` (48 h), `framePair` (recherche binaire des deux échéances encadrant un instant + facteur de mélange `f`), `TimeRange`, `clampTime`, `snapToHour`, `resolvePair`, `loadOrder`, `nearestFrame`, `fallbackFrames` (repli sur l'échéance voisine) ; lot R5b : `TimelineHold`, `timelineAfterLayerChange` (frise masquée sous une couche tuiles, lecture reprise au retour)
      cursor.ts                    # `TimeCursor` : état live/fixed, lecture (`PLAY_RATE` 3 h de prévision par seconde réelle, `END_HOLD_MS` avant de reboucler vers le début de l'heure courante, `MAX_STEP_MS` borne l'avance par image), `buffering` si l'échéance voulue n'est pas encore chargée ; logique pure, l'heure et la disponibilité sont injectées
    geo/                        # lot C : chargement et paramètres des repères géographiques
      loader.ts                   # once (promesse mémorisée, succès comme échec), loadLabelSet (un seul des deux fichiers en échec n'empêche pas l'autre), loadRivers ; accès réseau injectés ; `GEO_VERSION` en `?v=` sur les trois URL (invalide le cache d'un jour quand les données changent)
      params.ts                   # pur : parseFlag / withFlag (`?labels=0|1`, `?rivers=0|1`, actifs par défaut) ; lot F : withView(search, lon, lat, d) réécrit `lon`/`lat`/`d` (vue partageable après un vol) ; 2026-10-03 : `withoutView` retire `lon`/`lat`/`d` (après « ma position »), toujours préfixé par `?` ; lot R5c : `d` écrit à 4 décimales (1,0105)
      wiring.ts                   # `wireGeo` (dépendances injectées, testable en Node) : deux interrupteurs, URL, chargement paresseux, création non réentrante des fleuves, écouteur de vue inactif éteint ; `setupGeo({ ui, scene, canvas, tier })` : assemblage de production (LabelsController, obstacles = `ui.panelRects()`, crochet dev `__worldtempGeo`) ; 2026-10-03 : `GeoHandle.labelSnapshot()` (étiquettes affichées, pour la capture)
    labels/                     # lot C : étiquettes villes/pays en DOM
      data.ts                     # parseurs stricts de places.json / countries.json (GeoDataError) + LabelSet (pays puis villes, vecteurs unité précalculés)
      select.ts                   # pur : paliers de zoom (CITY_TIERS, COUNTRY_TIERS), horizon + marge de limbe (LIMB_FRACTION 0,92), anti-chevauchement glouton par boîtes estimées, plafond (LABEL_CAP 60/30, × 2/3 sous 600 px), stabilité des déjà-affichées
      text.ts                     # labelValue : même lecture que le tooltip (sampleValue sur pixels bruts + format), null sous tooltipMin
      layer.ts                    # DOM seul : un div par étiquette, réserve réutilisée, fondu 150 ms, variante sombre (setDark) ; 2026-10-03 : `current()` (vues du dernier `render`) et `isDark()` pour la capture
      detail.ts                   # lot F (2026-09-26) : villes de détail GeoNames, `selectTiles({maxLevel: 5, k: 0})` sur la grille des tuiles image, actif sous d < 1,25 seulement ; 4 requêtes en parallèle, `AbortController`, LRU 64 tuiles, 404 = tuile vide mémorisée ; `DETAIL_BUDGET = 6000` réparti par tuile (villes les plus peuplées), vecteurs unité calculés une fois par tuile à l'arrivée, jamais à la fusion ; réseau et horloge injectés
      controller.ts               # cadence : re-sélection ≤ toutes les 100 ms (caméra ou taille changée), rattrapage à l'arrêt, valeurs en cache, repeinture seulement si la pose a changé ; ne demande jamais de rendu WebGL ; lot F : candidats = socle + villes des tuiles de détail visibles, `invalidate()` cadencée à l'arrivée d'une tuile (au plus une sélection par 100 ms)
    rivers/                     # lot C : fleuves
      data.ts                     # parseur de rivers.bin (WTRV) → segments 3D au rayon 1,001, subdivision > 2° le long du grand cercle, cumul par rang (RiversError)
    render/
      scene.ts                   # THREE.Scene/Camera/Renderer/OrbitControls (enableZoom = false, zoom délégué à controls/zoom.ts, enableRotate coupé pendant un pincement), rendu à la demande ; `onFrame(cb)` (spec vent) : rendu continu seulement si un abonné est actif, 0 draw call au repos conservé sinon ; boucle `loop()` isolée par callback (`try/catch`, `9458c3d`) : un tick de vent qui lève ne prive plus la frame du rendu ; 2026-10-03 : `setViewShift(px)` → `camera.setViewOffset` réappliqué à chaque `resize` (image remontée, mobile) ; lot R5c : `FOREST_MIN_DISTANCE` (1,0105), `setMinDistance`, `initialMinDistance(layer, hasDeep)`, `setInitialView(…, minDistance)`, `rotateSpeedFor(d)` (plancher dérivé de l'altitude Forest)
      view-shift.ts              # 2026-10-03 : pur — `globeShiftPx(h, freeTop, freeBottom)` place le centre du globe aux 42 % de l'espace libre entre le bandeau et les couches (`CENTER_FRACTION`), borné à ±15 % de la hauteur ; branché dans main.ts (mobile ≤ 600 px, ResizeObserver sur bandeau et couches)
      pick.ts                    # picking analytique sur la sphère unité : pickSphere, vec3ToLonLat, projectToScreen, ndcFromCanvas
      globe.ts                   # globe tuilé : quadtree de patches, un seul ShaderMaterial partagé + uniformsNeedUpdate par patch ; setIsoStep(step) (spec couches) ; lot E (2026-09-27) : `setLayer(a, w, h, b?, mix?)` fond entre deux échéances au GPU (b/mix optionnels, remplace la signature à deux textures du contrat v2) ; lot R5b : `setForestOn`, `setForestPalette` (LUT 256 × 2, canaux en `uForestChannels`, côté des tuiles), tuile forêt la plus fine publiée ou son ancêtre chargé par patch ; lot R5c : `FOREST_TIER_LEVEL` (high 9, low 8), `setForestMaxLevel` (sous Forest, subdivision jusqu'au niveau forêt ; carte/satellite lus sur l'ancêtre)
      colormap.ts                # buildLut(def, enc)/legendGradientCss(def, enc) génériques par couche (registre `layers/registry.ts`), LUT 256×1 sRGB ; 2026-10-03 : `legendStops(def, enc)` (arrêts 0–1 partagés par la légende CSS et la capture) ; `legendStopsCss(def, enc)` (arrêts sans orientation, pour `--stops`) ; lot R5b : `buildForestLut` (256 × 2 : couvert par octet, perte par année), `rangeStops`, `stopsCss`, `createLutTexture(lut, rows)`
      wind.ts                    # WindLayer : un Mesh de quads instanciés (un par segment de traînée, 2 px CSS + liseré), `aStart`/`aEnd` = le tampon slot-major de wind/sim.ts lu deux fois, décalé de N sommets (InstancedInterleavedBuffer, sans copie), uniforms viewport/largeur posés dans onBeforeRender, markDirty envoie le tampon entier
      frame-textures.ts          # NOUVEAU lot E (2026-09-27) : `FrameTextures`, deux `DataTexture` R8 fixes (mémoire GPU indépendante du nombre d'échéances) — `show(a, b?)` réutilise un emplacement déjà à la bonne clé (l'ancienne B redevient A sans recopie en lecture), données nord en haut recopiées sud en premier (même ordre que les anciens `ImageBitmap` `flipY`)
      shaders/patch.vert.glsl    # vertex shader par patch (remplace l'ancien vertex shader du globe, retiré en spec 3)
      shaders/patch.frag.glsl    # fragment shader : composition satellite/carte, bicubique Catmull-Rom 9 taps, hillshade, LUT, composition alpha par couche + isolignes (`isoline(t, spacing)`, spec couches) ; lot E (2026-09-27) : `uLayerA`/`uLayerB`/`uMix` — la seconde série de lectures est sautée si `uMix = 0` ; lot R5b : branche `uForestOn` (remplace la couche météo) — couvert par LUT, perte d'opacité = part perdue (R4), année lue au centre du texel au niveau 0 (`textureLod`), lacs relevés à la teinte d'océan profond (pixels satellite très sombres et non bleus, seuils mesurés, 2026-11-01)
      shaders/wind.vert.glsl     # élargit chaque segment en quad dans l’espace écran (segment nul → aire nulle), alpha dérivé de gl_InstanceID (k/(K−1) → (k+1)/(K−1))
      shaders/wind.frag.glsl     # blanc (satellite) / gris foncé (carte) selon uMapStyle, liseré de teinte opposée, bords anti-crénelés (smoothstep sur la distance à l’axe)
      rivers.ts                  # lot C : RiversLayer, quads instanciés statiques ; instanceCount = préfixe des rangs admis au zoom (RIVER_TIERS interpolés), dernier rang en fondu ; renderOrder 1 (vent 2)
      stars.ts                   # ciel étoilé procédural : `buildStarfield(count, seed)` déterministe (mulberry32, directions uniformes, luminosité en loi de puissance, ~1/5 d'étoiles teintées), `createStarsLayer(tier)` = `THREE.Points` 6 000 / 3 000, mélange additif dans la passe OPAQUE, renderOrder −1, sans profondeur ni frustum culling, `uPixelRatio` relu à chaque rendu
      shaders/stars.vert.glsl, shaders/stars.frag.glsl  # étoiles à l'infini : seule la rotation de la caméra s'applique (`mat3(viewMatrix)`), z de découpe à 0 ; point rond à bord doux
      halo.ts                    # halo d'atmosphère : coque de rayon 1,12 vue par sa face arrière (masquée par la profondeur du globe sauf l'anneau du limbe), mélange additif en passe transparente, `haloOpacity(d)` = fondu entre d = 1,6 et 1,15 (objet masqué de près), `setView(d)` appelé par `onViewChange`
      shaders/halo.vert.glsl, shaders/halo.frag.glsl  # lueur exponentielle en fonction du paramètre d'impact du rayon de vue (distance au centre), indépendante du maillage ; fondu au bord de la coque
      fly.ts                     # lot F (2026-09-26) : vol animé vers un lieu — direction interpolée par slerp, distance vers d = 1,15 avec une montée (`HUMP`) proportionnelle à l'angle parcouru, ease-in-out ~1,5 s ; toute interaction interrompt le vol ; saut direct sous `prefers-reduced-motion` ; lot R5c : `climbTarget(position, minDistance)`, `Flight.start(…, onArrive, onCancel?)`
      shaders/screen-quad.glsl   # lot C : fragment GLSL partagé vent/fleuves — élargissement d'un segment en quad dans l'espace écran (préfixé par concaténation des ?raw)
      shaders/rivers.vert.glsl   # lot C : horizon exact au rayon R, fondu du rang (uMaxRank flottant)
      shaders/rivers.frag.glsl   # lot C : bleu-cyan clair (satellite) / bleu soutenu (carte), bords anti-crénelés
    search/                     # NOUVEAU lot F (2026-09-26) : recherche de ville hors ligne
      normalize.ts                # MIROIR de `tools/geonames.py::normalize`/`prefix_of` (cas partagés `tests/fixtures/geo_normalize_cases.json`) : NFD, sans diacritiques, minuscules, ponctuation → espace
      index.ts                    # CitySearch : télécharge `geo/search/{pp}.json` (une fois par préfixe, cache mémoire), filtre par clé commençant par la saisie — résultats des clés primaires d'abord, puis alternatives seules, 8 au plus ; resultLabel
      model.ts                    # SearchModel : élément actif, navigation clavier, ticket de requête (une frappe plus récente annule un résultat périmé) — logique pure
      ui.ts                       # DOM du champ dépliable (loupe ou `/`, Échap), ARIA combobox/listbox, messages « No matches »/« Search unavailable » toujours rendus (`role=status`)
    ui/
      layers-menu.ts              # NOUVEAU : createLayersMenu, radiogroup DOM des 7 couches + Aucune, tabindex roulant, disponibilité
      toggle.ts                   # lot C : createToggle générique (role="switch"), remplace l'ancien interrupteur propre au vent ; désactivé = aria-checked false + titre d'indisponibilité, titre d'origine rendu à la réactivation
      about.ts                    # lot D : createAbout(dialog, open, close) — renommé `createDialog` au lot G (sert aussi « Read more » et le tiroir) — `<dialog>` natif en modal, fermeture par bouton, fond et Échap ; le texte vit dans index.html
      format.ts                  # lot D : formats anglais via STRINGS (`en-GB` 24 h, point décimal, `2 h 14 min ago`, `Wind 23 km/h NW`) ; legendTicks(def, encoding), formatTemperature déplacée dans registry ; `formatWind(u, v)`/`windDirection`/`compassPoint` (rose 16 points, spec vent §10) ; lot E (2026-09-27) : `formatBanner(entry, nowMs)` = « source · run HH:MM UTC · updated … ago » (l'instant choisi ne vit plus dans le bandeau, écart assumé à la spec §7.1, §5), `formatWhen(t, timeZone?)` (formateurs `Intl` mis en cache par fuseau, appelé à chaque image en lecture), `formatOffset`, `timelineLabel(t, nowMs, live, tz?)` (libellé de la frise, porte l'instant choisi) ; lot R5a : `formatSnow` (cm puis m), `legendName`, `legendTitle`, `legendNote` ; lot R5b : `forestLegend` (deux barres), ligne Forest du tooltip ; lot H (2026-12-05) : `pinLine(name, value, mode)`, `liveLineText` (null sans `pin`, si la couche affichée n'est pas celle de la page, ou valeur non finie)
      overlay.ts                 # createOverlay : bandeau, statut, légende par couche (plus de bouton filtre unique), repliage mobile ; exporte byId ; `layersMenu`/`windToggle` remplacent l'ancien `controls` unique (spec vent §9) ; `panelRects()` (rectangles des panneaux visibles, évités par les étiquettes) et `onLayoutChange(cb)` (repli/dépli) ; lot E (2026-09-27) : `timeline` dans `byId`, repli mobile étend `aria-controls` à `timeline` ; 2026-10-03 : légende en variables CSS (`--stops`, `--pct`), titre découpé `.name`/`.unit`/`.iso` (mobile : unité seule) ; lot R5a : `setLegend(..., note)`, `#layer-modes` dans `panelRects` ; lot R5b : légende Forest double (`forestLegendHtml`, horizontale sur ordinateur, verticale côte à côte sur mobile), crédit Hansen dans `#attribution`, texte jamais injecté en balisage
      modes.ts                    # NOUVEAU lot R5a (2026-10-31) : `createModeSwitch(container, onPick)` — radiogroup « Snowfall | Depth » sous la légende, affiché quand la couche a des modes
      timeline.ts                 # NOUVEAU lot E (2026-09-27) : frise temporelle, DOM seul (spec lot E §7.1) — `createTimeline(els, handlers)`, `render(s)` réécrit le DOM seulement si l'état a changé (pas d'écriture à chaque image sans changement), `seek`/`toggle`/`goLive`/`interact` (premier contact = déclenche le préchargement) ; validée dans le navigateur, testée sans DOM (Vitest)
      tooltip.ts                 # TapDetector, placeTooltip, createTooltip : setData(def, pixels, grid, encoding), une lecture {lon, lat} projetée à chaque rendu, aria-live selon le mode ; NOUVEAU setWind(field) ajoute une 2ᵉ ligne « Vent … » (spec vent §10) ; lot F : nom du lieu affiché, tooltip épinglé à l'arrivée d'un vol non écrasé par le survol souris (un clic sur le globe lève l'épingle) ; 2026-10-03 : `Reading.origin` (`user`/`city`/`locate`) et `pinned()` (épingle visible pour la capture, `null` pour « ma position » ou hors écran) ; lot R5b : ligne Forest (perte avant couvert, rien sur tuile vide) servie par le lecteur de tuiles ; lot H (2026-12-05) : `origin: "page"` (capturée comme une ville), `pinOrigin()`
      locate.ts                   # lot F (2026-09-26) : « ma position » — `navigator.geolocation.getCurrentPosition` (`enableHighAccuracy: false`, `timeout` 10 s, `maximumAge` 10 min), position jamais envoyée ni stockée, réseau/API injectés
      summary.ts                  # lot G : résumé sous le bandeau — `createSummary(storage, navigate)` → `show(page, notice)` (titre, meta description, canonical, avis reduced-motion dans `p#summary-notice` hors du clamp mobile), `reveal()`, `onLayout(cb)` ; masquage mémorisé (`globelayers.summaryHidden`, localStorage sous try/catch) ; liens liés de « Read more » interceptés ; lot H (2026-12-05) : `setLive(text)` → `p#summary-live` après `#summary-text`, effacé par `show()`, DOM écrit seulement si le texte change
      drawer.ts                   # lot G : tiroir ☰ (`<dialog>` glissant depuis la gauche) — `shouldIntercept(e, href, origin)` (Ctrl/Maj/Méta/clic milieu laissés au navigateur), `createDrawer({ navigate, openAbout, revealSummary })` → `setCurrent(page)` (`aria-current`)
      capture-menu.ts             # 2026-10-03 : `createCaptureMenu(els).choose()` → `"share"` / `"save"` / `null` (Échap, toucher hors du menu) ; texte des boutons dans index.html
  tests/
    fixtures.ts                  # lot E (2026-09-27) : FORECAST (manifeste de test v3, frise d'échéances, même contrat que le pipeline), WIND_FORECAST (vent v3, hors de FORECAST pour ne pas changer les comptes des autres suites) — remplacent l'ancien SAMPLE v2
    manifest.test.ts             # parseForecast v3 (strict, frise d'échéances, rejet v2) — lot E (2026-09-27), remplace la suite v2
    encoding.test.ts             # NOUVEAU : encode/decode, table de cas partagée avec pytest (demi-entiers)
    registry.test.ts             # NOUVEAU : LayerDef des 7 couches, ordre du menu ; lot R5a : couches neige, dernier arrêt Depth = 1000
    select.test.ts               # NOUVEAU : orderedLayers, parseLayerParam, withLayerParam ; lot R5a : modes de couche, `menuEntries`, `failureFallback`
    modes.test.ts                # NOUVEAU lot R5a : sélecteur de mode (faux DOM) — rendu, choix, clavier, masquage
    cache.test.ts                # NOUVEAU : LRU de 2 (éviction, réactivation, dispose)
    sampling.test.ts
    colormap.test.ts
    tier.test.ts
    loader.test.ts               # ManifestLoader (non réentrance, dont le correctif `b63c9d2`), isRunStale ; `LayerLoader` retiré (lot E, 2026-09-27)
    frames.test.ts                # NOUVEAU lot E (2026-09-27) : Limiter (tirage par rang, erreurs journalisées, running revient à 0), FrameSet (ensure/dispose, garde de réentrance, éviction prise pour un échec seulement si activeId a changé)
    frame-textures.test.ts        # NOUVEAU lot E (2026-09-27) : FrameTextures — réutilisation d'un emplacement déjà à la bonne clé, ancienne B → A sans recopie, orientation nord en haut
    time-cursor.test.ts           # NOUVEAU lot E (2026-09-27) : TimeCursor — live/fixed, lecture bornée par MAX_DT_S, boucle vers range.start en fin de frise, buffering
    time-timeline.test.ts         # NOUVEAU lot E (2026-09-27) : framePair (recherche binaire, bornes clampées), snapToHour, resolvePair, loadOrder, fallbackFrames
    format.test.ts
    tiles-grid.test.ts            # miroir des nombres de contrôle de tiler/grid.py
    tiles-manifest.test.ts
    tiles-index.test.ts
    tiles-patch.test.ts           # dont l'orientation des jupes
    tiles-lod.test.ts
    tiles-loader.test.ts          # concurrence, éviction LRU, isOcean clampé
    tiles-globe.test.ts  # lot R5b : uniforms et branche Forest du shader (année au centre du texel, poids des lacs sur pixels Blue Marble mesurés)
    forest-reader.test.ts         # NOUVEAU lot R5b : lecteur du tooltip — tuile la plus fine, texel exact, tuile vide, file d'une demande, cache négatif, reset
    deep.test.ts                  # NOUVEAU lot R5c : `cellOf`, catalogue, répertoire, `DeepCatalog` (une seule lecture, absent, refroidissement), `forestTileFor` profond (present/pending/absent, profil low), manifeste `deep` sur la fixture R2
    deep-camera.test.ts           # NOUVEAU lot R5c : `FOREST_MIN_DISTANCE`, `initialMinDistance`, `climbTarget`, `rotateSpeedFor`
    capture-input.test.ts         # NOUVEAU lot R5b : `captureRequest` (météo, Forest, rien)
    pick.test.ts                  # rayon → sphère, inverse de lonLatToVec3, horizon
    zoom.test.ts                  # courbe (35 crans), pincement, PinchTracker, keepAnchor, convergence d'ancre (< 0,5 px)
    pixels.test.ts
    blur.test.ts                  # blurRedChannel : σ = 0 identité, champ uniforme stable, masse conservée, bouclage en longitude, flipRows
    tooltip.test.ts               # TapDetector, placeTooltip ; `pinned()` (2026-10-03) ; lot H (2026-12-05) : `pinOrigin`, épingle de page capturée
    wind-sim.test.ts              # NOUVEAU : advection exacte pour u = 0, dérive bornée, spawn/respawn ; tolérances Float32 (T6, `toBeCloseTo(RADIUS, 6)`) et vitesse représentable 8 bits (v = 12) ; `sampleUV` accordé à 1e-9 avec `sampleValue` sur le même maillage cellulaire, seuil d'horizon exact au rayon 1,002
    wind-select.test.ts           # NOUVEAU : parseWindParam (défaut par tier, reduced-motion), withWindParam
    wind-layer.test.ts            # WindLayer : instances N·(K−1), aStart/aEnd sur le même tampon décalés de 3N, uniforms N/K, onBeforeRender (viewport, largeur × pixel ratio), garde de taille
    wind-controller.test.ts       # NOUVEAU : WindController, cadence 30 Hz, dt borné MAX_DT_S ; Σ dt ≤ temps écoulé (reste d'accumulateur non recompté, `a68d44b`)
    toggle.test.ts                # lot C : interrupteur générique sur faux bouton (Vitest sans DOM)
    geo-params.test.ts            # lot C : parseFlag / withFlag ; `withoutView`
    capture-naming.test.ts        # 2026-10-03 : dates UTC, run, noms de fichier
    capture-privacy.test.ts       # 2026-10-03 : distance haversine, rayon 5°, levée, antiméridien, pôle
    capture-compose.test.ts       # 2026-10-03 : bandeau paysage/portrait empilé/sans couche, étiquettes × DPR (clair/sombre), épingle et cartouche — attendus calculés à la main
    capture-share.test.ts         # 2026-10-03 : `captureChoices` (tactile/ordinateur/API absente), `saveImage`, `shareImage` (annulation, NotAllowedError → enregistrement)
    capture-menu.test.ts          # 2026-10-03 : choix Share/Save, fermeture par Échap et toucher extérieur, écouteurs retirés (faux DOM)
    capture-paint.test.ts         # 2026-10-03 : repli sans `roundRect` (faux contexte 2D)
    capture-view-url.test.ts      # 2026-10-03 : écriture au repos, rien sans geste ni pendant le vent animé, garde « ma position », rien pendant un vol
    view-shift.test.ts            # 2026-10-03 : décalage du globe (centré, négatif, bornes, entrées incohérentes)
    geo-loader.test.ts            # lot C : once, échec partiel des étiquettes, binaire invalide
    geo-wiring.test.ts            # dette n° 42 : wireGeo — URL, chargement paresseux, bascule pendant le téléchargement, réentrance I1, échecs, écouteur de vue éteint
    stars.test.ts                 # ciel étoilé : déterminisme, vecteurs unité, 8 octants, bornes et loi de luminosité, passe opaque avant le globe, pixel ratio
    halo.test.ts                  # halo : fondu monotone éteint avant l'entrée de la caméra dans la coque, face arrière, passe transparente après le globe, setView masque l'objet de près
    english.test.ts               # lot D : garde-fou « rien de français n'est livré » — littéraux de tout src/ (commentaires exclus), index.html, 4 fichiers texte de public/, 7 shaders après retrait des commentaires ; lettres accentuées + liste de mots en mots entiers
    seo.test.ts                   # lot D : balises du <head>, JSON-LD, robots, sitemap = canonical, manifeste, _headers, texte About dans le HTML initial, en-têtes de og.jpg (1200 × 630, ≤ 150 Ko) et de l'icône (180 × 180) ; lot G : sitemap rendu (17 URLs), `_headers` par page et `/og/*`, image de chaque page (1200 × 630, ≤ 150 Ko) ; lot H (2026-12-05) : `/figures/*` en cache, SVG < 30 000 octets sans script ni lien externe
    pages-registry.test.ts, pages-route.test.ts, pages-render.test.ts  # lot G : registre (slugs, longueurs, couches citées, vent forcé, vues bornées, liens liés), routage pur (démarrage, bascule, adresse, vue gardée), rendu HTML (idempotence de l'accueil, métas, JSON-LD, échappement, tiroir) ; lot H (2026-12-05) : comptes 31/11/19, champs optionnels, 600–1 100 mots avec sections, rendu identique sans nouveaux champs, garde du vent, `pagePinAction`
    summary.test.ts, drawer.test.ts  # lot G : masquage mémorisé, stockage indisponible, interception des clics (faux DOM) ; lot H (2026-12-05) : `liveLineText`
    about.test.ts, beacon.test.ts, glsl-strip.test.ts  # lot D : dialog sur faux éléments ; jeton vide/valide/hostile et injection ; retrait des commentaires + test de câblage `?raw`
    node-shims.d.ts               # lot D : déclarations minimales node:fs / node:path / __dirname (pas de @types/node) ; lot F : surcharge `readdirSync` avec `withFileTypes`
    labels-data.test.ts           # lot C : parseurs (7 refus), LabelSet
    labels-select.test.ts         # lot C : paliers, horizon sans projection, marge de limbe, chevauchement, plafond, stabilité
    labels-text.test.ts           # lot C : valeur, nom seul (aucune couche, sous tooltipMin)
    labels-layer.test.ts          # lot C : faux DOM minimal écrit dans le test — un div recyclé ne garde pas la valeur précédente ; `current`/`isDark` (2026-10-03)
    labels-controller.test.ts     # lot C : cadence 100 ms, rattrapage (dont rattrapage périmé), redimensionnement, setDark, pas de repeinture à pose inchangée
    rivers-fixture.ts             # lot C : encodeRivers, helper partagé, volontairement hors des fichiers de test pour ne pas rejouer ses describe chez l'importeur
    rivers-data.test.ts           # lot C : WTRV valide/invalide (8 refus), subdivision, cumul par rang, antiméridien (angle mesuré par la corde)
    rivers-layer.test.ts          # lot C : riverMaxRank, instanceCount par zoom, uniforms, fragment partagé
    labels-detail.test.ts         # lot F : tuiles demandées selon d/vue/bouton Labels, LRU, annulation, 404 → vide, réessai, budget de 6 000 réparti par tuile, fusion avec le socle, relance à l'arrivée d'une tuile
    search-normalize.test.ts      # lot F : mêmes cas que `tests/fixtures/geo_normalize_cases.json` (pytest)
    search-index.test.ts          # lot F : choix du fichier de préfixe, filtrage/tri/limite à 8, clés primaires puis alternatives, annulation d'une requête périmée
    search-model.test.ts          # lot F : navigation clavier, élément actif, ticket de requête
    fly.test.ts                   # lot F : interpolation du vol (début, fin, montée aux antipodes), interruption par toute interaction, reduced-motion
    locate.test.ts                 # lot F : succès, refus, indisponibilité, délai dépassé — API geolocation injectée
```

## 4. Architecture & principe directeur

**Principe directeur : tout ce qui est cher se fait hors ligne, tout ce qui est
vivant se fait sur GPU.**

```
NOAA NOMADS ──(cron horaire)──> pipeline Python ──> PNG gris + metadata.json
                                                            │
                                                    fichiers statiques + CDN
                                                            │
                                                            v
                              navigateur ── Three.js ── shaders GLSL ── globe
```

Trois conséquences qui structurent tout le reste :

- **Aucun serveur applicatif.** Le pipeline dépose des fichiers, le front les
  lit. Rien entre les deux, donc rien à opérer ni à mettre à l'échelle.
- **La température voyage en niveaux de gris**, décodée dans le fragment shader
  sur une plage fixe. Le GPU fait la colorisation, l'interpolation et le
  hillshading ; le CPU ne touche jamais un pixel de heatmap (sauf le canvas 2D de
  lecture du tooltip, Phase 6).
- **La géométrie est figée au démarrage** selon le tier GPU détecté. Aucune
  régénération pendant la navigation.

L'arbre des phases et leurs critères d'acceptation : `docs/PLAN.md`.

## 5. Décisions de développement (quoi + pourquoi)

| Décision | Pourquoi |
|---|---|
| **Plage de température FIXE [-90 °C, +60 °C]**, encodée 8 bits (`pixel = (T+90)/150*255`) | Une plage dynamique obligerait le shader à lire des métadonnées par frame. La plage fixe couvre les records mondiaux (Vostok ≈ -89 °C, Vallée de la Mort ≈ +57 °C) au prix de ~0,59 °C par niveau. **Source de vérité unique**, à recopier avec commentaire croisé dans `grib_to_texture.py`, les shaders et `colormap.js`. « *— supplantée le 2026-08-30 : `encoding` voyage dans `latest.json`, voir plus bas.* » |
| **ShaderMaterial custom dès la Phase 2**, même trivial | Tout le projet finit dans ces shaders. Partir d'un matériau standard imposerait une migration au moment précis où la scène devient complexe. |
| **Colormap en LUT 1D (texture 256 × 1)**, pas de rampe codée en dur | Changer de palette sans toucher au shader, et une seule source de vérité entre le rendu et la légende. |
| **Arrêts de couleur concentrés entre -45 °C et +45 °C** | 99 % des pixels y vivent. Une rampe linéaire sur toute la plage rendrait la carte terne au quotidien pour couvrir des extrêmes qui n'apparaissent presque jamais. |
| **Le tier `low` est un citoyen de première classe**, testé régulièrement via `?tier=low` | Un fallback qu'on ne regarde jamais se dégrade en silence. La normal map est conservée en `low` : c'est elle, pas la densité de maillage, qui porte la qualité perçue. |
| **Détection GPU par faisceau d'indices**, jamais un seul signal | `WEBGL_debug_renderer_info` est souvent masqué, `hardwareConcurrency` ment sur mobile, le micro-benchmark coûte des frames. Aucun n'est fiable seul ; le paramètre d'URL permet de forcer pour tester. |
| **Le pipeline ne casse jamais le site** : sur échec NOMADS, la dernière texture valide reste en place | Une panne côté fournisseur ne doit pas se voir côté visiteur. Écriture atomique (temporaire + rename) et idempotence pour la même raison. |
| **Ordre strict des phases**, critères d'acceptation validés visuellement avant de continuer | Le rendu 3D se débogue mal en couches empilées : un artefact de la Phase 4 est indiscernable d'un artefact de la Phase 5 si les deux arrivent ensemble. |
| **`history_check` en Python stdlib**, pas en TypeScript *(2026-08-29)* | Le portage TS depuis le projet d'origine imposait un `package.json` + `node_modules` à la RACINE (tsx, typescript, vitest) juste pour vérifier un document — en plus du `node_modules` de `web/`. La version stdlib tourne sur un dépôt nu, et Python est déjà la Phase 1. |
| **Le plan web n'est pas exécuté tel quel : brainstorming → spec → plan réécrit** *(2026-08-29)* | `docs/PLAN.md` vient d'une session web Claude, sans passer par le workflow superpowers. L'utilisateur veut le chemin complet (questions, approches, design, spec, writing-plans) avant tout code. Le plan initial reste la référence produit, pas la feuille de route d'implémentation. |
| **Deux specs : pipeline d'abord, globe ensuite** *(2026-08-29)* | Deux sous-systèmes indépendants reliés par un seul contrat (PNG 1440 × 721 + `metadata.json`). Le contrat est figé dans la spec pipeline ; le globe peut démarrer sur une texture factice. |
| **Pipeline sur GitHub Actions, données sur Cloudflare R2, site sur Cloudflare Pages** *(2026-08-29)* | Zéro serveur à maintenir, rien à installer sur le PC de dev. R2 plutôt que commit horaire (dépôt gonflerait de ~4 Go/an) ou GitHub Pages (cache non configurable). Rétention : **dernière texture valide seulement** (`latest.png` + `latest.json` écrasés) — YAGNI, un historique s'ajoutera plus tard si un curseur temporel est voulu. |
| **Approche A : décodage GRIB isolé derrière un adaptateur, tout le reste en fonctions pures** *(2026-08-29)* | `eccodeslib` n'a aucune roue Windows (vérifié sur PyPI 2.48.0.26) ; le dev local est un venv Windows sans Docker. Donc `decode_grib()` est le seul code non testable localement : testé sur Actions, `skipUnless` en local. Sélection du run, roll, K→°C, normalisation, écriture atomique, upload : pures, testées sur `numpy`. Bonus : le GRIB devient un détail d'entrée remplaçable (NODD/S3). |
| **Les dossiers surveillés par le contrôle sont dérivés de `git ls-files`**, pas du disque | Le gitignoré (`node_modules/`, `.venv/`, `web/public/data/`) n'est jamais réclamé au document, et une racine encore vide ne produit aucun bruit. La version d'origine lisait le disque et devait exclure des dossiers en dur. |
| **Prévision valide à l'heure courante** (run R + échéance fh tel que R+fh ≈ heure courante, délai de disponibilité 3 h 30, 4 candidats testés) plutôt que l'analyse f000 du dernier run *(2026-08-30)* | `valid_time` reste proche de l'heure réelle et la carte change visiblement à chaque cron horaire. f000 du dernier run disponible aurait 4 à 9 h de retard : le cron horaire tournerait pour rien la plupart du temps. |
| **Contrat de données étendu : `encoding` et `grid` portés par `latest.json`**, le front ne recopie aucune constante *(2026-08-30)* | Résout **par construction** la dette n° 3 (triple duplication Python/GLSL/JS de la plage d'encodage, §8) : une seule source de vérité, côté pipeline, lue à l'exécution plutôt que recopiée à la main. |
| **Mise en place R2 par API via le plugin Claude Code `cloudflare@cloudflare`** (bucket, `r2.dev`, CORS), **token R2 de type *Account* créé au dashboard** *(2026-09-02)* | L'OAuth du MCP Cloudflare n'a pas le droit « API Tokens » (erreur 9109) : le token passe par le dashboard, ce qui garde le secret hors du chat. Token *Account* plutôt que *User* : survit aux changements du compte utilisateur, recommandé pour la CI. Nom `worldtemp-github-actions`, permission Object Read & Write restreinte au bucket. Secrets posés côté PC par `Get-Clipboard \| gh secret set …` (rien de tapé, rien dans l'historique). |
| **Idempotence via `get_object` S3** (mêmes secrets R2 que la publication) plutôt que l'URL publique du bucket *(2026-08-30)* | Évite un 5ᵉ secret GitHub rien que pour lire ce qu'on vient d'écrire. |
| **Repo passé public le 2026-08-30** | Minutes GitHub Actions illimitées sur dépôt public ; le cron horaire consomme environ 1 500 min/mois, au-dessus du quota gratuit de 2 000 min d'un dépôt privé une fois `pipeline.yml` et `test.yml` cumulés. |
| **429 NOMADS traité comme erreur transitoire (retry)**, ajouté en revue *(2026-08-30)* | Un run/échéance pas encore prêt répond parfois 429 avant le 200 ; le traiter comme une panne définitive ferait échouer des runs qui auraient réussi à la tentative suivante. |
| **`if: always()` sur l'étape dry-run de `test.yml`** *(2026-08-30)* | L'artefact `out/` du dry-run est l'outil de diagnostic principal en cas d'échec (PNG produit, visible sans repasser par R2) : il doit exister même quand une étape précédente (tests ou `history_check`) tombe, sinon le diagnostic manque justement quand il sert le plus. |
| **Cloudflare Workers Static Assets plutôt que Cloudflare Pages** *(2026-09-02)* | Cloudflare recommande Workers pour tout nouveau projet depuis 2026 ; Pages est gelé. `wrangler.jsonc` déclare un Worker sans script, uniquement des assets (`./dist`). Déploiement par le job `deploy` de `test.yml`, après `test` et `web`, sur push `master` seulement. |
| **TypeScript plutôt que JavaScript** pour le frontend *(2026-09-02)* | Le contrat `latest.json` (schéma pipeline) et les signatures inter-modules (`heatmapUv`, `decideTier`, `DataLoader`…) se prêtent à un typage strict ; `tsconfig.json` en `strict` + `noUncheckedIndexedAccess`. |
| **Un seul `ShaderMaterial` custom dès le premier commit du globe**, plutôt qu'un matériau standard puis migration | Le relief/hillshading (spec 3, dette n° 4) s'ajoutera dans le même shader sans réécrire le pipeline de rendu ni la scène. |
| **Blue Marble NASA 4K committée sous `web/public/textures/`, pas sous `web/public/assets/`** *(2026-09-02)* | `_headers` donne aux fichiers hachés de `assets/` un cache `immutable` 1 an ; la texture, servie sous un nom stable, doit rester invalidable (`_headers` : `/textures/*` → `max-age=86400`). La loger sous `assets/` la figerait derrière un cache qu'on ne peut pas casser sans renommer le fichier. |
| **LUT de couleur en `SRGBColorSpace` `DataTexture`** *(2026-09-02)* | Le GPU décode alors la LUT en linéaire avant le mélange avec la heatmap dans le shader, au lieu de mélanger des octets sRGB bruts — évite un dégradé de légende visuellement différent du rendu 3D. |
| **Heatmap chargée en `ImageBitmap` avec `imageOrientation: "flipY"`** *(2026-09-02)* | Three.js ignore l'option `flipY` d'une `THREE.Texture` quand la source est un `ImageBitmap` ; l'orientation doit donc être corrigée en amont, au décodage. |
| **Rendu à la demande** (la boucle `requestAnimationFrame` ne dessine que sur mouvement des contrôles ou `requestRender()` explicite), pas une boucle continue *(2026-09-02)* | Le globe est une scène statique entre deux interactions (pas d'animation permanente) : dessiner en continu gâche batterie et GPU sur mobile pour rien. |
| **Pas de micro-benchmark GPU** pour choisir le tier ; ordre de priorité URL (`?tier=`) → nom du renderer WebGL → faisceau d'indices heuristique (§5 ligne « détection GPU ») *(2026-09-02)* | Un micro-benchmark coûte des frames au démarrage et son résultat varie avec la charge du moment ; le faisceau d'indices est immédiat et suffisant, le paramètre d'URL couvre les cas où il se trompe. |
| **`DataLoader.refresh()` non réentrant** : une promesse en vol est partagée plutôt que de relancer un fetch *(2026-09-02, trouvé en revue, §6)* | L'intervalle de 15 min et l'écouteur `visibilitychange` peuvent se déclencher au même instant ; sans garde, deux fetch concurrents pour la même donnée. |
| **Vitest réservé à la logique pure**, le rendu WebGL validé à l'œil et via Chrome DevTools MCP par les sous-agents d'implémentation *(2026-09-02)* | Un canvas WebGL ne s'assert pas utilement en test unitaire ; les 59 tests couvrent `metadata`, `sampling`, `colormap`, `tier`, `loader`, `format` (logique déterministe), pas la scène Three.js elle-même. |
| **`encoding` et `grid` lus depuis les métadonnées publiées par le pipeline côté front**, aucune constante recopiée *(2026-09-02)* | Honore côté front la dette n° 3 (§8), déjà résolue côté pipeline le 2026-08-30 : source de vérité unique, des deux côtés du contrat. |
| **Pyramide géodésique de tuiles 512 px, niveaux 0–8 pour `map`, 0–5 pour `sat`** *(2026-09-05)* | 512 px équilibre nombre de tuiles et poids réseau ; niveau 8 = zoom Normandie sans pixel visible (critère 2), niveau 5 suffit pour la Blue Marble (moins de détail utile que le relief/heatmap). |
| **Trois canaux de données par tuile `map` (R = hillshade, G = masque terre, B = frontières)**, un seul fichier PNG par tuile | Un seul fetch réseau par tuile porte tout ce dont le shader a besoin (relief + terre/mer + tracé des frontières), au lieu de trois requêtes. |
| **Index binaire `WTIX`** (bitmap y-majeur, 1 bit/tuile, LSB-first, arrondi à l'octet, jusqu'au niveau max de `map`) plutôt qu'un `HEAD` réseau par tuile | Savoir qu'une tuile est intégralement océan (donc non écrite, §5 ligne suivante) sans un aller-retour HTTP par tuile candidate — décisif pour la sélection LOD qui teste des dizaines de tuiles par frame. |
| **Tuiles `map` entièrement océan non écrites sur R2** | La majorité des tuiles aux niveaux fins sont de l'océan pur (aucune variation) : les omettre économise l'essentiel des 70 161 tuiles `map` et du volume R2 ; l'absence est distinguée d'un échec réseau par l'index WTIX, pas par un 404 interprété à la volée. |
| **Niveau 0 de `map` assemblé à part par le job `index`** (`build_level0`), pas généré comme les autres niveaux | Une tuile de niveau 0 (hémisphère entier) chevauche 4 dalles GEBCO à la fois ; l'assembler après coup à partir des blocs déjà découpés évite de retélécharger/recouper une géométrie différente juste pour ce niveau. |
| **Globe tuilé en quadtree de patches, un seul `ShaderMaterial` partagé entre tous les patches**, uniforms réécrits par patch (`uniformsNeedUpdate = true`) avant chaque tirage | Un matériau par patch multiplierait les compilations de shader et les changements d'état GPU ; le partage impose en contrepartie de repousser explicitement les uniforms au GPU à chaque patch, faute de quoi tous les patches affichent les données du dernier tracé (bug trouvé en revue, §6). |
| **Repli sur l'ancêtre** quand la tuile exacte n'est pas encore chargée (patch affiché avec la texture du parent recadrée via `subRect`), plutôt qu'un patch vide | Évite un trou visible pendant le chargement progressif ; le contenu est visuellement correct en moins précis, jamais absent. |
| **Filtrage bicubique Catmull-Rom en 9 prélèvements bilinéaires**, coordonnées en texels (`patch.frag.glsl`) | Élimine les losanges de l'interpolation bilinéaire native sur la heatmap au zoom maximal (critère 4) ; 9 taps bilinéaires reproduit un noyau 4×4 à moitié moins de textures lues qu'un Catmull-Rom naïf en 16 prélèvements ponctuels. |
| **Bouton « Température » qui remplace l'opacité par un binaire filtre on/off** (`uMapStyle` 0 ↔ 1, fondu linéaire piloté par la distance caméra, pas par l'utilisateur) | Un slider d'opacité laisse l'utilisateur choisir un mélange à mi-chemin en permanence, où le biais de perception (Sahara semblant plus chaud que l'Europe à cause de la texture satellite claire, §11 audit Ventusky de la spec) reste actif ; un binaire force soit la lecture pure de la température (LUT seule), soit la carte, jamais les deux mélangés par choix utilisateur. |
| **Hillshade GDAL sans exagération verticale** (`-alt 30`, pas de `-z`), `-s 111120` pour la conversion degrés→mètres | Une exagération (`-z` > 1) avait été ajoutée en cours d'exécution pour faire passer une fixture de test plate, puis rejetée (§6) : elle aurait saturé le relief réel en production. `-s 111120` convertit la résolution angulaire de GEBCO en mètres, faute de quoi le calcul de pente serait faux d'un facteur ~111 000. |
| **`zoomToCursor` retiré** (caméra centrée uniquement, pas de zoom vers le point sous le curseur) | `OrbitControls` avec `screenSpacePanning` déplace la cible pendant un zoom vers le curseur, ce qui invalide la garde de distance à l'origine (1,042) censée fixer l'altitude minimale ; reporté à la spec 4 plutôt que réimplémenté avec une cible fixe recalculée. |
| **Sélection LOD basée sur la hauteur CSS du canvas (`canvas.clientHeight`)**, pas la hauteur framebuffer | Choix de budget : sur un écran à `devicePixelRatio` élevé, éviter de charger le niveau le plus fin juste parce que le framebuffer est physiquement grand. Conséquence assumée et vérifiée (T17) : le niveau 8 n'est atteint qu'à partir d'environ 1200 px CSS de haut, donc invisible sur un portable 1280 × 800 aussi bien en tier `high` qu'en `low`. |
| **`mapStyleFor` avec le dénominateur `(1,25 − 1,12)`** plutôt que le littéral `0,13` | Mêmes constantes que la spec, mais écrites comme différence pour éviter un écart de précision IEEE-754 à la borne du fondu (ruling de revue, coût nul si faux). |
| **`isOcean` clampé à la profondeur de l'index WTIX** (retombe sur l'ancêtre le plus profond réellement couvert par l'index, pas sur `false` par défaut) | L'index ne descend pas jusqu'au niveau maximal de zoom ; sans clamp, une tuile plus fine que l'index se voyait attribuer `isOcean = false` par défaut, ce qui pouvait déclencher des requêtes pour des tuiles océan jamais écrites (§5 ligne tuiles océan). |
| **Génération des tuiles sur GitHub Actions** (`tiles.yml`, `workflow_dispatch` manuel, 8 jobs `map` matriciels + `sat` + `index`, ~3 h au total) plutôt qu'en local | GDAL n'a pas de roue Windows simple pour ce pipeline (même raison que `eccodes`, dette n° 2) ; matricer les 8 boîtes GEBCO en jobs parallèles ramène le temps total (3 h 01 mesuré) au temps du job le plus long plutôt qu'à leur somme (~15 h). |
| **Domaine personnalisé `globelayers.com` (Cloudflare Registrar)**, `data.globelayers.com` en front du bucket R2 | `r2.dev` est documenté par Cloudflare comme réservé au développement (« dev only », pas de garantie de disponibilité) ; un domaine personnalisé est nécessaire avant toute mise en production sérieuse, et regroupe site + données sous un même nom de marque. |
| **Cache Rule Cloudflare « cache tout, TTL selon `Cache-Control` d'origine » sur `data.globelayers.com`** | Un domaine personnalisé R2 ne met rien en cache edge par défaut (seuls certains types de fichiers le sont) ; sans cette règle, chaque lecture de tuile retourne à R2 au lieu d'être servie depuis le edge Cloudflare, ce qui coûte des lectures R2 (quota gratuit 10 M/mois) et de la latence. |
| **Dolly maison sur l'altitude `a = d − 1`** (`controls/zoom.ts`, `enableZoom = false`), OrbitControls conservé pour la rotation *(2026-09-06)* | OrbitControls multiplie la distance au centre `d` (`radius *= scale`) : à `d = 1,1` un pincement de 10 % double l'altitude, à `d = 4` il ne fait rien — cause structurelle de la dette n° 23. Une courbe en altitude donne 35 crans uniformes du globe entier au zoom Normandie (mesuré : rapports d'agrandissement 1,44 à `d` = 3, 1,5 et 1,1). Forker OrbitControls (1 900 lignes) ou tout réécrire aurait coûté plus pour 30 lignes changées. |
| **Zoom ancré par rotation de la caméra autour de l'origine** (`anchorRotate`, ≤ 6 itérations, arrêt sous 1e-3 px), cible OrbitControls jamais déplacée *(2026-09-06)* | `zoomToCursor` déplace la cible et casse la garde d'altitude (spec 3). Ramener le point saisi sous le curseur par `setFromUnitVectors` puis `lookAt(0,0,0)` garde la cible à l'origine ; `lookAt` annule le roulis et décale le point, d'où l'itération (convergence linéaire mesurée : 12 / 0,25 / 0,005 px à 30° du centre). |
| **Ancre conservée pendant un geste de molette tant que le curseur bouge de moins de 1 px** (`keepAnchor`) *(2026-09-06, validation navigateur)* | Reprendre l'ancre à chaque cran grave le résidu de convergence dans la nouvelle ancre, amplifié ensuite par le zoom restant (×71 en altitude) : dérive mesurée de 5 à 198 px au cadrage final selon la cadence des crans, 0,0002–0,3 px avec la garde. |
| **`enableRotate` d'OrbitControls coupé pendant un pincement** (`onPinch`), écouteurs `pointerup`/`pointercancel` de `attachZoom` en phase de capture *(2026-09-06, trouvés en revue, §6)* | À deux doigts avec `enableZoom` et `enablePan` faux, OrbitControls reste en état `TOUCH_ROTATE` et tourne depuis le milieu des doigts (saut au début du geste, double rotation). La capture fait passer `onPinch(false)` avant l'écouteur `pointercancel` d'OrbitControls (enregistré le premier sur le canvas), qui réarme sinon la rotation depuis une position périmée. |
| **Picking analytique sur la sphère unité** (`render/pick.ts`), pas de raycast sur les meshes *(2026-09-06)* | Indépendant des patches chargés, des jupes et de `frustumCulled = false` ; une intersection rayon–sphère coûte quelques multiplications, un raycast parcourt le quadtree. |
| **Valeurs du tooltip lues sur le CPU dans les pixels du PNG heatmap** (canvas 2D réutilisé, `bitmapPixels`, ≈ 4 Mo par rafraîchissement) plutôt qu'un `readPixels` WebGL *(2026-09-06)* | Une lecture GPU par frame bloque le pipeline de rendu ; le PNG est déjà décodé en `ImageBitmap`, le redessiner une fois toutes les 15 min dans un canvas 2D coûte une fraction de seconde et sert toutes les lectures suivantes. Le bitmap étant créé `flipY`, le dessin re-retourne pour livrer des lignes nord en haut, comme le PNG. |
| **Un seul modèle de tooltip** : une lecture `{lon, lat}` ancrée sur le globe, projetée à chaque rendu ; seule l'entrée diffère (survol souris, tap tactile) *(2026-09-06)* | Le tooltip suit le globe quand on tourne et disparaît derrière l'horizon sans code spécifique par mode ; `aria-live` « polite » seulement en mode épinglé (un survol annoncerait chaque mouvement de souris au lecteur d'écran). |
| **Fondu satellite → carte resserré à `d` ∈ [1,20 ; 1,14]** (constantes `MAP_FADE_START/END`) *(2026-09-06)* | Plage 1,25 → 1,12 jugée molle ; validé à l'œil (satellite pur à 1,20, carte pure à 1,14, aucun réglage supplémentaire). |
| **Volume mesuré ≈ 4,5 Go accepté pour la v1** (70 161 tuiles `map`, PNG RGB peu compressible) malgré l'estimation initiale de la spec (< 1,5 Go) | Reste sous les 10 Go du plan R2 gratuit ; compression (palette/quantification) à revoir en v2 plutôt que de retarder la v1 pour une optimisation non bloquante. |
| **Approche A : pipeline généralisé, un PNG 8 bits par couche, un manifeste unique** *(2026-09-12, spec couches)* | Écarte B (empaquetage RGB de trois variables : PNG plus lourd, cadences GFS 1 h / GEFS 3 h incompatibles dans un même fichier) et C (un workflow + un manifeste par source : double plomberie CI, secrets dupliqués, fusion de manifestes côté front). A isole déjà les sources en modules Python (`layers.py`/`sources.py`) et tolère l'échec de la source secondaire sans double infrastructure. |
| **Encodage 8 bits à la racine (`sqrt`) pour pluie/PM2.5/poussière**, linéaire pour temp/nuages/pression/humidité | Donne la finesse là où elle compte (pluie 0–2 mm/h sur 51 niveaux au lieu de 10, PM2.5 sur 67 niveaux au lieu de 18) à coût nul au rendu : la LUT reste indexée par l'octet brut, le shader ne change pas côté échantillonnage. |
| **Une seule couche affichée à la fois** (radio, façon Ventusky), pas d'empilement | Décision de brainstorming ré-confirmée en spec : empiler des couches multiplierait les seuils de transparence à arbitrer et rendrait la légende ambiguë ; l'empilement reste au backlog (spec §16). |
| **GEFS-Aerosols (NOMADS) plutôt que CAMS (ADS) ou GEOS-CF (NASA)** pour `pm25`/`dust` | Même mécanique de téléchargement que GFS, aucune clé API à gérer (CAMS en réclame une) ; GEOS-CF vu instable en reconnaissance. Coût : résolution plus grossière (0,25°) et cadence 3 h au lieu de 1 h, documenté par `valid_time_utc` par couche. |
| **Poussière = PM10 (`PMTC` Dust Dry)**, pas PM2.5 fine | Les tempêtes de sable, cas d'usage visé, sont dominées par les particules 2,5–10 µm ; `PMTC` les capture, `PMTF` (déjà utilisé pour `pm25`) non. |
| **Source secondaire (GEFS-chem) tolérante** : un échec reporte les entrées `pm25`/`dust` du manifeste courant (PNG intacts, `generated_at`/`valid_time_utc` anciens) plutôt que de faire échouer le run | La qualité de l'air est une couche parmi sept, pas critique comme la température ; faire échouer tout le run pour une source secondaire pénaliserait les 5 couches GFS pour rien. Sans manifeste courant, les couches chem sont simplement omises (pas de bouton). |
| ~~`gfs/latest.*` (schema 1) republié une version supplémentaire~~ en plus de `layers/latest.json` (v2) | Clients déjà chargés sur l'ancien contrat. **Retiré le 2026-09-13** (`596b247`, T1 de la spec vent, dette n° 31 §8 résolue) : `LEGACY_PNG_KEY`/`LEGACY_JSON_KEY`/`LEGACY_SCHEMA_VERSION`/`build_legacy` supprimés, objets R2 à effacer à la main après déploiement. |
| **Vent en surimpression combinable** (switch « Vent » indépendant du radio de couches, `?wind=1\|0`), pas en 8ᵉ couche *(2026-09-13, spec vent §1)* | Le vent complète n'importe quelle couche affichée (ou aucune) plutôt que de s'exclure avec elle ; un radio supplémentaire aurait forcé un choix entre température et vent. |
| **10 m seulement pour le vent**, pas d'altitude sélectionnable *(2026-09-13)* | Seule variable disponible aux deux cadences GFS (1 h) sans coût de contrat supplémentaire ; une sélection d'altitude est un backlog séparé (lot C ou au-delà). |
| **Approche A : simulation CPU (`WindSim`) + un seul `LineSegments`** (tampon slot-major `[K][N][xyz]`, `copyWithin`, upload complet par tick, `aAlpha` statique) plutôt que des particules GPU en ping-pong *(2026-09-13)* | Des traînées écran en ping-pong doivent être effacées à chaque rotation de caméra (sans quoi elles restent peintes sur un canvas qui n'est plus le bon repère), réclament des render targets flottants (extensions WebGL non garanties sur mobile) et ne sont testables qu'à l'œil ; la simulation CPU est pure, testée par Vitest, et les positions vivent directement sur la sphère (rayon 1,002), sans dépendre du point de vue. |
| **Deux entrées scalaires `wind_u`/`wind_v`** (`Encoding(-60, 60, "linear")`) plutôt qu'un PNG RGB combiné *(2026-09-13)* | Le pipeline généralisé (spec couches) traite déjà chaque variable comme une couche scalaire indépendante ; encoder U/V dans les canaux d'un même PNG aurait exigé un format de sortie spécial pour une seule paire de couches. |
| **Upload complet du tampon de positions à chaque tick**, pas de `updateRange`/sous-plage *(2026-09-13)* | `copyWithin` décale la totalité du tampon slot-major à chaque tick (toutes les positions changent de slot) : une mise à jour partielle n'aurait rien économisé pour la complexité qu'elle ajoute. |
| **Vitesse apparente constante : 2 px CSS/s par m/s** (`PX_PER_S_PER_MS`), indépendante du zoom *(2026-09-13)* | Une vitesse à l'échelle du globe (en radians/s) rendrait les traînées quasi immobiles dézoomé et follement rapides zoomé ; fixer la vitesse en pixels écran garde une lecture visuelle cohérente à toute distance. |
| **Spawn uniforme en NDC via `pickSphere`**, pas uniforme sur la sphère (lon/lat) *(2026-09-13)* | Un spawn uniforme en lon/lat sur-échantillonne les pôles vus en projection ; repartir du picking écran existant (`render/pick.ts`) donne une densité visuelle uniforme à l'écran, qui est ce que l'œil compare. |
| **Vent actif par défaut seulement en tier `high`**, inactif en `low` et sous `prefers-reduced-motion` *(2026-09-13)* | 12 000 particules à 30 Hz est un budget CPU/GPU jugé trop lourd pour le tier `low` (déjà dégradé sur d'autres axes, §5 ligne tier low) ; `prefers-reduced-motion` est un signal d'accessibilité explicite de l'utilisateur, prioritaire sur la détection de tier. |
| **`SceneHandle.onFrame(cb)`** : rendu continu seulement tant qu'au moins un abonné est actif, sinon rendu à la demande inchangé *(2026-09-13)* | Préserve le « 0 draw call au repos » (§5 ligne rendu à la demande, spec 2) quand le vent est inactif, sans dupliquer la boucle rAF de `scene.ts`. |
| **LRU de 2 `LayerLoader`** (couche active + précédente), pas plus | Change-and-forget entre deux couches typique de l'usage (comparer A puis B) sans garder les sept en mémoire ; l'éviction dispose texture et pixels CPU. |
| **LUT 256×1 indexée par l'octet brut, inchangée côté échantillonnage du shader** | La racine ne coûte rien au rendu : `buildLut(def, enc)` précalcule `decode(i)` par texel, le shader continue de lire `texture2D(uLut, vec2(t, 0.5))` comme pour la température seule. |
| **Isobares dans le shader** (`isoline(t, spacing)`, `fwidth`), pas de couche vectorielle séparée | `t` (octet normalisé) encode déjà la pression ; une fonction de distance au multiple de pas le plus proche, anti-aliasée par `fwidth`, évite de calculer/streamer un tracé de lignes séparé pour un seul usage. |
| **`formatBanner(entry, nowMs, timeZone?)` sans paramètre `def`** *(T11, ruling de revue)* | Le bandeau ne dépend que de la source (modèle, run, échéance), jamais de la couche affichée ; porter `def` dans la signature était un paramètre mort du plan. |
| **Bornes plausibles pm25/dust élargies** `(0, 2000)`/`(0, 5000)` µg/m³ → `(0, 20 000)`/`(0, 50 000)` *(T7, post-revue)* | Un run réel a produit `pm25` = 3 187 µg/m³, au-delà de la borne T4 : GEFS-chem échouait donc sa validation systématiquement en conditions réelles. Garde-fou d'ordre de grandeur seulement ; `Encoding` d'affichage (`sqrt` 0→500 / 0→2000) inchangé, l'octet sature au-delà (dette n° 32, §8). |
| **`WindField` en un seul tableau d'octets entrelacé `uv` (2 Mo) + `sampleUV` fusionné sans allocation**, plutôt que deux tampons RGBA décodés séparément par `sampleValue` *(2026-09-13, revue finale + vague de correction, `e4b4d6a`)* | Le tick mesuré en revue finale coûtait 9–15 ms avec un champ réel (24 000 appels `sampleValue`/tick, chacun une closure allouée, un `decode()`, un `Math.hypot` et une allocation `vec3ToLonLat`) contre 4,57 ms mesurés sur une grille de test 8×5 cache-chaude, non représentative. `sampleUV` réutilise le même maillage cellulaire que `sampleValue` (accord vérifié à 1e-9) mais décode u et v en une seule passe, sans allocation ; le tampon entrelacé réduit aussi l'empreinte mémoire de 8 à 2 Mo et met u/v d'un même pixel sur la même ligne de cache. |
| **Seuil d'horizon exact** `(1 + √((d²−1)(R²−1))) / (d·R)` **pour un point à rayon R**, plutôt que `1/d` (valable seulement pour R = 1) *(2026-09-13, revue finale, `73b3687`)* | Les traînées de vent vivent au rayon 1,002 (au-dessus de la sphère unité) ; le seuil `1/d` hérité du picking (spec tuiles §5, où R = 1) laissait une bande de surface d'environ 3,6° se dessiner au-delà du limbe visible. |
| **Statut « Vent indisponible » affiché avec le switch laissé actif**, même quand l'ancien champ continue de s'animer après un second échec au même `generated_at` *(2026-09-13, ruling du contrôleur pendant la vague de correction, confirmé par la re-revue, déviation assumée de la spec §11)* | La spec §11 prévoit un switch désactivé sur échec ; un switch grisé empêcherait l'utilisateur de couper lui-même une animation qu'il ne veut plus voir, sans rien y gagner puisque le statut informe déjà de l'indisponibilité. |
| **Critère 8 de la spec vent révisé par l'utilisateur** : « tick ≤ 4 ms » → « 30 ticks/s tenus et tick + rendu ≤ 50 % du budget de frame (≤ 16 ms) sur la machine de référence » *(2026-09-13, après validation navigateur)* | Un tick seul de 10,9–13,2 ms était mesuré aussi bien en dev qu'en build de prod sur la machine de référence (Intel UHD 620, 4 cœurs), avec un micro-benchmark de lectures brutes à 1 ms (donc le moteur JS n'est pas en cause) et un bench Node du relecteur à 6,2 ms pour le seul échantillonnage : 4 ms n'est pas atteignable sur ce matériel avec un champ réel, alors que la fluidité perçue (30 ticks/s, rAF 60 Hz, 0 jank) est tenue. Le critère révisé mesure ce qui compte réellement (le budget de frame partagé avec le rendu), pas un chiffre absolu hérité d'une estimation optimiste. |
| **Traînées de vent en quads instanciés de 2 px** (plus liseré de teinte opposée) plutôt que `LineSegments` *(2026-09-18, demande utilisateur)* | `gl.lineWidth` est ignoré par ANGLE : un `LineSegments` reste à 1 px et se perdait sur la température jaune-orange, surtout sur terre. `aStart`/`aEnd` lisent le **même** tampon de simulation décalé d'un slot (offset d'`InterleavedBufferAttribute` > stride, non borné par three) : aucune copie CPU, un seul upload. |
| **Profils vent révisés : 5 000/K9 `high`, 1 500/K5 `low`, `stride` 3, P = 3 px/s par m/s** — remplace 12 000/12, 3 000/8, P = 2 de la spec vent §7 *(2026-09-18, demande utilisateur, réglé à l'œil sur la France)* | « Trop nombreuses et trop petites ». À P = 2 un vent de 5 m/s donnait une traînée de 4 px (un point). `stride` : à 30 Hz un segment par tick mesure ≤ 2 px, et chaque segment est une instance à dessiner — 115 000 instances (essai 5 000/K24) coûtaient ~10 ms GPU sur l'UHD 620 en dev ; 40 000 segments de 3 ticks donnent la même longueur (24 ticks). Tick 6,4 ms (11 avant), 60 fps sur le build. |
| **Nuages adoucis par un flou gaussien CPU au chargement** (`LayerDef.soften`, σ = 1,2 cellule, `data/blur.ts`) plutôt qu'un noyau plus large dans le shader ou un flou dans le pipeline *(2026-09-18, demande utilisateur)* | Le Catmull-Rom était déjà appliqué aux nuages : les bords carrés viennent de la **donnée** (TCDC saute de 0 à 100 % entre cellules voisines). Flou une fois par PNG, coût nul par frame, σ réglable par couche ; la donnée publiée et le tooltip (pixels bruts) restent exacts. Activable pour la pluie en une ligne. |
| **Pluie adoucie aussi, σ = 0,8 cellule** plutôt que le 1,2 des nuages *(2026-09-18, demande utilisateur, à juger en prod)* | Même défaut de fronts raides. Un σ de 1,2 ramène une cellule isolée à ~11 % de son octet : en encodage racine, un cœur d'averse d'une ou deux cellules disparaîtrait de la palette. 0,8 en garde ~25 %. |
| **σ de la pluie ramené de 0,8 à 0,4** *(2026-09-18, verdict utilisateur sur la prod)* | À 0,8 « trop flou, on perd trop d'information » : les bandes spiralées et les cœurs d'un cyclone au sud du Japon, nets sans flou, se fondaient. À 0,4 le noyau garde ~92 % du poids sur la cellule centrale : il casse juste l'arête des marches. La structure fine de la pluie est de l'information, contrairement aux bords des nuages. |
| **Flou retiré de la pluie : `soften` reste propre aux nuages** *(2026-09-18, verdict utilisateur final)* | À 0,4 « pratiquement aucune différence avec ou sans » ; à 0,8 trop flou. Aucun σ utile entre les deux : le rendu bicubique brut de la pluie convient, sa structure fine est de l'information. Ne pas reproposer de flou sur la pluie. |
| **Lot C : étiquette de ville = nom + valeur de la couche active**, pays = nom seul ; deux interrupteurs indépendants « Étiquettes » / « Fleuves » actifs par défaut *(2026-09-18, brainstorming)* | Lire la température à Paris sans survoler, façon Windy. La valeur vient de la lecture CPU déjà faite pour le tooltip : coût marginal. Interrupteurs séparés : on peut vouloir les noms sans les fleuves, ou une vue dégagée. |
| **Étiquettes en éléments HTML positionnés par `projectToScreen`**, plutôt que `CSS2DRenderer` ou du texte GPU *(2026-09-18)* | ≤ 60 étiquettes : le DOM suffit, texte net, accents et halo en CSS, zéro dépendance ; l'anti-chevauchement est une fonction pure testable. `troika` = +100 Ko pour rien. |
| **Densité des villes par priorité + palier de zoom + anti-chevauchement + plafond**, pas un seuil de population fixe ; **Natural Earth** plutôt que GeoNames *(2026-09-18)* | Un seuil fixe rend l'Europe illisible et la Sibérie vide. La grille GFS fait 25 km : plus de 7 300 villes n'apporte rien. |
| **Fleuves en lignes vectorielles** (quads instanciés, fragment GLSL partagé avec le vent), pas dans les tuiles carte *(2026-09-18)* | Les trois canaux des tuiles sont pris ; un quatrième imposerait de régénérer la pyramide. Données statiques commitées : versionnées avec le code, hors R2 et hors CI. |
| **Budget des fleuves relevé de 25 000 à 50 000 segments** (tolérance 0,02°, 45 663 segments) *(2026-09-18, accord utilisateur après validation)* | À 0,045° les méandres étaient anguleux sous d ≈ 1,2. Coût mesuré non mesurable : 56 fps avec vent + fleuves contre 55 sans (UHD 620). |
| **Micro-États rétrogradés par la population** : pays < 200 000 hab. → rang + 2 (hors palier) ; capitale < 100 000 hab. → garde `cap` = 1 (toujours éligible) mais se classe par population *(2026-09-18, validation navigateur)* | « Cité du Vatican » masquait Rome, puis « Monaco » masquait Marseille. `LABELRANK` 6 mélange micro-États et vrais pays, `TINY` est incohérent : la population est le seul critère fiable. Les petites capitales s'affichent encore là où rien ne leur dispute la place (États insulaires). |
| **Plafond des écrans étroits aux deux tiers** (40/20) au lieu de la moitié validée en spec ; **marge de limbe** 0,92 ; **variante sombre** des étiquettes en style carte sans couche *(2026-09-18, validation navigateur ; plafond confirmé par l'utilisateur sur vrai téléphone le 2026-09-19 : « tout est bon »)* | Mobile `low` sous-rempli à 15 étiquettes dont 8 pays ; texte débordant hors du disque à d = 3 ; blanc illisible sur le fond clair du style carte. |
| **Câblage geo extrait en `wireGeo` à dépendances injectées** + `setupGeo` pour l'assemblage réel, plutôt qu'un simple déplacement de code *(2026-09-19, dette n° 42)* | Le défaut de `main.ts` n'était pas sa longueur mais l'absence de test : I1 (lot C) et le TDZ (lot vent) étaient des bugs de réentrance invisibles à Vitest. Boutons, scène, réseau et URL injectés → la bascule pendant un téléchargement se teste en Node. |
| **Les étiquettes évitent les panneaux de l'interface et le bord de l'écran par la boîte estimée**, dans `selectLabels` (`bounds`, `obstacles`), pas par une marge fixe dans `projectToScreen` *(2026-09-19, dette n° 41)* | Les panneaux changent de taille et de place (mobile, légende, repli) : leurs rectangles réels ouvrent la liste des boîtes occupées, même test que l'anti-chevauchement. Re-sélection forcée au repli/dépli (`relayout`). |
| **Variante sombre des étiquettes indexée sur « une couche est affichée »** (`layerShown`), plus sur la présence de pixels lisibles ; **pays de rang > 7 non écrits** dans `countries.json` (`MAX_COUNTRY_RANK`, miroir de `COUNTRY_TIERS`) *(2026-09-19, dette n° 41)* | Une couche sans pixels CPU colore quand même le globe : texte sombre illisible. 36 lignes qu'aucun palier n'affiche : poids mort ; à relever en même temps que les paliers. |
| **Site en anglais seul, partout** ; pas de sélecteur ni de détection de langue ; unités métriques conservées *(2026-09-19, décision utilisateur, lot D)* | « Le site doit rester global et ouvert au monde entier » ; d'autres langues = chantier futur (§8 R7). Tout ce qui est livré au navigateur est en anglais, **y compris** les messages de console et d'exception : c'est ce qui permet un garde-fou automatique strict. Restent en français : commentaires, tests, commits, HISTORY, specs, plans. |
| **Chaînes d'interface centralisées dans `i18n/en.ts` (`STRINGS`), messages développeur en ligne** ; ni moteur d'interpolation ni changement de langue à l'exécution *(2026-09-19, lot D)* | Ajouter une langue plus tard = un fichier de même forme et un choix dans `i18n/index.ts`, sans toucher aux appelants. Les phrases à variable sont des fonctions. Les messages de console ne seront jamais localisés : les centraliser serait du bruit. |
| **Commentaires GLSL retirés à la transformation, en tout mode**, plutôt que traduits *(2026-09-19, lot D, revue finale)* | Les shaders sont importés en `?raw` : leurs commentaires français partaient dans le bundle (74 lettres accentuées). Les retirer garde la convention du dépôt et allège le bundle (−2,08 Ko gzip). **Tous modes et non « au build »** : un retrait seulement au build serait du code de rendu qu'aucun test n'exerce. Nombre de lignes conservé → numéros de ligne des erreurs GLSL justes. |
| **Cloudflare Web Analytics** (sans cookie) plutôt que PostHog ou GA4 ; **image Open Graph = capture réelle statique** ; **texte indexable dans un panneau About de la page unique** ; tout statique, écrit à la main *(2026-09-19, décisions utilisateur, lot D)* | Pas de bandeau de consentement à construire ; le vrai produit en image, zéro infrastructure ; une seule URL. Pas d'événements d'usage : accepté (§8 R8). |
| **Pas de `@types/node`** : `web/tests/node-shims.d.ts` *(2026-09-19, lot D)* | La spec du lot interdit toute nouvelle dépendance ; les tests qui lisent des fichiers n'utilisent que cinq signatures. Remplaçable par `@types/node` en une ligne. |
| **Phrase About sur la fraîcheur : « forecast valid for the current hour, taken from the latest available model run »**, pas « 4 to 6 hours after each model run » *(2026-09-19, revue finale)* | Le globe montre la prévision valide à l'heure courante (décision du 2026-08-30 ci-dessus) : « 4 à 6 h » laissait croire à des données vieilles de 4 à 6 h. |
| **Ciel étoilé procédural** (points générés par le code), pas une photo de la Voie lactée ; **pas de scintillement** *(2026-09-19, choix utilisateur)* | Aucun téléchargement ni mémoire GPU de plus (+1 Ko de bundle), net à toute résolution, fond sobre qui ne concurrence pas les couleurs des couches. Un scintillement forcerait un rendu continu, contraire au rendu à la demande (batterie sur mobile). Étoiles **à l'infini dans le shader** (rotation de la caméra seule) : `camera.far` = d + 2, une sphère d'étoiles réelle serait rognée, et il ne faut aucune parallaxe au zoom. |
| **Halo d'atmosphère calculé par pixel à partir du paramètre d'impact du rayon de vue**, sur une coque vue par sa face arrière, plutôt qu'un fresnel sur les normales du maillage ; **éteint de près** *(2026-09-19, feuille de route P3)* | La lueur ne dépend ni du maillage ni de l'échelle de la coque, et décroît comme une atmosphère vue par la tranche. De près le limbe sort de l'écran et la caméra entrerait dans la coque (rayon 1,12 > d) : elle voilerait la carte. Statique : le rendu reste à la demande. |
| **GeoNames `cities1000` (> 1 000 hab.)**, pas `cities5000` ni `cities15000` *(2026-09-26, décision utilisateur, lot F)* | Couvrir aussi les petites villes (Épinal, la ville manquante à l'origine du lot, en fait partie) ; impose en contrepartie le découpage en tuiles plutôt qu'un fichier unique comme `places.json`. |
| **Socle Natural Earth conservé tel quel** (`places.json` inchangé) + **tuiles de détail GeoNames à un seul niveau (z = 5)**, pas une pyramide *(2026-09-26, lot F)* | La vue monde ne change pas (aucune régression, aucun re-test des paliers existants) ; seules les vues proches ont besoin des ~138 500 villes GeoNames, donc un seul niveau suffit — une pyramide complète coûterait des tuiles jamais consultées de loin. |
| **Réutiliser la grille et `selectTiles` (`tiles/grid.ts`/`tiles/lod.ts`)**, pas `TileLoader` *(2026-09-26, lot F)* | Grille et cadrage sont déjà génériques (mêmes formules que `tiler/grid.py`) ; `TileLoader` est lié aux textures et au budget mémoire GPU, hors sujet pour du JSON de villes. |
| **Index de recherche hors ligne, découpé par préfixe de 2 caractères**, servi statiquement avec le site *(2026-09-26, décision utilisateur, lot F)* | Écarte un géocodeur externe (service tiers, frappe qui fuit) et un index basé sur le socle seul (7 332 villes, Épinal absente) ; toutes les villes > 1 000 hab. deviennent trouvables sans dépendance réseau ni service. |
| **Clés primaires et alternatives séparées dans l'index (format v2)**, alternatives des `alternatenames` réservées aux villes ≥ 100 000 hab. *(2026-09-26, relecture finale F1, ruling)* | Sans séparation, un exonyme rare (« paris of the north » → Varsovie, « bei xin si tuo ke » → Basingstoke) faisait passer une grande ville devant les vraies Paris/Beijing dans le classement. Réserver les alternatives aux villes ≥ 100 000 hab. évite de gonfler l'index de plusieurs dizaines de Mo pour des noms de villages rarement cherchés. |
| **Dédoublonnage à une entrée par ligne du socle** : la ville GeoNames la plus peuplée rattachée à une ville Natural Earth porte seule l'entrée de recherche *(2026-09-26, lot F §3.5)* | Deux villes GeoNames rattachées à la même ville du socle (ex. Hong Kong, Bristol) produisaient deux entrées identiques dans les résultats. |
| **Sections `PPLX` (arrondissements/quartiers) écartées**, ainsi que les sections numérotées d'une ville du socle à moins de 10 km (`^<socle> \d`) *(2026-09-26, validation navigateur T11 V2)* | GeoNames code les arrondissements de Paris/Marseille en `PPL`/`PPLA5`, pas en `PPLX` : le premier filtre seul les laissait passer et polluait recherche et étiquettes (« Paris 15 », « Marseille 08 »). Coût assumé : Seremban 2/3 (Malaisie, vraies villes nouvelles) écartées par la même règle. |
| **Budget de 6 000 candidats de détail, réparti par tuile** (villes les plus peuplées de chaque tuile voulue) *(2026-09-26, validation navigateur T11 V1)* | Trier ~36 000 villes et recalculer leurs vecteurs unité à chaque tuile arrivée coûtait jusqu'à 169 ms par fusion (CPU × 4), alors que `LABEL_CAP` n'en affiche jamais plus de 60 ; le budget rend le coût indépendant du nombre de villes réellement présentes dans la vue. |
| **`LabelsController.invalidate()` cadencée (au plus une sélection par 100 ms)**, pas une re-sélection à chaque tuile arrivée *(2026-09-26, relecture finale F3)* | Un zoom rapproché fait arriver plusieurs tuiles de détail d'affilée ; sans cadence, chacune relancerait sa propre sélection/anti-collision alors que la sélection différée suivante rattrape de toute façon la rafale. |
| **URL non réécrite après « ma position »**, réécrite seulement après le choix d'un résultat de recherche *(2026-09-26, relecture finale F4, écart assumé à la spec §5.4)* | Le panneau About promet que la position n'est « ni envoyée ni stockée » ; une URL contenant `lon`/`lat` finit dans l'historique du navigateur et peut être partagée, ce qui contredirait la promesse. Coût : un lien de position personnelle non partageable (acceptable, ce n'est pas l'usage visé). |
| **Montée (« hump ») du vol proportionnelle à l'angle parcouru**, absente du texte de la spec §5.3 mais retenue au plan *(2026-09-26, ruling)* | Sans elle, un vol vers un point proche des antipodes rase la surface du globe (la trajectoire directe passe sous l'horizon apparent) au lieu de la survoler. |
| **Boutons `#search-open`/`#locate` laissés à la taille de `#about-open`** (spec §5.1), la cible de 40 px de la spec §5.5 réservée au champ et à la liste de résultats *(2026-09-26, ruling)* | Les trois boutons du bandeau doivent rester visuellement identiques ; `#about-open` est déjà à 1,75 rem (24,5 px, dette préexistante). Corriger seulement ce bouton aurait été hors périmètre du lot. |
| **Curseur temporel sur 48 h avec lecture automatique**, pas de simple sélecteur d'échéance *(2026-09-27, décision utilisateur, lot E)* | Chantier E retenu comme « la plus grosse valeur d'usage » (§8, feuille de route) : la photo de l'instant devient un outil de prévision. La lecture (façon Windy) rend visible l'évolution sans manipulation répétée du curseur. |
| **Pas de 3 h, f003 → f060 (20 échéances)** plutôt qu'un pas plus fin ou plus large *(2026-09-27, lot E §3.1)* | f060 garantit 48 h devant « maintenant » pendant toute la vie d'un run (jusqu'à ~12 h d'âge, avant le run suivant) ; le pas de 3 h borne le volume R2 et le nombre de PNG par run (9 couches × 20) tout en restant fondu au GPU entre deux échéances, sans à-coup visuel. |
| **Fondu entre échéances au GPU** (`uLayerA`/`uLayerB`/`uMix`, deux textures R8 fixes), pas de décodage/interpolation CPU par image *(2026-09-27, lot E §5.3/§6.1)* | Le shader lit déjà deux textures par couche à chaque frame de rendu à la demande ; mélanger au GPU coûte une lecture de texture de plus, contre un recalcul CPU de toute l'image à chaque pas de lecture (16 s pour parcourir 48 h). |
| **Manifeste v3 `layers/forecast.json`**, PNG rangés par dossier de run (`layers/<YYYYMMDDTHHZ>/<couche>_f<fh>.png`) — approche A *(2026-09-27, lot E §3.4)* | Une clé neuve évite toute ambiguïté avec le contrat v2 (une seule échéance) pendant la bascule ; ranger par dossier de run rend la rétention (couper un run entier) et la reprise d'un passage interrompu naturelles, sans schéma de nommage à parser. |
| **Fichier de progression par run** (`layers/<run>/<source>.json`), pas un listing R2 pour savoir ce qui est déjà publié *(2026-09-27, lot E §3.4)* | Un `list_objects`/`HEAD` par échéance candidate serait un aller-retour R2 de plus par reprise ; le fichier de progression, déjà écrit par le run en cours, se relit d'un seul GET et porte exactement l'état voulu (noms validés avant toute suppression, revue finale). |
| **Rétention : dossiers de run ni cités par l'ancien ni par le nouveau manifeste, plus anciens que le plus récent cité** *(2026-09-27, lot E §3.4, revue finale)* | Un run encore cité par le manifeste précédent (bascule en cours) ne doit pas disparaître sous les visiteurs déjà chargés ; supprimer la progression avant les PNG et vérifier les `Errors` de `DeleteObjects` évite un dossier à moitié effacé qui semblerait publié. |
| **Canal R seul par échéance (1 Mo, pas 4)**, deux textures GPU R8 fixes (mémoire indépendante du nombre d'échéances) *(2026-09-27, lot E §5.3)* | 20 échéances × 9 couches en RGBA aurait multiplié par 4 le volume réseau et la mémoire GPU du profil `low` ; les données sont déjà en niveaux de gris côté pipeline (§4, décision du 2026-08-30), le canal R suffit. |
| **`Limiter` tiré par rang** (position du prochain index voulu dans l'ordre propre à chaque source), priorité seulement à égalité de rang *(2026-09-27, lot E, revue T8)* | Un préchargement complet de la couche active affamait le vent derrière elle sous l'ancien tirage par priorité fixe ; le tirage par rang laisse la couche et le vent avancer entrelacés au lieu d'attendre la fin du préchargement d'une couche avant de commencer l'autre. |
| **Bandeau sans l'instant choisi** (« source · run HH:MM UTC · updated … ago »), l'instant vit dans le libellé de la frise *(2026-09-27, ruling d'exécution T11, spec §7.1 mise à jour)* | Évite le doublon à l'écran entre bandeau et frise ; écart assumé à la spec validée par l'utilisateur — à revoir si l'utilisateur préfère voir l'instant dans le bandeau (coût : une ligne de `formatBanner`). |
| **La lecture reboucle vers `range.start`** (heure courante arrondie à l'heure inférieure, recalculée chaque minute), pas vers la minute exacte *(2026-09-27, ruling T7)* | Cohérent avec le pas horaire du curseur (spec §7.1 « vers maintenant ») ; alternative rejetée : la boucle démarrerait jusqu'à 59 min avant l'instant présent. |
| **Repli sur l'échéance voisine avant de déclarer une couche indisponible**, échec expirant après `RETRY_AFTER_MS` (30 s), délai réseau porté à 60 s *(2026-09-27, ruling de revue finale, Important)* | Une échéance en échec au démarrage grisait la couche pendant ~6 h (jusqu'à la suivante) sans repli ; le bouton redevient utilisable 30 s après un échec plutôt que de rester grisé, et 60 s de délai réseau couvre la lecture du corps (~1 Mo) sur un lien mobile faible. |
| **Préchargement de la frise borné à la fin de la plage visible**, relancé seulement après une interaction au changement de run *(2026-09-27, ruling de revue finale)* | Précharger au-delà de `range.end` gaspillerait de la bande passante sur des échéances pas encore atteignables par la lecture ; un nouveau run ne doit pas relancer un préchargement complet tant que l'utilisateur n'a pas touché la frise. |
| **Déploiement sans trou : frise publiée en prod depuis la branche avant le merge** (T13, `workflow_dispatch`), HISTORY mis à jour avant le push de `master` *(2026-09-27, lot E)* | Le run réel (12Z) a validé pipeline et navigateur contre R2 prod avant que `master` ne change ; `history_check` bloque le déploiement CI tant que ce document n'est pas à jour (§10), donc ce commit précède le push. |
| **Run le plus récent incomplet → repli sur les candidats plus anciens tant qu'ils restent plus récents que le run publié** (`_process_source`, `pipeline/main.py` ; spec lot E §3.2 révisée) *(2026-10-02, `fix/run-fallback`)* | La règle d'origine ne remontait qu'au premier déploiement, en supposant un passage par heure qui finit toujours par compléter le nouveau run. Le cron GitHub n'en tient que 4 à 6 par jour (dette n° 62) : garder l'ancien run quand un intermédiaire complet existe laissait le site plus de 12 h en retard. Les PNG du run incomplet restent sur R2 (la rétention épargne les dossiers plus récents que le run publié) et sont repris au passage suivant. |
| **Pipeline lancé par un Worker Cloudflare (`worldtemp-cron`, cron trigger) qui appelle `workflow_dispatch`**, et non par le cron GitHub *(2026-10-02, `feat/cron-worker`, spec `2026-10-02-cron-worker-design.md`)* | Le `schedule` GitHub est sans garantie : 167 passages sur ~720 attendus en un mois (§6), retards et abandons documentés par GitHub, décaler la minute ou multiplier les lignes n'aide presque pas ; un `workflow_dispatch` démarre immédiatement. Le site est déjà sur Cloudflare, cron triggers inclus dans le plan gratuit. |
| **Worker séparé dans `cron/`**, pas un script dans le Worker du site *(2026-10-02)* | Le Worker du site est sans script (assets seuls) ; y mêler le déclenchement le lierait au déploiement du site et mélangerait deux rôles. Job CI `deploy-cron` distinct de `deploy` pour la même raison. |
| **Token personnel fine-grained** (dépôt seul, *Actions : write*, 1 an) plutôt qu'une GitHub App *(2026-10-02, choix utilisateur)* | Un appel par heure ne justifie pas JWT signé, installation et token d'installation. Contrepartie : l'expiration, couverte par la dette datée n° 63. Le token ne transite ni par Claude ni par le dépôt (posé par l'utilisateur dans le dashboard). |
| **Toutes les heures à :55** (`55 * * * *`) plutôt que des créneaux ciblés *(2026-10-02, choix utilisateur)* | Aucune couche ne change toutes les heures : GFS et GEFS-Aerosols sortent 4 runs par jour, complets à R + 3 h 48–50 et R + 4 h 48–49 (horodatages NOMADS) — tous deux vers :50, c'est la minute qui fixe le retard. Les 16 passages à vide par jour (~25 s) ne coûtent rien sur dépôt public et rattrapent tout retard de NOAA. |
| **Cron GitHub `12 * * * *` gardé en secours ; surveillance passive** (exécution « failed » dans Cloudflare + bandeau « outdated » + dette datée) ; pas de nouvelle tentative dans une exécution *(2026-10-02, choix utilisateur)* | Une panne du Worker ramène aux 4 à 6 passages par jour, pas à zéro ; un double déclenchement est absorbé par `concurrency: pipeline`. Une alerte active demanderait un service d'envoi de plus ; une reprise ne ferait gagner qu'une heure. |
| **Bornes plausibles GEFS-chem relevées : poussière (0, 500 000), PM2.5 (0, 200 000) µg/m³** (`pipeline/layers.py`) *(2026-10-02, `fix/dust-bounds`, demande utilisateur : « prendre en compte les tempêtes de sable sahariennes »)* | Maxima réels de la semaine : poussière 43 118 (06z f054) puis 59 830 (12z f048, rejeté) ; PM2.5 ≈ 0,2 × la poussière dans ces épisodes (8 383 au pic du 06z). Les bornes restent un garde-fou d'ordre de grandeur (~8 × la tempête observée) qui rejette toujours une erreur d'unité (maximum courant × 1000) ou une valeur manquante GRIB (9.999e20) ; l'affichage ne change pas (encodage 0–2000 / 0–500, valeurs au-delà écrêtées). PM2.5 relevée avec la poussière, même rapport 0,4 entre les deux bornes, car elle contient la fraction fine de la même tempête. |
| **P4 (publicité) différé ; prochain chantier = l'audience** *(2026-10-03, choix utilisateur)* | Audience mesurée le 2026-10-03 : Cloudflare Web Analytics (beacon JS, visiteurs humains) ne compte que **30 chargements du 2026-09-19 au 2026-10-03** (10 le 09-19, 20 le 09-26, 0 depuis), beacon pourtant présent en prod ; le trafic HTTP de la zone (50–150 `pageViews`/jour, 65–110 IP uniques/jour) a le profil des robots. À ce niveau une régie rapporte ≈ 0 € (RPM display de l'ordre de 1–5 € pour 1 000 pages vues), AdSense refuserait probablement une page unique WebGL à faible contenu texte, et les visiteurs EEE/UK imposent une CMP certifiée Google, donc un bandeau de consentement contraire au lot D. Écartés : lien de don seul, emplacement préparé sans régie, AdSense immédiat |
| **Chantier audience découpé en trois : ① signalement multi-moteurs, ② liens profonds, ③ pages de référencement par couche** ; partage communautaire (Show HN, Reddit, fait par l'utilisateur) après ② *(2026-10-03, choix utilisateur)* | Search Console : 0 impression en 28 jours alors que la page est indexée ; ajouter des moteurs ne crée pas de requêtes, il faut des pages qui y répondent (③) et des liens qui montrent une vue précise (②). Chine non visée : licence ICP impossible sans société chinoise, compte Baidu Webmaster fermé aux numéros étrangers depuis 2022, site en anglais ; le site y reste joignable (aucun domaine Google chargé) |
| **IndexNow appelé explicitement au déploiement, depuis le sitemap du build**, plutôt que Crawler Hints de Cloudflare *(2026-10-03, `feat/indexnow`)* | Crawler Hints (interrupteur de zone, désactivé) se déclenche sur les changements de cache de toute la zone : il signalerait chaque heure les PNG de `data.globelayers.com` et pas `index.html` (`max-age=0`), sans test possible. Le sitemap comme source fait entrer les futures pages (③) sans toucher le script. Appel à chaque déploiement, même pour un commit HISTORY seul : quelques appels par semaine, filtrer sur `web/` demanderait l'historique du push. `continue-on-error` : l'indexation ne doit jamais bloquer une mise en ligne |
| **Sous-chantier ② recentré : image fixe datée plutôt que lien daté ; l'échéance n'entre pas dans l'URL** *(2026-10-03, analyse et choix utilisateur, spec `2026-10-03-capture-design.md`)* | Pas d'archive : la frise ne couvre que ~48 h du run courant, un lien vers « la tempête de ce matin » montrerait quelques heures plus tard des données sans rapport. L'image garde l'événement et c'est le format attendu sur r/dataisbeautiful ; la partie lieu + couche d'un lien, elle, ne se périme pas → vue caméra toujours à jour dans l'URL |
| **Capture = ce qui est à l'écran, composée à la main sur canvas 2D** (pas de `html2canvas`/`dom-to-image`, pas de `getDisplayMedia`, pas de `preserveDrawingBuffer`) *(2026-10-03)* | Fidèle et sans dépendance ; un format fixe imposerait un rendu hors écran (tuiles, étiquettes à replacer). Étiquettes redessinées depuis les `LabelView` déjà calculées. Rendu explicite + copie dans la même tâche au lieu d'un coût permanent sur chaque image |
| **« Ma position » jamais dans l'URL ni dans l'image : garde de 5° (≈ 550 km), marqueur exclu** *(2026-10-03)* | Promesse du panneau About (lot F). Écrire la vue à chaque repos de caméra porterait sinon la position sans que l'utilisateur le voie. L'image reste cadrée sur sa région (sans marqueur) : c'est ce qu'il voit et choisit de partager |
| **Ajustements du plan à la spec** *(2026-10-03)* : bandeau en **px CSS** (clamp(64, 0,12 × min, 120) × DPR, sinon texte ≈ 7 pt sur Retina) ; message par `flashNotice` existant (5 s) ; repos caméra détecté par **comparaison de position à chaque rendu**, armé au premier geste (le zoom passe par `attachZoom`, pas seulement par OrbitControls) ; crédit **« NOAA GFS run … »** | Chaque écart part du code existant ou de la lisibilité ; spec mise à jour dans le même commit que le plan |
| **Partage natif seulement sur appareil tactile** (`pointer: coarse` ET `canShare({files})`) *(2026-10-03)* | Chrome sous Windows accepte aussi le partage de fichiers : sans la garde, l'ordinateur ouvrirait la boîte de partage du système au lieu de télécharger |
| **Sur mobile, menu « Share… / Save image » après la capture** *(2026-10-03, demande utilisateur après test sur son Android)* | Une page web ne peut pas écrire dans la galerie. Sur Android la feuille de partage n'a pas d'option « galerie », mais un téléchargement arrive dans `Download/`, que la Galerie et Google Photos affichent ; sur iPhone, « Enregistrer l'image » est déjà dans la feuille de partage. Le choix étant un geste neuf, le partage ne dépend plus d'une activation consommée pendant la préparation de l'image. Ordinateur inchangé (téléchargement direct) |
| **Sur téléphone, légende et frise verticales le long des bords, sélecteur de couches en bas** *(2026-10-03, demande utilisateur, maquette choisie : légende à gauche, frise à droite)* | À plat, légende + frise + couches cachaient la moitié basse du globe. Orientation choisie par le CSS seul (variables `--stops`/`--pct` posées par `overlay.ts`) : une seule source de données pour les deux dispositions ; nom de couche et min/max masqués sur mobile (le sélecteur montre déjà la couche) ; « maintenant » en haut de la frise |
| **Vent : nombre de particules proportionnel à la surface d'écran (0,004 / px CSS²), plafonds 7 500 / 1 500, traînée et vitesse inchangées** *(2026-10-03, demande utilisateur « rapprocher l'ordinateur du rendu téléphone, sans toucher la traînée »)* | À 5 000 fixes sur ~1920×950 contre 1 500 sur ~412×915, l'ordinateur était ~1,5 fois moins dense. La vitesse (3 px CSS/s par m/s) reste : l'impression de vitesse sur téléphone vient de l'écran étroit. Plafond 7 500 mesuré à 60 fps (16,8 ms moy., p95 16,8 ms) en 1920×1000 ; fixé au démarrage (pas de réallocation au redimensionnement) |
| **Correction du même jour : densité de référence 0,0133 / px CSS², plafond high 8 500** *(2026-10-03, remplace la ligne précédente)* | Le téléphone de l'utilisateur est en profil `high` (aucun critère `low` : GPU Adreno/Mali-G récent, 8 cœurs), pas `low` comme supposé : il affichait 5 000 particules sur 412 × 915, soit une densité ~4,4 fois celle de l'ordinateur — c'est ce rendu qu'il préfère. 0,0133 le restitue (5 014). Plafond mesuré sur la machine de l'utilisateur en 1920 × 1000 : 8 500 → 60 fps (16,7 ms, p95 16,9, aucune frame > 20 ms), 10 000 → ~47 fps (21,1 ms, p95 33,7). L'ordinateur reste ~3 fois moins dense que le téléphone : plus coûterait la fluidité |
| **Globe recentré sur mobile par `camera.setViewOffset`** plutôt qu'en déplaçant le canvas *(2026-10-03, demande utilisateur « le globe a l'air trop bas »)* | L'interface du bas (couches + crédits, ~150 px) dépasse le bandeau du haut (~50–115 px) : centré sur l'écran entier, le globe paraissait bas. Décaler la projection garde un canvas plein écran, et tout ce qui lit la caméra suit (pick, étiquettes, tuiles, zoom ancré, vent) ; déplacer le canvas aurait cassé les repères écran (étiquettes, tooltip, `canvasPoint`) |
| **Centre du globe aux 42 % de l'espace libre** (et non 50 %) *(2026-10-03, retour utilisateur « encore trop bas »)* | À 50 % le globe paraissait encore bas sur téléphone ; 42 % le remonte d'environ 55 px de plus sur 412 × 915 (décalage total 80 px), validé à l'œil en émulation |
| **Sous Brave, le nombre de cœurs est ignoré pour le profil GPU** *(2026-10-03)* | Brave brouille `navigator.hardwareConcurrency` (anti-pistage, valeur au hasard ≤ la vraie, différente par site) : la machine de l'utilisateur annonçait 4 cœurs sur globelayers.com (`tier low — hardwareConcurrency 4`, 1 500 particules, tuiles plus grossières) et le vrai nombre sur localhost (`tier high`). Les autres critères restent (nom de GPU, mobile à dpr < 2, `?tier=`) ; contrepartie : un vrai petit PC sous Brave passe en high (dette n° 68) |
| **Lot G : 8 pages couche + 8 pages région, texte fixe rédigé par Claude et relu, globe ouvert directement sur la page, résumé sous le bandeau + « Read more », tiroir ☰, l'adresse suit la couche** *(2026-10-24, choix utilisateur en brainstorming, spec `2026-10-24-landing-pages-design.md`)* | Search Console : une seule URL, 0 impression en 28 jours ; il faut des pages qui répondent à des recherches réelles (« world temperature map », « Sahara dust forecast »). Peu de pages soignées plutôt que des milliers par ville (risque de contenu mince). Pages pôles et Amazonie voulues par l'utilisateur pour sortir de l'ordinaire. Le tiroir prépare les futurs articles. Pas de « tracker » de cyclones : on n'a ni trajectoires ni noms. Vent forcé sur les pages vent/ouragans/typhons sauf « réduire les animations », sinon le texte ne correspondrait plus au globe. `/` et `/temperature-map/` gardés tous deux avec des textes distincts. Succès = 17 URLs indexées et impressions non nulles sous 4–6 semaines |
| **Lot G, exécution : vent éteint par défaut sur les pages d'entrée, allumé seulement sur vent, pression, ouragans et typhons ; ouragans et typhons en couche pluie** *(2026-10-24, décisions utilisateur en validation navigateur)* | Le vent, allumé par défaut sur un poste `high`, couvrait la couche sur toutes les pages et surtout sur les images de partage. Il reste là où il fait partie du sujet. La pluie montre mieux la structure d'un cyclone (bandes spiralées) que la pression ; le texte renvoie à la couche Pressure pour le centre. L'accueil garde le défaut du site |
| **Lot G, exécution : l'adresse suit la couche et garde la vue affichée** *(2026-10-24, revue finale I1)* | Choisir une couche bascule vers sa page (une combinaison couche/vent = une adresse). Vers une page sans vue la caméra ne bouge pas : sans la vue dans l'adresse, un lien copié ou le lien de partage d'une capture rouvrait la vue par défaut au lieu de l'image (anti-objectif de la spec). Écrite sous la garde « ma position » |
| **Lot G, exécution : textes des pages embarqués dans le bundle, plafond relevé à +12 Ko** *(2026-10-24, ruling)* | La navigation interne affiche le résumé et « Read more » sans recharger : il faut les 17 textes côté client (~10 Ko). Un `import()` dynamique ajouterait un aller-retour au premier « Read more ». 185,96 Ko gzip au merge |
| **Pas de réécriture en Rust / WebAssembly** *(2026-10-31, audit demandé puis chantier abandonné par l'utilisateur)* | Gain quasi nul pour le visiteur : le pipeline attend surtout le réseau NOMADS et tourne sur GitHub Actions ; le rendu est déjà en GLSL sur le GPU ; un bundle `wgpu`/Bevy pèserait plus que les ≈ 186 Ko gzip actuels (Three.js compris) ; il faudrait réécrire ~11 000 lignes et ~1 060 tests ; compiler Rust dépasse la RAM de la machine (1–2 Go). Seule piste ciblée gardée, à mesurer d'abord : `web/src/wind/sim.ts` en Wasm ou la simulation du vent sur GPU. |
| **Lot R5a neige : une seule couche, deux modes (Snowfall / Depth), Snowfall par défaut, cumul jusqu'à l'instant de la frise, 4 pages (monde, Alpes, Rocheuses, Japon), neige avant forêt** *(2026-10-31, décisions utilisateur en brainstorming, spec `2026-10-31-snow-design.md` §5.1)* | Deux entrées de menu auraient doublé une notion unique pour le visiteur ; un cumul se lit mieux qu'une intensité en cm/h sur 48 h ; la forêt (source hors GFS, statique) fera un lot séparé (R5b) |
| **Lot R5a : cumul depuis l'heure du run, ratio 10:1, deux couches au manifeste (`?layer=snowfall` / `?layer=snow_depth`)** *(2026-10-31, spec §5.2)* | Partir de « maintenant » imposerait de soustraire deux textures 8 bits dans le navigateur (perte de précision) ; partir de f003 donnerait une première image vide ; la légende dit « since <heure du run> ». 10:1 = convention grand public. Le mode est la couche : aucun nouveau paramètre d'URL ni contrat |
| **Lot R5a : neige isolée des échecs GFS, source dérivée secondaire `gfs_snow`** *(2026-10-31, décision utilisateur)* | Un champ neige absent ou aberrant ne doit jamais priver temp/vent/pluie de leur run neuf : la neige garde son run précédent, comme `gefs_chem`. Téléchargement séparé sur le même filtre GFS pour que l'échec reste confiné ; l'état flottant du cumul est sur R2 (npz) pour une reprise exacte, jamais relu dans un PNG 8 bits |
| **Lot R5a : SNOD manquant (9999 m, océans) → 0 cm, exclu du contrôle de plage** *(2026-10-31, exécution T1/T7)* | Sans masque, le maximum « observé » valait 9999 m partout et le contrôle `plausible` ne servait à rien ; masqué, la plage 0–30 m arrête une erreur d'unité |
| **Lot R5a : encodage Depth 1000 cm, bande « neige profonde » abaissée à 1,5 m** *(2026-10-31, mesure T7 puis décision utilisateur)* | GFS plafonne l'épaisseur vers 2–3 m même sur les calottes (max observé 276,7 cm) : la borne de 5000 cm prévue gaspillait la résolution 8 bits et une bande à 3 m n'aurait jamais été vue. Borne = max(276,7 × 1,2, 1000) ; dégradé détaillé 1 cm → 1,5 m, bande 1,5 → 10 m. Spec amendée (critère 4 reformulé) |
| **Lot R5a, exécution : entrées du menu par `menuEntries`** *(2026-10-31, ruling R4, revue de T5)* | Le plan disait `menuLayers(orderedLayers(...))`, mais la Review Focus 4 (tirée de la spec) prime : « Snow » doit rester joignable quand seul `snow_depth` est publié |
| **Lot R5a, exécution : note « since » visible sur mobile** *(2026-10-31, ruling R5)* | La spec §7 n'exempte pas le téléphone ; sans elle, le cumul est illisible (depuis quand ?). Coût : quelques px de hauteur, validé à 412 × 915 et 412 × 600 |
| **Lot R5a, exécution : plafond du bundle relevé de 186,02 à 189,03 Ko gzip (+3,0 Ko)** *(2026-10-31, ruling R6)* | La hausse vient surtout des textes des 4 pages embarqués dans le JS (même raison que le lot G : résumé et « Read more » sans rechargement) ; le reste = registre, modes, sélecteur |
| **Lot R5b forêt : couvert 2000 + pertes colorées par année, fin au zoom (tuiles), couche du menu qui masque la frise, couvert en intensité, tooltip couvert + année, 4 pages (monde, Amazonie, Bornéo, Congo)** *(2026-10-31, décisions utilisateur, spec `2026-10-31-forest-design.md` §5.1)* | Couvert seul ne montre pas la déforestation, pertes seules n'ont pas de contexte ; la grille météo 0,25° effacerait les « arêtes de poisson » (routes de 30 m) ; une donnée annuelle n'a rien à faire d'une frise de 48 h ; un curseur par année a été écarté au profit d'une seule image lisible |
| **Lot R5b : seuil de forêt à 30 % de canopée** *(2026-10-31, décision utilisateur)* | Convention Global Forest Watch, comparable aux chiffres publiés ; en dessous transparent et aucune perte comptée (la savane arborée ne noie pas l'image) |
| **Lot R5b : repli stockage niveau 8 sous ±30° (tropiques), niveau 7 ailleurs** *(2026-10-31, décision utilisateur ; estimation T4)* | Estimation par échantillon (1 bloc sur 13) : niveau 8 partout = 6,37 Go + 4,72 Go déjà sur R2 = 11,09 Go > quota gratuit de 10 Go. Repli estimé 3,63 Go ; réel **3,795 Go, 21 086 tuiles**, bucket ≈ 8,52 Go. Les trois régions des pages sont dans la bande. Défaut du workflow passé à 7 (revue finale M2) pour qu'un relancement ne dépasse pas le quota |
| **Lot R5c : zoom forêt profond partout, sans dépense — niveaux profonds sur Hugging Face** *(2026-11-07, décisions utilisateur)* | Demande : voir les petites parcelles déboisées **partout**, **budget zéro** (R2 à 8,52 / 10 Go). Écartés après reconnaissance : lire les GeoTIFF Hansen à la source (LZW en bandes d'une ligne sur 10° de large, sans CORS : plusieurs Mo par vue), tuiles Global Forest Watch (dépendance tierce, conditions floues ; gardées en plan B). Retenu : nos tuiles hébergées sur un dépôt dataset Hugging Face public. Profondeur **niveau 9 (≈ 76 m) + un cran de sur-zoom** plutôt que le niveau 10 (≈ 100 Go estimés) ; Hansen v1.12 conservé (v1.13 publiée, non retenue pour garder R2 et HF concordants) |
| **Lot R5c : archives WTPK par cellule de 10°, format maison** *(2026-11-07)* | Hugging Face limite un dépôt à < 100 000 fichiers (≈ 117 600 tuiles) : regroupement en archives lues par Range. PMTiles écarté : il suppose une grille carrée par niveau, la nôtre est 2:1. Cellule = celle du **centre** de la tuile (un z8 et ses z9 peuvent relever de cellules différentes) ; catalogue JSON → longueur du répertoire connue d'avance, une seule Range par cellule. Révision HF figée (sha) dans l'URL, pour qu'un nouvel envoi ne casse pas les clients |
| **Lot R5c : R2 inchangé hormis le manifeste ; champ `deep` optionnel** *(2026-11-07)* | `schema_version` reste 1 : un client antérieur ignore `deep`. Le manifeste a été réécrit **depuis la session** (`add-deep-manifest` local + PUT de l'API Cloudflare R2, accord utilisateur) plutôt que par le job `manifest`, qui exige `upload_hf` donc ≈ 4 h de régénération ; l'API ne pose pas `Cache-Control` (objet `DYNAMIC`, front en `no-cache` : sans effet). Ancien manifeste = fixture `tests/tiler/fixtures/r2-forest-manifest.json` |
| **Lot R5c : caméra plus basse seulement sous Forest et avec données profondes ; remontée en vol** *(2026-11-07, décision utilisateur)* | `FOREST_MIN_DISTANCE = 1 + (MIN_DISTANCE − 1)/4` ; quitter Forest en zoom profond remonte en vol (réutilise `Flight`), la limite normale n'étant posée qu'à l'arrivée ou à l'annulation (OrbitControls borne à chaque `update()`, la poser avant ferait un saut) ; téléphone comme ordinateur, profil `low` plafonné au niveau 8. **Bundle** 195,28 → **197,09 Ko gzip** (+1,81 : `deep.ts`, lecture Range, caméra), plafond relevé |
| **Lot R5b : canal B = part de forêt perdue, et perte invisible si B = 0 même avec une année** *(2026-10-31, rulings R3/R4)* | Sans part, un seul pixel perdu colorerait tout un bloc de 5 km de loin ; avec elle, l'opacité de la perte suit sa surface (une coupe fine reste visible au niveau 8). Prix accepté : petites pertes invisibles de loin, visibles au zoom |
| **Lot R5b : année la plus récente du bloc dans les niveaux réduits, gardée de loin** *(2026-11-01, décision utilisateur après la validation T8)* | Associative (composition exacte de la pyramide) et garde les arêtes de poisson ; de loin, les grandes zones de perte paraissent plus « récentes » (rouges) qu'au niveau 8 — l'utilisateur a préféré ne pas régénérer |
| **Lot R5b : année de perte lue au centre exact du texel, au niveau 0** *(2026-10-31, revue T5, Important)* | L'année est un code, pas une grandeur : le filtrage linéaire inventait des années intermédiaires aux bords (couleurs fausses). Couvert et part, continus, restent filtrés (mipmaps) |
| **Lot R5b : tooltip par lecteur de tuiles à file d'une demande** *(2026-10-31, revue T6, Important)* | Un survol rapide ou un échec persistant déclenchait une tempête de requêtes : un décodage à la fois, seule la demande la plus récente attend, cache négatif de 10 s ; texel exact de la tuile la plus fine, jamais celle d'un ancêtre |
| **Lot R5b : 404 Hansen — dalle listée absente seulement si elle ne peut cacher de forêt (R6), sinon repli `lossyear` v1.11 (R7), sinon erreur** *(2026-10-31, rulings pendant T4)* | Les listes officielles annoncent des dalles qui renvoient 404 ; les traiter toutes comme vides aurait pu effacer une forêt sans bruit (contraire à l'exigence « jamais de trou silencieux »). 4 dalles forestières concernées : pertes 2001–2023 seulement, inscrit au manifeste |
| **Lot R5b : Forest joignable sans manifeste météo, démarrage météo sans attendre la forêt** *(2026-10-31 ruling R8 ; 2026-11-01 revue finale M1)* | Le jeu forêt ne dépend pas de GFS. Inversement, attendre manifeste + index forêt (deux requêtes en série, jusqu'à 20 s si R2 est lent) aurait retardé l'accueil température : attente seulement si l'URL demande Forest |
| **Lot R5b, exécution : plafond du bundle relevé de 189,03 à 195,28 Ko gzip (+6,25 Ko)** *(2026-11-01, mesuré au build de la vague de correction)* | Code d'une couche d'un genre nouveau (tuiles) : manifeste et chargeur forêt, lecteur du tooltip, LUT 256 × 2, légende double, capture, frise masquée, plus les textes des 4 pages embarqués (même raison qu'aux lots G et R5a). Un `import()` dynamique ferait attendre le premier choix de Forest |
| **On reste sur GFS : pas de mise à jour horaire, pas de bandeau « next run », pas de modèle payant** *(2026-11-22, décision utilisateur)* | Impression de données « mises à jour toutes les 4–5 h » : le pipeline tourne bien chaque heure, mais GFS ne publie que 4 runs par jour (cycle + 3 h 55 → 03:55, 09:55, 15:55, 21:55 UTC ; GEFS-chem cycle + 5 h 55) et le front interpole déjà entre échéances de 3 h. Aucun modèle mondial gratuit ne tourne chaque heure (ECMWF, WeatherNext : 4 cycles, publiés plus tard ; HRRR/RAP : Amérique du Nord). Payant : seul IBM GRAF est mondial horaire, sur devis entreprise ; Meteomatics, Tomorrow.io, Meteoblue, OpenWeather, Google Air Quality, IQAir sont des API par point, inutilisables pour une grille 1440 × 721 × 20 échéances. Bandeau « next in ~X h » conçu puis abandonné par l'utilisateur (« on laisse comme c'est ») ; ne pas reproposer sans demande |
| **GlobeLayers devient le projet principal de l'utilisateur ; croissance d'abord, publicité au seuil de ≈ 5 000–10 000 visites humaines par mois, Premium plus tard** *(2026-12-05, décision utilisateur)* | Arbitrage avec pcsmithy.com (affiliation PC), mis en sommeil : sur 28 jours, GlobeLayers fait 81 clics Google pour 2 611 impressions (CTR 3,1 %, ×7 en 4 semaines) contre 13 pour 5 021 (0,26 %, plat). Ici une page de plus ne coûte aucune maintenance (données mises à jour par le pipeline), le coût fixe est ≈ 0 et les licences (NOAA domaine public, GeoNames et Hansen CC BY) autorisent la pub. Mais à ≈ 1 330 visites humaines par mois la pub rapporterait quelques dollars (estimation non mesurée : 2 à 8 $ pour 1 000 sessions) au prix des performances WebGL : P4 reste différée jusqu'au seuil. Pubs dans le texte des pages, jamais sur la carte ; Premium (modèle Windy), exports et widget payant seulement avec une audience récurrente. Revue commune des deux projets le **2027-03-01**. Détail, mesures et backlog : `docs/superpowers/specs/2026-12-05-growth-monetization-strategy.md` |
| **Lot H : six pages de croissance sans attendre les volumes Keyword Planner** *(2026-12-05, décision utilisateur)* | Les six pages répondent à des requêtes déjà vues en Search Console ; les pages neige doivent être en ligne avant le pic de janvier. Les volumes serviront au lot suivant |
| **Lot H : champs génériques `sections`, `figure`, `pin` dans `PageDef` plutôt que du code par page** *(2026-12-05, décision utilisateur, approche A)* | Le backlog produira d'autres pages pédagogiques ou à valeur live ; des champs optionnels ne changent pas le rendu des 25 pages existantes (test d'égalité) |
| **Lot H : `north-pole-temperature` affiche la valeur live épinglée au pôle ; anti-cannibalisation par les H1 seulement** *(2026-12-05, décision utilisateur ; H1 = choix de Claude)* | La requête « current temperature at the north pole » attend un chiffre que la page Arctique ne donne pas. Les H1 de `arctic-temperature-map` et `europe-heatwave-map` sont resserrés ; leurs `title`/`description` déjà indexés ne bougent pas. Si l'Arctique recule au bilan des moteurs, raccourcir d'abord ses deux phrases qui recoupent le pôle |
| **Lot H : l'épingle de page est levée en quittant la page, pas l'épingle de ville** *(2026-12-05, choix de Claude après relecture de la conception)* | Ne rien changer au comportement en production des villes (qui survivent aux changements de page) ; `origin: "page"` est capturé comme une ville (lieu public), « ma position » reste exclue |
| **Lot H : couper le vent sur `global-wind-patterns` garde la page** *(2026-12-05, décision utilisateur)* | Un enseignant qui coupe le vent pour lire la carte ne doit pas être renvoyé à l'accueil puis à `/wind-map/` ; `wind-map` et l'accueil gardent l'ancien routage |
| **Lot H : `global-wind-patterns` = page « cours » avec vue Atlantique propre, `wind-map` = page « outil »** *(2026-12-05, choix de Claude)* | Même globe que `/wind-map/` sinon, donc concurrence directe sur les mêmes requêtes ; texte de 983 mots niveau collège/lycée et schéma SVG des cellules |

## 6. Problèmes rencontrés & solutions

*(Y consigner les défauts non triviaux, surtout ceux trouvés par une revue plutôt
que par un test : ce sont eux qui se reproduisent.)*

| Date | Problème | Solution / leçon |
|---|---|---|
| 2026-08-29 | **Hypothèse « NOMADS OpenDAP `tmp2m`, zéro GRIB, zéro eccodes »** proposée pour contourner l'absence d'`eccodes` sur Windows. Vérifiée par `curl` avant d'être recommandée : **le service OpenDAP/GrADS de NOMADS est retiré** (avis NOAA SCN25-81, HTTP 301 vers une page de retrait). | Le GRIB2 est inévitable ; d'où l'approche A (§5). Leçon : **vérifier un endpoint externe avant de bâtir une approche dessus**, un `curl` coûte moins qu'une spec à réécrire. `filter_gfs_0p25_1hr.pl` vérifié vivant le même jour (516 Ko pour `TMP` 2 m, un pas horaire). |
| 2026-08-30 | Deux défauts trouvés en revue (aucun par test, hors CI) pendant l'exécution subagent-driven : un `pytestmark` **au niveau module** sur `test_grib_adapter.py` sautait aussi le test d'importabilité censé prouver que le module se charge sans `cfgrib` ; l'étape dry-run de `test.yml` était sautée dès que `history_check` échouait, privant le diagnostic de son artefact. | Corrigés respectivement en isolant le skip sur le seul test qui dépend de `cfgrib`, et en ajoutant `if: always()` (§5). Leçon : **un skip au niveau module désactive aussi les tests qui prouvent l'absence de dépendance** — à réserver au cas par cas. |
| 2026-09-02 | `#fatal { display: grid }` en CSS écrasait la règle UA `[hidden] { display: none }` sur le même élément : page entièrement noire au tout premier lancement (avant tout fetch), l'écran d'erreur fatale restant visible par-dessus le canvas alors qu'il portait l'attribut `hidden`. | Corrigé par `#fatal[hidden] { display: none }` (et symétriquement `#overlay[hidden]`). Leçon : dès qu'une règle CSS fixe `display` sur un sélecteur d'ID, l'attribut `[hidden]` a besoin d'un override explicite au même niveau de spécificité, sinon `display` gagne. |
| 2026-09-02 | `DataLoader.refresh()` réentrant, trouvé en revue : l'intervalle de rafraîchissement (15 min) et l'écouteur `visibilitychange` peuvent se déclencher au même instant et déclenchaient chacun un fetch, doublant la requête. | Corrigé par une promesse en vol partagée (guard de réentrance) — voir §5. |
| 2026-09-02 | Sur mobile (≤ 600 px), la légende et le slider se chevauchaient : les deux panneaux occupaient la même 3ᵉ ligne de la grille CSS. Trouvé par la validation visuelle propre à la tâche (pas en revue). | Corrigé en ajoutant une 4ᵉ ligne à la grille de l'overlay (`web/src/style.css`). La revue de la même tâche a par ailleurs ajouté le bouton de rechargement sur `webglcontextlost` et le repli (collapse) de l'overlay que le plan avait laissé tomber depuis la spec §5. |
| 2026-09-02 | Revue finale de branche : `#status` sans `grid-row`/`align-self` était auto-placé dans la ligne `1fr` de la grille et s'étirait sur toute la hauteur avec `pointer-events: auto`, bloquant la rotation du globe précisément dans les états dégradés de la spec §7. | `align-self: start` ; leçon : dans une grille avec une ligne `1fr`, tout panneau flottant doit fixer son alignement, sinon il remplit la ligne. |
| 2026-09-02 | Revue finale : le statut « Mise à jour impossible » posé par le `catch` de `applyData()` était effacé sous 60 s par le timer du bandeau, qui recalculait le statut sans connaître l'échec. | Drapeau `updateFailed` levé dans le `catch`, abaissé au prochain `refresh()` réussi, lu par `refreshBanner()`. Leçon : un état affiché par deux chemins doit dériver d'une seule variable, pas de deux écritures concurrentes. |
| 2026-09-05 | `workflow_dispatch` de `tiles.yml` renvoyait `404 workflow not found` : GitHub n'expose le déclenchement manuel que pour les workflows présents sur la branche par défaut, quelle que soit la `--ref` visée. `tiles.yml` n'existait que sur `feat/tiles`. | Résolu par la **PR #1** (branche `ci/register-tiles-workflow`, uniquement le fichier de workflow) mergée sur `master` par l'utilisateur (`d83e05e`) — un push/merge direct vers `master` était bloqué par le classificateur de permissions de la session. Leçon : enregistrer un nouveau workflow manuel sur `master` **avant** de développer dessus, sur une branche dédiée minimale. |
| 2026-09-05 | Téléchargement de la Blue Marble NASA (190 Mo) coupé en cours de transfert par le serveur (`curl: (18) transfer closed with N bytes remaining`), non couvert par `--retry` (curl ne classe pas l'erreur 18 comme transitoire). | `curl -C -` (reprise du fichier partiel) + `--retry-all-errors` + boucle de secours à 3 tentatives, sur les 4 téléchargements du job `map` (commit `9725961`). |
| 2026-09-05 | Le job `map (2)` (boîte la plus terrestre) a pris 2 h 55 sur le run v1, dominé par des téléchargements CEDA lents (GEBCO), proche de la limite de 6 h d'un job Actions. | Accepté sans optimisation pour la v1 (ruling explicite) ; si un futur run dépasse la limite, relancer boîte par boîte avec `--min-level`. |
| 2026-09-05 | `rclone copyto` a rencontré une erreur transitoire 501 `NotImplemented` sur les 4 petits objets du job `index` (2 tuiles niveau 0, `index.bin`, `manifest.json`), résolue au 2ᵉ essai par les retries internes de rclone. | Aucune action requise (le run a terminé vert) ; `--retries 5` explicite ajouté par précaution sur les deux `rclone copyto` concernés (`f18a90c`). |
| 2026-09-05 | `cf-cache-status: DYNAMIC` persistant sur les requêtes `HEAD` (`curl -I`) contre `data.globelayers.com`, malgré une Cache Rule confirmée correcte côté plan de contrôle (API Request Trace). | Fausse alerte : les requêtes `HEAD` ne sont jamais mises en cache par Cloudflare. En `GET` réel, le comportement est `MISS` puis `HIT` avec `Age` croissant — vérifié par le contrôleur sur les tuiles et `index.bin`. |
| 2026-09-05 | Dérive de la cible de caméra avec `zoomToCursor` activé : `OrbitControls` déplace la cible (`screenSpacePanning`), invalidant la garde de distance minimale à l'origine. | `zoomToCursor` retiré, caméra recentrée sur l'origine (§5) ; réimplémentation possible en spec 4 avec une cible fixe recalculée. |
| 2026-09-05 | **Jupes des patches de tuiles inversées** (orientées vers l'intérieur au lieu de l'extérieur) dans le code fourni par le plan — prouvé par calcul (produit vectoriel des sommets) par le reviewer, pas par un test qui existait déjà. | Corrigé immédiatement (T11, pas reporté) avec un test d'orientation dédié (`eefd53b`) ; sans lui, des fissures seraient apparues entre patches adjacents à l'usage. |
| 2026-09-05 | Un sous-agent d'implémentation avait ajouté `-z 40` (exagération verticale GDAL) pour faire passer une fixture de test au relief trop plat, réglant ainsi le code de production sur le test. | Rejeté en revue ; corrigé en rendant la fixture elle-même pentue (`-scale`, Float32) plutôt qu'en exagérant le rendu réel — un `-z` par niveau reste une option future si le hillshade grossier paraît trop doux à l'œil. |
| 2026-09-05 | **Uniforms non renvoyés au GPU** avec un `ShaderMaterial` partagé entre patches : sans `uniformsNeedUpdate = true` avant chaque tirage, tous les patches affichaient la texture/les paramètres du dernier patch dessiné. Trouvé en revue finale (Important), pas par un test. | Corrigé (`ffc0d71`) : `uniformsNeedUpdate = true` posé juste avant chaque appel de rendu par patch. Leçon : partager un matériau entre objets qui varient par uniform exige de forcer explicitement leur re-synchronisation, Three.js ne le fait pas seul. |
| 2026-09-05 | `ocean_only()` avec les réglages de rasterisation par défaut (sans `-at`, centre de pixel) manquait des îlots plus petits qu'un pixel de la sonde 64×64, les classant à tort comme océan pur (donc tuile non écrite alors qu'elle contient de la terre). Trouvé en revue finale (Important). | `all_touched=True` (`-at`) ajouté spécifiquement à la sonde de `ocean_only`, le masque terre normal (rendu des tuiles) reste inchangé ; test dédié avec un îlot de 0,002° (`f18a90c`). |
| 2026-09-06 | **OrbitControls reste en `TOUCH_ROTATE` à deux doigts** quand `enableZoom` et `enablePan` sont faux (`_onTouchStart` cas 2 retourne avant de changer l'état) : pendant un pincement, il tournait depuis le milieu des doigts, avec un saut d'environ 20° au premier mouvement. Trouvé en revue T3 (Important), prouvé sur la source vendorisée, pas par un test. | `ZoomOptions.onPinch(active)` → `controls.enableRotate = !active` (`f5f041a`). Leçon : désactiver une fonction d'OrbitControls ne vide pas sa machine à états ; lire le code du gestionnaire concerné avant de coexister avec lui sur le même canvas. |
| 2026-09-06 | Ordre des écouteurs : sur `pointercancel`, l'écouteur d'OrbitControls (enregistré le premier sur le canvas) réarmait `_rotateStart` pendant que `enableRotate` était encore faux, puis notre `onPinch(false)` le rétablissait — saut au prochain mouvement du doigt survivant. Trouvé en re-revue. | Écouteurs `pointerup`/`pointercancel` de `attachZoom` en phase de capture (`ab888e7`) : sur la cible elle-même, la capture précède les écouteurs bubble quel que soit l'ordre d'enregistrement. |
| 2026-09-06 | **Dérive du zoom ancré au cadrage final** (critère 1 en échec : 5 px à 1 cran/500 ms, 16 px à 60 ms, 198 px à 30 ms) alors que l'erreur par cran restait sous 0,1 px. Trouvé par la validation navigateur (DevTools MCP), reconstruit arithmétiquement (Σ résidu × a_i/a_final ≈ 13,9 vs 14,0 mesuré). | Garde `keepAnchor` (ancre conservée si le curseur bouge de moins de 1 px) + ε 0,1 → 1e-3 px, 6 itérations (`3ee3c2a`) : 0,0002 px re-mesuré. Leçon : un critère « < 2 px » se mesure avec le geste réel (cadence des crans), pas seulement par cran. |
| 2026-09-06 | Revue finale : la spec décrivait encore « nouvelle ancre à chaque événement », 4 itérations / 0,1 px, et ignorait `onPinch`, `keepAnchor`, `hitMarker`, `ndcFromCanvas`, la capture — six écarts nés des rulings d'exécution. | Spec resynchronisée (`2454f3e`) ; leçon : chaque ruling de revue qui change un comportement documenté doit toucher la spec dans le même round, sinon la « source de vérité » contredit le code. |
| 2026-09-05 | Un run partiel (moins de 8 boîtes) avec `upload=true` aurait écrasé `index.bin`, le niveau 0 et `manifest.json` sur R2 avec un jeu incomplet, invalidant l'index pour tout le monde. Trouvé en revue finale (Important). | Step d'envoi R2 conditionné à `FULL_SET` (les 8 boîtes exactement) ; avertissement explicite sinon (`f18a90c`). |
| 2026-09-12 | **Unités PMTF/PMTC déjà en µg/m³ dans le GRIB réel** — la spec supposait kg/m³ (`convert = ×1e9`). Clé eccodes `units` du message = `(10**-6 g) m**-3`, maxima observés 502 et 2416 sur la fixture. | `convert` fixé à l'identité pour `pm25`/`dust`, plages plausibles ajustées en conséquence (T4) ; spec §3 corrigée en T16 avec la mention « corrigé à l'exécution ». |
| 2026-09-12 | `typeOfLevel` réel de `TCDC` (nuages) est `atmosphere`, pas `entireAtmosphere`/`atmosphereSingleLayer` supposé par la spec ; en plus, le fichier NOMADS porte `TCDC:entire atmosphere` **deux fois** (instantané et moyenne 0–4 h). | `grib_keys` fixées sur la fixture réelle (`shortName tcc`, `typeOfLevel atmosphere`, `stepType instant`) pour lever l'ambiguïté entre les deux messages (T4) ; spec §3 corrigée en T16. |
| 2026-09-12 | Bornes plausibles `pm25`/`dust` de T4 `(0, 2000)`/`(0, 5000)` µg/m³ trop étroites : le dry-run CI contre NOMADS réel (run 34709677549) a produit `pm25` = 3 187 µg/m³, rejeté par la validation, chem reportée systématiquement en conditions réelles. | Élargies à `(0, 20 000)`/`(0, 50 000)` µg/m³ (T7 post-revue, commit `85ab007`) ; run suivant (34710076060) vert avec les 7 couches (`pm25` max 2 684, `dust` max 13 377). Encodage d'affichage (`sqrt` 0→500/0→2000) inchangé, sature au-delà (dette n° 32, §8). |
| 2026-09-12 | Demi-entiers de quantification : `np.rint` (arrondi au pair) côté Python et `Math.round` côté JS divergent exactement sur les .5 — un cas de test `roundtrip` initial (15 °C → pixel 178,5) tombait sur cette frontière. | Cas de test déplacé à une valeur qui ne tombe pas sur un .5 exact (20 °C → 187) dans la table de cas partagée Python/TS (T3/T8, corrigé avant exécution, cf. ledger). |
| 2026-09-12 | `float32` 273,15 : `ramp_row[...] − 273.15` en `float32` (NEP 50, promotion faible) donne un résultat légèrement différent du chemin réel du pipeline (`float64` avant soustraction), juste assez pour changer l'arrondi 8 bits à une valeur de test tombée pile sur une frontière de quantification (25,0 °C → x·255 = 195,5). Trouvé en TDD (T7). | Fixture de test castée en `float64` avant soustraction pour reproduire exactement `layer_pixels` ; `main.py` non modifié (écart de fixture, pas de pipeline). |
| 2026-09-12 | Fixture `test_chem_failure_carries_over_previous_entries` « à jour » sans le vouloir : le manifeste courant simulé ne surchargeait pas `chem`, qui restait donc déjà à jour (idempotence par source) — le test ne testait pas ce que son nom prétendait (0 téléchargement chem au lieu de l'échec attendu). Trouvé en TDD (T7). | Fixture corrigée pour que `chem` soit réellement périmé (même motif que le test voisin), exerçant réellement le mock d'échec de téléchargement. |
| 2026-09-12 | Trailers de commit `Co-Authored-By: Claude Haiku 4.5` sur 3 commits poussés (`ea54908`, `680525a`, `7194396`) — modèle d'implémenteur incorrect dans le trailer. | Réécriture prévue par `msg-filter` + force-push de `feat/layers` avant merge (branche personnelle) — ruling T5, non encore exécutée à la date de cette entrée. |
| 2026-09-12 | Agent de validation navigateur coupé par la limite de session après le câblage `main.ts` (T15), puis `mcp__claude-in-chrome__*` et `chrome-devtools-mcp` tous deux injoignables dans la session suivante. | Signalé BLOCKED sans boucler (consigne de la brief) ; validation reprise dans une session ultérieure où `mcp__brave-devtools__*` fonctionnait — 9/9 points mesurés (`.superpowers/sdd/2026-09-12-layers/validation-report.md`). |
| 2026-09-12 | Revue de code sur `activate()` (`web/src/main.ts`, `0f8f1dc`) : (1) `ui.setStatus("Couche indisponible")` non gardé par `activeId === id`, un statut d'échec tardif pouvait écraser celui d'une couche déjà activée entre-temps ; (2) repli récursif `activate(previous, …)` sans vérifier l'ensemble `failed`, risque de rebond réseau indéfini entre deux couches en échec persistant (panne R2). | Statut et repli conditionnés à `activeId === id` ; repli exclu explicitement de `failed` en plus de `previous`/`id` (`51c5d4a`). |
| 2026-09-13 | Le plan de la spec vent (tests T6) supposait à tort que Float32 stocke `RADIUS = 1,002` avec assez de précision pour `toBeCloseTo(RADIUS, 9)`, et qu'une vitesse ronde (10 m/s, 0 m/s) survit exactement à un aller-retour par l'octet 8 bits de l'`Encoding(-60, 60, "linear")`. Aucun des deux n'est vrai : 10 m/s décode 10,1176 m/s après quantification, 0 m/s tombe sur l'octet 128 qui décode 0,235 m/s. Trouvé en TDD (T6), pas en revue. | Tolérance `toBeCloseTo(RADIUS, 6)` ; tests « vitesse > 0 »/« dt borné » réécrits avec `v = 12` (octet 153, exact) et la dérive attendue calculée plutôt que supposée ronde. Code de production inchangé — écart de test seulement. |
| 2026-09-13 | Un sous-agent d'implémentation haiku a substitué son propre nom dans le trailer `Co-Authored-By` d'un commit malgré une instruction explicite le fixant à un autre modèle. | Message de commit réécrit par le contrôleur avant tout push (local seulement, aucun commit poussé avec le mauvais trailer) ; les dispatchs suivants ajoutent un `grep -c` obligatoire sur le trailer attendu avant d'accepter un commit d'implémenteur. |
| 2026-09-13 | Aucun navigateur joignable pour la validation de la spec vent (T11b) : `mcp__claude-in-chrome__list_connected_browsers` vide, `brave-devtools` et `chrome-devtools` en `CONNECT_TIMEOUT` sur toute la session d'exécution. | T11 scindée (ruling, ledger) : T11a (câblage, tests, build, budget) livrée ; T11b (critères spec §13 n° 1–6 et 8, mesure du tick `high` en conditions réelles) reportée à une session où un Chrome est connecté — voir §9. |
| 2026-09-13 | Revue finale de branche (I1) : le tick `high` mesuré à 4,57 ms (T6) venait d'une grille de test 8×5 cache-chaude, non représentative ; avec un champ réel le tick coûtait 9–15 ms, dominé par 24 000 appels `sampleValue`/tick (closure allouée, `decode()`, `Math.hypot`, allocation `vec3ToLonLat`). | `sampleUV` fusionné sans allocation, tampon `WindField.uv` entrelacé (§5, `e4b4d6a`). Leçon : un temps de tick mesuré sur une fixture de test minuscule ne prédit rien du budget réel avec des données de production. |
| 2026-09-13 | Revue finale de branche (I2) : `applyWind` — au second échec avec le même `generated_at`, `available` retombait à faux → `stopWind()` coupait l'ancien champ encore animé, et « Vent indisponible » n'était effacé que sur un chargement réussi (jamais quand le vent était coupé ou qu'un nouveau `generated_at` arrivait). | `present`/`windFailedNow`/`usable` recalculés à chaque `applyWind`, ancien champ conservé et toujours animé, statut = `windOn && windFailedNow`, `refreshBanner()` unique en fin (`2e77ec7`, `0996837`) ; déviation assumée de la spec §11 : switch laissé actif dans ce cas. |
| 2026-09-13 | Revue finale (I3) : `webglcontextlost` référençait `stopWind` avant sa déclaration `const`, avec des `await` entre les deux — `ReferenceError` possible au tout premier déclenchement de l'événement au démarrage. | `let stopWind` déclaré avant le gestionnaire (`2e77ec7`). Leçon : une déclaration `const` capturée par une closure enregistrée plus tôt dans le fichier reste en zone morte tant que l'exécution linéaire ne l'a pas atteinte, même si la closure n'est appelée que bien plus tard. |
| 2026-09-13 | Revue finale (I4) : seuil d'horizon `1/d` (valable pour un point à rayon 1) appliqué aux traînées de vent au rayon 1,002 — une bande de surface d'environ 3,6° se dessinait au-delà du limbe visible. | Seuil exact `(1 + √((d²−1)(R²−1)))/(d·R)` (§5, `73b3687`). |
| 2026-09-13 | Validation navigateur (T11b) : un correctif mineur de la vague de correction (report du reste d'accumulateur entre deux ticks) comptait ce reste deux fois dans `dt` — la simulation tournait 10 à 30 % trop vite selon la gigue du rAF, invisible en test unitaire mais mesurable au ratio px/s. | `dt = acc − carry` au lieu de `acc` (`a68d44b`), test « Σ dt ≤ temps écoulé » ajouté. Leçon : un correctif de dernière minute sur une formule d'accumulateur mérite le même test de conservation qu'un bug initial. |
| 2026-09-13 | Outillage de validation navigateur (Brave via `mcp__brave-devtools__*`) : sans `select_page`/`bringToFront`, Brave bride `requestAnimationFrame` à 1–2 Hz alors que `document.visibilityState` reste « visible » ; `resize_page` plafonne à 500 px de large (dette n° 35 déjà connue) mais `emulate(1000×800, dpr 1)` fonctionne ; `VITE_DATA_BASE_URL=/dev-data/...` passé en variable d'environnement est réécrit en chemin Windows par Git Bash avant d'atteindre Vite, imposant une URL absolue. | Onglet ramené au premier plan avant toute mesure de cadence ; `emulate` préféré à `resize_page` pour un viewport mobile précis ; `VITE_DATA_BASE_URL` toujours passée en URL absolue complète, jamais en chemin relatif, sous Git Bash. Les ratios px/s mesurés 2–3 s après une navigation étaient en outre faussés par le plafond de `dt` pendant le décodage des tuiles — mesurer en régime établi. |
| 2026-09-18 | Mesure de fps du nouveau rendu du vent : 27–57 fps très instables sur le serveur **dev** Vite (deux onglets animés, machine chaude), alors que la prod tenait 60 | Mesurer sur `vite build` + `vite preview` dans le même état machine : 60 fps stables. Ne jamais conclure sur un fps mesuré en mode dev ; comparer en A/B entrelacé (visible/caché) plutôt qu'en séquence. |
| 2026-09-18 | `TaskStop` sur un `npx vite` lancé en arrière-plan tue le shell mais **pas** le processus node : les ports 5173/4173 restaient pris, le serveur suivant échouait (`--strictPort`, exit 1) pendant que l'ancien continuait de servir la page | Inoffensif pour la validation (Vite dev relit les sources sur disque — vérifié par `curl /src/layers/registry.ts`), mais à nettoyer : `netstat -ano \| grep :5173` puis `taskkill //PID <pid> //F`. |
| 2026-09-18 | Validation du lot C sur `vite preview --port 4173` : plus de frontières ni de détail satellite | Le CORS du bucket R2 n'autorise que `localhost:5173` et la prod : sur tout autre port (ou par l'IP du PC pour un téléphone) les tuiles sont refusées et le site se rabat sur Blue Marble 4K. Pas une régression : **valider sur le port 5173**. Pour servir à la fois `localhost` et l'IP LAN, builder avec `VITE_DATA_BASE_URL=/dev-data/layers` **depuis PowerShell** (Git Bash réécrit un chemin absolu) puis `vite preview --port 5173 --strictPort --host`. |
| 2026-09-18 | Revue finale du lot C (C1) : un `div` d'étiquette recyclé gardait la valeur de l'étiquette précédente — « France » affichant « 23,4 °C », une ville sèche affichant la pluie d'une autre | La validation navigateur ne l'avait pas vu : faite en température, où chaque ville réécrit sa valeur. Remise à zéro du `span` à la réutilisation + test sur faux DOM minimal (`labels-layer.test.ts`). **Toujours valider les étiquettes sur une couche à `tooltipMin` (pluie) avec des pays visibles.** |
| 2026-09-18 | Revue finale du lot C (I1) : `applyRivers` réentrant — un clic pendant le démarrage créait deux maillages, le premier impossible à masquer | La garde était testée avant l'`await` et la variable assignée après ; `once()` ne dédupliquait que le téléchargement. Création + `scene.add` + écouteur regroupés dans un `once`. Même famille que le TDZ du lot vent : **relire chaque `await` de `main.ts` comme un point de réentrance.** |
| 2026-09-19 | Lot D, contrôle « tout est en anglais » : le garde-fou et le contrôle du bundle réutilisaient **la même liste de mots** — `palette vide` et le préfixe `racine` (sans accent, hors liste) sont passés, et le contrôleur a écrit « 0 mot français dans le bundle ». Trouvé par la revue finale, qui a lu tous les littéraux un par un. | Liste élargie aux mots-outils français (`avec`, `pour`, `dans`, `les`, `des`, `le`, `la`, `de`…) : presque toute phrase française en contient un. **Un contrôle qui partage l'angle mort de ce qu'il contrôle ne prouve rien** : vérifier par une autre voie (lecture exhaustive, lettres accentuées du bundle). |
| 2026-09-19 | Lot D : les shaders importés en `?raw` embarquaient leurs **commentaires français** dans le bundle ; le garde-fou ne lisait que les `.ts`. | `stripGlslComments` + plugin Vite en tout mode, garde-fou étendu aux shaders nettoyés et à `public/`. |
| 2026-09-19 | Lot D, validation à 500 px : le bouton de repli touchait le bord droit. Cause antérieure au lot : `#legend { width: calc(100vw − 1.5rem) }` sans `border-box` → légende de 500 px, grille élargie de 11 px ; le bouton About a seulement rendu le débordement visible. | `box-sizing: border-box` sur la légende mobile ; cibles tactiles du bandeau portées à 1,75 rem (Lighthouse `target-size`). |
| 2026-09-19 | Plan du lot D : `vite.config.ts` importait `./src/build/beacon` sans extension → avertissement Vite à chaque build et test, rupture annoncée avec le futur chargeur de config. | Import en `.ts` + `allowImportingTsExtensions` (`noEmit` déjà vrai). Les plans avec code complet sont transcrits défauts compris : la revue l'a attrapé. |
| 2026-09-19 | Sous Git Bash : `grep -c $'
'` a compté toutes les lignes (fausse alerte CRLF) et `grep` sur des lettres accentuées coupe les caractères multi-octets ; un heredoc `<<'EOF'` a aussi mangé des barres obliques inverses d'une regex Python. | Contrôles d'octets et de caractères en Python (`encoding="utf-8"`), `git ls-files --eol` pour les fins de ligne ; scripts à regex écrits par l'outil d'écriture de fichier, pas par heredoc. |
| 2026-09-19 | Lot D déployé, **l'utilisateur voit encore les villes et les pays en français**. La prod servait bien les fichiers anglais : `/geo/*` a un cache navigateur d'un jour (`_headers`, lot C) et l'URL n'avait pas changé → tout visiteur déjà venu gardait l'ancienne copie 24 h. Le contrôle de prod par `curl` ne pouvait pas le voir (pas de cache navigateur). | `GEO_VERSION` (empreinte FNV-1a des trois fichiers) ajoutée en `?v=` aux URL de `geo/loader.ts` ; `geo-loader.test.ts` échoue en donnant la bonne valeur dès que les données changent. **Tout fichier servi avec un cache long sous une URL fixe doit porter une version dans son URL.** |
| 2026-09-19 | Ciel étoilé : un matériau `transparent: true` aurait placé les étoiles dans la passe transparente de three, **après** le globe opaque ; sans test de profondeur elles se seraient dessinées par-dessus la Terre. Vu à la conception, avant tout rendu. | `transparent: false` + `AdditiveBlending` (three applique quand même le mélange) + `renderOrder` −1 ; verrouillé par `stars.test.ts`. |
| 2026-09-18 | Plan du lot C : trois défauts de **mon plan** trouvés par les revues, pas par les tests du plan — `rAF` différé posant `.on` après un retrait de la même frame (étiquette orpheline), rattrapage périmé re-sélectionnant 4 ms après une sélection naturelle, test d'angle par `acos(dot)` en Float32 mal conditionné à 0,2° | Le code complet dans un plan n'est pas une preuve : les implémenteurs le transcrivent fidèlement, défauts compris. Les revues de tâche et la consigne « ne force pas un test au vert, signale » ont fait leur travail. Mesurer un petit angle par la corde `2·asin(|s−e|/2R)`, jamais par `acos`. |
| 2026-09-26 | Revue finale (I1, lot F) : le classement de recherche mélangeait clés primaires et `alternatenames`, sans séparation — « paris » remontait Varsovie (surnom « paris of the north »), « beijing » remontait Basingstoke (« bei xin si tuo ke ») devant les vraies villes. | Index passé en format v2 : clés primaires et alternatives dans deux listes séparées, les alternatives triées après, réservées aux villes ≥ 100 000 hab. (§5). |
| 2026-09-26 | Revue finale (I2, lot F) : le tooltip épinglé à l'arrivée d'un vol était effacé par le premier mouvement de souris qui suivait, qui relançait le mode survol. | Un clic sur le globe seul lève l'épingle désormais ; le survol souris ne remplace plus un tooltip épinglé (le tactile ne change pas). |
| 2026-09-26 | Revue finale (I3, lot F) : `LabelsController` refusionnait socle + détail à **chaque** tuile arrivée pendant une rafale de zoom, chacune relançant tri et anti-collision. | `invalidate()` cadencée à une sélection au plus toutes les 100 ms (§5) ; la rafale est rattrapée par la sélection différée suivante. |
| 2026-09-26 | Validation navigateur T11 (V1) : coût de fusion socle + détail mesuré à 393 ms au pire (CPU × 4) — tri de ~36 000 candidats et recalcul des vecteurs unité à chaque tuile arrivée, pour un plafond d'affichage de 60 étiquettes. | Budget de 6 000 candidats de détail réparti par tuile, vecteurs unité calculés une fois à l'arrivée de la tuile plutôt qu'à chaque fusion (§5). Re-mesuré : refresh 124–159 ms (CPU × 4), 9 ms moy/19 ms max (CPU × 1), items passés de 43 605 à 13 538. |
| 2026-09-26 | Validation navigateur T11 (V2) : les arrondissements de Paris et Marseille apparaissaient dans les résultats de recherche et les étiquettes (« Paris 15 », « Marseille 08 ») — codés `PPL`/`PPLA5` chez GeoNames, pas `PPLX` (arrondissements/quartiers) comme prévu par la spec §3.1. | Filtre étendu aux sections numérotées d'une ville du socle à moins de 10 km (`drop_sections`, §5) ; effet de bord accepté : Seremban 2/3 (Malaisie, vraies villes) écartées par la même règle. |
| 2026-09-26 | Validation navigateur T11 (V3) : cibles tactiles du champ et de la liste de résultats mesurées à 35 px, sous les 40 px de la spec §5.5. | Hauteur minimale de 40 px posée sur le champ et les lignes de résultat (`6267fd3`) ; les boutons du bandeau restent à la taille de `#about-open` (§5, ruling — la spec §5.5 ne les visait pas). |
| 2026-09-26 | Task 6 : le test « une vue est demandée » à l'arrivée d'une tuile de détail ne testait rien — le chemin des fleuves (actif par défaut) déclenchait de toute façon une demande de vue, masquant l'absence de la ligne attendue côté détail. Trouvé en revue (plan-mandated), pas par le test lui-même. | Test réécrit avec `?rivers=0` et une assertion qui échoue réellement sans la ligne de câblage attendue (`88f2135`). Un test qui ne garde rien au retrait du code testé est un défaut à corriger, pas à ignorer. |
| 2026-09-26 | Task 10 : la grille CSS du panneau de recherche laissait `#status` se faire pousser par auto-placement dès que `#search-panel` était déplié (plan-mandated) ; `userNotice` (message « Location unavailable ») absent de la branche `noData` de `#status`. | Lignes/zones de grille explicites pour `#search-panel`/`#status` ; `userNotice` réintroduit dans la branche `noData` (`bcd37d3`). |
| 2026-09-26 | Task 1 (implémenteur Haiku) : l'apostrophe courbe U+2019 attendue par `_LATIN_PUNCT` et son test avait été mangée en écriture (apostrophe droite U+0027, docstring aux parenthèses doublées) — round 1 de revue trouvé, pas corrigé (round 2 nécessaire). | `_LATIN_PUNCT` élargie pour accepter les deux apostrophes (U+0027 et U+2019), test réécrit avec l'échappement `’` explicite plutôt qu'un caractère littéral dans la source (`8bae8fe`, `a1b3b30`). Leçon déjà connue (§6, 2026-09-13) : vérifier le trailer et le contenu exact produit par un implémenteur Haiku, pas seulement son résultat de test. |
| 2026-09-27 | Revue T8 (lot E, Important) : `FrameSet.ensure` restait bloqué après `dispose()` (promesse jamais résolue ni rejetée), et le `Limiter` avalait les erreurs de `onReady`/`settle` sans les journaliser — silencieuses, invisibles hors test. | Corrigés malgré le plan (ruling : le plan avait tort) : `ensure` rejette après `dispose`, erreurs journalisées. Trouvé au round 1 de revue de tâche, pas par un test qui existait déjà. |
| 2026-09-27 | Revue T8 : le préchargement de la couche active affamait le vent derrière elle — le `Limiter` tirait par priorité fixe, donc la couche s'accaparait les 3 téléchargements simultanés jusqu'à la fin de sa frise. | Tirage par rang : la source dont le prochain index voulu a le plus petit rang dans son propre ordre passe en premier, la priorité ne départageant qu'à rang égal (§5). |
| 2026-09-27 | Revue T12 (Important) : un jeu d'échéances (`FrameSet`) pouvait être lu avec le manifeste **nouveau** avant d'être re-clé sur ce manifeste — vent U/V mélangés à 6 h d'écart (paire d'un ancien run croisée avec un nouveau). | Re-clé synchrone dans `applyData` + garde de clé (`FrameSet.key`) vérifiée dans `wantFrames`/`applyTime`/`applyWindTime`/`settledAt` — défensif, coût nul si le cas ne se présente pas. |
| 2026-09-27 | Revue T12 (Important) : une éviction pendant `ensure()` (changement de couche en cours de chargement) était prise pour un échec réel de l'échéance — la couche restait grisée après un simple changement d'esprit de l'utilisateur. | Rejet ignoré si `activeId !== id` au moment où la promesse se résout (l'éviction n'est pas une panne). |
| 2026-09-27 | Revue finale de branche (Important) : une échéance en échec au tout premier chargement d'une couche grisait celle-ci pendant ~6 h, jusqu'à la prochaine tentative naturelle (pas de repli tenté). | Repli sur l'échéance voisine avant de déclarer la couche indisponible, échec expirant après 30 s (`RETRY_AFTER_MS`, bouton réactivé), délai réseau porté à 60 s (§5). |
| 2026-09-27 | Validation navigateur T13 : entre 601 et 900 px de large, la frise (`#timeline`) se dessinait au milieu du globe — `#legend`/`#controls` et `#timeline` se disputaient la même ligne de la grille CSS dans cette plage. | `#timeline` déplacé en `grid-row: 5` sous `#legend`/`#controls` (`grid-row: 4`), largeur `min(30rem, 100%)` (`9d84799`). |
| 2026-10-02 | **Prod : bandeau « Data is outdated », run GFS 18z de la veille encore servi à 16 h UTC** (signalé par l'utilisateur). Deux causes cumulées : le cron `12 * * * *` ne déclenche que 4 à 7 passages par jour (trous de 7 h constatés, `gh api …/runs?event=schedule`) ; et à 09:42, 06z s'arrêtait à f054 (absent) → `run 06z incomplet, le run 18z reste publié`, sans essai de 00z, pourtant complet. | Repli sur le run précédent tant qu'il reste plus récent que le publié (§5, test `test_incomplete_new_run_falls_back_to_complete_run_newer_than_published` écrit rouge d'abord) ; passage manuel `workflow_dispatch` → 12z publié à 16:21. Cron : dette n° 62. **Leçon :** le cron GitHub n'est pas un ordonnanceur horaire, ne rien concevoir qui suppose qu'il le soit. |
| 2026-10-02 | Revue finale `feat/cron-worker` (Minor, reclassé Important au regard de la spec « jamais le token ») : le corps d'erreur était tronqué à 200 caractères **avant** le masquage du token — un token à cheval sur la coupure aurait laissé sortir son début en clair. | Masquer d'abord, tronquer ensuite (`ca8aa03`), test « token masqué avant troncature » écrit rouge d'abord. **Leçon :** toute transformation qui découpe une chaîne doit venir après le masquage d'un secret. |
| 2026-10-02 | Run GEFS-chem 12z rejeté à f048 au premier passage lancé par `worldtemp-cron` : `dust : plage invraisemblable [0.0001013, 5.983e+04], attendu (0.0, 50000.0)` — une tempête saharienne dépassait le garde-fou ; pm25/dust restaient sur 06z, et le rejet se serait répété à chaque passage jusqu'au run suivant. | Bornes relevées (§5), tests « accepte les tempêtes sahariennes » écrits rouges d'abord, et « rejette toujours les erreurs d'unité ». **Leçon :** calibrer un garde-fou sur les maxima publiés (stats des fichiers de progression `layers/<run>/gefs_chem.json`), pas sur une journée calme. |
| 2026-10-03 | Revue finale `feat/capture` (opus, agent neuf) : **I1** des images bloquées ≥ 400 ms en plein vol « ma position » (onglet en arrière-plan, téléphone lent) déclenchaient l'écriture d'un point intermédiaire > 5°, levaient la garde, et l'arrivée écrivait la position ; **I2** `cityChosen()` appelé au départ du vol de ville : un vol annulé par un geste laissait la caméra près de « ma position » sans garde ; **Minor reclassé Important** : `roundRect` absent (iOS < 16, Firefox < 112) faisait échouer toute capture | I1 : `busy()` = `flight.active` dans `attachViewUrl`, aucune écriture pendant un vol (test rouge → vert) ; I2 : garde levée dans le rappel d'arrivée (branchement `main.ts`, vérifié au navigateur : vol Berlin interrompu → rien d'écrit) ; repli `rect` (test rouge → vert). Commit `a7a3dfb` |
| 2026-10-03 | Validation navigateur : premier essai de 📍 avec géolocalisation simulée sans vol (cause non élucidée, probablement le faux GPS posé juste avant le clic) puis écriture de la vue près du point simulé — alarme de fuite | Écartée : `d` inchangé (1,312 au lieu de 1,15) prouvait l'absence de vol, l'application ne connaissait aucune position ; second essai : URL vidée, rien d'écrit à 2° ni au retour sur le point, écriture reprise à 10° |
| 2026-10-03 | Densité de vent alignée sur un téléphone supposé `low` (1 500 particules) : le téléphone de l'utilisateur, en réalité `high` (5 000), est devenu ~3 fois moins dense, et l'ordinateur n'a gagné que ~46 % — signalé par l'utilisateur (« moins de particules sur téléphone ») | Hypothèse de profil vérifiée contre `gpu/tier.ts` (aucun critère `low` ne s'applique à un Android récent) au lieu d'être supposée ; densité de référence recalée sur l'ancien rendu `high` du téléphone, plafond ordinateur mesuré (merge `14bbdd1`) |
| 2026-10-03 | « Aucune différence en ligne » malgré les tests concluants en local : en ligne, Brave classait l'ordinateur de l'utilisateur en `low` (nombre de cœurs brouillé à 4), donc plafond de 1 500 particules avant comme après ; en local (non brouillé) et dans le navigateur piloté, `high` | Diagnostiqué par la ligne de console `[worldtemp] tier …` relevée par l'utilisateur sur les deux sites, puis `?tier=high` en ligne (rendu identique aux tests) ; correctif `isBrave` (merge `d6aed4a`). La même console a montré `ERR_BLOCKED_BY_CLIENT` : Brave Shields bloque le beacon Cloudflare Web Analytics (dette n° 67) |
| 2026-10-24 | Revue finale du lot G : la suppression de `web/public/sitemap.xml` (désormais généré) cassait `tests/test_indexnow.py`, donc le job `test` de la CI et le déploiement. | Test repointé sur `web/dist/sitemap.xml`, sauté sans build. Leçon : chercher les lecteurs d'un fichier dans tout le dépôt (Python compris) avant de le supprimer. |
| 2026-10-24 | Validation navigateur du lot G : à 1200 × 630 et qualité 82, une capture avec le vent pesait 216 Ko (plafond 150) ; la vue par défaut (Amériques) donnait une image « dust » vide. | Qualité 55 (48 pour les plus chargées), bandeau masqué ; vue choisie par couche pour les images seulement. |
| 2026-10-31 | Lot R5a, T1 : `SNOD` valait 9999 m sur tous les océans (valeur manquante GRIB) — le « max observé » mesuré était faux et la borne prévue (≥ 5000 cm) en découlait. | Manquants masqués (≥ 9000 m) → 0 cm, exclus du contrôle de plage, mesure refaite par région : 2,42 m Antarctique, 1,98 m Groenland (T1), 276,7 cm au plus sur le run complet (T7). |
| 2026-10-31 | Lot R5a, T1 : la sentinelle `CPOFP` −50 (« pas de précipitation ») est lue −50,0000076 et faisait échouer `plausible` (−50, 100). | Plage élargie à (−51, 101) ; `frozen_fraction` borne à 0..100 %. |
| 2026-10-31 | Lot R5a, T1 : messages `APCP` en double à f003/f006 dans le filtre NOMADS. | Doublons strictement égaux tolérés par `grib_adapter`, différents → `DecodeError` ; `startStep=0` choisit l'APCP continu. |
| 2026-10-31 | Lot R5a, T7 : l'attente en arrière-plan (run 12z complet puis republication) a été tuée par Claude Code faute de mémoire (RAM 1–2 Go). | Pas relancée (consigne mémoire) ; republication faite par le contrôleur. |
| 2026-10-31 | Lot R5a, R8 : la republication (run `41215975530`) a repris le run 06z (12z incomplet à 15:40 UTC), donc le manifeste de prod garde l'encodage Depth 5000 pour ce run, cohérent avec ses PNG. | Accepté : l'encodage 1000 arrive avec le premier run neuf publié par le code mergé ; la prod front ignore la neige d'ici là. |
| 2026-10-31 | Lot R5b, T4 : estimation en échec — `lossyear` de `80N_060W` et `00N_180W` listées par Hansen mais en 404. | Ruling R6 : absente seulement si elle ne peut cacher de forêt (les deux couches en 404, ou l'autre lue sans forêt ni perte), sinon erreur ; absentes journalisées (`26a9da7`). |
| 2026-10-31 | Lot R5b, T4 : génération complète 41229916700 arrêtée par la garde R6 sur 4 boîtes — `lossyear` v1.12 en 404 sur de la forêt (`20N_120W`, `10S_180W`, `20S_040W`, `00N_070E`), présents en v1.11. | Ruling R7 : repli sur GFC-2023-v1.11 pour ces dalles, journalisé et inscrit au manifeste ; les deux versions absentes → erreur (`4aa3bd9`). Génération 41234253797 verte. |
| 2026-10-31 | Lot R5b, T4 : la boîte 4 (Pacifique Sud, aucune forêt) n'écrivait aucune tuile et `du out/forest` faisait échouer le job. | Boîte vide valide (index vide, taille 0), disque de départ mesuré à part (`7909d60`). |
| 2026-10-31 | Lot R5b, T4 : parcours des blocs ligne par ligne avec un cache de 8 dalles → chaque dalle téléchargée ≈ 3 fois par boîte (50–100 Go). | Ruling R5 : cache dimensionné au parcours (40 fichiers), une dalle téléchargée une fois par boîte, vérifié en simulation (`e3b6179`). |
| 2026-10-31 | Lot R5b, T4/T8 : les attentes en arrière-plan de Claude Code (suivi des runs) ont été tuées faute de mémoire (RAM 1–2 Go). | Pas relancées ; suivi par appels ponctuels `gh run view`. |
| 2026-11-01 | Lot R5b, T8 : CI rouge sur `history_check` alors que le code était vert — `actions/checkout` clone en profondeur 1 et le pied de page (daté du 31) précédait le commit du 1er. | Réglé par cette mise à jour datée du 2026-11-01 ; cause de fond notée en dette n° 74 (`fetch-depth: 0`). |
| 2026-11-01 | Lot R5b : lacs noirs sous Forest (Victoria, Tanganyika, Titicaca) — la Blue Marble les rend presque noirs et aucune couleur météo ne les recouvre. Premier correctif (`eab1a34`, non vérifié au navigateur) : relever les pixels `land = 0`. La revue finale (I1) a vu qu'il éclaircissait l'océan côtier des tuiles ayant une carte (coutures avec les tuiles d'océan pur) ; la vérification Brave a montré en plus qu'il **ne touchait pas les lacs** : la carte OSM les compte comme terres (`land = 1` sur les tuiles z2–z5 du lac Victoria). | Lacs repérés au satellite seul : très sombres (max linéaire < 0,006–0,012) et non bleus (b − max(r, g) < 0,003–0,0045), seuils mesurés sur `blue-marble-4k.jpg` et les tuiles sat R2 (lacs ≤ 0,0028, océan ≥ 0,0042, forêts denses > 0,012 pour plus de 96 % des pixels) ; relevés à la teinte d'océan profond. Océan identique à « None » (écart moyen 0,01 / 255), lacs bleu nuit (`029ce76`). **Leçon :** vérifier une hypothèse de masque sur la donnée publiée avant d'écrire le shader. |
| 2026-11-07 | Lot R5c, revue T6 : `ZoomControl.setRange` ne ré-bornait pas la cible d'une molette en cours — une molette pendant la remontée (cible calculée avec l'ancien minimum) faisait tourner le rendu à 60 fps sans fin, OrbitControls ramenant la caméra à chaque image. | `aTarget` ré-borné dans `setRange` + test (`3c5f78d`). Leçon : changer les bornes d'un contrôle en cours de geste exige de ré-borner son état interne, pas seulement les options. |
| 2026-11-07 | Lot R5c : `add-deep-manifest` lancé sous Windows écrit en CRLF (`write_text`) ; la validation R2 refusait un aperçu sur le port 4173 (CORS R2 limité à `localhost:5173`). | Manifeste converti en LF avant envoi (diff réduit au seul bloc `deep`) ; validation refaite sur 5173. Leçon : un fichier publié depuis le poste Windows se contrôle octet pour octet contre la prod. |
| 2026-12-05 | Lot H, revue T3 (Important) : `summary.show()` efface la ligne live, et rien ne la recalculait en arrivant par le tiroir sur une page à épingle **de même couche** (`activate`, qui relance `applyTime`, n'est appelé que si la couche change) → ligne absente jusqu'à 60 s. | `applyPage` appelle `applyTime()` quand la page a une épingle et que la couche ne change pas (`activeId` lu avant `activate`) — `2a5b8dc`. Piège noté pour plus tard : le bouton vent appelle aussi `summary.show` (une future page à épingle et vent forcé perdrait la ligne). |

## 7. Historique par plan (chronologie)

| Date | Plan / branche | Statut | Merge | Tests |
|---|---|---|---|---|
| 2026-08-30 | feat/pipeline-gfs — pipeline GFS → texture (spec + plan superpowers) | ✅ mergé | `aa29c6f` | 94 local / 95 Actions |
| 2026-09-02 | feat/globe-heatmap — spec 2 globe + heatmap (spec + plan superpowers) | ✅ mergé, déployé | `fcaf208` | 60 vitest + 94 pytest local (1 skipped) / 95 pytest Actions |
| 2026-09-05 | PR #1 — enregistrement de `tiles.yml` sur `master` (débloque `workflow_dispatch` pour `feat/tiles`, §6) | ✅ mergé | `d83e05e` | sans objet (workflow seul) |
| 2026-09-05 | feat/tiles — spec 3 tuiles : pyramide géodésique, filtre température, domaine `globelayers.com` (spec + plan superpowers, 20 tâches) | ✅ mergé et déployé | `dcca866` | 91 vitest + 127 pytest local (5 skipped) / attendu 132 pytest Actions |
| 2026-09-06 | feat/navigation — spec 4 lot A : zoom ancré sur l'altitude, pincement, tooltip, fondu (spec + plan superpowers, 10 tâches) | ✅ mergé, déployé par CI | `aa4ab6e` | 146 vitest + 127 pytest local (5 skipped) |
| 2026-09-12 | feat/layers — spec 4 lot B1 : 7 couches scalaires, pipeline à deux sources (GFS + GEFS-Aerosols), manifeste v2 (spec + plan superpowers, 16 tâches) | ✅ mergée, déployée | `cd667bd` | 173 passed / 9 skipped pytest local (Windows) ; 171 vitest (21 fichiers) |
| 2026-09-13 | spec 4 lot B2 vent animé — spec `2026-09-13-wind-design.md` (`38e5f27`, critère 8 révisé en `d31a2a8`) + plan `2026-09-13-wind.md` (`cda0f39`, 12 tâches), exécutée subagent-driven sur `feat/wind` | ✅ mergée, déployée | `c120f81` | 236 passed vitest (26 fichiers) ; 184 passed / 9 skipped pytest local (Windows), 195 Actions |
| 2026-09-18 | feat/wind-clouds-polish — vent en quads instanciés (moins de particules, plus épaisses et plus longues) + nuages adoucis ; chemin borné (design en chat, pas de spec ni de plan) | ✅ mergée, déployée par CI | `0cc0d52` | 248 passed vitest (27 fichiers) ; pytest inchangé (aucun fichier Python touché) |
| 2026-09-18 | feat/rain-soften — `soften` 0,8 sur la pluie (une ligne de registre + test) | ✅ mergée, déployée par CI | `39ca638` | 248 passed vitest (27 fichiers) |
| 2026-09-18 | fix/rain-soften-04 — `soften` pluie 0,8 → 0,4 (verdict utilisateur) | ✅ mergée, déployée par CI | `1c66add` | 248 passed vitest (27 fichiers) |
| 2026-09-18 | fix/rain-no-soften — flou retiré de la pluie (verdict utilisateur final) | ✅ mergée, déployée par CI | `5c9b060` | 248 passed vitest (27 fichiers) |
| 2026-09-19 | feat/labels-rivers — lot C : étiquettes villes/pays avec valeur de couche, fleuves (spec `2026-09-18-labels-rivers-design.md` `fae97ec`, plan `2026-09-18-labels-rivers.md` `d545af6`, 12 tâches, subagent-driven le 2026-09-18 ; validée sur vrai téléphone par l'utilisateur le 2026-09-19) | ✅ mergée, déployée par CI | `c4ed59e` | 326 passed vitest (37 fichiers) ; 204 passed / 10 skipped pytest local (Windows) ; bundle 160,65 Ko gzip |
| 2026-09-19 | refactor/geo-wiring — dettes n° 42 (câblage geo extrait de `main.ts`, testable en Node) et n° 41 (étiquettes hors cadre ou sous un panneau, variante sombre, reliquats du lot C) ; chemin borné (design en chat, TDD, pas de spec ni de plan) | ✅ mergée, déployée par CI | `116991f` | 348 passed vitest (38 fichiers) ; 206 passed / 10 skipped pytest local (Windows) ; bundle 161,62 Ko gzip |
| 2026-09-19 | feat/public-site — lot D « site public » : site entièrement en anglais (`i18n/en.ts`, noms `name_en`), référencement (Open Graph, JSON-LD, robots, sitemap, favicon, manifeste, `og.jpg`), panneau About, beacon Cloudflare Web Analytics, commentaires GLSL retirés à la transformation (spec `2026-09-19-public-site-design.md`, plan `2026-09-19-public-site.md` 10 tâches, subagent-driven) | ✅ mergée, déployée par CI | `1295853` | 441 passed vitest (43 fichiers) ; 207 passed / 10 skipped pytest local (Windows) ; bundle 159,82 Ko gzip ; Lighthouse SEO 100 |
| 2026-09-19 | fix/geo-cache-bust — `GEO_VERSION` en `?v=` sur les URL de `geo/` : le cache navigateur d'un jour gardait les noms français après le lot D (signalé par l'utilisateur) | ✅ mergée, déployée par CI | `e359ebd` | 442 passed vitest (43 fichiers) ; bundle 159,84 Ko gzip |
| 2026-09-19 | feat/starfield — ciel étoilé procédural derrière le globe (`render/stars.ts`, 6 000 / 3 000 points à l'infini, passe opaque avant le globe), `og.jpg` recapturé ; chemin borné (design en chat, TDD, pas de spec ni de plan) | ✅ mergée, déployée par CI | `668cf7a` | 452 passed vitest (44 fichiers) ; bundle 160,88 Ko gzip (+1,04 Ko) |
| 2026-09-19 | feat/halo — halo d'atmosphère sur le pourtour du globe (`render/halo.ts`, feuille de route P3), `og.jpg` recapturé ; chemin borné (design en chat, TDD, pas de spec ni de plan) | ✅ mergée, déployée par CI | `dd7f8f0` | 461 passed vitest (45 fichiers) ; bundle 161,71 Ko gzip (+0,83 Ko) |
| 2026-09-26 | feat/search-cities — lot F : recherche de ville, « ma position », villes de détail GeoNames > 1 000 hab. (spec `2026-09-26-search-cities-design.md`, plan `2026-09-26-search-cities.md` 10 tâches, subagent-driven ; revue finale « With fixes » + vague de correction unique ; validation navigateur Brave T11, 3 tours de correctifs) | ✅ mergée | `98928fd` | 246 passed / 10 skipped pytest local (Windows) ; 553 passed vitest (51 fichiers) ; bundle 165,96 Ko gzip |
| 2026-09-27 | feat/timeline — lot E : curseur temporel des prévisions sur 48 h, pas de 3 h (spec `2026-09-27-timeline-design.md`, plan `2026-09-27-timeline.md` 14 tâches, subagent-driven ; revue finale « With fixes » + vague de correction unique ; validation navigateur Brave T13, 1 correctif CSS) | ✅ mergée | `9339e47` | 264 passed / 10 skipped pytest local (Windows) ; 608 passed vitest (54 fichiers) ; bundle 170,16 Ko gzip |
| 2026-10-02 | fix/run-fallback — repli sur le run précédent quand le plus récent est incomplet (bandeau « outdated » en prod) ; chemin borné (diagnostic en chat, TDD, spec lot E §3.2 révisée) | ✅ mergée, déployée par CI | `2be344a` | 265 passed / 10 skipped pytest |
| 2026-10-02 | feat/cron-worker — dette n° 62 : Worker Cloudflare `worldtemp-cron` qui lance `pipeline.yml` par `workflow_dispatch` chaque heure à :55 (spec `2026-10-02-cron-worker-design.md`, plan `2026-10-02-cron-worker.md` 4 tâches, exécution native + revue finale opus, 1 correctif) | ✅ mergée, déployée par CI | `daf210b` | 23 vitest `cron/` + 265 pytest (10 skipped) |
| 2026-10-02 | fix/dust-bounds — bornes plausibles poussière 500 000 et PM2.5 200 000 µg/m³ (tempêtes sahariennes) ; chemin borné (constat en chat, TDD) | ✅ mergée, déployée par CI | `465346b` | 272 passed / 10 skipped pytest |
| 2026-10-03 | feat/indexnow — signalement IndexNow au déploiement (`tools/indexnow.py`, fichier-clé, étape du job `deploy`) ; chemin borné (design en chat, TDD) | ✅ mergée, déployée par CI | `593bc4c` | 293 passed pytest (Actions), dont 11 nouveaux |
| 2026-10-03 | feat/capture — chantier audience ② : bouton 📷 (image PNG du globe + étiquettes + épingle + bandeau, partage natif sur tactile ou téléchargement) et vue caméra toujours à jour dans l'URL sans jamais « ma position » (spec `2026-10-03-capture-design.md`, plan `2026-10-03-capture.md` 8 tâches, exécution native ; revue finale opus « with fixes », 2 Important + 1 Minor reclassé corrigés) | ✅ mergée, déployée par CI | `8fea4fb` | 658 vitest (CI), 293 pytest ; bundle 170,16 → 173,34 Ko gzip |
| 2026-10-03 | feat/capture-save — menu « Share… / Save image » sur mobile (`ui/capture-menu.ts`, `share.ts` découpé en `captureChoices`/`shareImage`/`saveImage`) ; chemin borné (design en chat, TDD) ; validé en émulation tactile 412×915 et sur ordinateur | ✅ mergée, déployée par CI | `3e7f3bc` | 663 vitest locaux + timeout connu `geo-loader` (dette n° 65) |
| 2026-10-03 | feat/mobile-layout — légende et frise verticales sur téléphone, vent à densité d'écran ; chemin borné (maquettes ASCII, design en chat, TDD) ; validé en émulation 412×915 et 360×740, ordinateur inchangé à 1400×900, 60 fps à 7 500 particules | ✅ mergée, déployée par CI | `c2b91e2` | 669 vitest locaux + timeout connu `geo-loader` ; bundle 173,73 Ko gzip |
| 2026-10-03 | fix/mobile-polish — légende et frise collées aux bords, globe recentré entre bandeau et couches (mobile), densité de vent de l'ancien rendu téléphone + plafond 8 500 mesuré ; chemin borné | ✅ mergée, déployée par CI | `14bbdd1` | 674 vitest locaux + timeout connu `geo-loader` ; bundle 173,97 Ko gzip |
| 2026-10-03 | fix/brave-tier — nombre de cœurs ignoré sous Brave (profil GPU juste), centre du globe aux 42 % de l'espace libre sur mobile ; chemin borné (diagnostic avec l'utilisateur, TDD) | ✅ mergée, déployée par CI | `d6aed4a` | 677 vitest locaux + timeout connu `geo-loader` |
| 2026-10-24 | feat/landing-pages — lot G (chantier audience ③) : 16 pages couche/région générées au build + sitemap, résumé sous le bandeau, « Read more », tiroir ☰, adresse qui suit la couche, 16 images OG (spec `2026-10-24-landing-pages-design.md`, plan `2026-10-24-landing-pages.md` 6 tâches, subagent-driven ; revue finale opus « with fixes » : 1 Critical + 1 Important + 5 Minor corrigés, re-revue propre) | ✅ mergée | `964b001` | 779 vitest locaux, 283 pytest (10 skipped) ; bundle 185,96 Ko gzip |
| 2026-10-31 | feat/snow — lot R5a : couche neige à deux modes (Snowfall cumulé 10:1 depuis le run, Depth SNOD), source dérivée `gfs_snow` isolée, reprise exacte, 4 pages + images OG (spec `2026-10-31-snow-design.md`, plan `2026-10-31-snow.md` 8 tâches, subagent-driven ; revue finale « prêt à merger avec retouches légères » + vague de correction) | ✅ mergé `72ad975` | merge à suivre | 811 vitest (68 fichiers) ; 318 passed / 12 skipped pytest local |
| 2026-11-01 | feat/forest — lot R5b : couche Forest (Hansen GFC v1.12, couvert 2000 ≥ 30 % + pertes 2001–2024 par année) en tuiles jusqu'au niveau 8 sous ±30°, 7 ailleurs (21 086 tuiles, 3,795 Go sur R2), tooltip, légende double, capture, 4 pages + images OG (spec `2026-10-31-forest-design.md`, plan `2026-10-31-forest.md` 9 tâches, subagent-driven ; revue finale « prêt à merger avec corrections » + vague de correction) | ✅ mergé | `47af1b3` | 881 vitest (70 fichiers) ; 392 passed / 17 skipped pytest local ; bundle 195,28 Ko gzip |
| 2026-11-07 | feat/forest-deep — lot R5c : zoom forêt profond, niveau 9 partout (+ 8 hors tropiques) en 266 archives WTPK (117 615 tuiles, 15,92 Go) sur Hugging Face, manifeste R2 étendu de `deep`, caméra plus basse sous Forest et remontée en vol (spec `2026-11-07-forest-deep-zoom-design.md`, plan 7 tâches subagent-driven) | ✅ mergé | `dc85b0c` | 919 vitest (72 fichiers) ; 405 passed / 17 skipped pytest local ; bundle 197,09 Ko gzip |
| 2026-12-05 | feat/growth-pages-h — lot H : six pages de croissance (`north-pole-temperature` à valeur live épinglée, `europe-temperature-map`, `global-wind-patterns` avec sections et schéma SVG, `scandinavia-`, `himalaya-`, `pyrenees-snow-forecast`), champs `sections`/`figure`/`pin`, bascule du vent sans quitter une page sans couche, 6 images OG (spec `2026-12-05-growth-pages-lot1-design.md`, plan 7 tâches subagent-driven ; revue finale opus : 0 critique, 0 important) | ✅ mergé | `3367ee7` | 959 vitest (72 fichiers) ; bundle 202,90 Ko gzip |

## 8. Dette technique connue

| # | Dette | Impact | Statut |
|---|---|---|---|
| 1 | ~~Cible d'hébergement non tranchée~~ | — | ✅ résolu 2026-08-29 : GitHub Actions + Cloudflare R2/Pages (§5) ; R2 mis en service le 2026-09-02 (dette n° 7) |
| 2 | **`cfgrib` exige `eccodes`, sans roue Windows** (`eccodeslib` : Linux/macOS seulement) | `decode_grib` (`pipeline/grib_adapter.py`) ne tourne pas sur le PC de dev, skip local (`skipUnless`) | 🟡 contenu par l'approche A (§5) : `decode_grib` testé **réellement** sur Actions contre la fixture commitée `tests/fixtures/gfs_tmp2m.grib2` (test vert, pas un mock) — seul le poste Windows reste aveugle |
| 3 | ~~Encodage température dupliqué en trois endroits~~ (Python, GLSL, JS) sans garde mécanique | — | ✅ résolu par construction le 2026-08-30 (pipeline) et **honorée côté front le 2026-09-02** : `web/src/data/metadata.ts` lit `encoding`/`grid` depuis les métadonnées publiées, aucune constante recopiée |
| 4 | ~~Aucune source de heightmap fixée~~ | — | ✅ résolu 2026-09-05 : **GEBCO 2026** retenu (spec 3), relief encodé en hillshade GDAL (canal R des tuiles `map`), pas de displacement map séparée |
| 5 | ~~Pas de CI~~ : les tests ne tournaient qu'à la main | — | ✅ résolu 2026-08-30 : `.github/workflows/test.yml` exécute pytest + `history_check` + un dry-run NOMADS réel sur chaque push/PR |
| 6 | **GitHub désactive les workflows planifiés (`schedule`) après 60 jours sans commit** sur le dépôt | `pipeline.yml` s'arrêterait silencieusement si le dépôt reste inactif deux mois | 🔴 ouvert ; se réveille via un `workflow_dispatch` manuel ou un simple commit — à surveiller si le projet marque une pause |
| 7 | ~~R2 non activé~~ | — | ✅ résolu 2026-09-02 : bucket `worldtemp`, `r2.dev`, CORS, token, 4 secrets GitHub posés ; **`pipeline.yml` réactivé** (`gh workflow enable`), premier run réel publié (§9) |
| 8 | **`actions/checkout@v4`, `actions/setup-python@v5`, `actions/upload-artifact@v4`** tournent sur Node 20, déprécié côté GitHub Actions | Migration future vers les majeures suivantes à prévoir (pas encore annoncée comme bloquante) | 🟡 à surveiller |
| 9 | **Critère 6 de la spec (secret R2 invalide → run rouge exit 4, `latest.*` intact) non testé de bout en bout** : le Secret Access Key n'a pas été conservé côté utilisateur, le casser aurait imposé de recréer le token | Le chemin est couvert par les tests unitaires de `publish.py` (exit 4) mais pas vérifié contre R2 réel | 🟡 ouvert — à faire à la prochaine rotation du token : poser une valeur fausse, `gh workflow run`, vérifier, remettre la vraie |
| 10 | **Le job `deploy` de `test.yml` reconstruit le frontend** (`npm ci` + `npm run build`) au lieu de réutiliser l'artefact `web-dist` déjà produit par le job `web` | Double build à chaque déploiement ; quelques dizaines de secondes de CI perdues, pas de risque fonctionnel | 🟡 mineur, ouvert |
| 11 | **Aucun test unitaire sur `web/src/ui/overlay.ts`** : ni le repli/dépli de l'overlay, ni l'affichage du statut d'échec de rafraîchissement (`refresh()` qui échoue) ne sont couverts par Vitest, seulement validés à l'œil | Une régression sur ces deux comportements ne casserait aucun test | 🟡 ouvert |
| 12 | ~~`ImageBitmap` de la heatmap remplacée non fermé~~ | — | ✅ résolu 2026-09-02 (revue finale) : `close()` après `dispose()` de la texture précédente, test `loader` dédié |
| 14 | **Reliquats mineurs de la revue finale de branche (2026-09-02)**, non corrigés : `uGridSize` semé à (1440, 721) dans `globe.ts` ; `resize()` ne réapplique pas `setPixelRatio` (changement d'écran) et n'a pas de garde `h = 0` ; boucle rAF et `setInterval` continuent après `webglcontextlost` ; échec de chargement de la Blue Marble → écran fatal au lieu du globe seul (cas absent de la table §7 de la spec) ; `#ad-slot` masqué sans hauteur réservée (spec §5 ambiguë, phase 6 tranchera) ; légende `min-width: 16rem` (224 px) au lieu de 256 px ; repères `stats` en texte aux extrémités, pas positionnés sur la barre ; regex de tier `Arc|Xe` trop courte (spec §4) ; asymétrie `num()`/`str()` dans `metadata.ts` ; pas de `concurrency` sur le job `deploy` ; `_headers` sans `nosniff`/`Referrer-Policy` | Polish, aucun impact sur les critères d'acceptation ; à prendre au fil des specs 3 et 4 | 🟡 ouvert |
| 13 | **`navigator.hardwareConcurrency === 0` traité comme « aucun signal »** dans `web/src/gpu/tier.ts`, alors que la spec écrit littéralement « ≤ 4 → tier low » | Cas surtout théorique (peu de navigateurs renvoient 0 plutôt que `undefined`) ; un appareil qui renverrait 0 recevrait le tier `high` au lieu de `low` par ce seul critère | 🟡 théorique, ouvert |
| 15 | **Volume réel des tuiles `map` ≈ 4,5 Go**, contre l'estimation initiale de la spec (< 1,5 Go) : PNG RGB peu compressible | Sous les 10 Go du plan R2 gratuit pour l'instant, mais la marge fond plus vite que prévu si un futur jeu de données s'ajoute | 🟡 ouvert — compression à revoir en v2 (palette indexée, quantification) |
| 16 | **Hillshade calculé avec un `-s` (échelle degrés→mètres) constant**, alors que la distance réelle d'un degré de longitude diminue vers les pôles | Le relief est légèrement sous-estimé aux hautes latitudes (l'axe est-ouest y est compressé par rapport à l'axe nord-sud, non compensé) | 🟡 mineur, ouvert |
| 17 | **Coutures possibles aux bords des 8 boîtes GEBCO** : chaque boîte est traitée indépendamment, sans marge de recouvrement au découpage | Non observé à l'œil lors de la validation T17 (les jonctions testées tombaient à l'intérieur d'une boîte), mais pas garanti à toutes les frontières de boîte | 🟡 ouvert — marge de recouvrement (`margin`) à ajouter en v2 si une couture est repérée |
| 18 | **Les lacs restent classés « terre »** dans le masque terre/mer (canal G), faute de source dédiée — le masque vient des polygones de côtes OSM, qui ne découpent pas les lacs | Un lac apparaît hillshadé/coloré comme la terre environnante au lieu d'être traité comme de l'eau | 🟡 mineur, ouvert, documenté dans la spec §2 |
| 19 | **Une tuile en échec de chargement n'est réessayée que si la caméra bouge** (aucune tentative périodique en arrière-plan) | Un blocage réseau transitoire peut laisser une tuile manquante affichée en repli sur l'ancêtre jusqu'au prochain mouvement de caméra | 🟡 mineur, ouvert |
| 20 | **`r2.dev` et `worldtemp.geoviz.workers.dev` encore actifs** en plus du domaine personnalisé `globelayers.com` | Deux points d'accès non officiels au même contenu restent joignables après le lancement du domaine définitif | ✅ résolu 2026-09-05 (après merge) : `r2.dev` désactivé par API (401), origine `workers.dev` retirée du CORS, `workers_dev: false` déployé |
| 21 | **Critère 6 de la spec 3 (tier `low` fluide, < 100 Mio) validé uniquement en simulation desktop** (`?tier=low` sur Chrome DevTools), pas sur un téléphone réel | `?tier=low` force le profil de rendu mais ne reproduit ni le GPU mobile, ni la mémoire, ni le `devicePixelRatio` d'un appareil réel | ✅ résolu 2026-09-05 (soir) : validé par l'utilisateur sur son téléphone — fluide la plupart du temps, léger lag occasionnel |
| 22 | **Mineurs différés de l'exécution de la spec 3** (liste non exhaustive, détail dans le ledger d'exécution git-ignoré) : `patchSphere` recalculé à chaque patch à chaque frame plutôt que mis en cache par `tileKey` ; `pump()` (chargeur de tuiles) retrie toute la file à chaque appel ; une promesse rejetée dans `loader.start()` (`onLoad` qui lève) n'est pas gérée ; `resize()` de la scène sans garde sur une largeur nulle ; `tiler/grid.py::tile_range` suppose une boîte déjà alignée sur la grille (arrondit silencieusement sinon) ; `HAS_GDAL` ne vérifie la présence que de `gdalwarp`/`ogr2ogr`, pas de `gdaldem`/`gdal_rasterize` | Polish et robustesse marginale, aucun impact sur les critères d'acceptation de la spec 3 | 🟡 ouvert |
| 23 | ~~Zoom à deux doigts trop sensible sur téléphone~~ (cause : OrbitControls multiplie `d`, pas l'altitude) | — | ✅ résolu 2026-09-06 côté code (dolly sur l'altitude, spec 4 lot A, §5) ; **confirmé sur téléphone réel le 2026-09-12** par l'utilisateur (critères 3 et 5 de la spec ✅) |
| 24 | **Le tooltip et le marqueur ignorent les `safe-area-inset-*`** : `placeTooltip` borne au canvas seul (`#overlay`, lui, respecte les insets) | Sur un téléphone à encoche, un tooltip près du bord haut ou d'un bord en paysage peut passer sous l'encoche | 🟡 ouvert — marges par côté alimentées par `env(safe-area-inset-*)` |
| 25 | **Reflows forcés sur les chemins chauds** : `getBoundingClientRect()` à chaque frame d'ancre (`zoom.ts`) et par doigt par mouvement (`main.ts`), `offsetWidth/Height` du tooltip à chaque survol | Jusqu'à ~4 reflows par événement d'entrée ; aucun jank mesuré (0 draw call au repos), assurance à prendre en cachant le rect du canvas pendant un geste | 🟡 mineur, ouvert |
| 26 | **Pincement trackpad macOS non compensé** : il arrive en `wheel` avec `ctrlKey` et de petits deltas (OrbitControls multiplie par 10 dans ce cas, `normalizeWheel` non) | Zoom trackpad ~10× moins sensible que voulu ; le défilement à deux doigts (geste usuel) n'est pas touché | 🟡 ouvert, hors périmètre spec 4 lot A |
| 27 | **Colorimétrie de la lecture CPU vérifiée sur Chrome seul** : le bitmap `colorSpaceConversion: "none"` traverse un canvas 2D `srgb` ; ±0,02 °C mesuré sur Chrome | Un décodage géré en couleur (Firefox/Safari) décalerait toutes les valeurs du tooltip | 🟡 ouvert — contrôle d'une valeur sur Firefox et Safari après déploiement |
| 28 | **Mineurs différés de l'exécution de la spec 4 lot A** (détail dans le ledger git-ignoré) : `ZoomControl.dispose()` sans appelant (pas de teardown de scène) ; moitié événementielle de `attachZoom`, `createTooltip` et câblage `main.ts` sans test (règle Vitest logique pure) ; test « limbe 80° » qui démarre derrière l'horizon ; `TapDetector` : `up` d'un id inconnu décrémente le compteur sans resynchroniser ; convergence molette testée sur `aNew` (facteur 4/3) ; `projectToScreen` sans test `ndc.z ≥ −1` | Polish, aucun impact sur les critères d'acceptation | 🟡 ouvert |
| 29 | ~~`tiles.yml` invalide depuis `f18a90c` (2026-09-05)~~ : ligne 149, `run: echo "… : index.bin, …"` en scalaire YAML nu contenant `: ` → « Invalid workflow file », run rouge de 0 s à chaque push et **tout `workflow_dispatch` futur aurait échoué** (le dernier run manuel réussi, 33976497547, précède ce commit) | Régénération des tuiles impossible tant que non corrigé ; découvert par le faux rouge après le merge de la spec 4 | ✅ résolu 2026-09-06 (`b64a0da` puis correctif réel) : scalaire bloc `run: \|` ; en prime `fromJSON(inputs.boxes \|\| '[0,1,2,3,4,5,6,7]')` |
| 30 | **`cfgrib`/`xarray` toujours listés dans `pipeline/requirements-grib.txt`** alors que le décodage GRIB (`grib_adapter.py`) appelle désormais `eccodes` directement par clés (spec couches, 2026-09-12) ; `grep -rn "cfgrib\|xarray" pipeline tests` ne trouve plus que ce fichier | Dépendance installée pour rien sur Actions (`eccodeslib` suffit) | 🟡 ouvert — élaguer `requirements-grib.txt` une fois confirmé qu'aucun outillage annexe ne s'appuie encore sur `xarray`/`cfgrib` |
| 31 | ~~`gfs/latest.png`/`gfs/latest.json` (schema 1) republiés en parallèle de `layers/latest.json` (v2)~~, pour les clients déjà chargés sur l'ancien contrat | Deux formats de sortie à maintenir, deux fois plus d'objets R2 pour `temp` | ✅ résolu 2026-09-13 (commit `596b247`, T1 spec vent) : code retiré (`config.py`, `metadata.py`, `main.py`) ; **objets R2 `gfs/latest.*` à supprimer à la main après déploiement** |
| 32 | **Encodage 8 bits `pm25`/`dust` sature au-delà de 500/2 000 µg/m³** alors que la plage plausible brute a été élargie à 20 000/50 000 (T7, §5) — seule la validation d'ordre de grandeur a bougé, pas l'`Encoding` d'affichage | Un panache de pollution exceptionnel (> 500 µg/m³ pm25 ou > 2 000 µg/m³ dust, déjà observé une fois à 2 684/13 377 sur un run réel) s'affiche à la couleur du maximum de la légende au lieu d'une couleur distincte | 🟡 ouvert — revoir `Encoding.max` de `pipeline/layers.py` si ces dépassements se répètent |
| 33 | **`except Exception` large dans `pipeline/main.py::_process_source`** (mandaté par le plan) | Une exception inattendue et non liée aux échecs source/décodage/validation prévus serait avalée comme un simple échec de source secondaire | 🟡 mineur, ouvert |
| 34 | **`grib_adapter.py::_message_keys` avale les exceptions eccodes** (mandaté par le plan) | Une clé GRIB manquante ou un message corrompu se traduit en clé absente plutôt qu'en erreur explicite, potentiellement masquant un problème de fichier NOMADS | 🟡 mineur, ouvert |
| 35 | **Disposition mobile validée à 500 px, pas 400 px** : le pont `mcp__brave-devtools__*` impose une largeur de fenêtre minimale de 500 px (`resize_page(400, …)` retombe à 500) | Le point de rupture CSS (`@media (max-width: 600px)`, `web/src/style.css:158`) rend le comportement à 400 px identique en théorie (pas de rupture intermédiaire), mais non mesuré directement | 🟡 ouvert — à re-tester avec un outillage sans plancher de largeur si disponible |
| 36 | **Mineurs différés de l'exécution de la spec couches** (liste courte, détail dans le ledger git-ignoré) : `config.RUN_AVAILABILITY_DELAY`/`MAX_CANDIDATES`/`MAX_FORECAST_HOUR` dupliquent `sources.GFS` ; `pressure` sans `stepType` dans `grib_keys` ; `validate_range` non défensive sur NaN (couverte par `validate_grid` en amont) ; `upload_r2` avec liste vide non testé ; casts `as Rgba` (`colormap.ts`) et `as string` (éviction `LayerCache`) ; `lutFor` ré-indexe l'encodage à chaque appel ; `render()` de `layers-menu.ts` sans aucun bouton activé ; `setLegendVisible(false)` ajouté hors brief ; `setActive(id inconnu)` laisse tout le groupe à `tabIndex -1` ; `cursor: not-allowed` redondant sur un bouton déjà `disabled` | Polish et robustesse marginale, aucun impact sur les critères d'acceptation de la spec couches | 🟡 ouvert |
| 37 | ~~**Statut « Couche indisponible » (spec §13) invisible quand le repli réussit** : `activate()` pose `layerNotice` puis appelle le repli, dont le chemin nominal remet `layerNotice` à `null` avant tout `refreshBanner()` ; le message n'apparaît que si aucun repli valide n'existe~~ | L'utilisateur voit le bouton se griser et la vue revenir en arrière sans explication ; trouvé par la revue finale (I3), resté ouvert après la vague de correction unique | ✅ résolu 2026-09-12 (avant merge) : `layerNotice` posé après le retour du repli, avant le dernier `refreshBanner()` |
| 38 | **Mineurs différés de l'exécution de la spec vent** (détail dans le ledger git-ignoré `.superpowers/sdd/2026-09-13-wind/progress.md`) : nom de test `test_happy_path_publishes_seven_layers_and_manifest_last` inexact (9 couches, T2) ; `compassPoint(deg)` sans garde sur `deg` négatif (index négatif, inatteignable via `formatWind`, T4) ; `isVisible` avec une garde `p.length() \|\| 1` superflue (`p` toujours à 1,002, T5) ; le garde du constructeur de `WindSim` n'est pas testé (T6) ; `render/wind.ts` sans test sur la garde de taille du tampon, `matrixAutoUpdate = false` sans commentaire (T7) ; `wind/loader.ts` avec un helper `close()` dupliqué, sans test « U et V échouent » ni « un seul `generated_at` change » (T8) ; `controller.ts` avec un clamp `dt` redondant avec `sim.step` (idempotent, T9) ; `wind-toggle.ts` avec un `render()` initial redondant avec le HTML, `setDisabled` qui efface `title`, et **`setDisabled(true)` qui grise le bouton sans ramener `aria-checked` à cohérence** — un switch désactivé après un `?wind=1` reste annoncé `aria-checked="true"` aux technologies d'assistance (trouvé en validation navigateur T11b) ; `main.ts` avec trois `!` empilés sur `entryU`/`entryV`/`manifest` (T11a) | Polish et robustesse marginale, aucun impact sur les critères d'acceptation de la spec vent ; ~~le second échec au même `generated_at` qui grisait le switch sans statut affiché (T11a)~~ et ~~la closure `at` de `sampleValue` dans le chemin du tick vent (T6)~~ sont résolus par la revue finale et la vague de correction (§5, `2e77ec7`/`0996837`/`e4b4d6a`) ; ~~`setDisabled(true)` sans `aria-checked` cohérent et `setDisabled` qui efface `title`~~ résolus par `ui/toggle.ts` (lot C, `06ec312`) | 🟡 ouvert |
| 39 | **Boucle `SceneHandle.onFrame`/`loop()` de `render/scene.ts` sans couverture Vitest** : parké en T9 (ruling, ledger) car `createScene` instancie un `WebGLRenderer`, non instanciable en Node — convention du projet « Vitest logique pure, rendu à l'œil » | Une régression sur l'inscription/désinscription des abonnés `onFrame`, ou sur le déclenchement du rendu continu, ne serait détectée que par la validation navigateur (critère 4 de la spec vent : 0 draw call vent inactif), pas par un test automatisé | 🟡 ouvert |
| 40 | **Critère 8 initial de la spec vent (tick ≤ 4 ms) non atteignable sur la machine de référence** avec un champ réel à `N = 12 000` (tick seul mesuré 10,9–13,2 ms, §6) ; critère révisé le 2026-09-13 vers un budget de frame (§5) | Si un tick ≤ 4 ms redevenait nécessaire (davantage de particules, machine plus modeste), l'échantillonnage bilinéaire CPU par particule resterait le poste dominant même après `sampleUV` fusionné | 🟡 ouvert — pistes non retenues faute de nécessité actuelle : champ `Float32` pré-décodé (évite le décodage linéaire par lecture), simulation déportée en Web Worker |
| 41 | **Reliquats du lot C** (revue finale 2026-09-18, détail dans le ledger git-ignoré `.superpowers/sdd/2026-09-18-labels-rivers/progress.md`) : étiquettes coupées au bord droit de l'écran ou passant sous le bandeau de statut (`projectToScreen` sans marge) ; variante sombre indexée sur `source === null` (couche aux pixels illisibles → texte sombre sur couche colorée) ; 36 lignes de rang 8 jamais affichables dans `countries.json` ; `fit_budget` sans plafond d'itérations ; double projection dans `LabelsController.refresh()` ; `deps.size()` lu 2–3 fois par vue ; rattrapage non annulé à l'extinction (inoffensif) ; écouteur `onViewChange` des fleuves actif même éteint ; commentaire du `catch` externe de `scene.ts` périmé depuis l'isolation des écouteurs de vue ; `labels/data.ts` n'écarte pas un `cap` hors {0,1} ; octet réservé de `rivers.bin` non vérifié | Cosmétique ou robustesse marginale ; aucun critère d'acceptation touché | ✅ résolu 2026-09-19 (`3c59f4d`, `681525b`) : cadre + obstacles dans `selectLabels`, `layerShown`, `MAX_COUNTRY_RANK`, `fit_budget` borné, une projection et une lecture de taille par vue, écouteur des fleuves inactif éteint, parseurs durcis, commentaire corrigé. **Laissé tel quel, assumé** : rattrapage non annulé à l'extinction (le callback revérifie `enabled`/`set`, aucun effet) |
| 42 | **`main.ts` atteint 495 lignes** : le bloc des repères géographiques (chargement, deux interrupteurs, contrôleur, fleuves) y est autonome ; la revue finale recommande de l'extraire en `geo/wiring.ts` (`setupGeo({ ui, scene, canvas, tier })`), dans la lignée de la recommandation du lot B1 (machine à états de `main.ts`) | Chaque nouveau lot ajoute des points de réentrance dans un fichier sans test (I1 du lot C, TDZ du lot vent) | ✅ résolu 2026-09-19 (`7f9f2f7`) pour le bloc geo : `geo/wiring.ts`, 11 tests, `main.ts` 411 lignes. La machine à états des couches et du vent (recommandation B1) reste dans `main.ts` : non extraite |
| 43 | **Bouton About inaccessible sur les deux écrans fatals** (WebGL absent, contexte perdu) : `#about-open` vit dans `#overlay`, que `showFatal()` masque (lot D, revue de T6, constat parqué) | Un visiteur sans WebGL ne peut lire ni la présentation ni les crédits ; `#attribution` est masqué de la même façon. Sortir le bouton de `#overlay` rouvre la mise en page du bandeau | 🟡 ouvert |
| 44 | **Mineurs différés du lot D** (détail dans le ledger git-ignoré `.superpowers/sdd/2026-09-19-public-site/progress.md`) : le découpage du garde-fou `english.test.ts` serait trompé par un littéral regex contenant un guillemet (aucun dans `src/`) ; `web/src/style.css` sous aucun garde-fou de langue (accents en commentaires seulement, retirés par la minification ; `sans-serif` ferait un faux positif sur `sans`) ; `metaContent` (`seo.test.ts`) suppose l'ordre `name`/`property` puis `content` ; plugin `transformIndexHtml` du beacon sans test automatisé ; `String.replace` de `injectBeacon` interpréterait un `$&` (balise fixe, jeton hexadécimal validé : sans effet) ; `stripGlslComments` couperait une directive `#define` contenant un bloc `/* */` multi-ligne (aucun bloc dans les 7 shaders) ; libellé `Tamazunchale ♤` (coquille de Natural Earth `name_en`, visible seulement très zoomé sur le Mexique) ; pas de repère `<main>` (Lighthouse accessibilité 94) ; pas de `llms.txt` ; la spec §5 du lot dit « huit couches + vent » pour sept | Polish et robustesse marginale ; aucun critère d'acceptation touché | 🟡 ouvert |
| 45 | **`selectLabels` coûte sur ~13 500 candidats** (socle + budget de détail de 6 000 réparti par tuile), mesuré ≈ 9 ms à CPU × 1 au pire (T11 V1, re-mesure) | Marge suffisante aujourd'hui (60 fps tenus, 9 ms moy/19 ms max), mais le coût croît avec le nombre de tuiles de détail visibles ; pas de saccade observée, mobile modeste non mesuré | 🟡 ouvert — piste : index spatial des candidats (grille ou quadtree) plutôt qu'un tri linéaire de la liste fusionnée à chaque sélection |
| 46 | **`match_socle` (dédoublonnage à 10 km, `tools/geonames.py`) découpe en buckets de 1° sans boucler à ±180°** : une ville GeoNames juste à l'ouest de l'antiméridien et sa ville du socle juste à l'est ne se rencontrent jamais | Sous-couverture near les pôles et sur l'antiméridien (cas marginal, aucun signalé au build de 2026-09-26) | 🟡 ouvert, mineur — corriger nécessite de dupliquer les buckets de bord dans les deux sens |
| 47 | **Seremban 2 et Seremban 3 (Malaisie, vraies villes nouvelles) écartées** par la règle des sections numérotées (`^<socle> \d` à moins de 10 km, §5/§6) | Deux villes introuvables par la recherche et absentes des étiquettes de détail | 🟡 ouvert, accepté — corriger exigerait une liste d'exceptions ad hoc pour 2 lignes |
| 48 | **Doublon GeoNames interne restant : « Lifau »** apparaît deux fois dans la source `cities1000`, hors socle donc non filtré par `match_socle` | Une ligne en double dans les tuiles de détail/l'index de recherche pour une seule ville marginale | 🟡 ouvert, mineur |
| 49 | **« munchen » (exonyme, clé alternative) classe Munich en 5ᵉ position**, derrière 4 villes dont le vrai nom commence par « München » | Conséquence directe de la règle « clés primaires d'abord » (§5) : un exonyme reste toujours après les vrais noms qui partagent son préfixe, même pour une grande ville | 🟡 ouvert, accepté — un exonyme moins bien classé plutôt qu'un classement qui pollue les vrais noms |
| 50 | **Inertie de la molette pendant un vol animé non observée** (le vol interrompt toute interaction, §5.3) mais non testée explicitement en navigateur | Cas rare (molette actionnée pendant les ~1,5 s du vol) ; aucun comportement anormal signalé à la validation T11 | 🟡 ouvert, théorique |
| 51 | **Boutons `#search-open`/`#locate` du bandeau à 24,5 px** (même taille que `#about-open`, dette n° 43 préexistante), sous les 40 px de cible tactile de la spec §5.5 (qui vise le champ et la liste, pas le bandeau, §5 ruling) | Cibles tactiles petites dans le bandeau, préexistant pour `#about-open` avant ce lot | 🟡 ouvert, préexistant, étendu aux deux nouveaux boutons |
| 52 | **`web/public/geo/` pèse 17,03 Mo**, au-delà de l'estimation de la spec lot F §3.4/§3.5 (5 à 10 Mo) | Reste raisonnable pour des fichiers statiques versionnés avec le site (pas de R2, pas de limite Cloudflare Pages atteinte), mais double la taille de `geo/` par rapport au lot C seul (assets Natural Earth ≈ 460 Ko) | 🟡 ouvert, sans impact mesuré — à surveiller si un futur lot ajoute encore des données statiques |
| 53 | **Tests ancrés sur des fichiers commités précis** : `cities/5/33/7.json` (tuile d'Épinal), `search/ep.json`, `search/mu.json` (Munich/München) | Fragile si GeoNames change ses données (recensement suivant) ou si `tools/.geo-cache/` est régénéré avec un jeu plus récent : ces tests peuvent casser sans régression de code | 🟡 ouvert — mêmes limites que les tests déjà ancrés sur `places.json`/`countries.json` (lot C) |
| 54 | **GeoNames n'est pas versionné/daté** (contrairement à Natural Earth, figé sur `NE_TAG`) : `tools/build_geo.py` télécharge la dernière publication disponible, le cache local (`tools/.geo-cache/`) devenant la seule référence reproductible une fois téléchargé | Une régénération à une date différente peut produire un jeu de villes différent (nouvelles villes, populations mises à jour, code de feature changé) sans que le code ait changé | 🟡 ouvert — épingler une date de dump GeoNames nécessiterait de retrouver une archive datée (GeoNames ne publie qu'un flux courant) |
| 55 | **Mémoire du profil `low` estimée dépassable** (spec lot E §5.3) : deux couches transitoires (changement de couche) portent chacune leurs échéances chargées, au-delà de l'estimation initiale | Pas mesuré en conditions réelles sur mobile modeste ; risque théorique sur le budget mémoire `low` | 🟡 ouvert, lot E |
| 56 | **Un échec de décodage d'une échéance GFS bloque aussi GEFS-chem pour la passe** (conforme à la spec lot E §3.3, comportement voulu) | Une échéance GFS invalide prive la passe entière des couches `pm25`/`dust`, même si GEFS-chem lui-même est sain | 🟡 ouvert, assumé — comportement de spec, pas un bug |
| 57 | **`PublishError` sur GEFS-chem retarde la publication de GFS d'une passe** (source secondaire tolérante, §3) | Auto-réparé à la passe suivante (déclenchement horaire par `worldtemp-cron` depuis le 2026-10-02) ; aucune perte de données, juste un retard | 🟡 ouvert, mineur |
| 58 | **Une perte de contexte WebGL (`webglcontextlost`) n'arrête ni la lecture ni les chargements d'échéances** en cours (lot E, revue finale, différé) | La simulation continue de tourner et de consommer du réseau pendant que le rendu est figé, jusqu'au rechargement de page | 🟡 ouvert, mineur |
| 59 | **Activation d'une couche jusqu'à ~3 × 60 s sur un lien très lent** (paire d'échéances initiale + jusqu'à deux replis, chacun avec le délai réseau de 60 s, lot E revue finale) | Cas extrême (lien mobile très dégradé) : l'utilisateur peut attendre jusqu'à 3 minutes avant qu'une couche indisponible ne soit signalée | 🟡 ouvert, théorique |
| 60 | **`SourceSpec.step_hours` mort en production, `_cited_run` ne compare pas les échéances citées à `FRAME_HOURS`** (`pipeline/main.py`, mineurs différés lot E) | Un `out/forecast.json` local à une seule échéance (dry-run) rend un futur dry-run complet local sans effet détectable ; idem si `FRAME_HOURS` change sans changer de run | 🟡 ouvert, mineur |
| 61 | **Rappel daté : objets R2 legacy `layers/latest.json` et `layers/<couche>.png` (contrat v2) à supprimer à la main** après confirmation que plus aucun client ne les lit | Deux formats de sortie coexistent sur R2 pendant la période de transition (visiteurs sur l'ancien onglet/cache) | ✅ résolu 2026-10-03 (un jour d'avance, accord utilisateur) : 10 objets supprimés par l'API Cloudflare (`layers/latest.json` + 9 PNG, dernière écriture 2026-09-27 18:22 UTC), aucun code ne les lisait plus ; `latest.json` → 404, `forecast.json` et les frames du run courant → 200 |
| 62 | ~~**Le cron `schedule` de `pipeline.yml` ne déclenche que 4 à 7 passages par jour au lieu de 24**~~ | — | ✅ résolu 2026-10-02 (merge `daf210b`) : Worker Cloudflare `worldtemp-cron`, cron trigger `55 * * * *` → `workflow_dispatch` ; cron GitHub gardé en secours (§5) |
| 63 | **Rappel daté : le token GitHub du Worker `worldtemp-cron` expire le 2027-10-02** (fine-grained, dépôt `worldtemp`, *Actions : Read and write*) | À expiration, chaque exécution horaire échoue en 401 (« failed » dans Cloudflare) et le pipeline retombe sur le cron GitHub seul (4 à 6 passages par jour, bandeau « outdated » possible) | 🟡 ouvert — **renouveler vers le 2027-09-02** : nouveau token aux mêmes réglages, puis remplacer le secret `GITHUB_TOKEN` dans le dashboard Cloudflare |
| 64 | **Mineurs différés de la revue finale `feat/capture`** (détail dans le ledger git-ignoré `.superpowers/sdd/2026-10-03-capture/progress.md`) : JSDoc de `shareView` restée au-dessus de `viewGuard` dans `main.ts` ; cartouche de l'épingle à 8 px de rayon contre 7 px (`.panel` 0.5rem), interligne 1.25 contre `normal` ; un glisser tenu immobile ≥ 400 ms écrit la vue pendant le geste (`replaceState`, invisible) ; `STRINGS.capture.button` inutilisé (`aria-label` en dur dans `index.html`) ; `/?` final dans la barre d'adresse après 📍 sans autre paramètre ; graduations −40…−10 serrées dans la légende de l'image (comme à l'écran) | Cosmétique ou sans effet visible | 🟡 ouvert, mineur |
| 65 | **`web/tests/geo-loader.test.ts` (empreinte FNV-1a de `public/geo/`, 17 Mo) dépasse le délai Vitest de 5 s sur le poste local chargé**, parfois même lancé seul (2026-10-03, 3 fois sur 5) ; vert sur Actions | Faux rouge local à chaque `npm test` sous charge, risque de masquer un vrai rouge | 🟡 ouvert — piste : délai explicite plus long pour ce test |
| 66 | **Partage sur iPhone non validé** : sur Android, feuille de partage et « Save image » → Galerie confirmés par l'utilisateur le 2026-10-03 ; restent iOS (Safari) et le contenu reçu par chaque appli cible (`files` + `url` + `text`) | Sur iPhone ou dans certaines applis, l'image pourrait ne pas être jointe | 🟡 ouvert, réduit à iOS |
| 67 | **Audience sous-comptée : le beacon Cloudflare Web Analytics est bloqué par Brave Shields** (`ERR_BLOCKED_BY_CLIENT`, constaté le 2026-10-03) et sans doute par les bloqueurs de publicité | Les 30 chargements humains mesurés (§5) sont un minimum ; les visiteurs sous Brave ou avec bloqueur n'apparaissent pas | 🟡 ouvert — à prendre en compte au chantier audience (pistes : trafic HTTP de la zone, `pageViews` filtrés des robots) |
| 68 | **Un vrai petit PC sous Brave est classé `high`** : sans nombre de cœurs fiable, seuls le nom du GPU (souvent masqué) et l'UA mobile peuvent le faire basculer en `low` | Jusqu'à 8 500 particules et des tuiles fines sur une machine faible : saccades possibles | 🟡 ouvert, théorique — contournement `?tier=low` ; piste : profil adaptatif selon le temps de frame mesuré |
| 69 | **Mineurs différés du lot G** (détail dans le ledger git-ignoré `.superpowers/sdd/2026-10-24-landing-pages/progress.md` et `final-review.md`) : depuis l'accueil vent éteint, choisir Pressure garde le vent éteint (l'arrivée directe l'allume) ; accueil ouvert par un ancien `/?layer=rain` → Temperature reste sur `/` ; `?wind=1` redondant sur ouragans/typhons après l'interrupteur ; entrée d'historique en double après l'échec d'une couche ; vol en cours qui écrit sa vue dans une autre entrée après un retour arrière (~1 s) ; `show()` ne met pas à jour `og:*` (sans effet pour les robots) ; ☰ à 28 px (dette 51) | Cas de bord, aucun ne casse une page ni n'écrit « ma position » | 🟡 ouvert, à reprendre si un visiteur s'en plaint |
| 70 | **Mineurs différés du lot R5a** (détail dans le ledger git-ignoré `.superpowers/sdd/2026-10-31-snow/progress.md`) : hygiène de `test_grib_adapter` (aide fichier temporaire eccodes dupliquée, littéral 9000 au lieu de `SNOD_MISSING_M`, imports locaux redondants, ordre d'imports de `test_main`) ; `decode_state` ne contrôle ni `fh`/dtype ni les NaN (`values_pixels` les refuse en aval) ; reprise : un état en retard mais dans `done` fait recalculer tout le run (téléchargements en plus seulement) ; la progression n'enregistre pas l'encodage (latent, exclu en pratique — vérifier au besoin `layers/20261031T06Z/gfs_snow.json` après le premier passage de master) ; sélecteur de mode non rafraîchi après `expireFailed` ; `pageAfterLayerChange`/`parseLayerParam` ignorent les modes (cas improbable) ; sélecteur affiché un instant dans l'ancienne légende pendant le chargement ; `def.id === "snowfall"` codé en dur pour la note ; `#layer-modes` compté deux fois dans `panelRects` ; un échec vitest non reproduit sous charge (probablement la dette n° 65) | Aucun effet visible aujourd'hui | 🟡 ouvert, mineur |
| 71 | **`PublishError` pendant `gfs_snow` bloque le manifeste** de la passe (comme `gefs_chem`, dette n° 57) ; +20 PUT d'état par run (~560 Ko chacun, ≈ 80 opérations de classe A/jour) | Auto-réparé à la passe suivante ; coût R2 négligeable | 🟡 ouvert, assumé |
| 72 | **Génération forêt (`forest-tiles.yml`, `tiler/`) : reliquats de la revue** (détail dans le ledger git-ignoré `.superpowers/sdd/2026-10-31-forest/progress.md`) : un run `upload=true` dont une boîte échoue laisse des tuiles orphelines sans index (≤ 3,8 Go) — reprise par `gh run rerun <id> --failed`, puis nettoyage si abandon ; aucune garde de budget R2 avant l'envoi ; entrées `workflow_dispatch` interpolées dans le shell (passer par `env:`) ; boucle `only_loss` morte dans `read_block` ; test R7 sur deux blocs (dalle marquée absente puis repliée) manquant ; `_fetch(fallback)` toujours en HTTP ; hygiène des tests T1/T2 (test « sans copie » sans assertion, `ValueError` non testées, nom `l`, `UnicodeDecodeError` non converti en `HansenReadError`) | Aucun effet sur les tuiles publiées ; risque au prochain run de génération | ✅ résolu 2026-11-07 (lot R5c, `be71bb1`) : entrées par `env:`, `UnicodeDecodeError` → `HansenReadError`, boucle `only_loss` retirée, R7 sur deux blocs et `ValueError` testés ; `_fetch(fallback)` était déjà en HTTPS. **Restent** (forest-tiles.yml, non utilisé par R5c) : tuiles orphelines d'un envoi R2 partiel, pas de garde de budget R2 |
| 73 | **Front forêt : mineurs différés** : `fetch` du lecteur sans délai d'expiration (avec un seul décodage à la fois, une requête bloquée occupe la place) ; `setData`/`setWind` réarment l'attente de 100 ms du tooltip ; `--stops` non échappé (valeur interne) ; liens « related » non réciproques (pages forêt → `snow-map`, `pacific-typhoon-map`, `sahara-dust-forecast`) ; à 1000 px, « 2001 » de la légende déborde de 2 px et l'attribution passe sous le panneau des couches (fin tronquée) ; lacs toujours sombres sur « None » (pré-existant) ; contour clair de la forêt qui s'efface de loin avec les mipmaps | Cosmétique ou cas de bord | 🟡 ouvert, mineur |
| 74 | **`history_check` en CI sur un clone de profondeur 1** (`actions/checkout` par défaut) : la date du dernier commit ayant touché `HISTORY.md` est fausse dès qu'il n'est pas le commit poussé | Faux rouge (constaté le 2026-11-01 sur `feat/forest`) ou faux vert | 🟡 ouvert — `fetch-depth: 0` dans le job `test` |
| 75 | **Lot R5c : mineurs différés** (ledger git-ignoré `.superpowers/sdd/2026-11-07-forest-deep-zoom/progress.md`) : un vol (page, recherche) qui remplace la remontée part par un saut ; après la remontée l'URL garde `d=1.0105` (le vol ne réécrit pas la vue ; borné au rechargement) ; machine d'états `deepCamera` de `main.ts` sans test ; source forêt profonde arrivée alors que Forest est déjà active ⇒ `setForestMaxLevel` non rappelé (pages forêt non concernées : elles attendent la source) ; `loadForest` en échec sous `?layer=forest` laisse la limite basse ; garde rclone de `forest-deep.yml` contournable par une écriture déguisée ; `transport_error` dupliquée ; pas de borne globale des lectures de répertoires simultanées ; test « cellule absente » sans `onChange` | Cosmétique ou cas de bord | 🟡 ouvert, mineur |
| 76 | **Le tooltip lit la tuile la plus fine, même au zoom global** : survoler une forêt de loin déclenche catalogue, répertoire de cellule et tuile z9 sur Hugging Face (comme R5b lisait la tuile la plus fine de l'index) | Consomme le quota HF (3 000 résolutions / 5 min / IP) plus tôt que nécessaire ; borné par une lecture à la fois | 🟡 ouvert — lire au niveau affiché si le quota pose problème |
| 77 | **Dépendance gratuite « best effort » à Hugging Face** pour les niveaux 8 (hors tropiques) et 9 ; jeton `HF_TOKEN` fine-grained (écriture sur le seul dépôt) | Si HF limite ou retire l'hébergement, la couche retombe aux niveaux R2 (validé : aucune erreur visible) ; plan B : proxy Worker ou tuiles GFW | 🟡 ouvert, surveillé |
| 78 | **Lot H : mineurs différés** (ledger git-ignoré `.superpowers/sdd/2026-12-05-growth-pages-lot1/progress.md`, revue finale `final-review.md`) : projection de l'épingle à 90° non testée (seul l'échantillonnage l'est ; validé dans Brave) ; `summary.show` appelé par le bouton vent effacerait la ligne live d'une future page à épingle et vent forcé ; tests de route sur pages fictives (`x-wind`, `test-pole`) ; arriver sur la page pôle remplace l'épingle « ma position » (sans risque, non testé) ; figure perdue si `body` vide ou `after` < 0, largeur/hauteur non validées ; titre trompeur `pages-route.test.ts` (vue de l'adresse gardée) ; `route.ts` importe le type `Reading` de `ui/tooltip` ; `liveLineText` testé dans `summary.test.ts` ; un clic sur le globe lève l'épingle mais la ligne live reste ; schéma en coupe « hauteur vers la droite » ; 12 px sans marge à 360 px ; image OG des Pyrénées peu enneigée (à recapturer un jour neigeux) | Cosmétique ou cas de bord | 🟡 ouvert, mineur |

### Chantiers à venir (feuille de route, relevée le 2026-09-19, mise à jour le 2026-09-27)

La spec 4 (lots A, B1, B2, C) est terminée. Ce tableau est la **référence pour choisir les
chantiers suivants** : y rayer ce qui est livré (avec le sha de merge), y ajouter ce qui apparaît.
Ordre recommandé le 2026-09-19 : D (livré) → E (livré) → F (livré) → finitions. Reste : P2, P4 (P4 différé le 2026-10-03 au profit d'un chantier « audience », §5 : ① IndexNow livré `593bc4c`, ② capture d'image livrée `8fea4fb`, ③ pages de référencement par couche = **prochain chantier**, lot G, conception validée le 2026-10-24).

**Lots identifiés**

| Lot | Contenu | Pourquoi / coût | Statut |
|---|---|---|---|
| **D — « site public »** | **Site entièrement en anglais** (décision utilisateur 2026-09-19 : site mondial, une seule langue), référencement, partage, panneau « About », mesure d'audience sans cookie (lignes R1–R2) ; spec `docs/superpowers/specs/2026-09-19-public-site-design.md` | Petit, sans risque pour le rendu ; prérequis de la monétisation visée par `docs/PLAN.md` (pas d'audience mesurée = publicité sans valeur ; pas d'Open Graph = lien partagé sans image) | ✅ **livré 2026-09-19** (merge `1295853`, correctif de cache `e359ebd`) ; site vérifié et sitemap envoyé dans Google Search Console et Bing Webmaster |
| **E — curseur temporel** | Prévisions : plusieurs échéances GFS, curseur ou animation sur 24–48 h (ligne R3) | Plus grosse valeur d'usage (la photo de l'instant devient un outil de prévision) ; le plus lourd : pipeline multi-échéances, volume R2, préchargement, interface | ✅ **livré 2026-09-27** (merge `9339e47`) : frise f003→f060 (pas 3 h) par run, curseur live/fixed avec lecture, fondu GPU entre échéances |
| **F — recherche et localisation** | Recherche de ville, bouton « ma position » (ligne R4) | Peu coûteux : `geo/places.json` porte déjà 7 332 villes | ✅ **livré 2026-09-26** (merge `98928fd`) : ~138 500 villes GeoNames de détail, recherche hors ligne, « ma position », vol animé |
| **G — pages de référencement par couche** (chantier audience ③) | Pages statiques indexables par couche (« temperature map », « dust forecast »…), peut-être par grande ville, image Open Graph par couche (ligne R8) | Search Console : page unique indexée, 0 impression en 28 jours ; il faut des pages qui répondent à des recherches réelles (§5 du 2026-10-03) | ✅ **livré 2026-10-24** (merge `964b001`) — 8 pages couche + 8 région, tiroir ☰, 16 images OG ; sitemap renvoyé à Google et Bing le 2026-10-24 ; reste : indexation demandée page par page dans Google, puis suivi des impressions (critère : 17 URLs indexées, impressions non nulles sous 4–6 semaines) |
| **H — premier lot de pages de croissance** (stratégie 2026-12-05 §4.1) | 6 pages : `north-pole-temperature` (valeur live épinglée), `europe-temperature-map`, `global-wind-patterns` (cours + schéma SVG), `scandinavia-`, `himalaya-`, `pyrenees-snow-forecast` ; champs `sections`/`figure`/`pin` ; spec `2026-12-05-growth-pages-lot1-design.md` | Croissance avant pub (seuil 5–10 k visites humaines/mois) ; pages neige avant le pic de janvier | ✅ **livré 2026-12-05** (merge `3367ee7`) ; suite du backlog §4.1 de la stratégie (US, humidité, qualité de l'air) avec les volumes Keyword Planner, puis widget |

**Hors plan d'origine, manquant sur un site public**

| # | Manque | Détail (état au 2026-09-19) | Lot |
|---|---|---|---|
| R1 | ~~**Référencement**~~ ✅ lot D (Lighthouse SEO 100 en local ; déclaration aux moteurs : voir §9) | ~~`<head>` = `title` + `description` seulement : ni Open Graph ni image de partage, ni favicon, ni `robots.txt`, ni `sitemap.xml`, ni `canonical`, ni données structurées ; site en français seulement~~ | D |
| R2 | ~~**Mesure d'audience**~~ ✅ lot D : beacon Cloudflare Web Analytics au build de production (actif dès que `CF_BEACON_TOKEN` est renseigné, voir §9) | ~~Aucun script d'analytics dans le code~~ | D |
| R3 | ~~**Dimension temporelle**~~ ✅ lot E : curseur temporel sur 48 h, pas de 3 h, lecture automatique | ~~Une seule échéance (l'heure courante) ; ni curseur de prévision ni animation, alors que GFS fournit les échéances~~ | E |
| R4 | ~~**Recherche et localisation**~~ ✅ lot F | ~~Ni recherche de ville ni « ma position »~~ | F |
| R5 | **Couches supplémentaires** | Rafales, neige, couverture neigeuse, CAPE/orages, UV ; vagues (source autre que GFS). **Demandé par l'utilisateur le 2026-10-24 : une couche neige et une couche forêt / déforestation (si possible : source hors GFS, ex. Global Forest Watch, statique ou annuelle)** ; **neige livrée** (lot R5a, merge `72ad975`, 2026-10-31), **forêt / déforestation livrée** (lot R5b, merge `47af1b3`, 2026-11-01). **Nouveau chantier demandé par l'utilisateur le 2026-11-01 : zoom plus profond (peut-être pour la seule couche Forest) pour voir les petites parcelles déboisées** — niveau ≥ 9 et/ou distance minimale de caméra plus courte ; budget R2 ≈ 8,5 / 10 Go, donc niveau 9 limité à des zones ou autre stockage | R5a ✅ (merge `72ad975`) ; R5b ✅ (merge `47af1b3`) ; zoom profond ✅ lot R5c (2026-11-07, niveau 9 partout sur Hugging Face) |
| R6 | **PWA et hors-ligne** | Rien | — |
| R7 | **Autres langues, unités impériales** | Après le lot D le site est en anglais seul, unités métriques ; `web/src/i18n/` est prévu pour accueillir d'autres langues (pas de sélecteur aujourd'hui) | — |
| R8 | **Pages de contenu par couche, événements d'usage (PostHog), image Open Graph par couche** | Écartés du lot D (spec §10) | — |

**Prévu par `docs/PLAN.md`, pas fait**

| # | Reste | État | Avis |
|---|---|---|---|
| P1 | Relief 3D géométrique (displacement map, phase 4) | Remplacé par un hillshade dans les tuiles (spec 3, choix assumé) | **Déconseillé** *(analyse 2026-09-19, estimation non mesurée)* : coût par image faible (une lecture de texture par sommet, patchs 32×32 / 16×16), mais canaux des tuiles `map` tous pris → nouveau jeu de tuiles (R2 déjà à 4,5 Go / 10, mémoire GPU `low` 96 Mo) ; maillage à densifier ; vent (1,002), fleuves (1,001), picking, étiquettes et horizon supposent une sphère lisse ; jupes 0,005 insuffisantes ; bénéfice visible seulement au limbe (caméra toujours à l'aplomb). Alternatives presque gratuites : P3, ou accentuer le hillshade par un uniform |
| P2 | Rotation automatique quand l'utilisateur est inactif (phase 6) | Rien dans le code | Finition, après D–F |
| P3 | ~~Halo d'atmosphère sur le pourtour (phase 6)~~ ✅ livré 2026-09-19 (`render/halo.ts`), avec un ciel étoilé procédural (`render/stars.ts`) | ~~Rien dans le code~~ | Finition peu coûteuse (un maillage, quelques lignes de shader), bon rapport effet/coût |
| P4 | Emplacements publicitaires, monétisation (phase 6) | `#ad-slot` présent dans `index.html`, caché ; aucune régie | **Différé le 2026-10-03** : audience humaine quasi nulle (§5) ; à rouvrir quand Cloudflare Web Analytics montrera un trafic régulier. **Seuil fixé le 2026-12-05 : ≈ 5 000–10 000 visites humaines par mois** (robots US « Unknown » exclus, mesure §9 du 2026-12-05), pubs dans le texte des pages, jamais sur la carte (§5, spec `2026-12-05-growth-monetization-strategy.md`) |

**Dettes techniques encore ouvertes au 2026-10-03** : n° 30, 33, 34, 35, 38, 39, 40, 43, 44, 45, 46,
47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 63, 64, 65, 66, 67, 68 (n° 32, 36, 37 non relues depuis
2026-09-19), plus la machine à états des couches et du vent restée dans `main.ts`. La n° 61 est fermée
(2026-10-03) ; la n° 63 a une échéance : renouveler le token de `worldtemp-cron` vers le **2027-09-02**.
Lot G : n° 69 ; lot R5a (2026-10-31) : n° 70, 71 ; lot R5b (2026-11-01) : n° 73, 74 (n° 72 résolue par R5c) ; lot R5c (2026-11-07) : n° 75, 76, 77 ; lot H (2026-12-05) : n° 78.

## 9. État actuel & prochaine action

### 2026-12-05 (2) — Lot H : six pages de croissance, mergé (`3367ee7`) et poussé

- **Merge** `3367ee7` sur `master` (959 vitest verts sur le résultat), puis push : la CI déploie et envoie les 31 URLs par IndexNow.

- **Brainstorming → conception → plan** le même jour : spec `docs/superpowers/specs/2026-12-05-growth-pages-lot1-design.md` (relue par un « constructeur » : 2 contradictions avec le code corrigées), plan `docs/superpowers/plans/2026-12-05-growth-pages-lot1.md` (7 tâches, subagent-driven, ledger git-ignoré `.superpowers/sdd/2026-12-05-growth-pages-lot1/`), commit `f298e1c`. Décisions utilisateur et choix de Claude en §5.
- **Code** sur `feat/growth-pages-h` : champs `sections`/`figure`/`pin` (`e0c4abd`), bascule du vent sur une page sans couche (`9db4165`), épingle de page et ligne live (`f1465cd`, correctif de revue `2a5b8dc`, §6), cinq pages (`dfb01f0`), `global-wind-patterns` + schéma SVG (`9e6fdce`), images OG (`cc2b371`), retouches de texte de l'utilisateur (`807190e`). Chaque tâche relue ; revue finale opus : **prêt à merger, 0 critique, 0 important**, mineurs en dette n° 78.
- **Validation Brave** (`vite preview` :5173, accord utilisateur) : au pôle l'épingle et la ligne live affichent −7,0 °C ; +24 h → « at the selected time » −17,1 °C ; passer à Clouds mène à `/cloud-map/` et masque ligne et épingle, le retour les rend ; couper le vent sur `global-wind-patterns` garde la page ; schéma lisible à 360 px ; cadrage Europe de l'Islande à l'Oural.
- **Tests** : 959 vitest (72 fichiers), `tsc --noEmit` propre ; bundle 202,90 Ko gzip (contre 197,09 au lot R5c) ; sitemap à 31 URLs.
- **Déploiement vérifié** (run 47538059958, 5 jobs verts) : les 6 pages et `/figures/global-wind-patterns.svg` en 200, sitemap de prod à 31 `<loc>`, IndexNow « 31 URL(s) envoyée(s), HTTP 200 ». **Sitemap renvoyé à Google** par l'utilisateur dans Search Console (le connecteur GSC propose aussi `submit_sitemap`). Facultatif : demander l'indexation page par page (pages neige et pôle d'abord).
- **Prochaine action :** au bilan des moteurs suivant (vers le 2026-12-19), impressions des six pages et tenue de `/arctic-temperature-map/`, `/europe-heatwave-map/`, `/wind-map/` ; ensuite volumes Keyword Planner pour le lot suivant, puis brainstorming du widget.

### 2026-12-05 — GlobeLayers projet principal ; audience mesurée ; stratégie croissance et monétisation

- **Décision utilisateur** : GlobeLayers devient le projet principal, pcsmithy.com est mis en sommeil ; croissance avant publicité (§5, P4 en §8). Document de référence : `docs/superpowers/specs/2026-12-05-growth-monetization-strategy.md`.
- **Google Search Console** (connecteur), 28 jours au 2026-12-05 : **2 611 impressions, 81 clics (CTR 3,1 %), position ≈ 32** (contre 999 / 29 / ≈ 48 au bilan du 2026-11-22) ; 60 jours : `/temperature-map/` 23 clics, accueil 22 (dont la requête de marque « globelayers », 12), `/arctic-temperature-map/` 11, `/humidity-map/` 9 (position 11), `/cloud-map/` 6. Mobile CTR 4,9 % contre 2 % sur ordinateur.
- **Cloudflare Web Analytics** (GraphQL `rumPageloadEventsAdaptiveGroups`, `bot: 0`, 2026-11-07 → 12-05, données échantillonnées) : ≈ 2 240 visites, dont **≈ 910 robots non déclarés** (US, navigateur et OS « Unknown », accès direct) → **≈ 1 330 visites humaines** ; ≈ 10 chargements de page par visite (navigations internes) ; **Bing ≈ 190 visites contre Google ≈ 100** ; **`wayground.com` (quiz scolaires) : 90 visites le 2026-11-18 sur `/wind-map/`**, cause du pic de ce jour-là. La durée de visite n'est pas disponible.
- **Volumes de recherche non mesurés** : l'API Bing Webmaster (`get_keyword_data`, `get_related_keywords`) rend 0 même pour « temperature map ». À faire dans Keyword Planner.
- Embarque l'entrée du 2026-11-22 (3), restée non commitée jusqu'ici.
- **Aucun code modifié** ; tests non relancés.
- **Prochaine action :** valider le backlog de pages (§4.1 de la spec) avec les volumes Keyword Planner, puis brainstorming du premier lot (proposé : `north-pole-temperature`, `europe-temperature-map`, `global-wind-patterns` et les pages neige d'hiver, **avant janvier**) et du widget à intégrer. Revue commune des deux projets le **2027-03-01**.

### 2026-11-22 (3) — Fraîcheur des données : on reste sur GFS

- **Constat** (logs `pipeline.yml`, manifeste de prod) : 80 passages horaires sur 80 réussis ; une frise neuve n'arrive qu'aux runs GFS (≈ 03:55, 09:55, 15:55, 21:55 UTC, 4 à 6 min) et GEFS-chem (cycle + 5 h 55, ≈ 2 min) ; les autres passages durent ≈ 30 s (« rien de neuf : manifeste inchangé »). Le bandeau « updated … ago » remonte donc jusqu'à 6 h.
- **Recherche** des modèles plus fréquents, gratuits et payants : décision « on reste sur GFS » (§5). Option bandeau « next in ~X h » conçue (`ui/format.ts::formatBanner`, table des délais par modèle) puis abandonnée par l'utilisateur, aucun spec écrit.
- **Aucun code modifié** ; tests non relancés.
- **Prochaine action :** inchangée — vers le 2026-12-06, exploration de `/rain-map/` par Bing et tenue de la hausse Google ; ensuite P2 (rotation automatique) ou dettes.

### 2026-11-22 (2) — Bilan des moteurs : impressions Google × 4, index Bing de 5 à 19 URLs

- **Google Search Console** (connecteur), 28 jours au 2026-11-22 : **999 impressions, 29 clics, position ≈ 48** (contre 252 / 12 / ≈ 56 au bilan du 2026-11-07). Saut visible à partir du **13 novembre** : 48 à 86 impressions par jour, contre ≈ 16 avant. Comparaison des quinzaines 24 oct.–7 nov. et 8–21 nov., par page : `/temperature-map/` 131 → 340 impressions (position stable ≈ 65, 2 clics), `/arctic-temperature-map/` 22 → 90 (position 57 → 31), `/humidity-map/` 20 → 88 (30 → 11,5), `/cloud-map/` 12 → 38 (57 → 11, 3 clics), `/air-quality-map/` 6 → 10 (70 → 14, 4 clics), `/europe-heatwave-map/` 6 → 29 ; l'accueil remonte sur la requête « globelayers » (position 1). Pages forêt : 1 à 7 impressions. Pays (14 jours) : États-Unis 158 impressions, Inde 40, Allemagne 29, Brésil 20, Bangladesh 15.
- **Bing Webmaster** (connecteur) : index passé de **5 à 19 URLs** entre le 2026-10-31 et le 2026-11-21, exploration sans erreur. Les pages renvoyées le 2026-11-07 ont été explorées : `/temperature-map/` (8 nov.), `/wind-map/` (14 nov.), `/deforestation-map/` (15 nov.), `/snow-map/` (22 nov.). `/rain-map/` n'avait toujours pas été découverte : **renvoyée seule** par `submit_url`. L'accueil continue de progresser : **430 impressions et 27 clics** la semaine du 13 novembre (position ≈ 6) ; les premières pages internes apparaissent (`/borneo-deforestation-map/` 8 impressions et 1 clic, `/cloud-map/` 9, `/arctic-temperature-map/` 5).
- **Aucun code modifié** ; tests non relancés (rien à tester).
- **Prochaine action :** vers le 2026-12-06, vérifier que `/rain-map/` est explorée par Bing et que la hausse Google du 13 novembre tient. Ensuite, chantier au choix : P2 (rotation automatique) ou lot de dettes (n° 74, 65, 72).

### 2026-11-22 — Audit Cloudflare Observability : aucun impact de la tarification au volume

- **Déclencheur :** mail Cloudflare du passage d'Observability (Workers Logs/Traces, R2 Data Access Logs, AI Gateway…) à une tarification au volume le **2026-12-01** : Free = 0,5 Go ingéré par jour, rétention 7 jours, ingestion suspendue au-delà, aucun dépassement facturé ; Paid = 50 Go et 10–12 Go-mois inclus, puis 0,25 $/Go et 0,10 $/Go-mois ([pricing](https://developers.cloudflare.com/observability/pricing/)).
- **Audit (API Cloudflare) :** compte sur le **plan gratuit** (cohérent avec §2 et §5 ; lecture des abonnements refusée en 403, à confirmer au besoin dans Billing → Subscriptions) ; `worldtemp` (assets statiques) sans observability ; `worldtemp-cron` journaux activés (échantillonnage 1), traces désactivées ; ni Logpush, ni R2 Data Access Logs, ni AI Gateway. Volume mesuré du 15 au 22 nov. : **304 événements en 7 jours, 640–790 octets chacun, soit ≈ 35 Ko/jour (≈ 0,007 % du quota gratuit)**. Cloudflare Web Analytics n'est pas concerné.
- **Aucun code ni réglage modifié** ; tests non relancés (rien à tester).
- **Prochaine action :** bilan Bing (23 URLs renvoyées) et impressions Google, prévu vers le 2026-11-21 et pas encore fait ; ensuite P2 (rotation automatique) ou dettes.

### 2026-11-07 (2) — Lot R5c zoom forêt profond : niveau 9 partout sur Hugging Face, prêt à merger

- **Conception** `docs/superpowers/specs/2026-11-07-forest-deep-zoom-design.md` et **plan** `docs/superpowers/plans/2026-11-07-forest-deep-zoom.md` (7 tâches, subagent-driven, ledger `.superpowers/sdd/2026-11-07-forest-deep-zoom/`) : zoom partout, budget zéro, niveau 9 + sur-zoom, remontée en quittant Forest, téléphone comme ordinateur (décisions utilisateur, §5).
- **Essai Hugging Face** (compte et dépôt `Haddepe/globelayers-forest` créés par l'utilisateur, CC BY 4.0) : Range 206 et CORS après la redirection vers le CDN, ≈ 0,4–0,6 s par 64 Ko ; workflow jetable `hf-spike.yml` retiré ensuite.
- **Code** sur `feat/forest-deep` : dettes n° 72 (`be71bb1`), archives WTPK `tiler/pack.py` (`0bea196`), workflow `forest-deep.yml` (`0dcbb38`..`68e79b7`, reporté seul sur master `f6e1e78`), front `deep.ts` (`9fa4d29`), caméra et LOD (`3502353`, `3c5f78d`), vague de la revue finale (`35936a1`..`d8c9082`). Revue finale opus : prêt à merger, 0 critique / 0 important.
- **Production des tuiles** : estimation (run 42381017499, 1 bloc sur 7) ≈ 17 Go ; génération + envoi (run **42384120498**, ≈ 4 h 15, accord utilisateur) : **266 archives, 117 615 tuiles, 15,92 Go**, révision HF `dac8a22`. **Manifeste R2** réécrit depuis la session (accord utilisateur, §5) : seul objet modifié, servi octet pour octet ; le site en ligne l'ignore jusqu'au merge.
- **Validation Brave** (`vite preview` :5173, accord utilisateur) : Rondônia, Landes et Bornéo au niveau 9 (parcelles et coupes de la tempête Klaus nettes), tooltip juste, remontée en passant à Temperature, Hugging Face bloqué → niveaux R2 sans erreur (2 tentatives en 25 s), 412 px lisible, météo inchangée.
- **Tests :** 919 vitest (72 fichiers), 405 passed / 17 skipped pytest local, `tsc` OK ; bundle **197,09 Ko gzip** (plafond relevé, §5). `history_check` ✓. Les deux surveillances locales du run ont été coupées par Claude Code faute de mémoire sur le poste (le run lui-même n'était pas touché).
- **Merge** `dc85b0c` (accord utilisateur), tests sur le résultat : 405 pytest / 17 skipped, 919 vitest, `tsc` OK.
- **Prochaine action :** après le déploiement, vérifier le zoom profond en prod sur `/deforestation-map/` ; vers le 2026-11-21, bilan Bing (23 URLs renvoyées) et impressions Google ; ensuite P2 (rotation automatique) ou dettes.

### 2026-11-07 — Bilan des moteurs : Google indexe tout, Bing avance lentement

- **Google Search Console** (connecteur) : sitemap valide, **25/25 URLs indexées** (17 du lot G + 4 neige + 4 forêt) ; les 4 pages forêt sont « Submitted and indexed », explorées le 2026-11-03. Sur 28 jours : 252 impressions, 12 clics, position moyenne ≈ 56 ; **10 à 33 impressions par jour depuis le 25 octobre**, sans hausse nette en novembre (≈ 16/jour). Sur 14 jours, les pages les plus vues sont `/temperature-map/` (112 impressions, 3 clics, position ≈ 65), `/wind-map/` (26), `/arctic-temperature-map/` (19) et `/humidity-map/` (18, position ≈ 31, la meilleure) ; pages forêt : 1 impression. Les requêtes sont génériques (« global temperature map », « live global wind map ») et classées entre la 50ᵉ et la 100ᵉ place. Le critère du lot G est atteint (URLs indexées, impressions non nulles), mais le trafic reste marginal.
- **Bing Webmaster** (connecteur, reconnecté par `/mcp` après un délai de connexion dépassé) : index passé de **2 à 5 URLs le 2026-10-31**. `/antarctica-temperature-map/` a été explorée le 2026-10-29 ; `/temperature-map/`, `/wind-map/`, `/rain-map/`, `/snow-map/` et `/deforestation-map/` n'ont jamais été explorées. Les 156 à 236 pages explorées par jour mi-octobre sont des données, pas des pages. L'accueil progresse : 323 impressions et 21 clics sur la dernière semaine mesurée, position ≈ 6. **23 URLs renvoyées** par `submit_url_batch` (toutes sauf l'accueil ; quota de 100 par jour).
- **Aucun code modifié** ; tests non relancés (rien à tester).
- **Prochaine action :** vers le 2026-11-21, vérifier dans Bing l'exploration des pages renvoyées, puis comparer les impressions Google sur 4 semaines. Ensuite, chantier au choix : zoom forêt plus profond (R5), P2 (rotation automatique) ou lot de dettes (n° 74, 65, 72).

### 2026-11-01 — Lot R5b forêt livré : couvert et pertes Hansen en tuiles, 4 pages (merge `47af1b3`)

- **Livré sur `feat/forest`** (plan `2026-10-31-forest.md`, 9 tâches subagent-driven) : couche **Forest** du menu — couvert 2000 ≥ 30 % en vert d'intensité, pertes 2001–2024 jaune → rouge selon l'année, opacité = part de forêt perdue ; tuiles jusqu'au niveau 8 (≈ 150 m) sous ±30°, 7 ailleurs ; frise masquée sous Forest ; tooltip couvert + année ; légende double ; crédit Hansen CC BY 4.0 ; capture 📷 ; 4 pages `/deforestation-map/`, `/amazon-deforestation-map/`, `/borneo-deforestation-map/`, `/congo-basin-deforestation-map/` avec images OG (textes validés par l'utilisateur).
- **Génération et envoi** : génération complète **41234253797** (8 boîtes + index, `max_level_outside = 7`, sans envoi) puis envoi R2 **41246090068** (accord utilisateur) — 21 086 tuiles, 3,795 Go sous `tiles/forest/v1.12/`, bucket ≈ 8,52 Go / 10 ; replis `lossyear` v1.11 sur 4 dalles (§2, §6).
- **Validation Brave (T8)** : critères 1–5 et 8 de la spec + hors tropiques, 8/8 PASS ; GLSL compilé en vrai. Vague de correction de la revue finale (2026-11-01, `029ce76`) vérifiée dans Brave : océan côtier identique à « None » (pas de coutures), lacs Victoria/Tanganyika en bleu nuit, couches météo inchangées, image OG du Congo recapturée.
- **Décisions utilisateur (2026-11-01)** : garder « année la plus récente » de loin ; corriger les lacs noirs avant merge ; nouveau chantier **zoom plus profond** (§8, R5).
- **Tests :** 881 vitest (70 fichiers), 392 passed / 17 skipped pytest local, `tsc` OK ; bundle **195,28 Ko gzip** (plafond relevé, §5). `history_check` ✓.
- **Merge** `47af1b3` (accord utilisateur), tests sur le résultat : 392 pytest / 17 skipped, 881 vitest, `tsc` OK.
- **Prochaine action :** signaler les 4 URLs : IndexNow (automatique au déploiement), Bing `submit_url_batch`, inspection Google.

### 2026-10-31 (3) — Lot R5b forêt : conception, plan, workflow de génération sur `master`

- **Conception** `docs/superpowers/specs/2026-10-31-forest-design.md` et **plan** `docs/superpowers/plans/2026-10-31-forest.md` (9 tâches), validés par l'utilisateur : couvert 2000 au-dessus de 30 % + pertes 2001–2024 colorées par année, tuiles jusqu'au niveau 8, repli tropical si R2 > 10 Go.
- **Exécution en cours** sur `feat/forest` (subagent-driven) : `tiler/forest.py`, `tiler/hansen.py`, commande `forest` faites et revues.
- **Workflow** `.github/workflows/forest-tiles.yml` reporté seul sur `master` (accord utilisateur) : GitHub ne lance un `workflow_dispatch` que s'il existe sur la branche par défaut. Manuel, envoi R2 désactivé par défaut ; rien d'autre ne change en production.
- **Prochaine action :** estimation du stockage puis génération complète des tuiles sur Actions (sans envoi), suite du plan.

### 2026-10-31 (2) — Lot R5a neige livré : chutes prévues et épaisseur au sol, 4 pages (merge `72ad975`)

- **Exécution** du plan `2026-10-31-snow.md` (8 tâches, subagent-driven, ledger `.superpowers/sdd/2026-10-31-snow/`, rulings R1–R9) : champs GFS `APCP`/`CPOFP`/`SNOD` + fixtures réelles (T1), cumul 10:1 et état sérialisable `pipeline/snow.py` (T2), source dérivée `gfs_snow` isolée avec reprise exacte (T3), couches front et modes (T4), entrée Snow + sélecteur « Snowfall | Depth » + légende « since » (T5), 4 pages (T6), calibrage sur run réel + images OG (T7), seuil « neige profonde » à 1,5 m (T8a).
- **Validation navigateur 8/8 dans Brave** (`vite preview`, accord utilisateur) : menu, bascule de mode en gardant instant et caméra, page Alpes conservée, tooltip réel en cm puis m, lecture qui fait grossir les taches, `?layer=snow_depth`, capture 📷 avec « since », 412 px sans chevauchement.
- **Calibrage** (run 2026-10-31 06z) : Snowfall max **147,6 cm** à f060, monotone le long de la frise ; Depth max **276,7 cm** (GFS plafonne vers 2–3 m) ; rapport cumul/ΔWEASD **0,95–1,12** (Sibérie, Colorado, Alaska). Encodages 500 / 1000 cm (§5).
- **Décisions utilisateur** (§5) : textes des 4 pages validés ; bande « neige profonde » abaissée à 1,5 m. Spec amendée en conséquence (encodage, palette, critère 4).
- **Revue finale opus** « prêt à merger avec retouches légères » : 0 critique, 1 important (Snow absente d'About et de « More »), mineurs ; corrigés en `f9eb209` (About/More, spec, commentaires, test « état en avance sur la progression ») ; restants en dettes n° 70–71.
- **Tests :** 811 vitest (68 fichiers), 318 passed / 12 skipped pytest local, `tsc` OK ; bundle **189,03 Ko gzip** (plafond relevé, §5). `history_check` ✓.
- **Merge** `72ad975` (accord utilisateur), tests sur le résultat : 318 pytest / 12 skipped, 811 vitest, `tsc` OK.
- **Prochaine action :** soumettre les 4 URLs (IndexNow au déploiement, Bing `submit_url_batch`, inspection Google) ; vérifier `encoding.max` = 1000 pour `snow_depth` au premier run neuf ; ensuite lot R5b (forêt / déforestation).

### 2026-10-31 — Lot G : 17 pages indexées par Google, Bing en retard ; réécriture Rust écartée

- **Google Search Console** (connecteur, inspection des 17 URLs) : **17/17 « Submitted and indexed »**, explorées du 24 au 27 octobre, y compris celles dont la demande d'indexation manuelle avait échoué ; sitemap valide, 17 URLs, 0 erreur. Sur 28 jours : 144 impressions, 7 clics ; **8 à 33 impressions par jour depuis le 25 octobre** (0 à 6 avant le lot G), position moyenne ≈ 45–70.
- **Bing Webmaster** : toujours **2 URLs dans l'index** (inchangé depuis septembre), seul l'accueil reçoit du trafic (182 impressions, 9 clics sur la dernière semaine mesurée) ; `/wind-map/` et `/temperature-map/` jamais explorées malgré l'envoi du 2026-10-24 ; exploration de 34 puis 50 URLs les 28 et 29 octobre (probablement données et `geo/`), aucune erreur d'exploration. Rien à corriger côté site.
- **Audit « tout réécrire en Rust »** demandé par l'utilisateur puis abandonné (§5).
- **Aucun code modifié** ; tests non relancés (rien à tester).
- **Prochaine action :** vers le 2026-11-07, si Bing n'a toujours pas exploré les pages, renvoyer les 16 URLs (`submit_url_batch`) ; continuer le suivi des impressions Google (critère du lot G, 4–6 semaines) ; ensuite couches neige / forêt (R5) ou P2.

### 2026-10-24 (3) — Arrêt de session : lot G en ligne, sitemap envoyé aux moteurs

- **Déploiement** de `64b971c` par la CI : 5 jobs verts ; en prod, `/`, `/sitemap.xml` (17 `<loc>`), `/rain-map/`, `/atlantic-hurricane-map/`, `/og/rain-map.jpg` en 200, canonical de `/rain-map/` correct ; IndexNow : 17 URLs envoyées, HTTP 200.
- **Bing Webmaster** (connecteur) : sitemap soumis, 17 URLs soumises en lot (quota 100/jour, 800/mois).
- **Google Search Console** (connecteur, propriété `sc-domain:globelayers.com`) : sitemap soumis (statut « pending »). Indexation demandée à la main par l'utilisateur pour `/temperature-map/` seulement ; pour les autres, Google répond « un problème est survenu, réessayez dans quelques heures » (pas d'API pour cette demande).
- **Prochaine action :** l'utilisateur redemande l'indexation dans Search Console (inspection de l'URL) pour `/wind-map/`, `/rain-map/`, `/sahara-dust-forecast/`, `/atlantic-hurricane-map/`, `/antarctica-temperature-map/` (≈ 10 par jour) ; vers le 2026-10-31, vérifier l'exploration des 17 pages dans les deux outils ; suivre les impressions sur 4–6 semaines (critère du lot G). Ensuite : couches neige / forêt (R5) ou P2.

### 2026-10-24 (2) — Lot G livré : 16 pages de référencement, résumé, tiroir ☰ (merge `964b001`)

- **Exécution** du plan `2026-10-24-landing-pages.md` (6 tâches, subagent-driven, ledger `.superpowers/sdd/2026-10-24-landing-pages/`) : registre `web/src/pages/registry.ts`, routage pur `route.ts`, rendu au build `src/build/pages.ts` + plugin `worldtemp:pages` (16 `<slug>/index.html` + `sitemap.xml` à 17 URLs), résumé et tiroir (`ui/summary.ts`, `ui/drawer.ts`), câblage `main.ts` (l'adresse suit la couche, retour/avance), 16 images `public/og/<slug>.jpg`.
- **Validation navigateur** (`vite preview`, accord utilisateur) : 16 pages (couche, titre, canonical, tiroir), parcours couches/tiroir/retour ×2/avance, URL partagée `?layer=rain`, résumé masqué puis rechargé, « How to use », Ctrl+clic, mobile 500 px ; vues des régions gardées telles quelles.
- **Décisions utilisateur en cours de route** (§5) : vent éteint par défaut sauf vent/pression/ouragans/typhons ; ouragans et typhons en couche pluie ; phrase de trajectoire des typhons gardée ; alt OG de l'accueil rétabli.
- **Revue finale opus** « with fixes » : test Python lisant l'ancien `sitemap.xml` (CI bloquée, §6), vue perdue dans l'adresse vers une page sans vue, 5 mineurs — corrigés, re-revue propre ; mineurs restants en dette n° 69.
- **Tests :** 779 vitest (67 fichiers), 283 pytest (10 skipped), `tsc` OK ; bundle 185,96 Ko gzip (plafond relevé à 186,02, §5). Timeout `geo-loader` sous charge = dette n° 65, inchangé.
- **Prochaine action :** après le déploiement, renvoyer le sitemap dans Bing Webmaster et Google Search Console et demander l'indexation des pages principales ; suivre les impressions sur 4–6 semaines. Ensuite : couches neige / forêt (R5) ou P2.

### 2026-10-24 — Lot G : brainstorming fait, conception écrite et validée

- **Conception** `docs/superpowers/specs/2026-10-24-landing-pages-design.md`, validée par l'utilisateur après relecture par un sous-agent « constructeur » (3 questions : place du résumé, vent par défaut, doublon `/` ↔ `/temperature-map/`, tranchées par l'utilisateur, §5).
- **Contenu :** 16 pages (`/temperature-map/`, `/wind-map/`… ; Sahara, Europe, ouragans Atlantique, typhons Pacifique, Inde, Antarctique, Arctique, Amazonie) + accueil avec résumé « mode d'emploi » ; tiroir ☰ avec section Articles réservée ; images Open Graph = captures fixes (accord utilisateur à demander avant d'ouvrir le globe, RAM).
- **Noté pour plus tard (demande utilisateur) :** couches neige et forêt/déforestation (§8, R5).
- **Aucun code modifié** ; tests non relancés (rien à tester).
- **Prochaine action :** écrire le plan du lot G (`superpowers:writing-plans`), puis l'exécuter sur une branche dédiée.

### 2026-10-03 (8) — Arrêt de session : tout est mergé, poussé et déployé ; lot G pour la prochaine session

- **`worldtemp-cron`, critère 4 de la spec (≥ 22 passages sur 24 h) atteint :** 22 passages
  `workflow_dispatch` sur 22 créneaux de :55, tous verts, du 2026-10-02 19:55 au 2026-10-03 16:55 UTC
  (relevé à 17:30 UTC, avant même la fin de la fenêtre).
- **Validé par l'utilisateur sur téléphone et ordinateur :** disposition mobile verticale, bords
  collés, globe aux 42 %, vent dense en ligne sous Brave.
- **Question de l'utilisateur sur Brave** (« problème de processeur ? ») : non — protection
  anti-empreinte (*farbling*) qui annonce un nombre de cœurs au hasard entre 2 et le vrai, propre à
  chaque site et à chaque session (§5, §6).
- **Dépôt :** `master` propre, seule branche locale et distante ; `feat/indexnow` (mergée `593bc4c`) supprimée sur GitHub à la demande de l'utilisateur ; serveur de dev arrêté.
- **Prochaine action (prochaine session, décision utilisateur) : lot G (chantier audience ③) —
  brainstorming des pages de référencement par couche** (§8, feuille de route), en tenant compte de
  la dette n° 67 (audience sous-comptée sous Brave et bloqueurs).

### 2026-10-03 (7) — Profil GPU juste sous Brave, globe remonté sur mobile (merge `d6aed4a`)

L'utilisateur valide les bords sur téléphone, trouve le globe encore trop bas, et ne voit toujours
aucune différence de vent en ligne alors que les tests locaux étaient concluants. Serveur local
relancé sur `master` à sa demande pour comparer : sa console donne `tier low — hardwareConcurrency
4` en ligne et `tier high` en local, et `?tier=high` en ligne reproduit les tests → Brave brouille
le nombre de cœurs (§6). Correctif `isBrave` + centre du globe aux 42 % (TDD), validé en émulation
(décalage 80 px, lecture au pixel des étiquettes juste).

- **Tests :** 677 vitest locaux, typecheck propre ; seul échec : timeout `geo-loader` (dette n° 65).
- **Ce commit HISTORY précède le push de `master`** (§10).
- **Prochaine action :** l'utilisateur vérifie en ligne dans son Brave (console : `tier high —
  default heuristic (Brave: core count ignored)`, vent dense) et le centrage sur téléphone ; puis
  **lot G (chantier audience ③)**, en tenant compte de la dette n° 67 pour la mesure.

### 2026-10-03 (6) — Mobile : bords collés, globe recentré, densité de vent corrigée (merge `14bbdd1`)

Retours de l'utilisateur sur la disposition verticale : petit espace entre bord d'écran et
panneaux, globe trop bas, vent inchangé sur ordinateur. Diagnostic du vent : la version en ligne
était bien servie (HTML `max-age=0`, `index-DpST16PF.js`), mais l'hypothèse « téléphone en `low` »
était fausse (§6) — confirmée par l'utilisateur (« moins de particules sur téléphone »). Mesure du
plafond sur sa machine (8 500 = 60 fps, 10 000 = ~47 fps), `globeShiftPx` en TDD, constantes de
vent ajustées après mesure (tests mis à jour ensuite, sans phase rouge). Validation en émulation
412×915 : légende à x = 0, frise jusqu'à x = 412, centre du globe à y = 438 (milieu de l'espace
libre 438,5, contre 457,5 avant), lecture au pixel des étiquettes = bonne ville (Washington
−77,04 / 38,92) ; ordinateur sans décalage ni changement.

- **Tests :** 674 vitest locaux, typecheck propre, build OK (173,97 Ko gzip) ; seul échec : timeout
  `geo-loader` (dette n° 65).
- **Ce commit HISTORY précède le push de `master`** (§10).
- **Prochaine action :** l'utilisateur vérifie sur son téléphone (bords, centrage, densité) ; puis
  **lot G (chantier audience ③) : brainstorming des pages de référencement par couche**.

### 2026-10-03 (5) — Téléphone : légende et frise verticales ; vent à densité d'écran (merge `c2b91e2`)

L'utilisateur confirme « Save image » → Galerie sur son Android (dette n° 66 réduite à iOS), puis
signale que légende, frise et couches cachent la moitié basse du globe sur téléphone. Il demande
aussi si le vent est vraiment différent sur mobile : oui (densité ~1,5×, traînée 5 contre 9,
vitesse identique en px donc écran traversé ~4–5× plus vite), et il préfère le rendu mobile →
densité alignée, traînée gardée (§5). Maquettes ASCII, design en chat, TDD (`windParticles`,
`legendStopsCss`), validation en émulation 412×915 et 360×740 (globe entier visible, frise
fonctionnelle, aucun débordement), ordinateur inchangé, 60 fps à 7 500 particules.

- **Tests :** 669 vitest locaux, typecheck propre, build OK (173,73 Ko gzip) ; seul échec : timeout
  `geo-loader` (dette n° 65).
- **Ce commit HISTORY précède le push de `master`** (§10).
- **Prochaine action :** l'utilisateur vérifie la nouvelle disposition sur son téléphone ; puis
  **lot G (chantier audience ③) : brainstorming des pages de référencement par couche** ; relever
  le critère 4 de `worldtemp-cron`.

### 2026-10-03 (4) — Menu « Share… / Save image » sur mobile (merge `3e7f3bc`), lot G inscrit comme prochain chantier

Test de l'utilisateur sur son Android : la feuille de partage s'ouvre ; il veut aussi enregistrer
l'image dans la galerie comme une capture d'écran. Chemin borné : design en chat (§5), TDD
(`capture-share.test.ts` réécrit, `capture-menu.test.ts` nouveau), validation en émulation tactile
(menu sous le bandeau, « Save image » → téléchargement + « Image saved », Échap et toucher extérieur
→ rien) et sur ordinateur (téléchargement direct, pas de menu). Branche distante `feat/capture`
supprimée à la demande de l'utilisateur. Un essai de validation a laissé un vrai PNG de test dans
le dossier Téléchargements du poste (signalé à l'utilisateur).

- **Tests :** 663 vitest locaux, typecheck propre ; seul échec : timeout `geo-loader` (dette n° 65).
- **Ce commit HISTORY précède le push de `master`** (§10).
- **Prochaine action :** l'utilisateur vérifie « Save image » → Galerie sur son Android (dette
  n° 66) ; puis **lot G (chantier audience ③) : brainstorming des pages de référencement par
  couche** (§8, feuille de route) ; relever le critère 4 de `worldtemp-cron`.

### 2026-10-03 (3) — Chantier audience ② livré : capture d'image partageable et vue caméra dans l'URL (merge `8fea4fb`)

Brainstorming : les liens profonds existaient déjà en partie (`layer`, `wind`, `labels`, `rivers`,
vue après un vol). L'utilisateur a remis en cause l'utilité d'un lien daté sans archive → recentré
sur une **image fixe datée** + vue toujours à jour (§5). Spec → plan 8 tâches → exécution native
(TDD, 6 nouveaux fichiers de test) → revue finale opus (2 Important + 1 Minor reclassé, corrigés,
§6) → validation navigateur (brave-devtools, données R2 réelles) : image fidèle à l'écran pour
`temp` + Paris épinglé, `dust` en lecture (heure du bandeau = curseur), sans couche ; vue écrite
après zoom et rotation, restituée au rechargement ; « ma position » ni dans l'URL ni dans l'image.

- **Tests :** CI de branche 658 vitest, 293 pytest, 23 vitest `cron/` ; en local, `geo-loader`
  dépasse son délai sous charge (dette n° 65).
- **Bundle :** 170,16 → 173,34 Ko gzip (+3,18 Ko, critère < 10 Ko).
- **Ce commit HISTORY précède le push de `master`** (§10).
- **Prochaine action :** l'utilisateur valide 📷 sur son téléphone en prod (dette n° 66) puis peut
  partager (Reddit r/dataisbeautiful, r/weather, Show HN) ; suivre l'audience dans Cloudflare Web
  Analytics ; ensuite sous-chantier ③ (pages de référencement par couche, R8) ; relever le
  critère 4 de `worldtemp-cron` (24 h pleines au 2026-10-03 19:55 UTC).

### 2026-10-03 (2) — Sous-chantier audience n° 1 : IndexNow au déploiement (merge `593bc4c`)

Questions de l'utilisateur sur l'accès mondial, Brave et la Chine → réponses et découpage du
chantier audience en trois (§5). Sous-chantier ① en chemin borné : design en chat (IndexNow
explicite plutôt que Crawler Hints, §5), approuvé, TDD (11 tests rouges puis verts), CI de
branche verte, revue cavecrew (2 🟡 écartés : `socket.timeout` avant Python 3.10 sans objet en
3.12/3.14 ; fichier-clé non vérifié en HTTP, couvert par l'arrêt du job si `wrangler deploy`
échoue et par `continue-on-error`).

- **Brave Search :** site soumis par l'utilisateur sur `search.brave.com/submit-url`.
- **Tests :** 293 pytest sur Actions, 608 vitest, 23 vitest `cron/`. En local, la suite vitest
  complète a vu une fois `geo-loader.test.ts` (empreinte FNV-1a de `public/geo/`) dépasser son
  délai (11,9 s) sous charge ; seul, il passe 7/7, et il passe sur Actions.
- **Ce commit HISTORY précède le push de `master`** (§10).
- **Prochaine action :** après le push, vérifier le fichier-clé en 200 et l'étape IndexNow en
  200/202 dans le job `deploy`, puis le rapport IndexNow de Bing Webmaster ; relever le critère 4
  de `worldtemp-cron` (24 h pleines à 19:55 UTC) ; brainstorming du sous-chantier ② (liens
  profonds).

### 2026-10-03 — Vérifications d'exploitation, dette n° 61 fermée, P4 différé faute d'audience

Session sans code.

- **GEFS-chem republié** depuis `465346b` : 12z à 20:56 UTC le 2026-10-02 (`gefs_chem : frise
  complète`, 20 échéances), puis 18z, 00z, 06z ; `forecast.json` cite le run 06z pour les 9 couches.
- **`worldtemp-cron`** : 17 passages `workflow_dispatch` sur 17 créneaux de :55 (19:55 → 11:55 UTC),
  tous verts, plus 3 passages `schedule` de secours. Fenêtre de 24 h du critère 4 (≥ 22) close
  à 19:55 UTC le 2026-10-03, pas encore relevée.
- **Dette n° 61 fermée** (§8), un jour avant l'échéance, à la demande de l'utilisateur.
- **Audience mesurée** (§5) : 30 chargements humains en deux semaines, 0 depuis le 2026-09-26.
  L'utilisateur avait choisi P4 ; P4 est différé et le prochain chantier vise l'audience.
- **Tests :** inchangés (272 pytest, 23 vitest `cron/`), aucun fichier de code touché.
- **Prochaine action :** brainstorming du chantier « audience » (pistes : pages de contenu par
  couche, image Open Graph par couche, R8) ; relever le critère 4 de `worldtemp-cron` sur 24 h
  pleines.

### 2026-10-02 (3) — Bornes poussière et PM2.5 relevées pour les tempêtes sahariennes (merge `465346b`)

Constaté au premier passage lancé par `worldtemp-cron` (19:55 UTC, run 37057276173, succès) :
GEFS-chem 12z rejeté à f048, poussière 59 830 µg/m³ > 50 000 (§6). Calibrage sur les maxima
publiés des runs 06z/12z (§5) ; bornes 500 000 / 200 000, PM2.5 incluse à cause de la fraction
fine (choix de Claude, à la demande « prendre en compte les tempêtes sahariennes »).
Branche distante `feat/cron-worker` supprimée à la demande de l'utilisateur.

- **Tests :** 272 pytest (10 skipped), dont 7 nouveaux (`test_layers.py`).
- **Ce commit HISTORY précède le push de `master`** (§10).
- **Prochaine action :** au passage suivant, vérifier que GEFS-chem 12z se publie
  (`gefs_chem : frise complète, run 2026-10-02T12:00:00Z`) ; contrôle 24 h de `worldtemp-cron`
  (≥ 22 passages `workflow_dispatch`) ; clés R2 legacy vers le **2026-10-04** (dette n° 61).

### 2026-10-02 (2) — Pipeline lancé chaque heure par un Worker Cloudflare (merge `daf210b`, dette n° 62 fermée)

Diagnostic d'abord, à la demande de l'utilisateur : la cause est côté GitHub (§6, §5), pas
réparable dans `pipeline.yml`. Puis brainstorming (token fine-grained, Worker séparé, :55
horaire après relevé des heures de sortie NOMADS, cron GitHub en secours, surveillance passive)
→ spec `2026-10-02-cron-worker-design.md` → plan `2026-10-02-cron-worker.md` (4 tâches) →
exécution native (T1 squelette + garde de config, T2 `dispatch()` en TDD, T3 jobs CI, CI de
branche verte) → revue finale opus (0 Critical/Important ; 1 Minor reclassé Important et
corrigé : masquage avant troncature, §6 ; 3 Minor différés : types Node/DOM visibles dans
`src/`, test de config ne retirant que les commentaires sur leur ligne, `preview_urls` non
explicite) → merge `daf210b`.

- **Décision hors spec :** `@types/node` + `lib: DOM` au lieu de `@cloudflare/workers-types`
  (§3 `cron/tsconfig.json`).
- **Tests :** 23 vitest `cron/`, 265 pytest (10 skipped).
- **Token :** créé par l'utilisateur, expire le **2027-10-02** (dette n° 63).
- **Ce commit HISTORY précède le push de `master`** (`history_check`, §10).
- **Prochaine action :** push → la CI crée `worldtemp-cron` ; l'utilisateur pose le secret
  `GITHUB_TOKEN` (dashboard Cloudflare → `worldtemp-cron` → Settings → Variables and Secrets) ;
  vérifier le premier run `workflow_dispatch` au :55 suivant, puis ≥ 22 passages sur 24 h
  (critère 4 de la spec) ; clés R2 legacy vers le **2026-10-04** (dette n° 61).

### 2026-10-02 — Correctif : site resté 22 h sur un run GFS périmé (merge `2be344a`)

Signalé par l'utilisateur : bandeau « Data is outdated », « updated 16 h 53 min ago », run 18z
de la veille. Diagnostic par les logs Actions (§6) : cron GitHub irrégulier (4 à 7 passages par
jour) **et** pas de repli sur 00z complet quand 06z était incomplet.

- **Remise à jour immédiate :** `gh workflow run pipeline.yml` (accord utilisateur) ; un passage
  planifié est parti au même moment, GFS 12z + GEFS 06z publiés à 16:21 UTC, vérifié sur
  `data.globelayers.com/layers/forecast.json`.
- **Correctif `fix/run-fallback` :** `_process_source` essaie les candidats plus anciens tant
  qu'ils restent plus récents que le run publié (§5) ; spec lot E §3.2 révisée ; 265 pytest
  (10 skipped).
- **Ce commit HISTORY précède le push de `master`** (`history_check`, §10).
- **Prochaine action :** pousser `master` → déploiement CI ; puis **dette n° 62** (cron
  irrégulier) — l'utilisateur veut en discuter après ce correctif, piste Worker Cloudflare
  → `workflow_dispatch` ; supprimer les clés R2 legacy vers le **2026-10-04** (dette n° 61).

### 2026-09-27 — Lot E livré : curseur temporel des prévisions sur 48 h (merge `9339e47`)

Brainstorming → spec `2026-09-27-timeline-design.md` (précisée en cours d'exécution,
`9f431e1` : bandeau sans l'instant choisi) → plan `2026-09-27-timeline.md` (14 tâches) →
exécution SDD subagent-driven sur `feat/timeline` (T1–T12 + revue par tâche, T8 et T12 avec
rounds de correction) → revue finale de branche (« With fixes » : repli à l'activation, échecs
qui expirent, préchargement borné, `FrameSet.clear`, rétention pipeline) → vague de correction
unique (`8c09624`, `75ffc56`) → validation navigateur Brave T13 (accord utilisateur : push de
branche, pipeline sur R2 prod, navigateur) → 1 correctif CSS (`9d84799`, frise au milieu du
globe entre 601 et 900 px) → merge `9339e47`. Détail complet :
`.superpowers/sdd/2026-09-27-timeline/progress.md`.

- **Pipeline :** sélection du run le plus récent + frise **f003 → f060 au pas de 3 h** (20
  échéances) par source ; PNG sous `layers/<run>/<couche>_f<fh>.png` (`immutable`) ; fichier de
  progression par run (reprise d'un passage coupé) ; manifeste v3 `layers/forecast.json`
  (remplace `layers/latest.json` v2), basculé seulement à frise complète ; rétention des
  dossiers de run ; interface `Store` (`R2Store`/`LocalStore`) ; `--max-frames` (dry-run) ;
  `pipeline.yml` 15 → 30 min.
- **Mesures T13 (run 12Z réel, `workflow_dispatch`) :** run neuf **4 min 24 s** (40
  téléchargements NOMADS) ; passage « rien à faire » **27 s** ; R2 vérifié (9 couches × 20 PNG
  `immutable`, CORS OK, `latest.json` v2 encore intact).
- **Front :** `web/src/time/` (modèle de temps, curseur live/fixed/lecture), `web/src/data/frames.ts`
  (file de téléchargement partagée, `FrameSet`, canal R seul), `web/src/render/frame-textures.ts`
  (deux textures R8 fixes), `web/src/ui/timeline.ts` (frise DOM), shader `patch.frag.glsl`
  (`uLayerA`/`uLayerB`/`uMix`) ; contrat v2 retiré (`parseManifest`, `LayerLoader`, `isStale`,
  `STALE_AFTER_MS`, `web/src/wind/loader.ts`) ; bandeau = source/run/fraîcheur, l'instant choisi
  vit dans le libellé de la frise ; « Données anciennes » = run de plus de 12 h.
- **Validation navigateur T13 :** préchargement 17+17 échéances en 6,9 s (≤ 3 requêtes
  simultanées), lecture 52 img/s moyenne (p50 17 ms, p95 33 ms), tas JS 91 Mo, étiquettes/tooltip
  interpolés heure par heure, console propre, mobile 390 px OK.
- **Tests :** 264 passed / 10 skipped pytest local (Windows) ; **608 passed vitest (54 fichiers)** ;
  `tsc` propre.
- **Build :** `index-*.js` 170,16 Ko gzip (budget 173,96 ; avant 165,96).
- **Ce commit HISTORY précède le push de `master`** : `history_check` bloque le déploiement CI
  tant que ce document n'est pas à jour (§10).
- **Prochaine action :** pousser `master` → déploiement CI, vérifier la prod et le premier cron
  horaire sur `master` avec la frise ; validation sur téléphone par l'utilisateur ; supprimer les
  clés R2 legacy `layers/latest.json`/`layers/<couche>.png` vers le **2026-10-04** (dette n° 61) ;
  chantier suivant au choix — P2 (rotation automatique) ou P4 (publicité), seules lignes
  restantes de la feuille de route (§8).

### 2026-09-26 — Lot F livré : recherche de ville, « ma position », ~138 500 villes GeoNames (merge `98928fd`, poussé)

Brainstorming (Épinal absente du socle Natural Earth) → spec `2026-09-26-search-cities-design.md`
→ plan `2026-09-26-search-cities.md` (10 tâches) → exécution SDD subagent-driven sur
`feat/search-cities` (revue à chaque tâche, rounds de correction) → revue finale de branche
(« With fixes » : classement alternatenames, tooltip épinglé écrasé, refusion par tuile) → vague
de correction unique → validation navigateur Brave (T11, accord utilisateur) → 3 tours de
correctifs post-validation (coût de fusion, arrondissements `PPL`/`PPLA5`, cibles tactiles) →
merge `98928fd`. Détail complet : `.superpowers/sdd/2026-09-26-search-cities/progress.md`.

- **Données :** `tools/geonames.py` (nouveau) + `tools/build_geo.py` étendu → 148 024 villes
  GeoNames brutes, **138 516 retenues** après exclusion des `PPLX` et des sections numérotées
  d'une ville du socle à moins de 10 km ; 644 tuiles de détail (niveau 5), 701 fichiers d'index de
  recherche (format v2, clés primaires/alternatives séparées) ; `web/public/geo/` : 1 348 fichiers,
  17,03 Mo ; `GEO_VERSION` = `b2454821`.
- **Front :** `web/src/search/` (recherche hors ligne par préfixe), `web/src/labels/detail.ts`
  (étiquettes de détail, budget 6 000 candidats), `web/src/render/fly.ts` (vol animé),
  `web/src/ui/locate.ts` (« ma position », position ni envoyée ni stockée, URL non réécrite).
- **Tests :** 246 passed / 10 skipped pytest local (Windows) ; **553 passed vitest (51 fichiers)**.
- **Build :** `index-*.js` 165,96 Ko gzip.
- **CI :** le premier push de `98928fd` a fait échouer l'étape `history_check` du job `test`
  (HISTORY.md pas encore à jour pour ce lot), donc le job `deploy` a été sauté — **le site en
  production n'a pas encore ce lot** au moment d'écrire cette entrée. Le commit de mise à jour de
  ce document redéclenche le pipeline et, `test`/`web` verts, le déploiement.
- **Prochaine action :** lot E (curseur temporel des prévisions), à reprendre **après un `/clear`**
  comme demandé par l'utilisateur. Dettes ouvertes : voir §8 (n° 30, 33–35, 38–40, 43–54).

### 2026-09-19 (8) — Arrêt de session : tout est mergé, poussé et vérifié en prod

Journée du 2026-09-19, dans l'ordre (détail dans les entrées (1) à (7) ci-dessous) : lot C validé
sur téléphone et mergé (`c4ed59e`) ; dettes n° 42 et n° 41 (`116991f`) ; feuille de route relevée
en §8 ; **lot D « site public »** — site en anglais, référencement, panneau About, mesure
d'audience (`1295853`) — puis correctif du cache d'un jour des fichiers `geo/` (`e359ebd`),
Bing Webmaster et Google Search Console vérifiés, sitemap envoyé, page indexée par Google le
jour même, H1 renforcé (`68823c1`) ; **ciel étoilé** (`668cf7a`) et **halo d'atmosphère**
(`dd7f8f0`). Relecture de fin de session : §1 (résumé) remis à l'état réel du site, décompte des
tests de `build_geo` et descriptions de `main.ts` / `style.css` corrigés.

- **État du dépôt à l'arrêt :** `master` = `origin/master`, arbre propre, aucune branche de
  travail, aucun serveur local, port 5173 libre. Prod = bundle `index-CxBB5N27.js`.
- **Tests :** 461 vitest (45 fichiers), `tsc` propre ; 207 passed / 10 skipped pytest local.
- **Build :** `index-*.js` 161,71 Ko gzip ; `index.html` ≈ 2,2 Ko gzip.
- **À surveiller sans rien coder :** indexation et premières requêtes (Search Console, Bing),
  visites dans Cloudflare Web Analytics ; le message « inéligible aux résultats enrichis » de
  Google est attendu ; le référencement dépend maintenant des liens entrants.
- **Prochaine action :** au choix de l'utilisateur (§8 « Chantiers à venir ») — lot E (curseur
  temporel des prévisions, le plus utile et le plus lourd), lot F (recherche de ville et « ma
  position », peu coûteux), P2 (rotation automatique), P4 (publicité) ; dettes ouvertes n° 30,
  33, 34, 35, 38, 39, 40, 43, 44. Toute validation dans le navigateur demande l'accord de
  l'utilisateur (mémoire de la machine : 1 à 2 Go libres).

### 2026-09-19 (7) — Halo d'atmosphère (merge `dd7f8f0`) : le globe vu depuis l'espace est complet

- À la suite du ciel étoilé, l'utilisateur a demandé le halo (feuille de route P3). Chemin
  borné : design validé en chat (§5), TDD, validation navigateur — lueur fine contre le limbe
  par-dessus les étoiles, aucune erreur GLSL, carte non voilée à d = 1,3, 60 images/s ; aucun
  réglage nécessaire ; `og.jpg` recapturé (120 Ko : globe, halo, étoiles) ; aperçu validé par
  l'utilisateur.
- **Tests :** 461 vitest (45 fichiers), `tsc` propre. **Build :** 161,71 Ko gzip. 11 shaders
  sous le garde-fou de langue.
- **Prochaine action :** aucun chantier en cours ; lot E (curseur temporel) ou F (recherche de
  ville) au choix de l'utilisateur ; reste des finitions : rotation automatique (P2), publicité (P4).

### 2026-09-19 (6) — Ciel étoilé derrière le globe (merge `668cf7a`), H1 renforcé, indexation Google constatée

- **Ciel étoilé**, à la demande de l'utilisateur (« comme si on observait le globe depuis
  l'espace ») : chemin borné, design validé en chat (procédural plutôt que photo de Voie lactée,
  pas de scintillement — §5), TDD, validation navigateur : étoiles derrière le globe, aucune à
  travers, aucune erreur GLSL, 60 images/s en `low` avec le vent ; réglé à l'œil de 4 000 à
  6 000 étoiles (`high`) et luminosité minimale 0,18 → 0,3 ; `og.jpg` recapturé (131 Ko) ;
  aperçu validé par l'utilisateur. Piège évité à la conception : passe transparente (§6).
- **H1** « GlobeLayers — live 3D weather globe » (`68823c1`) ; **Google a indexé la page le jour
  même** (inspection d'URL : « La page est indexée », Googlebot smartphone, canonical retenu).
  « Erreur de traitement temporaire » du sitemap dans l'inspection = retard d'affichage (l'API dit
  `Valid`, 0 erreur) ; « Aucune page d'origine détectée » = aucun lien entrant encore : normaux.
- **Tests :** 452 vitest (44 fichiers), `tsc` propre. **Build :** 160,88 Ko gzip.
- **Prochaine action :** aucun chantier en cours ; lot E (curseur temporel) ou F (recherche de
  ville) au choix de l'utilisateur (§8). Le référencement dépend maintenant des liens entrants.

### 2026-09-19 (5) — Correctif : noms restés en français chez les visiteurs déjà venus (cache d'un jour de `geo/`)

- Signalé par l'utilisateur juste après le déploiement du lot D (capture : ALLEMAGNE, Londres…).
  Cause et correctif en §6 : URL des fichiers `geo/` versionnées par `GEO_VERSION`.
- Rappel donné à l'utilisateur : la liste de mots de `english.test.ts` est une **liste noire** —
  y ajouter des mots français durcit le contrôle, elle ne contient rien qui soit affiché.
- **Tests :** 442 vitest, `tsc` propre. **Build :** 159,84 Ko gzip.
- **Bing Webmaster : fait.** Site ajouté, vérifié par `web/public/BingSiteAuth.xml` (`540deb6`,
  déployé), `sitemap.xml` envoyé, page d'accueil soumise à l'indexation.
- **Google Search Console : fait.** Propriété de domaine `sc-domain:globelayers.com` ajoutée,
  vérifiée par l'utilisateur avec la vérification automatique Cloudflare (TXT
  `google-site-verification=…` publié sur la zone, contrôlé par `nslookup` ; ne pas le supprimer),
  `sitemap.xml` envoyé le 2026-09-19 (statut « pending »). Le connecteur Search Console ne donne
  pas la valeur du TXT : elle ne se lit que dans l'interface.
- **H1 renforcé** à la demande de l'utilisateur (`68823c1`) : « GlobeLayers — live 3D weather globe » au lieu de
  la seule marque. Contrôle du HTML reçu par Googlebot : `lang="en"`, titre, description de 143
  caractères, un seul H1, quatre H2 + ~210 mots du panneau About, `index, follow`, canonical,
  aucun `X-Robots-Tag`. Limite connue : ce texte vit dans un `<dialog>` fermé par défaut (indexé,
  mais peut-être moins pondéré que du texte visible — compromis accepté en spec §2).
- **Lot D entièrement clos**, critère d'acceptation 8 compris. À surveiller dans quelques jours :
  indexation (Search Console, Bing), premières visites dans Cloudflare Web Analytics ; Google
  signalera `WebApplication` « inéligible » aux résultats enrichis (pas de notes) : attendu.
- **Prochaine action :** lot E (curseur temporel) ou F (recherche de ville), au choix de
  l'utilisateur (§8).

### 2026-09-19 (4) — Lot D (« site public ») : implémenté, revu, validé dans le navigateur, mergé (`1295853`) et déployé

Brainstorming → spec `docs/superpowers/specs/2026-09-19-public-site-design.md` → plan 10 tâches
(`d4f9f5b`) → exécution **subagent-driven** (base `22712dd`, HEAD `fe5e399` + ce commit). Décisions
en §5, défauts en §6, dettes n° 43–44 et feuille de route en §8.

- **T1–T7** (implémenteur + relecteur par tâche) : `i18n/en.ts` + formats anglais + garde-fou
  (T1), interface (T2), ~60 messages développeur (T3), noms `name_en` — `places.json` 250 Ko,
  `countries.json` 6 Ko, `rivers.bin` identique à l'octet (T4), `<head>` + fichiers statiques (T5),
  panneau About (T6), beacon (T7). Tours de correction : T1 ×1 (titre de test traduit à tort),
  T7 ×1 (import sans extension, défaut du plan).
- **T8 + revue finale** (fable) « With fixes » : deux littéraux français livrés et les
  commentaires GLSL des shaders `?raw`, invisibles pour un garde-fou trop étroit (§6) ; vague
  unique `4896203..0301bc0` (littéraux, `" : "`, `stripGlslComments` en tout mode, garde-fou
  élargi aux mots-outils / shaders / `public/`, `injectBeacon`, JSON-LD, phrase de fraîcheur,
  `twitter:image:alt`) ; re-revue (opus) 7/7, retrait des commentaires comparé à un automate de
  référence sur 60 000 entrées.
- **T9, validation navigateur** (Brave, `vite build` + `vite preview`) : les 7 shaders rendent sans
  erreur GLSL ; tout en anglais sur chaque couche (bandeau, menu, légendes, tooltip, étiquettes
  Europe et Asie, attributs) ; panneau About (fond, ×, Échap, retour du focus, 500 px) ;
  **Lighthouse SEO 100**, Best Practices 100, Accessibilité 94 ; `og.jpg` (139 Ko) et icône Apple
  capturés et commités ; deux correctifs CSS (légende mobile `border-box`, cibles tactiles
  1,75 rem). Rapport : `.superpowers/sdd/2026-09-19-public-site/validation-report.md`.
- **Tests :** 441 vitest (43 fichiers), `tsc` propre ; 207 passed / 10 skipped pytest local.
- **Build :** `index-*.js` **159,82 Ko gzip** (−2,08 Ko : commentaires GLSL retirés) ; `index.html`
  2 217 octets gzip.
- **Jeton d'audience :** `globelayers.com` existait déjà dans Cloudflare Web Analytics en
  « Automatic setup », mais le HTML de prod ne portait aucun beacon (Cloudflare n'injecte pas
  dans les réponses d'un Worker Static Assets) → l'utilisateur est passé en « JS Snippet
  installation » et a fourni le jeton, posé dans `CF_BEACON_TOKEN` (`web/src/build/beacon.ts`).
  **Ne pas ajouter le site une seconde fois** (double comptage).
- **Merge et déploiement :** accord de l'utilisateur, merge local `--no-ff` `1295853`, tests et
  build relancés sur le résultat, push, déploiement par CI.
- **Prochaine action :** vérifier la prod (voir l'entrée suivante si elle existe), puis Google
  Search Console (propriété de domaine, TXT DNS) et Bing Webmaster, sitemap — **accord de
  l'utilisateur à chaque action** ; Google signalera `WebApplication` « inéligible » aux
  résultats enrichis (pas de notes) : attendu, ne rien inventer. Ensuite : lot E ou F (§8).

### 2026-09-19 (3) — Feuille de route relevée en §8, lot D (« site public ») choisi

- Spec 4 terminée, plus aucun lot planifié : inventaire de ce qui reste (plan d'origine + manques
  d'un site public) consigné en **§8 « Chantiers à venir »** — lots D, E, F, lignes R1–R6 et P1–P4.
  C'est la référence pour les chantiers suivants.
- Relief 3D géométrique (P1) analysé à la demande de l'utilisateur : peu de coût par image, mais
  gros chantier pour un effet visible seulement au limbe → déconseillé, hillshade conservé.
- **Choix utilisateur : lot D** (référencement, partage, mesure d'audience) ; E et F gardés en §8.
- **Brainstorming du lot D fait** : Cloudflare Web Analytics (sans cookie), image Open Graph =
  capture réelle statique, panneau « About » indexable, tout statique ; puis **décision
  utilisateur : tout le site passe en anglais** (une seule langue, autres langues plus tard,
  vérification finale exigée). Spec `docs/superpowers/specs/2026-09-19-public-site-design.md`.
  `globelayers.com` n'est déclaré ni dans Google Search Console ni dans Bing Webmaster (vérifié).
- **Spec validée par l'utilisateur, plan écrit** (`d4f9f5b`, 10 tâches : T1 `STRINGS` + formats +
  garde-fou `english.test.ts`, T2 interface, T3 messages développeur, T4 noms `name_en`, T5 `<head>`
  et fichiers statiques, T6 panneau About, T7 beacon, T8 revue de cohérence, T9 validation
  navigateur + `og.jpg` + icône, T10 jeton, merge, moteurs de recherche, HISTORY).
- **Prochaine action :** choix du mode d'exécution par l'utilisateur, puis T1 sur `feat/public-site`.

### 2026-09-19 (2) — Dettes n° 42 puis n° 41 traitées, validées dans le navigateur, mergées (`116991f`) et déployées

Chemin borné (design en chat, TDD, pas de spec ni de plan), à la demande de l'utilisateur.

- **n° 42** (`7f9f2f7`) : `geo/wiring.ts` — `wireGeo` (dépendances injectées) + `setupGeo`
  (assemblage réel) ; `main.ts` 495 → 411 lignes, comportement inchangé ; 11 tests, vérifiés par
  mutation (retrait du `once` de I1 → 1 rouge ; `setEnabled(true)` forcé → 4 rouges).
- **n° 41** (`3c59f4d`, `681525b`) : cadre + obstacles (`ui.panelRects()`) dans `selectLabels`,
  `relayout()` au repli/dépli, `layerShown` pour la variante sombre, une projection et une lecture
  de taille par vue, écouteur des fleuves inactif éteint, parseurs durcis (`cap` hors {0, 1},
  octet réservé), commentaire de `scene.ts`, `MAX_COUNTRY_RANK` (countries.json 242 → 206 lignes,
  `places.json` et `rivers.bin` identiques à l'octet), `fit_budget` borné. Décisions en §5.
  Le test rouge de `fit_budget` a d'abord bouclé sans fin (le défaut lui-même) : lancer pytest
  sous `timeout` quand on teste une boucle non bornée.
- **Validation navigateur** (Brave, `vite build` + `vite preview`, après libération de mémoire par
  l'utilisateur : 2,0 Go libres) : 1000 × 800, 60 étiquettes, aucune sous bandeau / légende /
  contrôles / attribution ni hors écran (mesuré sur les rectangles DOM réels) ; 500 × 800 mobile :
  28 étiquettes panneaux déployés, 33 repliés (jusqu'à y = 751), retour à 28 au dépli **sans
  mouvement de caméra** (`relayout`) ; d = 1,1 : température → blanc, « Aucune » → sombre, pluie →
  blanc (valeurs absentes = pas de pluie, `tooltipMin`) ; fleuves off/on : `aria-checked` et
  `?rivers=` cohérents. Onglet 3D fermé et serveur arrêté ensuite.
- **Tests :** 348 vitest (38 fichiers), `tsc` propre ; 206 passed / 10 skipped pytest local.
- **Build :** `index-*.js` 161,62 Ko gzip (+0,97 Ko).
- **Prochaine action :** aucun chantier en cours. Dettes ouvertes restantes en §8 (n° 30, 33–35,
  38–40 notamment) ; machine à états des couches et du vent toujours dans `main.ts`.


### 2026-09-19 — Lot C validé sur vrai téléphone, mergé (`c4ed59e`) et déployé

- **Validation téléphone** (critère 9) : build `vite build` + `vite preview --host` servi sur le
  réseau local, QR code généré en local (`npx qrcode`). Verdict utilisateur : « tout est bon sur
  le téléphone, ça lag très légèrement mais c'est pratiquement imperceptible » — étiquettes,
  fleuves, plafond étroit × 2/3 (§5) validés ; pas d'action sur le léger lag.
- **Incident sans suite** : le serveur de prévisualisation a été coupé par Claude Code pour manque
  de mémoire (1,1 Go libre sur 7,9) pendant l'attente ; l'utilisateur avait déjà testé. Port
  libre, pas de node orphelin cette fois.
- **T12** : merge local `--no-ff` `c4ed59e` dans `master`, tests et build relancés sur le résultat,
  push (spec `fae97ec` et plan `d545af6` partent avec), prod vérifiée (bundle `index-DZpEjsvi.js` identique au build local ; `/geo/places.json`,
  `/geo/countries.json`, `/geo/rivers.bin` en 200), branche supprimée en local (jamais poussée).
  Espace de travail `.superpowers/sdd/2026-09-18-labels-rivers/` **conservé** (648 Ko, git-ignoré)
  comme ceux des lots précédents : il porte le rapport de validation cité plus bas.
- **Tests :** 326 vitest (37 fichiers), `tsc` propre ; 204 passed / 10 skipped pytest local.
- **Build :** `index-*.js` 160,65 Ko gzip.
- **Prochaine action :** aucun lot en cours. Pistes : dettes §8 (n° 38–42), brainstorming du
  prochain lot à la demande de l'utilisateur.

### 2026-09-18 (2) — Lot C (étiquettes villes/pays avec valeur, fleuves) : implémenté et revu sur feat/labels-rivers, NON MERGÉ — en attente de la validation sur téléphone

Brainstorming (chemin architectural) → spec `docs/superpowers/specs/2026-09-18-labels-rivers-design.md`
(`fae97ec`) → plan 12 tâches (`d545af6`) → exécution **subagent-driven** sur `feat/labels-rivers`
(base `d545af6`, HEAD de code `77d1e8f`). Décisions en §5, défauts en §6, dettes n° 41–42 en §8.

- **T1–T10** (implémenteur + relecteur par tâche) : `tools/build_geo.py` et ses données
  (`web/public/geo/`), `ui/toggle.ts` (remplace `wind-toggle.ts`, dette n° 38 partiellement
  résolue), `geo/`, `labels/`, `rivers/`, `render/rivers.ts` + fragment GLSL partagé avec le vent
  (`renderOrder` du vent 1 → 2), câblage `main.ts`. Tours de correction : T6 ×1 (étiquette
  orpheline), T7 ×1 (cadence du rattrapage), T8 ×1 (helper de test mal conditionné).
- **T11, validation navigateur** (Brave, UHD 620, `vite build` + `vite preview`) : critères 1–8 ✓,
  critère 9 ✓ en émulation mobile `low`. Sept constats corrigés (F1–F7) : micro-États, re-sélection
  au redimensionnement, marge de limbe, plafond étroit × 2/3, variante sombre, **budget des
  fleuves 50 000** (accord utilisateur), petites capitales sans priorité de tri. Mesures :
  sélection 0,28–1,28 ms ; 60 fps au repos tout allumé ; vent + 45 663 segments 56 fps contre 55
  sans. Rapport : `.superpowers/sdd/2026-09-18-labels-rivers/validation-report.md` (git-ignoré).
- **Revue finale** (fable) : « With fixes » — C1 (valeur d'une autre étiquette sur un div recyclé)
  et I1 (double maillage des fleuves), plus cinq mineurs ; vague unique `5709d33..77d1e8f`,
  re-revue (opus) 7/7, re-validation navigateur de C1 (couche pluie, pays visibles) et I1 (clics
  au démarrage) ✓. Tous les rulings du contrôleur jugés fondés.
- **État du dépôt à l'arrêt** : branche `feat/labels-rivers` **non poussée, non mergée** ;
  `master` local en avance de 2 commits sur `origin` (spec et plan, non poussés) ; serveurs
  locaux arrêtés, ports 5173/4173 libres. Session interrompue par l'utilisateur (« je vérifierai
  pendant une autre session »).

- **Tests :** 326 vitest (37 fichiers), `tsc` propre ; 19 pytest `tests/test_build_geo.py` (suite
  pytest complète non relancée après T2 : aucun autre fichier Python touché).
- **Build :** `index-*.js` 160,65 Ko gzip (+4,57 Ko, budget +8).
- **Prochaine action :** (1) servir le build pour le téléphone — depuis **PowerShell** :
  `$env:VITE_DATA_BASE_URL='/dev-data/layers'; npx vite build` dans `web/`, puis
  `npx vite preview --port 5173 --strictPort --host` → `http://<ip-du-PC>:5173/?tier=low&layer=temp&lon=2&lat=46.5&d=1.35`
  (sans frontières ni détail satellite sur le téléphone : CORS R2, §6) ; (2) verdict utilisateur
  (lisibilité, fluidité, plafond de 20 étiquettes, couche pluie, rotation d'écran, variante
  sombre) ; (3) **T12** : merge `--no-ff` dans master (`git merge -m`, pas `-F -`), HISTORY final
  (§7 : sha de merge), push, vérifier la prod (`/geo/places.json` en 200, hash du bundle),
  mémoire ; (4) supprimer l'espace de travail `.superpowers/sdd/2026-09-18-labels-rivers/`.

### 2026-09-18 — Vent plus lisible (quads 2 px, 5 000 particules, stride 3) et nuages adoucis

Deux retours utilisateur sur la prod, traités en chemin **borné** du brainstorming
(design en chat, validé, TDD, pas de spec) sur `feat/wind-clouds-polish`, mergée
`--no-ff` en `0cc0d52`.

- **Vent** (`d6289a9`) : `render/wind.ts` passe de `LineSegments` (1 px, ANGLE ignore
  `lineWidth`) à des quads instanciés de 2 px CSS avec liseré et anti-crénelage ;
  profils 5 000/K9 et 1 500/K5 avec `stride` 3, P = 3 px/s par m/s (§5). Crochet dev
  `__worldtempWind.layer` ajouté. Mesuré (Brave, UHD 620, 1440×830) : tick médian
  6,4 ms en dev, 60 fps sur le build.
- **Nuages** (`2518e42`) : `LayerDef.soften` = 1,2 → `LayerLoader` floute le canal R
  (`data/blur.ts`) et livre une `DataTexture` `RedFormat` ; tooltip sur pixels bruts
  (vérifié : Espagne 0 %, Allemagne 100 %, orientation nord/sud cohérente).
- Validation à l'œil sur la France (vue des captures utilisateur), données
  `web/public/dev-data/`. Profil `low` non validé à l'œil (même code, N/K réduits).

- **Tests :** 248 vitest (27 fichiers) ; pytest non relancé (aucun fichier Python touché).
- **Build :** `index-*.js` 156,08 Ko gzip (+1,39 Ko).
- **Suite le même jour** : l'utilisateur demande le flou sur la pluie aussi →
  `soften` 0,8 (`017ea4a`, merge `39ca638`), contrôlé à l'œil en local (averses
  Benelux/Allemagne en taches douces), bundle 156,09 Ko gzip (+0,01).
- **Verdict utilisateur sur la pluie** : 0,8 trop flou (cyclone au sud du Japon,
  §5) → **0,4**, merge `1c66add`, bundle 156,09 Ko gzip.
- **Verdict final sur la pluie** : à 0,4 aucune différence visible → flou
  **retiré** (merge `5c9b060`), `soften` ne concerne plus que les nuages ;
  bundle 156,08 Ko gzip, identique au premier déploiement du jour.
- **Verdict utilisateur sur la prod** : vent « beaucoup plus visible, c'est bien »,
  nuages « bien » — profils vent et `soften` 1,2 **validés**, ne pas rouvrir.
- **Prochaine action :** brainstorming du **lot C** (étiquettes villes/pays).

### 2026-09-13 — Spec 4 lot B2 (vent animé) exécutée et validée sur feat/wind : 9 couches, particules CPU, legacy retiré, critère 8 révisé

Plan `docs/superpowers/plans/2026-09-13-wind.md` (12 tâches) exécuté en
**subagent-driven development** sur `feat/wind` : une revue par tâche, rounds de
correction T1 ×1 (renommage de test), T6 ×2 (tolérances de test Float32 et
vitesse non représentable en 8 bits, §6), T8 ×1 (test de rechargement raté sur
la même instance + garde dispose en vol), T11a ×1 (`refreshBanner()` dès que
`windNotice` est effacé).

Livré : côté pipeline, couches `wind_u`/`wind_v` (`pipeline/layers.py`, UGRD/VGRD
10 m, `Encoding(-60, 60, "linear")`) portant le registre à 9 couches ; retrait
complet du legacy `gfs/latest.*` (`config.py`, `metadata.py`, `main.py`, dette
n° 31 §8 résolue) ; fixture réelle `tests/fixtures/gfs_wind.grib2` (1,9 Mo,
NOMADS réel), décodage réel vert sur Actions (run 34756146343 : 195 pytest,
dry-run 10 objets / 9 couches). Côté front : `web/src/wind/` (`sim.ts` —
`WindSim`, tampon slot-major glissant par `copyWithin` — `select.ts`,
`loader.ts`, `controller.ts`), `render/wind.ts` + `shaders/wind.{vert,frag}.glsl`
(`WindLayer`, un seul `LineSegments`), `render/scene.ts::onFrame`,
`ui/wind-toggle.ts`, `ui/tooltip.ts::setWind`, `ui/format.ts` (`formatWind`,
`windDirection`, `compassPoint`), `ui/overlay.ts` (`layersMenu`/`windToggle`),
`index.html` (`#layers-menu`, `#wind-toggle`), `style.css`, câblage `main.ts`
(`applyWind`/`stopWind`, statut « Vent indisponible », crochet dev
`__worldtempWind`), `.gitignore` (`web/public/dev-data/`) ; tests
`web/tests/wind-{select,sim,layer,loader,controller}.test.ts` et
`fixtures.ts::WIND_ENTRIES`.

Décisions (spec §1–2, ne pas rouvrir, détaillées §5) : surimpression combinable
(switch + `?wind=1|0`) plutôt qu'une 8ᵉ couche ; 10 m seulement ; **approche A**
simulation CPU + un seul `LineSegments` plutôt que des particules GPU
ping-pong (traînées à effacer à chaque rotation, extensions flottantes,
rien de testable hors navigateur) ; deux entrées scalaires plutôt qu'un PNG RGB ;
vitesse apparente constante (2 px/s par m/s) ; spawn uniforme en NDC via
`pickSphere` ; actif par défaut en tier `high` seulement, inactif sous
`prefers-reduced-motion` ; `SceneHandle.onFrame` garde le 0 draw call au repos
quand le vent est inactif.

**Revue finale de branche** (`209a38b..0003b29`) : « With fixes », quatre
constats Important — I1 tick `high` réellement 9–15 ms avec un champ réel (le
4,57 ms de T6 venait d'une grille de test 8×5 cache-chaude, non représentative ;
24 000 appels `sampleValue`/tick avec closure, `decode()`, `Math.hypot`,
allocation `vec3ToLonLat`) ; I2 `applyWind` coupait l'ancien champ et
n'effaçait jamais « Vent indisponible » hors succès, au second échec avec le
même `generated_at` (spec §11) ; I3 `webglcontextlost` référençait `stopWind`
avant sa déclaration `const` (`await` entre les deux) → `ReferenceError`
possible au démarrage ; I4 seuil d'horizon `1/d` appliqué à des traînées au
rayon 1,002 → bande de surface de 3,6° rendue hors du limbe. Rapport
`.superpowers/sdd/2026-09-13-wind/final-review-report.md`.

**Vague de correction unique** (adressant I1–I4 et trois mineurs bon marché) :
`WindField` devient `{ uv: Uint8Array entrelacé, grid, encU, encV }` (8 Mo →
2 Mo) et `sampleUV` fusionné sans allocation (accord à 1e-9 avec `sampleValue`)
remplacent le sampling séparé U/V dans le tick ; `applyWind` recalcule
`present`/`windFailedNow`/`usable` après l'attente réseau, conserve l'ancien
champ, et pose « Vent indisponible » dès que `windOn && windFailedNow` — switch
laissé **actif** dans ce cas (déviation assumée de la spec §11 : un switch
grisé empêcherait de couper l'animation en cours) ; `let stopWind` déclaré
avant le gestionnaire ; seuil d'horizon exact
`(1+√((d²−1)(R²−1)))/(dR)` ; boucle `onFrame` isolée par callback
(`try/catch`) ; accumulateur du contrôleur avec report du reste ; glyphes
`::before` du switch avec texte alternatif vide (a11y). Re-revue ciblée : tout
adressé. Un bug résiduel trouvé **en validation navigateur** (pas en revue) :
le reste d'accumulateur était compté deux fois dans `dt` (simulation 10–30 %
trop rapide selon la gigue) → `dt = acc − carry` (`a68d44b`), test « Σ dt ≤
temps écoulé ». Rapport
`.superpowers/sdd/2026-09-13-wind/final-fix-report.md`. Commits : `e4b4d6a`,
`2e77ec7`, `73b3687`, `9458c3d`, `0996837`, `a68d44b`.

Tests/build finaux : `npm --prefix web run test` → **236 passed** (26 fichiers) ;
pytest inchangé (184 local / 9 skipped, 195 Actions) ; typecheck OK ; build
`index-*.js` 154,69 Ko gzip (+3,99 Ko vs 150,70 Ko, budget ≤ +12 Ko respecté).

**Validation navigateur T11b** (Brave via `mcp__brave-devtools__*`, reconnecté
par l'utilisateur en cours de session ; Intel UHD 620, 4 cœurs ; viewport
émulé 1000×800 ; données = artefact CI dry-run servi par Vite dev et par
`vite preview` sur build de prod) — rapport
`.superpowers/sdd/2026-09-13-wind/validation-report.md`, tous critères ✅ :
1 (blanc sur satellite, sombre sur carte, limbe net) ; 2 (ratio px/s mesuré /
(2·|v|) en régime établi 0,935–1,012 selon l'altitude) ; 3 (trois tooltips =
recalcul Python bilinéaire exact) ; 4 (0 draw call/3 s vent coupé, 30 ticks/s
actif, rAF 60) ; 5 (`?tier=low` sans requête vent, activation sans rechargement,
`?wind=0&tier=high` respecté) ; 6 (manifeste sans `wind_*` → switch grisé, 7
couches intactes) ; 7 (par tests + dry-run CI) ; 8 : la formulation initiale
« tick ≤ 4 ms » s'est avérée **non atteignable** sur cette machine (tick seul
10,9–13,2 ms en dev comme en prod ; micro-bench de lectures 1 ms — moteur JS
hors de cause — contre 6,2 ms pour le seul échantillonnage côté relecteur)
alors que la fluidité perçue est tenue → **critère 8 révisé par l'utilisateur
le 2026-09-13** : « 30 ticks/s tenus et tick + rendu ≤ 50 % du budget de frame,
≤ 16 ms, sur la machine de référence » (spec `d31a2a8`) — mesuré **11,7 ms
moy / 19,4 p90** en `high` prod, 4,6 ms en `low` → ✅. Console propre. Pièges
d'outillage documentés en §6 (Brave rAF bridé sans premier plan, plancher de
`resize_page`, conversion de chemin Git Bash, plafond `dt` biaisant une mesure
trop proche d'une navigation).

**Prochaine action :** `superpowers:finishing-a-development-branch` — merge
`--no-ff` de `feat/wind` dans `master`, push, déploiement CI,
`gh workflow run pipeline.yml`, suppression manuelle de `gfs/latest.*` sur R2
(API Cloudflare), HISTORY.md final ; puis lot C (étiquettes).

### 2026-09-13 — Spec 4 lot B2 (vent animé) : brainstorming, spec et plan écrits, exécution à suivre

Brainstorming (`superpowers:brainstorming`, chemin architectural) puis spec
`docs/superpowers/specs/2026-09-13-wind-design.md` (`38e5f27`) et plan
`docs/superpowers/plans/2026-09-13-wind.md` (`cda0f39`, 12 tâches) via `writing-plans`.
**Aucun code applicatif touché.** Décisions (spec §1, ne pas rouvrir) : vent en
**surimpression combinable** (switch « Vent » indépendant du radio, `?wind=1|0`) plutôt
qu'en 8e couche ; **10 m seulement** ; animé partout, densité par tier, actif par défaut en
`high`, inactif en `low` et sous `prefers-reduced-motion` ; tooltip « Vent 23 km/h NO »
(direction d'où vient le vent, rose à 16 points) ; **approche A** = simulation **CPU** pure
(`web/src/wind/sim.ts`, N/K = 12 000/12 `high`, 3 000/8 `low`, 30 Hz, vitesse apparente
constante 2 px/s par m/s, spawn uniforme en NDC via `pickSphere`) + un seul `LineSegments`
(tampon slot-major `[K][N][xyz]` décalé par `copyWithin`, upload complet par tick, alpha
statique par slot) plutôt que particules GPU ping-pong à traînées écran (effacement à chaque
rotation, extensions flottantes mobiles, rien de testable hors navigateur) ; contrat : deux
entrées scalaires `wind_u`/`wind_v` (UGRD/VGRD 10 m, `Encoding(-60, 60, "linear")`) dans le
manifeste v2 **inchangé**, plutôt qu'un PNG RGB ; `SceneHandle.onFrame(cb)` pour le rendu
continu seulement quand le vent est actif (0 draw call au repos conservé).

- **Plan** : T1 retrait de `gfs/latest.*` (dette n° 31) ; T2 registre à 9 specs ; T3 fixture
  réelle `tests/fixtures/gfs_wind.grib2` (~1 Mo, à télécharger à la main) + décodage réel sur
  Actions ; T4 `wind/select.ts` + `formatWind` ; T5–T6 simulation ; T7 `render/wind.ts` +
  shaders ; T8 `WindLoader` (pixels CPU, jamais de texture GPU) ; T9 `onFrame` + contrôleur
  30 Hz ; T10 switch, `#layers-menu`, tooltip à deux lignes ; T11 câblage `main.ts` +
  validation navigateur (données du dry-run CI servies via `VITE_DATA_BASE_URL`) ; T12 HISTORY.
- **Budgets** : bundle ≤ 150,70 + 12 Ko gzip ; tick `high` ≤ 4 ms ; 8 critères d'acceptation (spec §13).
- **Tests / build :** inchangés (aucun code) ; `history_check` ✓.
- **Fait le soir même :** option 1 de `finishing-a-development-branch` (merge local) choisie par
  l'utilisateur ; suites vertes sur l'arbre à intégrer (185 pytest local / 10 skipped, 236 vitest,
  typecheck, build 154,69 Ko) ; merge `c120f81` (`--no-ff`, parents `209a38b` et `c80624f`),
  suites vertes sur le résultat, `feat/wind` supprimée en local et sur `origin` ; push `master`
  (`fe825eb..c120f81`) → CI run 34768511900 `test`/`web`/`deploy` verts ; `pipeline.yml`
  déclenché (run 34768517485) : « publié … wind_u 2026-09-13T12:00:00Z f004, wind_v … » (8 objets,
  9 couches, chem réutilisé) ; objets legacy `gfs/latest.json`/`gfs/latest.png` supprimés de R2 par
  l'API REST (`DELETE …/r2/buckets/worldtemp/objects/{key}`, `wrangler` local non authentifié) ;
  contrôle prod : `layers/latest.json` schema 2 à **9 entrées** (`wind_u` stats −19,2/21,4 m/s),
  `wind_u.png`/`wind_v.png` en 200 (≈ 284 Ko chacun), `gfs/latest.json` en **404**, site en 200
  avec le bundle mergé (`index-BZcaPaCk.js`). Dette n° 31 définitivement close.
- **Session arrêtée le 2026-09-13 au soir.** Arbre propre sur `master` (`4b73888`), branche `feat/wind`
  supprimée, 9 couches en production.
- **Verdict utilisateur en prod (2026-09-13 au soir) :** vent validé visuellement ; **réduire le nombre de
  particules** (N `high` 12 000, `low` 3 000) une prochaine fois pour économiser CPU et alléger la couche —
  cohérent avec la dette n° 40 (coût du tick).
- **Prochaine action :** brainstorming du **lot C** (étiquettes villes/pays, Natural Earth) ;
  surveiller le premier cron horaire du pipeline avec 9 couches ; dettes n° 38–40 (§8) au fil de l'eau.

### 2026-09-12 — Spec 4 lot B1 (couches) exécutée sur `feat/layers` : 7 couches scalaires, pipeline à deux sources, manifeste v2

Reprise du backlog après la confirmation téléphone de la spec 4 lot A (§8, dette
n° 23) : brainstorming (`superpowers:brainstorming`), lot B (couches multiples)
retenu devant le lot C (étiquettes). Spec
`docs/superpowers/specs/2026-09-12-layers-design.md`, plan
`docs/superpowers/plans/2026-09-12-layers.md` (16 tâches), exécutés en
**subagent-driven development** sur `feat/layers` (base `b6db64b`) : une revue par
tâche, **3 rounds de correction** (T7 bornes plausibles pm25/dust, T11 signature
`formatBanner`, T15 chemin d'échec d'`activate()`) ; l'implémenteur de T15 a été
coupé par la limite de session après 3 commits poussés, repris par un implémenteur
frais ; la validation navigateur de T15 a d'abord échoué faute d'outillage
(`claude-in-chrome` et `chrome-devtools-mcp` tous deux injoignables), puis a été
reprise avec succès via `mcp__brave-devtools__*` (9/9 points ✅, rapport
`.superpowers/sdd/2026-09-12-layers/validation-report.md`).

Livré : `pipeline/layers.py` + `sources.py` (registre des 7 couches et des 2
sources NOMADS), décodage GRIB par clés eccodes directes (`grib_adapter.py`,
fixtures réelles `gfs_layers.grib2`/`gefs_chem.grib2`), orchestration à deux
sources avec report tolérant de la source secondaire (`main.py`), manifeste
`layers/latest.json` v2 + legacy `gfs/latest.*` v1 (`metadata.py`, `publish.py`) ;
côté front, registre `web/src/layers/` (`registry.ts`, `select.ts`, `cache.ts`),
`data/manifest.ts` + `data/encoding.ts` (remplacent `metadata.ts`), menu radio
`ui/layers-menu.ts`, shader à composition alpha + isolignes (`patch.frag.glsl`),
câblage complet dans `main.ts` (`ManifestLoader`, `LayerCache` LRU 2,
`activate`/`applyData`) — §2, §3, §5.

- **Tests :** `.venv/Scripts/python -m pytest -q` → **173 passed, 9 skipped**
  local Windows (5 eccodes + 4 GDAL, attendu) ; `npm --prefix web run test` →
  **168 passed** (21 fichiers) ; typecheck et build OK.
- **Build :** `dist/assets/index-*.js` gzip **150,70 Ko** (+2,49 Ko par rapport à
  la spec 4 lot A, 148,21 Ko), sous le budget de +15 Ko de la spec couches.
- **Critères d'acceptation (spec §15)** : 1 (7 couches, tooltip ±1 pas de
  quantification) ✅ mesuré en local (dry-run + brave-devtools : température écart
  nul, pluie 0,03 mm/h sous le pas de quantification) ; 2 (transparence pluie/
  PM2.5/poussière/nuages) ✅ ; 3 (isobares 4 hPa lisses) ✅ (mécanisme validé sur
  une zone à fort gradient, la coordonnée Normandie de la brief tombait sur un
  champ localement plat à ce run précis — pas un défaut) ; 4 (`?layer=` sans
  rechargement) ✅ ; **5** (GEFS-chem cassé → 5 PNG GFS + report/omission
  pm25/dust) ✅ **dry-run CI 7 couches + report chem testé** (`test_main.py`,
  runs CI 34709677549/34710076060) ; **6** (Vitest/pytest verts, `history_check`,
  bundle ≤ +15 Ko) ✅ **bundle + CI** ; 7 (0 draw call au repos) ✅ mesuré (0 appel
  GPU sur 3 s, repos et survol) — changement de couche déjà chargée non
  chronométré séparément ; **8** (`gfs/latest.*` schema 1 toujours publié et
  valide) ✅ **vérifié par les tests et le dry-run** (`build_legacy`, ordre
  d'upload testés).
- **Revue finale de branche** (modèle le plus capable, `b6db64b..51c5d4a`) : « With fixes » —
  I1 éviction LRU pouvant disposer la texture *affichée* pendant un chargement (+ loader évincé en
  vol qui fuit), I2 « Données indisponibles » effacé en ≤ 60 s sans manifeste (fenêtre
  déploiement → premier run), I3 « Couche indisponible » jamais visible ; mineurs promus M1
  (`failed` jamais vidé), M2 (isoligne sur octet entier → plateau assombri), M3 (traceback du
  report chem). Vague de correction unique (`c0e87d9`, `c83de07`) : cache épinglé sur la couche
  affichée, loader disposé en vol, bandeau sans manifeste, `failed` retentable par `generated_at`,
  isoligne décalée d'un quart d'octet + `fwidth` borné, `exc_info=True` ; 3 tests ajoutés
  (**171 vitest**). Re-revue ciblée : I1, I2, M1–M3 réglés ; **I3 reste ouvert** (dette n° 37).
- **État :** branche `feat/layers` poussée, HEAD `c83de07`, CI `test`/`web` vertes ; merge à
  suivre. En prod, `layers/latest.json` sera publié au premier run du pipeline après le merge
  (`gh workflow run pipeline.yml` en `workflow_dispatch`, comme pour la mise en service R2 du
  2026-09-02).
- **Fait le soir même :** dette n° 37 corrigée avant merge (`1c5aad1`), trailers des 27 commits
  réécrits puis branche republiée, merge `cd667bd` (`--no-ff`), 173 pytest + 171 vitest sur le
  résultat, push `master`, CI `test`/`web`/`deploy` vertes (run 34721020579), `pipeline.yml`
  déclenché à la main (run 34721035725) : `layers/latest.json` en 200 avec **7 couches** (run 12z
  f009 ; pm25 max 2 246,7 et dust max 11 432,8 µg/m³, pression max 1 070,7 hPa au-delà de
  l'encodage 1 060 → saturé), 7 PNG en 200, legacy `gfs/latest.json` en 200, site
  « GlobeLayers — météo mondiale en 3D » en 200 avec le bundle pointant sur
  `data.globelayers.com/layers`.
- **Dettes :** n° 30 à 36 ouvertes (§8) — élagage `cfgrib`/`xarray`, retrait
  `gfs/latest.*`, saturation d'encodage pm25/dust, `except Exception` large,
  `_message_keys` avale les exceptions eccodes, validation 400 px non mesurée
  (plancher outil 500 px), mineurs différés. Dette n° 37 fermée avant merge.
- **Session arrêtée le 2026-09-12 au soir.** Branche `feat/layers` supprimée en local et sur
  `origin` après merge ; espace de travail du plan supprimé ; arbre propre sur `master`.
- **Prochaine action :** brainstorming
  du **lot B2** (vent animé, champ vectoriel U/V, particules).

### 2026-09-06 — Spec 4 lot A (navigation) exécutée sur `feat/navigation` : zoom ancré, pincement, tooltip, fondu

Reprise du backlog : brainstorming (`superpowers:brainstorming`) découpant la
spec 4 en trois lots (A navigation, B couches multiples, C étiquettes) ; lot A
retenu. Cause structurelle de la dette n° 23 identifiée avant la spec (OrbitControls
multiplie `d`, pas l'altitude), convergence de l'ancre mesurée numériquement avant
d'écrire le plan (2 itérations insuffisantes au limbe → 4, puis 6 après validation).
Spec `docs/superpowers/specs/2026-09-06-navigation-design.md`, plan
`docs/superpowers/plans/2026-09-06-navigation.md` (10 tâches), exécutés en
**subagent-driven development** sur `feat/navigation` (base `c038e68`) : une revue par
tâche, **4 rounds de correction** (T3 ×2, T4 ×1, T9/C1 ×1) + une vague finale.

Livré : `render/pick.ts` (picking analytique), `controls/zoom.ts` (dolly sur
l'altitude, ancre, pincement, `keepAnchor`), `data/pixels.ts` + `sampleTemperature`,
`ui/tooltip.ts` (survol souris, tap tactile, marqueur, `aria-live` par mode), fondu
`[1,20 ; 1,14]` — §3, §5, §6.

- **Validation navigateur** (Chrome DevTools MCP, viewport 1000×800, rapport
  `.superpowers/sdd/2026-09-06-navigation/validation-report.md`) : critère 1 d'abord
  **en échec** (dérive 5 à 198 px au cadrage final selon la cadence des crans),
  corrigé (`3ee3c2a`) et re-mesuré à **0,0002 px** (60 et 30 ms) / **0,299 px**
  (500 ms) ; critère 2 : **35 crans** exactement, rapports d'agrandissement
  1,4385 / 1,4433 / 1,4429 ; critère 4 : tooltip à **±0,02 °C** du recalcul sur
  `latest.png` ; critère 5 (synthétique) : tap pose / retire / déplace, glisser ne pose
  rien ; critère 6 : satellite pur à 1,20, carte pure à 1,14, aucun réglage ;
  critère 8 : **0 draw call** au repos et après un survol ; bornes `d` 4,0000 / 1,0420 ;
  console propre.
- **Revue finale de branche** : « With fixes » (spec désynchronisée sur six points,
  garde d'ancre non testée) ; vague unique (`2454f3e`, `4b72ec1`) : spec resynchronisée,
  `keepAnchor` extrait et testé, `clearRect` avant dessin, `aria-live` par mode, garde de
  taille du tampon, commentaire de capture corrigé. Mineurs restants → dettes n° 24–28.
- **Tests :** `npm --prefix web run test` → **146 passed** (17 fichiers, dont 4 nouveaux) ;
  `.venv/Scripts/python -m pytest -q` → **127 passed, 5 skipped** (inchangé) ; typecheck
  et build OK.
- **Build :** `dist/assets/index-*.js` **572,65 Ko** (gzip **148,21 Ko**), +8 Ko bruts
  par rapport à la spec 3.
- **Critères 3 et 5 (téléphone réel) : à valider par l'utilisateur après déploiement**
  (pincement dosable près du sol, lieu sous les doigts stable ; tap pose/retire le
  marqueur). Dette n° 23 fermée côté code, confirmation téléphone attendue.
- **Fait le soir même :** merge `aa4ab6e` (`--no-ff`), 146 vitest verts sur le résultat, push `master`.
- **CI :** run 34054142043 vert (`test`, `web`, `deploy`), site en 200. En passant : `tiles.yml`
  était **invalide** depuis `f18a90c` (scalaire YAML nu avec « : », ligne 149) — run rouge de 0 s à
  chaque push et toute régénération manuelle aurait échoué ; corrigé (`95f3160`, dette n° 29 §8).
- **Session arrêtée le 2026-09-06 au soir.**
- **Verdict téléphone consigné le 2026-09-12 :** critères 3 (pincement dosable, lieu stable sous
  les doigts) et 5 (tap pose / retire le marqueur) **✅ validés sur téléphone réel** par
  l'utilisateur. Dette n° 23 définitivement fermée. Prochaine action : brainstorming du **lot B**
  (couches multiples) — retenu par l'utilisateur devant le lot C (étiquettes).

### 2026-09-05 — Spec 3 (tuiles) exécutée sur `feat/tiles` : pyramide, filtre température, domaine `globelayers.com`

Brainstorming (`superpowers:brainstorming`) incluant un **audit du concurrent Ventusky**
(spec §11) pour trancher le biais de perception satellite/température, puis spec
(`docs/superpowers/specs/2026-09-05-tiles-design.md`) et plan
(`docs/superpowers/plans/2026-09-05-tiles.md`, 20 tâches) écrits via
`writing-plans`, exécutés en **subagent-driven development** sur la branche
`feat/tiles` (base `fcc0a83`) : une revue par tâche, environ **6 tours de
correction** au total (T5, T11, T13, T14-16 chacun 1 tour ; T8 débloquée par une
PR séparée ; une vague de correctifs finale après la revue de branche complète).
Dette n° 4 §8 tranchée (GEBCO retenu).

Livré : `tiler/` (pyramide géodésique 512 px, index binaire WTIX, découpe de
blocs, frontières, adaptateur GDAL, pyramide satellite, CLI/orchestration —
§2, §3, §5) ; front `web/src/tiles/` (miroir TS de la pyramide, manifeste,
index, sélection LOD, chargeur avec budget mémoire, géométrie de patches) et
`web/src/render/globe.ts` réécrit en quadtree de patches (un seul
`ShaderMaterial` partagé, bicubique Catmull-Rom, hillshade, composition
satellite/carte, bouton « Température ») ; `.github/workflows/tiles.yml`
(génération manuelle, 9 jobs) ; domaine `globelayers.com` (Cloudflare
Registrar) avec `data.globelayers.com` en façade du bucket R2.

- **Génération v1** (run
  [33976497547](https://github.com/Haddepe/worldtemp/actions/runs/33976497547),
  3 h 01) : **72 893 tuiles** (70 161 `map` niveaux 1-8 + 2 `map` niveau 0
  assemblées + 2 730 `sat`), **≈ 4,5 Go** de PNG `map` + **≈ 60 Mo** de JPEG
  `sat`. Détail des durées et volumes par boîte GEBCO :
  `.superpowers/sdd/2026-09-05-tiles/task-8-report.md`.
- **Validation visuelle et perf** (Chrome DevTools MCP, `task-17-report.md`) :
  critères 2 (zoom Normandie net, 59,8 fps), 3 (Sahara ≈ Europe, ΔL ±2 % typ.),
  4 (aucun losange bilinéaire) et 8 (premier chargement **1,70 Mo** < 2 Mo)
  **✅ validés** ; critère 6 (tier `low`, pic mémoire **254,7 Mio**) **✅ simulé
  desktop**, non testé sur téléphone réel.
- **Domaine** (`task-18-19-report.md`) : `data.globelayers.com` actif
  (custom domain R2 + CORS), `globelayers.com` en route `custom_domain` du
  Worker, `www.globelayers.com` redirigé 301, Cache Rule « cache tout, TTL
  origine » posée sur `data.globelayers.com`. Manifeste en ligne :
  `https://data.globelayers.com/tiles/v1/manifest.json`.
- **Revue finale de branche** : « Approve with fixes » (4 points Important —
  îlots sous-résolution dans `ocean_only`, run partiel qui aurait écrasé
  `index.bin`, fetch manifeste/index sans timeout, token de déploiement à
  vérifier pour la route `custom_domain`) ; vague de correctifs unique
  (`f18a90c`, `fba5d3d`, `528db70`) — détail complet dans
  `.superpowers/sdd/2026-09-05-tiles/final-fix-report.md`.
- **Tests :** `.venv/Scripts/python -m pytest -q` → **127 passed, 5 skipped**
  local (4 tests GDAL + 1 test grib/eccodes, absents sous Windows) ; sur
  Actions, les tests GDAL tournent réellement (**132 passed** attendu, GDAL
  installé par `test.yml`). `npm --prefix web run test` → **91 passed**
  (13 fichiers, dont 7 nouveaux `tiles-*.test.ts`).
- **Build :** `vite build` OK, `dist/assets/index-*.js` 564,68 Ko (gzip
  145,14 Ko).
- **CI sur la branche :** run
  [33991905265](https://github.com/Haddepe/worldtemp/actions/runs/33991905265)
  — job `web` vert ; job `test` **rouge uniquement sur `history_check.py`**
  (attendu et documenté : §3 ne nommait pas encore `tiler`/`tiles`, purgé par
  cette mise à jour) ; job `deploy` sauté (dépend de `test`).
- **Fait le soir même (après cette entrée) :** merge `dcca866` (conflit `tiles.yml`
  résolu côté branche), run CI 33992492978 vert (`test`, `web`, `deploy`) — la route
  `custom_domain` s'est attachée sans droit supplémentaire sur le token ; site sur
  https://globelayers.com (`www` → 301), `r2.dev` désactivé par API (401), origine
  `workers.dev` retirée du CORS, `workers_dev: false` (dette n° 20 résolue).
- **Critère 6 ✅** (utilisateur, téléphone, 2026-09-05 au soir) : fluide la plupart du temps,
  léger lag occasionnel ; le zoom à deux doigts est jugé trop sensible (dette n° 23 §8).
- **Prochaine action :** brainstorming de la **spec 4** (filtres multiples vent/nuages/humidité…,
  étiquettes villes/pays, tooltip via `sampling.ts`, zoom vers le curseur).

### 2026-09-02 (3) — Merge, premier déploiement : le site est en ligne

Revue finale de branche (modèle le plus capable) : « With fixes », trois
défauts Important corrigés en une vague (§6 : `#status` étiré, statut d'échec
effacé ; plus `ImageBitmap.close()`, dette n° 12), deux attributs
d'accessibilité (`aria-label` du bouton de repli, `aria-live` retiré du
bandeau), et la spec §4 corrigée (LUT `SRGBColorSpace`,
`#include <colorspace_fragment>`) pour coller au code. Re-revue scoped propre,
CI de branche verte.

- Merge `fcaf208` (`--no-ff`) dans `master`, branche supprimée. Run
  [33671690511](https://github.com/Haddepe/worldtemp/actions/runs/33671690511)
  : `test`, `web`, **`deploy`** verts — premier déploiement Workers Static
  Assets, **`https://worldtemp.geoviz.workers.dev`**.
- Sous-domaine `workers.dev` du compte renommé de `depernet-hadrien` en
  **`geoviz`** (choix utilisateur, sans nom civil ; par l'API : DELETE puis PUT
  `/workers/subdomain`, l'ancienne URL ne répond plus).
- CORS du bucket R2 : règle `site` ajoutée pour cette origine (par l'API MCP
  Cloudflare, en plus de `localhost:5173`) ; vérifié
  `access-control-allow-origin` renvoyé sur `latest.json`.
- **Critère 6 ✅** : `/` → `max-age=0, must-revalidate` ; `/assets/index-*.js`
  → `immutable` ; `/textures/blue-marble-4k.jpg` → `max-age=86400` ; poids
  brut du premier chargement ≈ 1,8 Mo (JS 551 Ko non compressé + texture
  1 044 Ko + PNG 218 Ko), sous les 3 Mo.
- **Critère 4 ✅** (utilisateur, téléphone, 2026-09-02 au soir) : `?tier=low`
  et `?tier=high` fonctionnent tous deux ; différence invisible tant que le
  relief n'existe pas (maillage 65 k vs 590 k triangles, pixel ratio 1,5 vs 2).
  **Critère 5 : à faire** (changement de texture sans rechargement dans les
  15 min suivant un run du cron, minute 12).
- **Tests :** `npm --prefix web run test` → **60 passed** ; pytest
  **94 passed, 1 skipped** ; `history_check` ✓.
- **Build :** `vite build` OK, déployé.
- **Prochaine action :** critères 4 et 5 (utilisateur), puis
  `superpowers:brainstorming` pour la **spec 3 (relief : heightmap, displacement,
  normal map, hillshading)**, qui tranche la dette n° 4 §8.

### 2026-09-02 (2) — Globe + heatmap livrés sur la branche `feat/globe-heatmap`

Spec (`docs/superpowers/specs/2026-09-02-globe-heatmap-design.md`) et plan
(`docs/superpowers/plans/2026-09-02-globe-heatmap.md`) exécutés en
**subagent-driven development** (10 tâches, une revue par tâche ; 4 tours de
correction au total, sur les tâches 6, 7 et 8 — défauts détaillés en §6).
Livré : scaffold Vite/TS/Vitest (`web/`), contrat `latest.json` et
échantillonnage lat/lon → UV, texture Blue Marble + script de préparation,
scène Three.js et globe `ShaderMaterial` (tiers `high`/`low`), colormap LUT
256×1 + légende, détection de tier GPU par faisceau d'indices,
`DataLoader` (fetch, cache-busting, rafraîchissement 15 min + `visibilitychange`),
overlay (bandeau, statut, légende, slider, repli mobile) et dégradation sans
donnée, CI (jobs `web` et `deploy`, Workers Static Assets — §2, §5).

- **Tests :** `npm --prefix web run test` → **59 passed** (Vitest, logique pure
  uniquement : `metadata`, `sampling`, `colormap`, `tier`, `loader`, `format` —
  le rendu WebGL est validé à l'œil et via Chrome DevTools MCP par les
  sous-agents d'implémentation, §5). `.venv/Scripts/python -m pytest -q` →
  **85 passed, 1 skipped** annoncé au plan, **94 passed, 1 skipped** constaté
  à l'exécution de cette mise à jour (inchangé par cette branche, qui ne
  touche pas `pipeline/`/`tests/` — l'écart vient d'un compte de référence
  daté au moment du plan, pas d'une régression).
- **Build :** `vite build` OK — `dist/assets/index-*.js` 551 Ko (≈ 140 Ko
  gzip), `index.html` + CSS négligeables ; texture Blue Marble 1020 Ko servie
  à part (`web/public/textures/`, hors cache `immutable`). Premier
  chargement transféré ≈ 1,4 Mo en tout (JS/CSS gzip + texture).
- **CI sur la branche :** job `web` vert ; job `deploy` sauté (ne tourne que
  sur push `master`) ; job `test` rouge uniquement sur `history_check` avant
  cette mise à jour du document.
- **Prochaine action :** revue finale de branche, merge dans `master`
  (`superpowers:finishing-a-development-branch`), premier déploiement (le
  secret GitHub `CLOUDFLARE_API_TOKEN` doit être posé par l'utilisateur), CORS
  du bucket R2 pour l'origine `workers.dev`, puis critères 4 à 6 de la spec
  (mobile, cron horaire visible sans rechargement, site en ligne). Ensuite,
  brainstorming de la **spec 3 (relief)**, dette n° 4 §8.

### 2026-09-02 — R2 en service, premier run réel publié (Task 12)

Aucun code touché. Plugin Claude Code `cloudflare@cloudflare` installé (serveurs
MCP `cloudflare-api`, `-bindings`, `-builds`, `-observability`, `-docs`, OAuth
côté utilisateur), puis Task 12 du plan déroulée (§5 pour le partage
agent/utilisateur) :

- R2 activé au dashboard (utilisateur) ; bucket `worldtemp` (WEUR), `r2.dev`
  activé, CORS `http://localhost:5173` GET/HEAD posés par API (agent).
- Token R2 *Account* `worldtemp-github-actions` créé au dashboard ; 4 secrets
  GitHub posés ; `pipeline.yml` **réactivé**.
- Run [33653151011](https://github.com/Haddepe/worldtemp/actions/runs/33653151011)
  vert en 23 s : « latest.json non lu sur R2 (NoSuchKey) », « téléchargé : run
  2026-09-02T12:00:00Z f004, 515559 octets », « écrit : 218062 octets PNG »,
  « publié ». **Critère 4 ✅** : `latest.json` public cohérent
  (`valid_time_utc` 16:00Z pour un contrôle à 16:10Z, `encoding`/`grid` conformes
  au contrat, stats −69,5/46,2 °C), PNG `image/png`, `cache-control: public,
  max-age=300`.
- Run [33653251174](https://github.com/Haddepe/worldtemp/actions/runs/33653251174)
  dans la même heure : « déjà publié », 19 s, exit 0. **Critère 5 ✅**.
- **Critère 6 sauté** (dette n° 9 §8).
- **Tests :** inchangés (94 local / 95 Actions, aucun code modifié).
- **Build :** sans objet (toujours aucun frontend).
- **Prochaine action :** `superpowers:brainstorming` pour la **spec 2 (globe
  Three.js)**, qui consomme `https://pub-97483d42990244b3b19ae530da791d26.r2.dev/gfs/latest.json`
  (`schema_version`, `encoding`, `grid`, `RepeatWrapping`, formules d'échantillonnage
  spec pipeline §4). Surveiller les premiers runs horaires du cron (minute 12).

### 2026-08-30 — Pipeline GFS implémenté et mergé (`feat/pipeline-gfs` → `master`)

Spec (`docs/superpowers/specs/2026-08-30-pipeline-gfs-design.md`) et plan
(`docs/superpowers/plans/2026-08-30-pipeline-gfs.md`) écrits via
`brainstorming`/`writing-plans`, puis exécutés en **subagent-driven development**
(12 tâches, une revue par tâche — les deux défauts trouvés sont en §6). Arbre
livré détaillé en §3, décisions en §5.

- **Tests locaux :** `python -m pytest` → **85 passed, 1 skipped** (le skip est
  `decode_grib`, dette n° 2 §8).
- **Sur Actions :** **86 passed** (le test réel de `decode_grib` contre la
  fixture GRIB tourne, rien n'y est skippé). Run CI
  [33319227172](https://github.com/Haddepe/worldtemp/actions/runs/33319227172) —
  vert sauf `history_check` (§3 sans le dossier `fixtures`, pied de page en
  retard), corrigé par cette mise à jour de `HISTORY.md` ; run 33319658191
  entièrement vert.
- Revue finale de branche : 403 NOMADS traité comme transitoire, contrat lon
  précisé (`lon_max` 179,75, pas de colonne de bouclage).
- Dry-run réel contre NOMADS (`python -m pipeline.main --dry-run`) : `latest.png`
  produit visuellement correct — continents reconnaissables, centré sur la
  longitude 0.
- **Build :** sans objet (toujours aucun frontend).
- **Prochaine action :** ⚠️ **réactiver le cron** (`gh workflow enable pipeline.yml`,
  désactivé le 2026-08-30 pour ne pas tourner à vide) une fois les secrets posés ;
  **Task 12** du plan (mise en place R2 : bucket, token,
  4 secrets GitHub, CORS — manuel, dette n° 7 §8), puis reprendre le
  brainstorming pour la spec 2 (globe).

### 2026-08-29 (2) — Dépôt GitHub créé, brainstorming de la spec pipeline en cours

- Dépôt distant créé : **https://github.com/Haddepe/worldtemp** (privé), `origin`
  configuré, `master` poussé.
- L'exécution directe de `docs/PLAN.md` a été **interrompue à la demande de
  l'utilisateur** (plan issu d'une session web, pas du workflow superpowers).
  Reprise par `superpowers:brainstorming`, chemin **architectural** (§5).
- Décisions prises (détail et pourquoi en §5) : deux specs (pipeline puis globe) ;
  GitHub Actions → Cloudflare R2 + Pages ; rétention `latest` seulement ; dev local
  en venv Windows ; **approche A validée** (adaptateur GRIB isolé).
- Découverte : OpenDAP NOMADS retiré (§6). Dette n° 1 résolue, n° 2 contenue (§8).
- Un `.venv/` local existe (gitignoré) avec `xarray`, `cfgrib`, `numpy`, `Pillow`,
  `requests` — `eccodes` n'y charge pas, attendu.
- Mémoire persistante Claude (`worldtemp-brainstorm-decisions`) tient les mêmes
  décisions pour reprise après redémarrage du PC.

**Aucun code applicatif écrit.** Arbre §3 inchangé.

- **Tests :** 30/30 verts (contrôle du document uniquement).
- **Build :** sans objet.
- **Prochaine action :** reprendre le brainstorming à l'étape **« design par
  sections »** de la spec pipeline (architecture, sélection du run/échéance,
  contrat de données PNG + `metadata.json`, workflow Actions + R2, gestion
  d'erreurs, tests). Choix secondaires à confirmer au passage : 8 bits (tooltip en
  °C entiers, `metadata.json` porte `encoding`) et source
  `filter_gfs_0p25_1hr.pl`. Puis écrire
  `docs/superpowers/specs/2026-08-29-pipeline-gfs-design.md`, puis
  `superpowers:writing-plans`.

### 2026-08-29 — Amorçage du dépôt et installation du suivi de continuité

Dépôt initialisé (`git init`), plan d'implémentation déplacé en `docs/PLAN.md`, et
mise en place du dispositif de continuité repris d'un projet précédent :

- `.claude/skills/updating-history/SKILL.md` — la procédure de mise à jour, élaguée
  des anecdotes du projet d'origine, réadaptée à la structure Python + Vite ;
- `tools/history_check.py` — le contrôle mécanique, **porté de TypeScript vers
  Python stdlib** (§5), avec une amélioration : les dossiers surveillés viennent
  de `git ls-files` au lieu du disque ;
- `tests/test_history_check.py` — **30 tests**, `python -m unittest discover -s tests`,
  tous verts ;
- ce document.

**Aucun code applicatif écrit.** Le contrôle passe au vert sur un dépôt sans
`pipeline/` ni `web/` : les racines absentes sont ignorées sans bruit.

- **Tests :** 30/30 verts.
- **Build :** sans objet (aucun frontend).
- **Prochaine action :** **Phase 1** du plan — `pipeline/fetch_gfs.py`, puis
  `grib_to_texture.py`. Critère d'acceptation : le PNG ouvert dans un visualiseur
  montre clairement les continents, et le script relancé deux fois ne
  retélécharge pas. Trancher au passage la dette n° 2 (installation d'`eccodes`).

## 10. Comment maintenir ce document

**Quand :** après **chaque session**, **chaque exécution de plan** et **chaque
modification du site**.

**Comment :** le skill **`updating-history`** (`.claude/skills/updating-history/`)
porte la procédure complète et se déclenche sur « met à jour HISTORY ». Le principe
tient en une phrase : **partir du diff, pas de la mémoire.**

```bash
git diff --stat <base>..HEAD     # <base> = main avant la session
```

Puis, pour chaque type de changement observé, la ou les sections qu'il **force** :

| Ce que montre le diff | Sections obligatoires |
|---|---|
| Fichier créé, supprimé ou déplacé ; nouveau dossier | **§3** (arbre) |
| Dépendance, script, service externe, source de données | **§2** |
| Choix d'architecture, arbitrage tranché, décision utilisateur | **§5**, avec le **pourquoi** |
| Défaut non trivial, surtout trouvé par une revue | **§6** |
| Phase livrée / branche mergée | **§7** (date, nom, statut, commit de merge, nb de tests) |
| Dette créée **ou résolue** | **§8**, dans les deux sens |
| Toute session, sans exception | **§9** (entrée datée, tests, build, prochaine action) |
| Nouvelle section `## N.` | **Sommaire** |

**Puis vérifier :**

```bash
python tools/history_check.py
```

Il compare mécaniquement le document au dépôt : fichiers fantômes en §3, dossiers
de code jamais nommés, merges sans ligne en §7, pied de page en retard sur le
dernier commit du document. Il ne couvre **pas** §2, §5, §6, §8 et §9 — celles-là
relèvent du jugement, et c'est la table ci-dessus qui les couvre.

⚠️ **Le contrôle du pied de page a une latence d'un commit, assumée.** Il compare
la date annoncée au **dernier commit ayant touché `HISTORY.md`**, et non à la date
du jour : le contrôle reste ainsi déterministe et ne vire pas au rouge sur une
coquille corrigée. Conséquence pratique : **bumper le pied de page dans le même
commit** que la mise à jour.

📐 **Forme du pied de page — UNE ENTRÉE PAR LIGNE.** C'est une chaîne :
`**Dernière mise à jour :**` en tête, puis un `**Entrée précédente :**` par session
passée, **chacun sur sa propre ligne**. Pour la mettre à jour : insérer la nouvelle
entrée en tête et rétrograder l'ancienne. ⛔ Ne jamais réécrire la chaîne entière
ni l'élaguer. *Pourquoi cette forme, leçon importée d'un projet précédent :* git
diffe **par ligne**, et là-bas la chaîne avait atteint **34 Ko sur une seule
ligne** — toucher un caractère produisait alors le même diff qu'effacer tout. Le
rendu Markdown est identique dans les deux formes.

💰 **Ce document deviendra cher à lire** (compter ~2,3 caractères par token en
français accentué). Trois règles pour le contenir :

- **① Une seule passe de mise à jour, en fin de session.** Écrire l'entrée §9 une
  fois, quand l'histoire est connue. Au fil de l'eau, on réécrit cinq fois les
  mêmes paragraphes — mesuré ailleurs : 22 K tokens au lieu de ~8 K.
- **② Lire par section, jamais en entier.** Sommaire, puis `offset`/`limit`.
  Relever ici le coût des grosses sections dès que le document dépasse quelques
  dizaines de Ko.
- **③ Archiver §9 au-delà d'une dizaine d'entrées** → `docs/history-archive.md`,
  **déplacées telles quelles**, jamais résumées ni élaguées. Couper sur une
  **date**, pas sur un compte.

⚠️ **Ce fichier est en LF**, comme tout le dépôt — imposé par `.gitattributes`
(`* text=auto eol=lf`) et non par la config git locale, qui est en `autocrlf=true`
sur le poste de dev. Tout script qui réécrit le document doit émettre du LF, sinon
git rapporte le fichier entier comme modifié.

---

**Dernière mise à jour :** 2026-12-05 (**arrêt de session** — lot H en production vérifiée, IndexNow 31 URLs, sitemap renvoyé à Google)
**Entrée précédente :** 2026-12-05 (**lot H mergé `3367ee7` et poussé** — six pages de croissance en production)
**Entrée précédente :** 2026-12-05 (**lot H, six pages de croissance, prêt à merger** — `north-pole-temperature` à valeur live, `europe-temperature-map`, `global-wind-patterns` avec schéma, trois pages neige ; champs `sections`/`figure`/`pin` ; 959 vitest, bundle 202,90 Ko gzip)
**Entrée précédente :** 2026-12-05 (**GlobeLayers projet principal** — 81 clics Google sur 28 jours, ≈ 1 330 visites humaines (≈ 910 robots « Unknown » exclus), croissance avant pub, seuil P4 fixé, backlog de pages ; spec `2026-12-05-growth-monetization-strategy.md` ; aucun code modifié)
**Entrée précédente :** 2026-11-22 (**fraîcheur des données : on reste sur GFS** — 4 runs/jour, pas de mise à jour horaire ni de modèle payant, bandeau « next run » abandonné ; aucun code modifié)
**Entrée précédente :** 2026-11-22 (**bilan des moteurs** — Google : 999 impressions et 29 clics sur 28 jours, saut à partir du 13 nov. ; Bing : index de 5 à 19 URLs, `/rain-map/` renvoyée ; aucun code modifié)
**Entrée précédente :** 2026-11-22 (**audit Cloudflare Observability** — tarification au volume du 2026-12-01 sans impact : plan gratuit, ≈ 35 Ko/jour de journaux `worldtemp-cron` contre 0,5 Go/jour inclus ; aucun code modifié)
**Entrée précédente :** 2026-11-07 (**lot R5c zoom forêt profond mergé `dc85b0c`** — niveau 9 partout, 266 archives WTPK (15,92 Go) sur Hugging Face, manifeste R2 étendu de `deep` ; 919 vitest + 405 pytest, bundle 197,09 Ko gzip)
**Entrée précédente :** 2026-11-07 (**bilan des moteurs** — Google 25/25 URLs indexées, ≈ 16 impressions/jour ; Bing 5 URLs indexées, 23 URLs renvoyées)
**Entrée précédente :** 2026-11-01 (**lot R5b forêt mergé `47af1b3`** — couche Forest Hansen v1.12 en tuiles, 4 pages, déployée)
**Entrée précédente :** 2026-11-01 (**lot R5b forêt prêt à merger sur `feat/forest`** — couvert 2000 ≥ 30 % + pertes 2001–2024 Hansen v1.12 en tuiles (21 086, 3,795 Go), 4 pages ; 881 vitest + 392 pytest, bundle 195,28 Ko gzip ; merge en attente de l'accord utilisateur)
**Entrée précédente :** 2026-10-31 (**lot R5b forêt : spec, plan, workflow de génération sur `master`** — exécution en cours sur `feat/forest`)
**Entrée précédente :** 2026-10-31 (**lot R5a neige mergé `72ad975`** — Snowfall cumulé 10:1 + Depth, source `gfs_snow` isolée, 4 pages ; 811 vitest + 318 pytest, bundle 189,03 Ko gzip)
**Entrée précédente :** 2026-10-31 (**lot R5a neige prêt à merger sur `feat/snow`** — Snowfall cumulé 10:1 + Depth, source `gfs_snow` isolée, 4 pages ; 811 vitest + 318 pytest, bundle 189,03 Ko gzip ; merge en attente de l'accord utilisateur)
**Entrée précédente :** 2026-10-31 (**suivi du lot G** — Google : 17/17 pages indexées, 8–33 impressions/jour depuis le 25 octobre ; Bing : 2 URLs indexées, pages du lot G pas encore explorées ; réécriture Rust auditée puis écartée, §5)
**Entrée précédente :** 2026-10-24 (**arrêt de session** — lot G déployé (`64b971c`) ; sitemap soumis à Google et Bing, 17 URLs à Bing ; indexation Google demandée pour `/temperature-map/` seule, les autres à redemander)
**Entrée précédente :** 2026-10-24 (**lot G livré** — merge `964b001` : 16 pages couche/région + sitemap généré, résumé, tiroir ☰, 16 images OG ; vent éteint par défaut sauf vent/pression/cyclones ; 779 vitest, 283 pytest)
**Entrée précédente :** 2026-10-24 (**lot G conçu** — spec `2026-10-24-landing-pages-design.md` validée : 8 pages couche + 8 région, résumé, tiroir ☰ ; couches neige et forêt notées en R5 ; aucun code)
**Entrée précédente :** 2026-10-03 (**arrêt de session** — tout mergé et déployé ; critère 4 de `worldtemp-cron` atteint (22/22) ; lot G reporté à la prochaine session)
**Entrée précédente :** 2026-10-03 (**profil GPU juste sous Brave, globe aux 42 % sur mobile, merge `d6aed4a`** — Brave brouillait le nombre de cœurs (low à tort) ; beacon d'audience bloqué par Brave Shields (dette n° 67) ; ce commit HISTORY précède le push de `master`)
**Entrée précédente :** 2026-10-03 (**mobile : bords collés, globe recentré, densité de vent corrigée, merge `14bbdd1`** — téléphone en `high` et non `low`, densité 0,0133 / px², plafond 8 500 mesuré à 60 fps ; ce commit HISTORY précède le push de `master`)
**Entrée précédente :** 2026-10-03 (**légende et frise verticales sur téléphone, vent à densité d'écran, merge `c2b91e2`** — globe entier visible sur mobile ; particules à 0,004 / px CSS², plafond 7 500 à 60 fps ; ce commit HISTORY précède le push de `master`)
**Entrée précédente :** 2026-10-03 (**menu « Share… / Save image » sur mobile, merge `3e7f3bc`** — enregistrement dans la Galerie Android par téléchargement ; lot G (pages de référencement par couche) inscrit comme prochain chantier ; ce commit HISTORY précède le push de `master`)
**Entrée précédente :** 2026-10-03 (**capture d'image partageable et vue caméra dans l'URL, merge `8fea4fb`** — chantier audience ② ; revue finale opus, 3 corrections ; validé au navigateur ; 658 vitest, 293 pytest ; ce commit HISTORY précède le push de `master`)
**Entrée précédente :** 2026-10-03 (**IndexNow au déploiement, merge `593bc4c`** — sous-chantier audience ①, `tools/indexnow.py` + fichier-clé + étape `deploy` ; Brave soumis par l'utilisateur ; 293 pytest ; ce commit HISTORY précède le push de `master`)
**Entrée précédente :** 2026-10-03 (**vérifications d'exploitation, dette n° 61 fermée, P4 différé faute d'audience** — GEFS-chem republié (12z → 06z), `worldtemp-cron` 17/17, 10 objets R2 legacy supprimés, 30 chargements humains en deux semaines ; aucun code)
**Entrée précédente :** 2026-10-02 (**bornes plausibles poussière 500 000 et PM2.5 200 000 µg/m³, merge `465346b`** — GEFS-chem 12z rejeté par une tempête saharienne (59 830 > 50 000) ; 272 pytest ; `worldtemp-cron` a déclenché son premier run à 19:55 ; ce commit HISTORY précède le push de `master`)
**Entrée précédente :** 2026-10-02 (**pipeline lancé chaque heure à :55 par le Worker Cloudflare `worldtemp-cron`, merge `daf210b`, dette n° 62 fermée** — `workflow_dispatch` par token fine-grained (expire le 2027-10-02, dette n° 63) ; 23 vitest `cron/` + 265 pytest ; ce commit HISTORY précède le push de `master` ; reste : secret à poser par l'utilisateur, vérification au :55)
**Entrée précédente :** 2026-10-02 (**correctif : site resté 22 h sur un run GFS périmé, merge `2be344a`** — repli sur le run précédent quand le plus récent est incomplet ; cron GitHub à 4–7 passages par jour relevé en dette n° 62, à traiter ensuite ; 265 pytest ; ce commit HISTORY précède le push de `master`)
**Entrée précédente :** 2026-09-27 (**lot E livré, merge `9339e47`, pas encore poussé** — curseur temporel des prévisions sur 48 h, pas de 3 h, fondu GPU entre échéances ; 264 pytest + 608 vitest (54 fichiers), bundle 170,16 Ko gzip ; ce commit HISTORY précède le push de `master` (`history_check` bloque sinon le déploiement) ; prochain chantier : P2 (rotation automatique) ou P4 (publicité))
**Entrée précédente :** 2026-09-26 (**lot F livré et poussé, merge `98928fd`** — recherche de ville hors ligne, « ma position », ~138 500 villes de détail GeoNames ; 246 pytest + 553 vitest (51 fichiers), bundle 165,96 Ko gzip ; premier push en échec sur `history_check` (déploiement sauté), ce commit redéclenche le pipeline ; prochain chantier : lot E après un `/clear`)
**Entrée précédente :** 2026-09-19 (**arrêt de session — tout est mergé, poussé et vérifié en prod** : lot C, dettes n° 42/41, lot D « site public » en anglais, ciel étoilé, halo ; §1 remis à l'état réel du site ; 461 vitest + 207 pytest, bundle 161,71 Ko gzip ; prochain chantier au choix : lot E ou F)
**Entrée précédente :** 2026-09-19 (**halo d'atmosphère mergé `dd7f8f0` et déployé** — avec le ciel étoilé, le globe est vu depuis l'espace ; 461 vitest, bundle 161,71 Ko gzip ; aucun chantier en cours)
**Entrée précédente :** 2026-09-19 (**ciel étoilé procédural derrière le globe, mergé `668cf7a` et déployé** — 452 vitest, bundle 160,88 Ko gzip ; page indexée par Google ; aucun chantier en cours)
**Entrée précédente :** 2026-09-19 (**H1 du panneau About renforcé (`68823c1`) ; lot D entièrement clos** — Google Search Console vérifiée (TXT DNS via Cloudflare) et Bing Webmaster vérifié, sitemap envoyé aux deux ; prochain chantier : lot E ou F)
**Entrée précédente :** 2026-09-19 (**Bing Webmaster : site vérifié (`BingSiteAuth.xml`), sitemap envoyé ; Google Search Console : propriété de domaine ajoutée, vérification DNS TXT en attente de l'utilisateur**)
**Entrée précédente :** 2026-09-19 (**correctif : URL des fichiers `geo/` versionnées (`GEO_VERSION`)** — les visiteurs déjà venus gardaient les noms français 24 h à cause du cache d'un jour ; 442 vitest, bundle 159,84 Ko gzip)
**Entrée précédente :** 2026-09-19 (**lot D « site public » mergé `1295853` et déployé** — site en anglais, SEO (Lighthouse 100), panneau About, beacon Cloudflare Web Analytics actif, commentaires GLSL retirés ; 441 vitest + 207 pytest, bundle 159,82 Ko gzip ; reste : Google Search Console et Bing Webmaster)
**Entrée précédente :** 2026-09-19 (**lot D « site public » implémenté, revu et validé dans le navigateur sur `feat/public-site`, non mergé** — site en anglais, SEO (Lighthouse 100), About, beacon, commentaires GLSL retirés ; 441 vitest + 207 pytest, bundle 159,82 Ko gzip ; **attend le jeton d'audience et l'accord de merge**)
**Entrée précédente :** 2026-09-19 (**feuille de route relevée en §8 « Chantiers à venir » (lots D, E, F, R1–R6, P1–P4) ; lot D « site public » choisi**, brainstorming à suivre ; relief 3D géométrique déconseillé)
**Entrée précédente :** 2026-09-19 (**dettes n° 42 et n° 41 validées dans le navigateur, mergées `116991f` et déployées** — 348 vitest + 206 pytest, bundle 161,62 Ko gzip ; aucun chantier en cours)
**Entrée précédente :** 2026-09-19 (**dettes n° 42 et n° 41 traitées sur `refactor/geo-wiring`, non mergé** — `geo/wiring.ts` testable en Node, étiquettes qui évitent panneaux et bords, countries.json 206 lignes ; 348 vitest + 206 pytest, bundle 161,62 Ko gzip ; **validation navigateur en attente** avant merge)
**Entrée précédente :** 2026-09-19 (**lot C validé sur vrai téléphone, mergé `c4ed59e` et déployé** — étiquettes villes/pays avec valeur de couche + fleuves en prod ; 326 vitest + 204 pytest, bundle 160,65 Ko gzip ; aucun lot en cours)
**Entrée précédente :** 2026-09-18 (**lot C implémenté et revu sur `feat/labels-rivers`, non mergé** — étiquettes villes/pays avec valeur de couche + fleuves ; T1–T11 faites, revue finale « With fixes » corrigée (`77d1e8f`), 326 vitest + 19 pytest, bundle 160,65 Ko gzip ; **en attente de la validation utilisateur sur vrai téléphone**, puis T12 merge/déploiement)
**Entrée précédente :** 2026-09-18 (**vent et nuages validés par l'utilisateur en prod** — profils vent 5 000/K9 stride 3 et `soften` nuages 1,2 figés ; prochaine étape lot C)
**Entrée précédente :** 2026-09-18 (**flou retiré de la pluie** — verdict utilisateur final (0,8 trop flou, 0,4 invisible), merge `5c9b060`, `soften` sur les nuages seuls, 248 vitest ; puis lot C)
**Entrée précédente :** 2026-09-18 (**pluie : σ 0,8 → 0,4** — verdict utilisateur « trop flou », merge `1c66add`, 248 vitest ; puis lot C)
**Entrée précédente :** 2026-09-18 (**pluie adoucie** — `soften` 0,8 sur la pluie, merge `39ca638`, 248 vitest ; verdict utilisateur attendu sur la prod, puis lot C)
**Entrée précédente :** 2026-09-18 (**vent plus lisible et nuages adoucis** — `feat/wind-clouds-polish` mergée `0cc0d52` : traînées en quads instanciés 2 px, 5 000/K9 stride 3, P = 3 ; `soften` 1,2 sur les nuages (flou gaussien CPU) ; 248 vitest, build 156,08 Ko gzip ; prochaine étape lot C)
**Entrée précédente :** 2026-09-13 (**lot B2 mergé et déployé** — merge `c120f81`, push master, CI deploy vert, `pipeline.yml` run 34768517485 → 9 couches en production dont `wind_u`/`wind_v`, `gfs/latest.*` supprimés de R2, site en 200 avec le vent)
**Entrée précédente :** 2026-09-13 (**spec 4 lot B2 vent animé — revue finale, vague de correction, validation navigateur, critère 8 révisé** — revue finale (`209a38b..0003b29`) : I1 tick réel 9–15 ms (T6 mesuré sur grille de test non représentative), I2 `applyWind`/spec §11, I3 TDZ `stopWind`, I4 seuil d'horizon ; vague unique (`e4b4d6a`/`2e77ec7`/`73b3687`/`9458c3d`) : `WindField.uv` entrelacé + `sampleUV` fusionné, statut vent avec switch actif (déviation §11), seuil exact, `onFrame` isolé par callback ; correctif résiduel trouvé en validation (`0996837` statut, `a68d44b` double comptage de l'accumulateur) ; **236 vitest**, build 154,69 Ko gzip (+3,99) ; validation navigateur T11b (Brave) : critères 1–7 ✅, critère 8 initial (≤ 4 ms) non atteignable sur la machine de référence → **révisé par l'utilisateur** vers un budget de frame (≤ 16 ms, mesuré 11,7 ms moy/19,4 p90 high, 4,6 ms low) → ✅ ; **exécutée et validée, merge à suivre**)
**Entrée précédente :** 2026-09-13 (**spec 4 lot B2 vent animé exécutée sur `feat/wind`** — plan `cda0f39` 12 tâches subagent-driven, rounds T1 ×1/T6 ×2/T8 ×1/T11a ×1, 9 couches (`wind_u`/`wind_v`), legacy `gfs/latest.*` retiré (`596b247`, dette n° 31 fermée), fixture réelle `gfs_wind.grib2` + décodage vert sur Actions (195 pytest, dry-run 9 couches), particules CPU + `LineSegments`, 184 pytest local/9 skipped, 227 vitest, bundle 154,27 Ko gzip (+3,57), tick Node ≈ 4,57 ms, **validation navigateur en attente** (aucun Chrome joignable, critères 1–6/8 non mesurés), pas encore mergée)
**Entrée précédente :** 2026-09-13 (**spec 4 lot B2 vent animé : brainstorming, spec `38e5f27` et plan `cda0f39` écrits, 12 tâches, aucun code touché**)
**Entrée précédente :** 2026-09-12 (**spec 4 lot B1 couches exécutée, session arrêtée** — branche `feat/layers`, 16 tâches subagent-driven + 3 rounds de correction, pipeline à deux sources GFS/GEFS-Aerosols, manifeste `layers/latest.json` v2, 7 couches scalaires + menu, 173 pytest local/9 skipped + 171 vitest, bundle gzip 151,01 Ko, validation brave-devtools 9/9, revue finale « With fixes » + vague de correction, dette n° 37 fermée avant merge, mergé `cd667bd` et déployé, 7 couches en production)
**Entrée précédente :** 2026-09-12 (**verdict téléphone spec 4 lot A** — critères 3 et 5 ✅ sur téléphone réel, dette n° 23 fermée, lot B retenu pour le brainstorming suivant)
**Entrée précédente :** 2026-09-06 (**spec 4 lot A navigation exécutée** — branche `feat/navigation`, 10 tâches subagent-driven + 4 rounds + vague finale, zoom ancré sur l'altitude, pincement, tooltip, fondu, 146 vitest + 127 pytest local, dette n° 23 fermée côté code, critères 3 et 5 téléphone à confirmer)
**Entrée précédente :** 2026-09-05 (**spec 3 tuiles exécutée** — branche `feat/tiles`, pyramide géodésique 512 px + index WTIX + hillshade GDAL, globe en quadtree de patches, bouton Température, domaine `globelayers.com`/`data.globelayers.com`, génération v1 72 893 tuiles ≈ 4,5 Go, 91 vitest + 127 pytest local/5 skipped, dette n° 4 résolue, dettes n° 15 à 19, 22, 23 ouvertes, critère 6 validé sur téléphone, mergé `dcca866`, déployé sur globelayers.com, r2.dev/workers.dev coupés)
**Entrée précédente :** 2026-09-02 (**site en ligne** — revue finale + vague de correction, merge `fcaf208`, premier déploiement Workers Static Assets sur `worldtemp.geoviz.workers.dev`, CORS R2, sous-domaine renommé `geoviz`, critères 4 et 6 ✅, critère 5 à valider, 60 vitest, dette n° 12 résolue, dette n° 14 ouverte)
**Entrée précédente :** 2026-09-02 (**globe + heatmap livrés** — branche `feat/globe-heatmap`, 10 tâches subagent-driven + revues, 59 vitest + 94 pytest local/1 skipped, Workers Static Assets remplace Pages, merge et déploiement à venir, dette n° 3 honorée côté front, dettes n° 10 à 13 ouvertes)
**Entrée précédente :** 2026-09-02 (**R2 en service, premier run réel publié** — Task 12 : bucket `worldtemp` + `r2.dev` + CORS par MCP Cloudflare, token et secrets par l'utilisateur, `pipeline.yml` réactivé, critères 4 et 5 ✅, critère 6 reporté en dette n° 9, prochaine étape spec 2 globe)
**Entrée précédente :** 2026-08-30 (**pipeline GFS implémenté et mergé** — merge `aa29c6f`, 11 tâches subagent-driven + revue finale, 94 passed/1 skipped local, 95 sur Actions, dettes n° 3 et n° 5 résolues, R2 non activé, **cron `pipeline.yml` désactivé en attendant la Task 12**)
**Entrée précédente :** 2026-08-29 (**dépôt GitHub + brainstorming pipeline** — remote `Haddepe/worldtemp`, hébergement tranché GH Actions → Cloudflare R2/Pages, approche A validée, OpenDAP NOMADS constaté retiré, aucun code applicatif)
**Entrée précédente :** 2026-08-29 (**amorçage du dépôt** — `git init`, plan déplacé en `docs/PLAN.md`, skill `updating-history` + `tools/history_check.py` installés, 30 tests verts, aucun code applicatif)
