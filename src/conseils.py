"""Interprétation d'un résultat de dimensionnement et conseils actionnables.

Fonction pure : ne dépend que du résultat déjà calculé et des paramètres.
Aucune dépendance à ``dimensioning`` (évite les imports circulaires).
"""
import math

from src import propagation
from src.coverage import COEFF_SURFACE


def _bande_alternative(f_mhz):
    """Bande plus basse à suggérer pour gagner en couverture, ou None."""
    if f_mhz >= 1800:
        return 800
    if f_mhz > 900:
        return 900
    return None


def _n_couv_pour_frequence(res, p, f_mhz):
    """Rayon et nombre de sites de couverture si l'on passait à cette fréquence (capacité inchangée)."""
    k, b = propagation.constantes(f_mhz, p["hb_m"], p["hm_m"], p["cm_db"], p["type_zone"])
    rayon = 10 ** ((res["mapl"] - k) / b)
    surface = COEFF_SURFACE[p["n_secteurs"]] * rayon ** 2
    n_couv = math.ceil(round(p["zone_km2"] / surface, 9))
    return rayon, max(res["n_cap"], n_couv)


def conseils(res, params=None):
    """Liste de conseils {niveau, texte} pour aider l'utilisateur à interpréter et agir.

    niveau vaut ``info`` (constat) ou ``attention`` (point à corriger).
    """
    p = params or res.get("params") or {}
    liste = []

    # 1. Facteur limitant avec les chiffres
    if res["limitant"] == "couverture":
        liste.append({"niveau": "info",
                      "texte": f"La couverture impose {res['n_couv']} sites contre {res['n_cap']} "
                               f"pour la capacité : c'est la portée radio qui dimensionne la zone."})
    else:
        liste.append({"niveau": "info",
                      "texte": f"La capacité impose {res['n_cap']} sites contre {res['n_couv']} "
                               f"pour la couverture : c'est le trafic des abonnés qui dimensionne la zone."})

    # 2. Conseil concret selon le facteur limitant
    if res["limitant"] == "couverture":
        f_alt = _bande_alternative(p.get("f_mhz", 1800)) if p else None
        if f_alt and p:
            rayon2, n2 = _n_couv_pour_frequence(res, p, f_alt)
            if n2 < res["n_couv"]:
                gain = res["n_couv"] - n2
                liste.append({"niveau": "info",
                              "texte": f"À {f_alt} MHz, la couverture ne demanderait plus que {n2} sites "
                                       f"(soit {gain} de moins), pour un rayon de {rayon2:.3f} km."})
        liste.append({"niveau": "info",
                      "texte": "Pour réduire le nombre de sites : baissez la fréquence, augmentez la hauteur "
                               "d'antenne ou le gain, ou réduisez la marge de pénétration selon le terrain."})
    else:
        liste.append({"niveau": "info",
                      "texte": "Pour réduire le nombre de sites : augmentez la bande passante, l'efficacité "
                               "spectrale (meilleur SINR) ou le nombre de secteurs par site."})

    # 3. Sens limitant du bilan de liaison
    if res["mapl_ul"] < res["mapl_dl"]:
        liste.append({"niveau": "info",
                      "texte": f"Le sens montant limite le bilan ({res['mapl_ul']:.1f} dB contre "
                               f"{res['mapl_dl']:.1f} dB en descendant) : agissez sur la puissance du mobile "
                               "ou le nombre de PRB montants."})

    # 3b. Probabilité de couverture (shadowing log-normal)
    sigma = res.get("shadowing_sigma_db")
    pcov = res.get("pcov_pct")
    if sigma and pcov is not None:
        if res.get("pcov_cible_pct"):
            liste.append({"niveau": "info",
                          "texte": f"Marge de shadowing de {res['marge_shadowing_db']:.2f} dB calculée pour garantir "
                                   f"{res['pcov_cible_pct']:.1f} % de couverture au bord de cellule (sigma = {sigma} dB)."})
        else:
            liste.append({"niveau": "info" if pcov >= 90 else "attention",
                          "texte": f"Avec la marge de shadowing saisie ({res['marge_shadowing_db']:.1f} dB), la couverture "
                                   f"au bord de cellule n'est que de {pcov:.1f} %. Indiquez une probabilité cible "
                                   f"(ex. 95 %) pour que la marge soit calculée automatiquement."})

    # 3c. Mix de services (QCI)
    if res.get("mix_actif") and res.get("mix_services"):
        dom = max(res["mix_services"], key=lambda d: d["trafic_mbps"])
        liste.append({"niveau": "info",
                      "texte": f"Mix de services : {res['trafic_abonne_utilise_mbps'] * 1000:.1f} kbit/s par abonné en heure chargée ; "
                               f"« {dom['nom']} » (QCI {dom['qci']}) pèse {dom['poids_pct']:.0f} % du trafic. "
                               "Réduire ce service (part d'abonnés, activité ou débit) est le levier le plus efficace sur la capacité."})

    # 4. Extrapolation du modèle
    if p and p.get("f_mhz", 1800) > 2000:
        liste.append({"niveau": "attention",
                      "texte": f"À {p['f_mhz']} MHz, le modèle COST231-Hata est extrapolé au-delà de son "
                               "domaine de validité : prenez le résultat comme un ordre de grandeur."})

    # 5. Qualité de service
    if res.get("qos_cible_pct") and res.get("qos_blocage_pct") is not None:
        if res["qos_blocage_pct"] > res["qos_cible_pct"] + 1e-9:
            liste.append({"niveau": "attention",
                          "texte": f"Le blocage estimé ({res['qos_blocage_pct']:.2f} %) dépasse la cible "
                                   f"({res['qos_cible_pct']:.2f} %) : ajoutez des sites ou réduisez le trafic par abonné."})

    # 6. Débit au bord de cellule
    if res.get("bord_dl_ok") is False:
        liste.append({"niveau": "attention",
                      "texte": f"Le débit au bord de cellule ({res.get('debit_bord_dl_mbps', 0):.2f} Mbit/s) "
                               f"est inférieur au débit cible : la couverture a été calculée avec un SINR trop optimiste."})

    return liste
