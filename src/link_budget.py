"""Bilan de liaison : sensibilité et MAPL."""
import math


def sensibilite(bande_hz, nf_db, sinr_db):
    """Sensibilité du récepteur (dBm) = -174 + 10 log10(B) + NF + SINR."""
    return -174 + 10 * math.log10(bande_hz) + nf_db + sinr_db


def mapl(p_tx_dbm, gain_tx_db, pertes_db, gain_div_db, sensibilite_dbm, marges_db):
    """MAPL (dB) = P + gains - pertes + diversité - sensibilité - marges."""
    return p_tx_dbm + gain_tx_db - pertes_db + gain_div_db - sensibilite_dbm - marges_db
