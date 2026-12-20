"""Propagation : Okumura-Hata (150 à 1500 MHz), COST231-Hata (1500 à 2000 MHz).

Au-delà de 2000 MHz (2100, 2600 MHz), le COST231-Hata est extrapolé : le résultat est utilisable mais moins fiable.
Dans les deux modèles : L = K + B log10(d), avec B = 44,9 - 6,55 log10(hb).
"""
import math


def a_hm(f_mhz, hm_m):
    """Correction de hauteur du mobile a(hm) en dB."""
    log_f = math.log10(f_mhz)
    return (1.1 * log_f - 0.7) * hm_m - (1.56 * log_f - 0.8)


TYPES_ZONE = {0: "Urbain", 1: "Suburbain", 2: "Rural (zone dégagée)"}


def correction_zone(f_mhz, type_zone):
    """Correction (dB) à retrancher de l'affaiblissement selon l'environnement.

    Corrections d'Okumura-Hata appliquées au modèle COST231 (pratique courante en cours) :
    0 = urbain (aucune), 1 = suburbain, 2 = rural en zone dégagée.
    """
    if type_zone not in TYPES_ZONE:
        raise ValueError("Le type de zone doit être 0 (urbain), 1 (suburbain) ou 2 (rural).")
    log_f = math.log10(f_mhz)
    if type_zone == 1:
        return 2 * math.log10(f_mhz / 28) ** 2 + 5.4
    if type_zone == 2:
        return 4.78 * log_f ** 2 - 18.33 * log_f + 40.94
    return 0.0


F_MIN_MHZ, F_MAX_MHZ = 150, 2700
BANDES_LTE = (   # (fréquence nominale en MHz, numéro de bande 3GPP)
    (700, 28), (800, 20), (900, 8), (1800, 3), (2100, 1), (2600, 7),
)


def modele(f_mhz):
    """Nom du modèle de propagation retenu pour cette fréquence."""
    if f_mhz < 1500:
        return "Okumura-Hata"
    if f_mhz <= 2000:
        return "COST231-Hata"
    return "COST231-Hata (extrapolé)"


def constantes(f_mhz, hb_m, hm_m, cm_db, type_zone=0):
    """Renvoie (K, B) tels que L = K + B * log10(d), d en km, avec le modèle adapté à la fréquence.

    Okumura-Hata (ville petite ou moyenne) sous 1500 MHz : le terme CM n'existe pas dans ce modèle.
    COST231-Hata au-dessus (CM = 0 dB ville moyenne, 3 dB grande ville).
    """
    if not F_MIN_MHZ <= f_mhz <= F_MAX_MHZ:
        raise ValueError(f"La fréquence doit être comprise entre {F_MIN_MHZ} et {F_MAX_MHZ} MHz (Okumura-Hata sous 1500 MHz, COST231-Hata au-dessus).")
    if hb_m <= 0 or hm_m <= 0:
        raise ValueError("Les hauteurs d'antenne doivent être positives")
    if f_mhz >= 1500:
        return constantes_cost231(f_mhz, hb_m, hm_m, cm_db, type_zone, _verifier=False)
    log_f = math.log10(f_mhz)
    log_hb = math.log10(hb_m)
    k = 69.55 + 26.16 * log_f - 13.82 * log_hb - a_hm(f_mhz, hm_m) - correction_zone(f_mhz, type_zone)
    return k, 44.9 - 6.55 * log_hb


def constantes_cost231(f_mhz, hb_m, hm_m, cm_db, type_zone=0, _verifier=True):
    """Renvoie (K, B) tels que L = K + B * log10(d), d en km.

    Hors zone urbaine (type_zone > 0), la correction CM n'est pas appliquée.
    """
    if _verifier and not 1500 <= f_mhz <= 2000:
        raise ValueError("COST231-Hata n'est valable que de 1500 à 2000 MHz")
    if hb_m <= 0 or hm_m <= 0:
        raise ValueError("Les hauteurs d'antenne doivent être positives")
    log_f = math.log10(f_mhz)
    log_hb = math.log10(hb_m)
    cm = cm_db if type_zone == 0 else 0
    k = 46.3 + 33.9 * log_f - 13.82 * log_hb - a_hm(f_mhz, hm_m) + cm - correction_zone(f_mhz, type_zone)
    b = 44.9 - 6.55 * log_hb
    return k, b


def rayon(mapl_db, f_mhz, hb_m, hm_m, cm_db, type_zone=0):
    """Rayon de cellule (km) : d = 10^((MAPL - K) / B)."""
    k, b = constantes(f_mhz, hb_m, hm_m, cm_db, type_zone)
    return 10 ** ((mapl_db - k) / b)


def rayon_loi_td(l_db):
    """Loi du TD : L = 137 + 35,2 log10(R)  ->  R (km)."""
    return 10 ** ((l_db - 137) / 35.2)
