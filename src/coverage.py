"""Couverture : surface d'un site et nombre de sites."""
import math

# Coefficient de surface selon la sectorisation (modèle hexagonal)
COEFF_SURFACE = {1: 2.6, 2: 1.73, 3: 1.95}


def surface_site(rayon_km, n_secteurs=3):
    """Surface couverte par un site (km²) = coefficient x R²."""
    if n_secteurs not in COEFF_SURFACE:
        raise ValueError("Le nombre de secteurs doit être 1, 2 ou 3.")
    return COEFF_SURFACE[n_secteurs] * rayon_km ** 2


def plafond(x):
    """Plafond insensible aux erreurs d'arrondi (70,00000000000001 donne 70, pas 71)."""
    return math.ceil(round(x, 9))


def n_couv(zone_km2, rayon_km, n_secteurs=3):
    """Nombre de sites pour la couverture = ceil(zone / surface d'un site)."""
    return plafond(zone_km2 / surface_site(rayon_km, n_secteurs))
