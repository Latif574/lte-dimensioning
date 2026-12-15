"""Orchestration : N = max(N_couv, N_cap)."""
from src import capacity, coverage, link_budget, propagation

PRB_HZ = 180e3  # un PRB = 12 sous-porteuses x 15 kHz = 180 kHz

# Hypothèses de travail, à remplacer par celles du cours
PARAMS_DEFAUT = {
    "zone_km2": 50,
    "n_abonnes": 50000,
    "trafic_abonne_mbps": 0.1,
    "f_mhz": 1800,
    "bande_mhz": 10,
    "hb_m": 30,
    "hm_m": 1.5,
    "cm_db": 3,
    "n_secteurs": 3,
    "efficacite": 1.7,
    "marges_db": 26,       # shadowing 8 + pénétration 15 + interférence 3
    # Descendant (DL) : bande occupée = bande_mhz
    "dl_ptx_dbm": 43, "dl_gain_db": 18, "dl_pertes_db": 2, "dl_div_db": 0,
    "dl_nf_db": 7, "dl_sinr_db": 2,
    # Montant (UL) : le mobile émet sur ul_prb blocs de 180 kHz
    "ul_ptx_dbm": 23, "ul_gain_db": 18, "ul_pertes_db": 2, "ul_div_db": 3,
    "ul_prb": 10, "ul_nf_db": 3, "ul_sinr_db": 1,
}


def valider(p):
    """Lève un ValueError clair si un paramètre est invalide."""
    if p["zone_km2"] <= 0:
        raise ValueError("La surface de la zone doit être strictement positive.")
    if p["n_abonnes"] <= 0:
        raise ValueError("Le nombre d'abonnés doit être strictement positif.")
    if p["trafic_abonne_mbps"] <= 0:
        raise ValueError("Le trafic par abonné doit être strictement positif.")
    if p["bande_mhz"] <= 0:
        raise ValueError("La bande passante doit être strictement positive.")
    if p["efficacite"] <= 0:
        raise ValueError("L'efficacité spectrale doit être strictement positive.")
    if p["ul_prb"] <= 0:
        raise ValueError("Le nombre de PRB en montant doit être strictement positif.")
    if p["n_secteurs"] not in (1, 2, 3):
        raise ValueError("Le nombre de secteurs doit être 1, 2 ou 3.")


def dimensionner(**kwargs):
    p = {**PARAMS_DEFAUT, **kwargs}
    valider(p)

    # 1. Bilan de liaison
    bande_dl_hz = p["bande_mhz"] * 1e6
    bande_ul_hz = p["ul_prb"] * PRB_HZ
    s_dl = link_budget.sensibilite(bande_dl_hz, p["dl_nf_db"], p["dl_sinr_db"])
    s_ul = link_budget.sensibilite(bande_ul_hz, p["ul_nf_db"], p["ul_sinr_db"])
    mapl_dl = link_budget.mapl(p["dl_ptx_dbm"], p["dl_gain_db"], p["dl_pertes_db"],
                               p["dl_div_db"], s_dl, p["marges_db"])
    mapl_ul = link_budget.mapl(p["ul_ptx_dbm"], p["ul_gain_db"], p["ul_pertes_db"],
                               p["ul_div_db"], s_ul, p["marges_db"])
    mapl_min = min(mapl_dl, mapl_ul)  # le sens le plus faible limite

    # 2. Propagation -> rayon
    r = propagation.rayon(mapl_min, p["f_mhz"], p["hb_m"], p["hm_m"], p["cm_db"])

    # 3. Couverture
    nc = coverage.n_couv(p["zone_km2"], r, p["n_secteurs"])

    # 4. Capacité
    d_site = capacity.debit_site(p["bande_mhz"], p["efficacite"], p["n_secteurs"])
    trafic = capacity.trafic_total(p["n_abonnes"], p["trafic_abonne_mbps"])
    ncap = capacity.n_cap(trafic, d_site)

    # 5. Résultat final
    return {
        "sensibilite_dl": s_dl, "sensibilite_ul": s_ul,
        "mapl_dl": mapl_dl, "mapl_ul": mapl_ul, "mapl": mapl_min,
        "rayon_km": r,
        "surface_site_km2": coverage.surface_site(r, p["n_secteurs"]),
        "n_couv": nc,
        "debit_site_mbps": d_site, "trafic_mbps": trafic,
        "n_cap": ncap,
        "n_final": max(nc, ncap),
        "limitant": "couverture" if nc >= ncap else "capacité",
    }


if __name__ == "__main__":
    for cle, valeur in dimensionner().items():
        print(f"{cle:20s} {valeur}")
