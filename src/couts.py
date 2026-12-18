"""Coûts du projet : investissement (CAPEX) et exploitation (OPEX), en milliers d'euros (k€).

Les prix unitaires par défaut sont des hypothèses de travail à remplacer par celles du cours ou d'un devis.
"""

COUTS_DEFAUT = {
    "cout_site_base_k": 15.0,      # cabinet, alimentation, installation de l'eNodeB (par site)
    "cout_secteur_k": 5.0,         # radio + antenne (par secteur)
    "cout_genie_civil_k": 40.0,    # pylône, terrain, génie civil (par site)
    "cout_transmission_k": 10.0,   # raccordement : faisceau hertzien ou fibre (par site)
    "licence_k_par_mhz": 50.0,     # licence de spectre, une fois (par MHz de bande)
    "opex_loyer_k": 6.0,           # loyer du site (par site et par an)
    "opex_energie_k": 4.0,         # énergie (par site et par an)
    "opex_transmission_k": 3.0,    # abonnement de transmission (par site et par an)
    "opex_maintenance_pct": 5.0,   # maintenance : % du CAPEX équipements et génie civil, par an
    "horizon_ans": 5,              # durée de l'évaluation du coût total
}


def valider(c):
    for cle, v in c.items():
        if v < 0:
            raise ValueError("Les coûts ne peuvent pas être négatifs.")
    if c["horizon_ans"] < 1:
        raise ValueError("L'horizon d'évaluation doit être d'au moins 1 an.")
    if c["opex_maintenance_pct"] > 100:
        raise ValueError("La maintenance annuelle ne peut pas dépasser 100 % du CAPEX.")


def cout_site(c, n_secteurs):
    """CAPEX d'un site (k€), licence exclue."""
    return c["cout_site_base_k"] + n_secteurs * c["cout_secteur_k"] + c["cout_genie_civil_k"] + c["cout_transmission_k"]


def calculer_couts(n_sites, n_secteurs, bande_mhz, n_abonnes, hypotheses=None, sites_par_zone=None):
    """CAPEX, OPEX annuel et coût total sur l'horizon pour n_sites sites identiques."""
    c = {**COUTS_DEFAUT, **{k: v for k, v in (hypotheses or {}).items() if k in COUTS_DEFAUT}}
    valider(c)
    unitaire = cout_site(c, n_secteurs)
    equipements_gc = n_sites * unitaire
    licence = c["licence_k_par_mhz"] * bande_mhz
    capex = equipements_gc + licence
    opex_site = c["opex_loyer_k"] + c["opex_energie_k"] + c["opex_transmission_k"]
    maintenance = equipements_gc * c["opex_maintenance_pct"] / 100
    opex = n_sites * opex_site + maintenance
    horizon = c["horizon_ans"]
    total = capex + opex * horizon
    lignes = [
        {"poste": "CAPEX : eNodeB (base du site)", "quantite": n_sites, "unitaire_k": c["cout_site_base_k"], "total_k": n_sites * c["cout_site_base_k"]},
        {"poste": "CAPEX : secteurs (radio + antenne)", "quantite": n_sites * n_secteurs, "unitaire_k": c["cout_secteur_k"], "total_k": n_sites * n_secteurs * c["cout_secteur_k"]},
        {"poste": "CAPEX : génie civil et pylône", "quantite": n_sites, "unitaire_k": c["cout_genie_civil_k"], "total_k": n_sites * c["cout_genie_civil_k"]},
        {"poste": "CAPEX : transmission", "quantite": n_sites, "unitaire_k": c["cout_transmission_k"], "total_k": n_sites * c["cout_transmission_k"]},
        {"poste": "CAPEX : licence de spectre (par MHz)", "quantite": bande_mhz, "unitaire_k": c["licence_k_par_mhz"], "total_k": licence},
        {"poste": "OPEX / an : loyer, énergie, transmission", "quantite": n_sites, "unitaire_k": opex_site, "total_k": n_sites * opex_site},
        {"poste": "OPEX / an : maintenance", "quantite": c["opex_maintenance_pct"], "unitaire_k": None, "total_k": maintenance},
    ]
    zones = [{"id": zid, "n_sites": n, "capex_k": n * unitaire, "opex_an_k": n * opex_site + n * unitaire * c["opex_maintenance_pct"] / 100}
             for zid, n in (sites_par_zone or {}).items()]
    return {
        "n_sites": n_sites, "cout_site_k": unitaire, "licence_k": licence,
        "capex_k": capex, "opex_an_k": opex, "horizon_ans": horizon, "total_horizon_k": total,
        "cout_par_site_k": total / n_sites if n_sites else 0.0,
        "cout_par_abonne_eur": total * 1000 / n_abonnes if n_abonnes else 0.0,
        "lignes": lignes, "zones": zones,
    }
