"""Données des graphiques d'analyse (sans dépendance externe).

Chaque fonction renvoie des listes de nombres prêtes à être tracées
par l'interface web (canvas) ou par le rapport PDF.
"""
import math

from src import erlang, propagation
from src.dimensioning import PARAMS_DEFAUT, dimensionner

PENETRATIONS = (0, 5, 10, 15, 20, 25)


def rayon_vs_mapl(params, mapl_min=110.0, mapl_max=140.0, pas=0.5):
    """Rayon de cellule (km) selon le MAPL (modèle de Hata adapté à la fréquence)."""
    p = {**PARAMS_DEFAUT, **params}
    n = int(round((mapl_max - mapl_min) / pas))
    x = [mapl_min + i * pas for i in range(n + 1)]
    y = [propagation.rayon(m, p["f_mhz"], p["hb_m"], p["hm_m"], p["cm_db"], p["type_zone"]) for m in x]
    return {"x": x, "y": y}


def sites_vs_penetration(params, autres_marges_db, penetrations=PENETRATIONS):
    """Sites de couverture selon la marge de pénétration.

    autres_marges_db = shadowing + interférence (le reste des marges).
    """
    y = [dimensionner(**{**params, "marges_db": autres_marges_db + pen})["n_couv"]
         for pen in penetrations]
    return {"x": list(penetrations), "y": y}


def seuil_abonnes(params):
    """Plus grand nombre d'abonnés pour lequel la capacité ne dépasse pas la couverture."""
    p = {**PARAMS_DEFAUT, **params}
    n_couv = dimensionner(**p)["n_couv"]
    ok = lambda a: dimensionner(**{**p, "n_abonnes": a})["n_cap"] <= n_couv
    if not ok(1):
        return 0
    bas, haut = 1, 2
    while ok(haut) and haut < 10 ** 10:
        bas, haut = haut, haut * 2
    while haut - bas > 1:
        milieu = (bas + haut) // 2
        bas, haut = (milieu, haut) if ok(milieu) else (bas, milieu)
    return bas


def sites_vs_abonnes(params, max_abonnes=None, points=40):
    """Sites (couverture, capacité, final) selon le nombre d'abonnés."""
    p = {**PARAMS_DEFAUT, **params}
    base = dimensionner(**p)
    seuil = seuil_abonnes(p)
    if max_abonnes is None:
        max_abonnes = max(200000, int(1.5 * seuil), int(2 * p["n_abonnes"]))
    pas = max(1, max_abonnes // points)
    x = [pas * i for i in range(1, points + 1)]
    res = [dimensionner(**{**p, "n_abonnes": a}) for a in x]
    return {
        "x": x,
        "couverture": [r["n_couv"] for r in res],
        "capacite": [r["n_cap"] for r in res],
        "final": [r["n_final"] for r in res],
        "seuil": seuil,
    }


def bandes(params):
    """Sites selon la bande de fréquence (700 à 2600 MHz) pour les autres paramètres inchangés ; la fréquence courante est ajoutée si besoin."""
    p = {**PARAMS_DEFAUT, **params}
    freqs = sorted({f for f, _ in propagation.BANDES_LTE} | {p["f_mhz"]})
    lignes = []
    for f in freqs:
        r = dimensionner(**{**p, "f_mhz": f})
        lignes.append({"f_mhz": f, "rayon_km": r["rayon_km"], "n_couv": r["n_couv"], "n_cap": r["n_cap"], "n_final": r["n_final"], "modele": r["modele"],
                       "bande": dict(propagation.BANDES_LTE).get(f)})
    return {"bandes": lignes, "actuelle": p["f_mhz"]}


def blocage_vs_sites(params, points=40):
    """Probabilité de blocage (Erlang B, en %) selon le nombre de sites, autour du résultat."""
    p = {**PARAMS_DEFAUT, **params}
    base = dimensionner(**p)
    slots, activite = base["qos_slots"], base["qos_activite"]
    n0 = base["n_final"]
    n_max = max(10, 2 * n0)
    pas = max(1, n_max // points)
    x = list(range(pas, n_max + 1, pas))
    y = [100 * erlang.erlang_b(slots, p["n_abonnes"] * activite / (n * p["n_secteurs"])) if slots >= 1 else 100.0 for n in x]
    return {"x": x, "y": y, "cible": p["blocage_max_pct"], "actuel": n0, "blocage_actuel": base["qos_blocage_pct"], "slots": slots}


def tous_les_graphiques(params, autres_marges_db):
    """Les trois graphiques d'analyse pour un jeu de paramètres."""
    p = {**PARAMS_DEFAUT, **params}
    base = dimensionner(**p)
    return {
        "rayon_mapl": {**rayon_vs_mapl(p), "mapl": base["mapl"]},
        "penetration": {**sites_vs_penetration(p, autres_marges_db),
                        "actuelle": p["marges_db"] - autres_marges_db},
        "abonnes": {**sites_vs_abonnes(p), "actuel": p["n_abonnes"]},
        "bandes": bandes(p),
        "qos": blocage_vs_sites(p),
    }
