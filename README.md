# lte-dimensioning

Outil de dimensionnement LTE (Projet 6 - Ingénierie des réseaux mobiles, ESP/UCAD).
Application web locale, organisée comme un logiciel de bureau (menus, explorateur en arbre, carte, tableaux, journal),
limitée au **dimensionnement** : combien de sites, quelle capacité, quel budget de fréquences.

## Lancement

    pip install -r requirements.txt
    python server.py

Le navigateur s'ouvre sur http://localhost:8000 (connexion internet requise pour le fond de carte).
Sous Windows, `py server.py` fonctionne aussi.

## Utilisation

1. **Accueil** : Nouveau projet (assistant en deux étapes : on choisit le mode de définition de la zone, puis on saisit ses valeurs), Ouvrir un fichier `.lte.json`, ou Exemple du cours (50 km2, 50 000 abonnés : 201 sites).
2. **Zones d'étude** : dessinez un polygone ou un rectangle sur la carte, ou saisissez une surface. Chaque zone a sa morphologie
   (dense urbain, urbain, suburbain, rural) qui règle la marge de pénétration, la correction de ville et le modèle de propagation.
3. **Paramètres radio** (anciennement « Hypothèses ») : paramètres radio communs à toutes les zones (fréquence, bande, bilan de liaison, capacité, débits cibles).
4. **Résultats** : chaque zone est dimensionnée séparément, puis les sites sont additionnés. Onglets Résultats, Sites,
   Bilan de liaison, Couverture, Capacité. Le journal Événements garde la trace des calculs et des avertissements.
5. **Export** : table des sites (CSV), rapport PDF et graphiques d'analyse de la zone sélectionnée, projet (`.lte.json`).

Les onglets Accueil et Carte se ferment (croix) et se rouvrent par le menu Affichage ; l'explorateur se replie avec la flèche ou Ctrl+B.
Raccourcis : Ctrl+B explorateur, Ctrl+O ouvrir, Ctrl+S enregistrer, F5 calculer, F2 renommer, Suppr supprimer la zone, Alt+Entrée propriétés.

## Structure

