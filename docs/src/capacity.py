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
    return ceil_propre(trafic_mbps / debit_site_mbps)


def ceil_propre(x):
    """Plafond insensible aux erreurs d'arrondi (ex. 201,00000000000003)."""
    return math.ceil(round(x, 9))


def trafic_abonne_depuis_volume(go_par_mois, part_heure_chargee=0.07, jours=30):
    """Trafic par abonné en heure chargée (Mbit/s) à partir d'un volume mensuel (Go)."""
    return go_par_mois * 8000 / jours * part_heure_chargee / 3600


def utilisateurs_par_cellule(debit_cellule_mbps, debit_user_mbps):
    """Utilisateurs servis simultanément à leur débit cible dans une cellule."""
    return debit_cellule_mbps / debit_user_mbps
