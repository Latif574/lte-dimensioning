# lte-dimensioning

Outil de dimensionnement LTE (Projet 6 - Ingénierie des réseaux mobiles, ESP/UCAD).

Calcule le nombre de sites (eNodeB) nécessaires : `N = max(N_couv, N_cap)`,
les place sur une carte à partir de la zone dessinée, trace les courbes d'analyse
et exporte un rapport PDF.

## Installation et lancement

    pip install -r requirements.txt
    python server.py

Le navigateur s'ouvre sur http://localhost:8000 (connexion internet requise pour les fonds de carte).
Sous Windows, `py server.py` fonctionne aussi.

## Fonctions

- zone dessinée sur la carte (polygone ou rectangle) : la surface est calculée automatiquement ;
- bilan de liaison descendant / montant, rayon COST231-Hata, couverture, capacité ;
- bouton **Graphiques** : rayon selon le MAPL, sites selon la pénétration, sites selon les abonnés ;
- bouton **Rapport PDF** : paramètres, tableaux de calcul, graphiques, hypothèses (nécessite `reportlab`) ;
- avertissement si la zone dépasse 5 000 km2 (modèle urbain unique non réaliste) ;
- efficacité spectrale déduite du SINR (table MCS de l'énoncé) ou saisie ;
- SINR requis au bord de cellule déduit d'un débit cible par utilisateur (DL et UL) ;
- utilisateurs actifs et abonnés par cellule (overbooking), en plus du calcul par trafic ;
- capacité montante (le nombre de sites de capacité est le maximum DL / UL) ;
- trafic par abonné calculé depuis un volume mensuel (Go) et la part d'heure chargée ;
- environnement urbain, suburbain ou rural (corrections d'Okumura-Hata appliquées à COST231) ;
- bouton **CSV** : paramètres et résultats, ouvrable dans Excel.

## Structure

- `server.py`           : serveur local + API (`/api/dimensionner`, `/api/graphiques`, `/api/rapport`)
- `web/`                : interface (carte Leaflet, paramètres, résultats, graphiques canvas)
- `src/link_budget.py`  : sensibilité, MAPL (DL/UL)
- `src/propagation.py`  : COST231-Hata, rayon de cellule
- `src/coverage.py`     : surface d'un site, N_couv
- `src/capacity.py`     : débit par site, N_cap
- `src/dimensioning.py` : orchestre tout (hypothèses de travail par défaut)
- `src/mcs.py`          : table SINR / modulation / efficacité spectrale
- `src/analyse.py`      : données des graphiques d'analyse
- `src/rapport.py`      : génération du rapport PDF
- `tests/`              : tests pytest et test Node de `web/geo.js`

## Tests

    python -m pytest
    node tests/geo.test.js      (facultatif, nécessite Node.js)

## Hypothèses

Les valeurs radio par défaut (puissances, marges, efficacité spectrale, trafic par abonné)
sont des hypothèses de travail à remplacer par celles du cours. La carte est indicative :
les sites sont placés sur un réseau hexagonal, ce n'est pas une planification radio.
