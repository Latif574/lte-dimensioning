"""Propagation COST231-Hata (valable de 1500 à 2000 MHz)."""
import math


def constantes_cost231(f_mhz, hb_m, hm_m, cm_db):
    """Renvoie (K, B) tels que L = K + B * log10(d), d en km."""
    if not 1500 <= f_mhz <= 2000:
        raise ValueError("COST231-Hata n'est valable que de 1500 à 2000 MHz")
    if hb_m <= 0 or hm_m <= 0:
        raise ValueError("Les hauteurs d'antenne doivent être positives")
    log_f = math.log10(f_mhz)
    log_hb = math.log10(hb_m)
    a_hm = (1.1 * log_f - 0.7) * hm_m - (1.56 * log_f - 0.8)
    k = 46.3 + 33.9 * log_f - 13.82 * log_hb - a_hm + cm_db
    b = 44.9 - 6.55 * log_hb
    return k, b


def rayon(mapl_db, f_mhz, hb_m, hm_m, cm_db):
    """Rayon de cellule (km) : d = 10^((MAPL - K) / B)."""
    k, b = constantes_cost231(f_mhz, hb_m, hm_m, cm_db)
    return 10 ** ((mapl_db - k) / b)


def rayon_loi_td(l_db):
    """Loi du TD : L = 137 + 35,2 log10(R)  ->  R (km)."""
    return 10 ** ((l_db - 137) / 35.2)
