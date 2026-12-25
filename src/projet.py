"""Dimensionnement d'un projet : plusieurs zones d'étude, chacune avec sa morphologie.

Chaque zone est dimensionnée séparément (mêmes hypothèses radio, marges propres à la morphologie),
puis les nombres de sites sont additionnés.
"""
from src.couts import COUTS_DEFAUT
from src.dimensioning import PARAMS_DEFAUT
from src.frequences import FREQ_DEFAUT
from src.morphologie import MORPHOLOGIE_DEFAUT, MORPHOLOGIES, morphologie

# Paramètres propres à chaque zone (le reste relève des hypothèses du projet)
CLES_ZONE = {"zone_km2", "n_abonnes", "marges_db", "cm_db", "type_zone"}

# Paramètres que chaque zone peut surcharger (la bande passante reste commune : spectre et licence sont globaux)
CLES_SURCHARGE = (set(PARAMS_DEFAUT) - CLES_ZONE - {"bande_mhz"}) | {"m_shadowing", "m_interference"}

ZONE_DEFAUT = {
    "nom": "Zone 1", "morphologie": MORPHOLOGIE_DEFAUT, "surface_km2": 10.0,
    "n_abonnes": 10000, "penetration_db": MORPHOLOGIES[MORPHOLOGIE_DEFAUT]["penetration_db"],
}


def hypotheses_defaut():
    """Hypothèses du projet : tous les paramètres communs aux zones + marges de base."""
    h = {k: v for k, v in PARAMS_DEFAUT.items() if k not in CLES_ZONE and k != "shadowing_db"}
    h.update({"m_shadowing": 8, "m_interference": 3})
    h.update(COUTS_DEFAUT)
    h.update(FREQ_DEFAUT)
    return h


def config():
    return {"hypotheses": hypotheses_defaut(), "zone": ZONE_DEFAUT, "morphologies": MORPHOLOGIES, "surchargeables": sorted(CLES_SURCHARGE)}


def surcharges_zone(zone):
    """Paramètres radio propres à la zone (zone["parametres"]) : seules les clés autorisées sont gardées."""
    brut = zone.get("parametres") or {}
    if not isinstance(brut, dict):
        raise ValueError("Les paramètres propres à la zone sont invalides.")
    sortie = {}
    for cle, valeur in brut.items():
        if cle not in CLES_SURCHARGE:
            continue
        if isinstance(valeur, bool) or not isinstance(valeur, (int, float)):
            raise ValueError(f"Valeur invalide pour « {cle} ».")
        sortie[cle] = valeur
    return sortie


def parametres_zone(hypotheses, zone):
    """Assemble les paramètres du moteur pour une zone : défauts, hypothèses du projet, puis paramètres propres à la zone."""
    h = {**hypotheses_defaut(), **(hypotheses or {}), **surcharges_zone(zone)}
    m = morphologie(zone.get("morphologie", MORPHOLOGIE_DEFAUT))
    penetration = zone.get("penetration_db", m["penetration_db"])
    params = {k: v for k, v in h.items() if k in PARAMS_DEFAUT and k not in CLES_ZONE}
    params.update({
        "zone_km2": zone["surface_km2"],
        "n_abonnes": zone["n_abonnes"],
        "type_zone": m["type_zone"],
        "cm_db": m["cm_db"],
        "marges_db": h["m_shadowing"] + penetration + h["m_interference"],
        "shadowing_db": h["m_shadowing"],   # part de shadowing réellement incluse dans marges_db
    })
    return params, h["m_shadowing"] + h["m_interference"]
