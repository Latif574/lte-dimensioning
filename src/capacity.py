"""Capacité : débits et nombre de sites."""
import math


def debit_cellule(bande_mhz, efficacite):
    """Débit d'un secteur (Mbit/s) = bande x efficacité spectrale."""
    return bande_mhz * efficacite


def debit_site(bande_mhz, efficacite, n_secteurs=3):
    """Débit d'un site (Mbit/s) = n_secteurs x débit cellule."""
    return n_secteurs * debit_cellule(bande_mhz, efficacite)


def trafic_total(n_abonnes, trafic_par_abonne_mbps):
    """Trafic demandé en heure chargée (Mbit/s)."""
    return n_abonnes * trafic_par_abonne_mbps


def n_cap(trafic_mbps, debit_site_mbps):
    """Nombre de sites pour la capacité = ceil(trafic / débit site)."""
    return math.ceil(trafic_mbps / debit_site_mbps)