- `server.py`           : serveur local + API (`/api/config`, `/api/projet/calculer`, `/api/graphiques`, `/api/rapport`, ...)
- `web/index.html`, `web/style.css` : coque de l'application
- `web/js/app.js`      : pilotage du projet, menus, explorateur, calculs
- `web/js/ui.js`       : menus, boîtes de dialogue, onglets, séparateurs
- `web/js/carte.js`    : carte Leaflet (zones, sites, dessin)
- `web/js/tables.js`, `dialogues.js`, `projet.js`, `util.js` : tableaux, boîtes de dialogue, fichier projet, outils
- `web/geo.js`, `web/charts.js` : géométrie (aire, placement des sites), graphiques canvas
- `src/link_budget.py`  : sensibilité, MAPL (DL/UL)
- `src/propagation.py`  : Okumura-Hata (150 à 1500 MHz), COST231-Hata (1500 à 2000 MHz, extrapolé jusqu'à 2700), corrections suburbain / rural, rayon de cellule
- `src/coverage.py`     : surface d'un site, N_couv
- `src/capacity.py`     : débits, utilisateurs par cellule, N_cap
- `src/mcs.py`          : table SINR / modulation / efficacité spectrale
- `src/morphologie.py`  : morphologies de zone et valeurs par défaut
- `src/projet.py`       : paramètres d'une zone à partir des hypothèses du projet
- `src/dimensioning.py` : orchestre le moteur pour une zone
- `src/analyse.py`, `src/rapport.py` : données des graphiques, rapport PDF
- `tests/`              : tests pytest et test Node de `web/geo.js`

## Format du fichier projet

JSON avec `format: "lte-dimensioning"` et un numéro de `version` (actuellement 1). Les résultats ne sont pas enregistrés :
ils sont recalculés à l'ouverture. Un fichier d'une version plus récente est refusé avec un message clair.

## Tests

    python -m pytest
    node tests/geo.test.js      (facultatif, nécessite Node.js)

## Hypothèses et limites

Les valeurs radio par défaut (puissances, marges, efficacité spectrale, trafic par abonné) sont des hypothèses de travail
à remplacer par celles du cours. Les corrections suburbain et rural sont celles d'Okumura-Hata, appliquées aussi à COST231. Sous 1500 MHz, le terme CM (grande ville) n'existe pas dans Okumura-Hata : il est ignoré.
La position des sites est indicative (réseau hexagonal) : l'outil se place en amont d'une planification radio détaillée.
Les sites d'un projet sont la somme des sites de chaque zone : le total peut dépasser de quelques sites un calcul unique
sur la surface totale, car chaque zone arrondit vers le haut.

## Coûts, fréquences et cas du TD

- **Coûts** (onglet Coûts, `src/couts.py`) : CAPEX (base du site, secteurs, génie civil, transmission, licence de spectre) et OPEX annuel
  (loyer, énergie, transmission, maintenance) en millions de FCFA (1 € = 655,957 FCFA), coût total sur l'horizon choisi, par site et par abonné. Les prix sont des hypothèses de travail.
- **Répartition des fréquences** (onglet Fréquences, `src/frequences.py`) : spectre requis K x bande d'un canal pour le motif choisi, distance de
  réutilisation D/R = racine(3K), C/I indicatif et comparaison des motifs 1, 3, 4, 7, 9, 12. Ce n'est pas une affectation cellule par cellule.
- **Cas de validation du TD** (menu Dimensionnement, `src/validation_td.py`, `src/erlang.py`) : bilans de liaison de la partie 1 comparés au corrigé,
  exercices d'Erlang B de la partie 2 recalculés et contrôlés sur la table d'Erlang de l'annexe. Les exercices 7 à 9 ne sont pas traités.

## Calcul, surface et exports du projet

- **Calcul à la demande** : après une modification, les résultats restent affichés mais un bandeau signale qu'ils sont obsolètes ; F5 ou le bouton
  Calculer les remet à jour. Le menu Dimensionnement > Calcul automatique rétablit le recalcul immédiat (réglage mémorisé). L'ouverture d'un projet
  et la création d'une zone calculent toujours.
- **Surface à dimensionner** : pour une zone avec contour, la surface est celle du contour par défaut et reste modifiable (assistant, propriétés de la zone).
  Le nombre de sites vient de cette surface ; leur position sur la carte reste indicative.
- **Rapport PDF du projet** (`src/rapport_projet.py`, environ 10 pages) : page de garde avec chiffres clés, sommaire, résumé rédigé, contexte, méthode avec application
  numérique, hypothèses, résultats par zone avec commentaires, bilan de liaison, capacité, analyse de sensibilité (3 graphiques), coûts, fréquences, limites et
  recommandations, annexes (formules, validation sur le TD). Les textes sont générés à partir des résultats.
- **Export Excel** (`src/export_excel.py`, nécessite openpyxl) : 7 feuilles mises en forme, graphiques natifs, et une feuille Coûts à formules (changer un prix met
  les totaux à jour dans Excel). Les deux exports sont en français.

## Paramètres radio par zone, graphiques

- **Paramètres propres à une zone** : propriétés de la zone > onglet Paramètres radio. Une valeur différente de celle du projet devient une surcharge
  (repérée par un point dans l'explorateur) ; la bande passante reste commune au projet. « Appliquer à toutes les zones » copie les surcharges ;
  modifier un paramètre du projet propose de remplacer les valeurs propres des zones concernées.
- **Page Graphiques** (menu Rapport ou barre d'outils) : un graphique à la fois, infobulle au survol, export PNG, graphiques de zone et de projet
  (sites par zone, CAPEX, spectre). Elle utilise Chart.js chargé depuis un CDN ; hors connexion, l'ancienne fenêtre de graphiques reste disponible.

## Validation automatique

La suite de tests couvre le moteur de calcul, l'API, les exports et l'interface dans un vrai navigateur.
Elle compte **192 tests** qui passent en moins de 10 secondes :

```
python -m pytest -q
# 192 passed in 9.46s
```

La répartition par fichier est donnée ci-dessous. Les tests vérifient des valeurs exactes (comparées au TD),
des propriétés (le nombre de sites augmente avec les abonnés) et des erreurs attendues (fréquence hors plage rejetée).

![Répartition des tests](docs/tests_repartition.png)

![Exécution de la suite de tests](docs/tests_terminal.png)

## Prévu ensuite

Toutes les fonctionnalités du cahier des charges sont livrées : qualité de service (Erlang B),
annuler/rétablir (Ctrl+Z / Ctrl+Y), comparaison de scénarios et rapports PDF/Excel.
Les prochaines étapes portent sur l'optimisation du placement des sites et l'export GeoJSON des résultats.


## Déboguer et visualiser les modifications

- **Quelle version tourne ?** Le terminal affiche `Version` et `Dossier` au lancement ; l'application l'affiche en bas à droite et dans Aide > Diagnostic et nouveautés.
- **VS Code** : onglet Exécuter et déboguer (Ctrl+Maj+D), puis « Tout déboguer (serveur + navigateur) » (F5). Points d'arrêt possibles en Python et en JavaScript.
- **Console du navigateur** : F12, onglet Console ; l'onglet Réseau montre les appels `/api/...`.
- **Voir ce qui a changé** : `git status`, `git diff`, ou l'onglet Contrôle de code source de VS Code.
- **Visite guidée** : `pip install playwright`, `playwright install chromium`, puis `python tests/visite_guidee.py` ouvre le navigateur au ralenti.
- **Test automatique dans un vrai navigateur** : `python -m pytest tests/test_navigateur.py` (ignoré si Playwright n'est pas installé).
