"""Bilan de liaison : sensibilité et MAPL."""
import math


def sensibilite(bande_hz, nf_db, sinr_db):
    """Sensibilité du récepteur (dBm) = -174 + 10 log10(B) + NF + SINR."""
    return -174 + 10 * math.log10(bande_hz) + nf_db + sinr_db


def mapl(p_tx_dbm, gain_tx_db, pertes_db, gain_div_db, sensibilite_dbm, marges_db):
    """MAPL (dB) = P + gains - pertes + diversité - sensibilité - marges."""
    return p_tx_dbm + gain_tx_db - pertes_db + gain_div_db - sensibilite_dbm - marges_db


# --- Probabilité de couverture et marge de shadowing (shadowing log-normal) ---
# Pcov(r) = 1 - Q(marge / sigma) = 0.5 * erfc(-marge / (sigma * sqrt(2)))
# La marge de shadowing assurant une probabilité Pcov vaut : marge = sigma * Phi^{-1}(Pcov).

_SQRT2 = math.sqrt(2.0)


def q_func(x):
    """Fonction Q gaussienne complémentaire : Q(x) = 0.5 * erfc(x / sqrt(2))."""
    return 0.5 * math.erfc(x / _SQRT2)


def probabilite_couverture(marge_db, sigma_db):
    """Probabilité que le signal dépasse le seuil au bord de cellule, pour une marge de shadowing donnée."""
    if sigma_db <= 0:
        raise ValueError("L'écart-type du shadowing doit être strictement positif.")
    return 1.0 - q_func(marge_db / sigma_db)


def marge_shadowing(pcov, sigma_db):
    """Marge de shadowing (dB) nécessaire pour atteindre une probabilité de couverture Pcov (0 < Pcov < 1)."""
    if sigma_db <= 0:
        raise ValueError("L'écart-type du shadowing doit être strictement positif.")
    if not 0 < pcov < 1:
        raise ValueError("La probabilité de couverture doit être strictement comprise entre 0 et 1.")
    # Phi^{-1}(Pcov) : quantile de la loi normale centrée réduite
    from statistics import NormalDist
    z = NormalDist().inv_cdf(pcov)
    return sigma_db * z
