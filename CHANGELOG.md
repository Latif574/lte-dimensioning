# Journal des modifications

Chaque version est affichée en bas à droite de l'application (`v2026-12-19f`), dans Aide > Diagnostic et nouveautés, et dans le terminal au lancement
de `python server.py` (avec le dossier d'où le serveur tourne).

## 2026-12-26 (coûts en FCFA)
- Coûts en **millions de FCFA** (application, rapport PDF, Excel), convertis à 1 € = 655,957 FCFA. Les prix en k€ d'anciens projets sont ignorés.

## 2026-12-25m
- **Graphiques** : plein écran sur tout le panneau (menu des graphiques visible, changement de graphique sans quitter) ; zoom à la molette, déplacement par glisser, boutons +/− et réinitialisation (double-clic).
- « Rayon de cellule selon le MAPL » : fenêtre centrée sur le MAPL de la zone (±12 dB), repère horizontal du rayon et point étiqueté.
- « Sites selon le nombre d'abonnés » : résultat en trait épais, couverture et capacité distinctes, point étiqueté du nombre de sites de la zone.

## 2026-12-25l
- **Zone sans contour sur la carte** : un projet de TD (surface + abonnés, sans polygone) affichait ni zone ni sites. Un carré indicatif de même surface est désormais posé sur la carte (Dakar par défaut, ou près des autres zones), avec les sites calculés. Dessiner ou importer le contour réel le remplace.
- **Graphiques en plein écran** : bouton « Plein écran » et double-clic sur le graphique ; Échap pour quitter.
- **Mix de services (QCI)** : module `src/services.py`, 4 services (QCI 1, 6, 8, 9), groupe de paramètres, lignes dans l'onglet Capacité, conseil sur le service dominant. Désactivé par défaut (201 sites inchangés).
- Aide > À propos : mode d'emploi ; version `2026-12-25l` ; 7 tests ajoutés (192 au total).

## 2026-12-25 (amélioration documentation)
- **README** : nouvelle section « Validation automatique » (170 tests, captures d'écran de l'exécution et de la répartition) ; correction de la section « Prévu ensuite » devenue obsolète.
- Ajout du dossier `docs/` avec les captures des tests.

## 2026-12-20j
- **Qualité de service** : onglet « Qualité de service » (utilisateurs simultanés par cellule, charge, blocage d'Erlang B, débit au bord de cellule), paramètre « Blocage maximal visé » (0 = non utilisé, aucun effet sur les résultats existants), graphique « Blocage selon le nombre de sites », section dans le PDF et feuille dans l'Excel.
- **Comparaison de scénarios** : Dimensionnement > Comparer des scénarios (jusqu'à 6, enregistrés dans le projet) ; section dans le PDF et feuille dans l'Excel.
- **Rapport d'une zone court** : 6 pages au lieu de 10 (couverture, résumé, hypothèses et méthode, bilan, capacité et qualité de service, coûts, sensibilité, recommandations).

## 2026-12-20i
- La liste de la bande de fréquence indique le **modèle de propagation** de chaque choix (Okumura-Hata, COST231-Hata, extrapolé), et le champ s'appelle « Bande de fréquence et modèle de propagation ».
- Un clic **à côté d'un champ** (libellé, vide, unité) n'ouvre plus ce champ : seul un clic sur le champ lui-même l'active.

## 2026-12-20h
- **Bandes de fréquences 700, 800, 900, 1800, 2100, 2600 MHz** : choix de la bande dans les paramètres radio du projet **ou de chaque zone**.
- **Okumura-Hata** sous 1500 MHz, COST231-Hata de 1500 à 2000 MHz, COST231-Hata extrapolé (avec avertissement) jusqu'à 2700 MHz.
- Nouveau graphique **« Sites selon la bande de fréquence »** (page Graphiques) et figure équivalente dans le rapport PDF ; recommandation chiffrée « bande plus basse ».
- Le modèle de propagation et la fréquence de chaque zone apparaissent dans le rapport PDF et dans l'Excel.

## 2026-12-20g
- **Abonnés à saisir** par l'ingénieur (plus de valeur pré-remplie) à la création d'un projet et d'une zone ; un message explique que ce nombre s'applique à chaque zone créée.
- **Import de fichier** : messages explicites (fichier vide, aucun polygone, format non reconnu) et texte d'aide : le fichier ne donne que les contours.
- **Excel** : camembert du CAPEX lisible (pourcentages dans les parts, noms dans la légende).

## 2026-12-19f
- Aide > **Diagnostic et nouveautés** : version, dossier du serveur, adresse, Python, reportlab, openpyxl, Leaflet, Chart.js, nombre d'actions annulables.
- Version visible dans la barre d'état. Configuration de débogage VS Code (`.vscode/launch.json`) et visite guidée (`tests/visite_guidee.py`).

## 2026-12-19e
- **Annuler / rétablir** : Ctrl+Z, Ctrl+Y (ou Ctrl+Maj+Z), flèches de la barre d'outils, menu Édition. 50 actions.

## 2026-12-19d
- Rapport PDF et export Excel **d'une zone** (clic droit sur la zone). Le bouton « Rapport PDF » de la barre d'outils est retiré.
- Le serveur répond toujours (plus de « Failed to fetch » muet) ; message clair si le serveur est arrêté.

## 2026-12-19c
- Rapport PDF du projet d'environ 10 pages (garde, sommaire, textes générés, graphiques) et export Excel avec formules.

## Avant
- Correctif des onglets de « Propriétés de la zone ».
- Paramètres radio par zone, page Graphiques (Chart.js), bandeau « Recalculer ».
