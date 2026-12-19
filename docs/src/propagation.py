"""Propagation COST231-Hata (valable de 1500 à 2000 MHz)."""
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


def constantes_cost231(f_mhz, hb_m, hm_m, cm_db, type_zone=0):
    """Renvoie (K, B) tels que L = K + B * log10(d), d en km.

    Hors zone urbaine (type_zone > 0), la correction CM n'est pas appliquée.
    """
    if not 1500 <= f_mhz <= 2000:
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
    k, b = constantes_cost231(f_mhz, hb_m, hm_m, cm_db, type_zone)
    return 10 ** ((mapl_db - k) / b)


def rayon_loi_td(l_db):
    """Loi du TD : L = 137 + 35,2 log10(R)  ->  R (km)."""
    return 10 ** ((l_db - 137) / 35.2)
