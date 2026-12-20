"""Graphiques d'analyse (matplotlib). Chaque fonction renvoie une figure."""
import matplotlib.pyplot as plt

from src import propagation
from src.dimensioning import dimensionner


def sites_vs_abonnes(params, max_abonnes=200000, pas=5000):
    """Sites (couverture, capacité, final) selon le nombre d'abonnés."""
    abonnes = list(range(pas, max_abonnes + 1, pas))
    resultats = [dimensionner(**{**params, "n_abonnes": a}) for a in abonnes]

    fig, ax = plt.subplots(figsize=(7, 4))
    ax.plot(abonnes, [r["n_couv"] for r in resultats], label="Couverture")
    ax.plot(abonnes, [r["n_cap"] for r in resultats], label="Capacité")
    ax.plot(abonnes, [r["n_final"] for r in resultats], "k--", label="Résultat = max")
    ax.set_xlabel("Nombre d'abonnés")
    ax.set_ylabel("Nombre de sites")
    ax.grid(alpha=0.3)
    ax.legend()
    return fig


def sites_vs_penetration(params, shadowing, interference):
    """Sites de couverture selon la marge de pénétration (0 à 25 dB)."""
    penetrations = [0, 5, 10, 15, 20, 25]
    sites = [
        dimensionner(**{**params, "marges_db": shadowing + p + interference})["n_couv"]
        for p in penetrations
    ]

    fig, ax = plt.subplots(figsize=(7, 4))
    barres = ax.bar([str(p) for p in penetrations], sites)
    ax.bar_label(barres)
    ax.set_xlabel("Marge de pénétration (dB)")
    ax.set_ylabel("Sites (couverture)")
    return fig


def rayon_vs_mapl(f_mhz, hb_m, hm_m, cm_db, mapl_actuel):
    """Rayon de cellule selon le MAPL (COST231-Hata)."""
    mapls = [m / 2 for m in range(220, 281)]  # 110 à 140 dB
    rayons = [propagation.rayon(m, f_mhz, hb_m, hm_m, cm_db) for m in mapls]

    fig, ax = plt.subplots(figsize=(7, 4))
    ax.plot(mapls, rayons)
    ax.axvline(mapl_actuel, color="red", linestyle="--", label=f"MAPL = {mapl_actuel:.2f} dB")
    ax.set_xlabel("MAPL (dB)")
    ax.set_ylabel("Rayon (km)")
    ax.grid(alpha=0.3)
    ax.legend()
    return fig
