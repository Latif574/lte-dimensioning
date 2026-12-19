"""Répartition des fréquences : motif de réutilisation et spectre nécessaire (niveau dimensionnement).

Ce n'est pas une affectation cellule par cellule (planification radio détaillée) : on compare des motifs
de réutilisation K sur le spectre requis, la distance de réutilisation et un rapport C/I indicatif.
"""
import math

MOTIFS = (1, 3, 4, 7, 9, 12)
FREQ_DEFAUT = {"bande_totale_mhz": 20.0, "motif_reutilisation": 1}


def valider(bande_totale_mhz, motif, bande_mhz):
    if bande_totale_mhz <= 0:
        raise ValueError("Le spectre disponible doit être strictement positif.")
    if bande_mhz <= 0:
        raise ValueError("La bande passante d'un canal doit être strictement positive.")
    if motif not in MOTIFS:
        raise ValueError("Le motif de réutilisation doit être 1, 3, 4, 7, 9 ou 12.")


def distance_reutilisation(k):
    """D / R = racine(3 K) pour un réseau hexagonal."""
    return math.sqrt(3 * k)


def ci_indicatif_db(k, exposant):
    """C/I (dB) avec 6 interférents de première couronne : (D/R)^n / 6."""
    return 10 * math.log10(distance_reutilisation(k) ** exposant / 6)


def plan_frequences(n_sites, n_secteurs, bande_mhz, bande_totale_mhz, motif, exposant, sinr_moyen_db, n_cellules=None):
    valider(bande_totale_mhz, motif, bande_mhz)
    cellules = n_cellules if n_cellules is not None else n_sites * n_secteurs
    options = []
    for k in MOTIFS:
        ci = ci_indicatif_db(k, exposant)
        requis = k * bande_mhz
        options.append({
            "motif": k, "bande_requise_mhz": requis, "faisable": requis <= bande_totale_mhz + 1e-9,
            "d_sur_r": distance_reutilisation(k), "ci_db": ci, "ci_suffisant": ci >= sinr_moyen_db,
            "cellules_par_groupe": math.ceil(cellules / k), "choisi": k == motif,
        })
    choisi = next(o for o in options if o["choisi"])
    return {
        "n_cellules": cellules, "bande_canal_mhz": bande_mhz, "bande_totale_mhz": bande_totale_mhz, "motif": motif,
        "bande_requise_mhz": choisi["bande_requise_mhz"], "faisable": choisi["faisable"],
        "marge_spectre_mhz": bande_totale_mhz - choisi["bande_requise_mhz"],
        "exposant": exposant, "sinr_moyen_db": sinr_moyen_db, "options": options,
    }
