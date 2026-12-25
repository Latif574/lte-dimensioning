"""Orchestration : N = max(N_couv, N_cap)."""
from src import capacity, conseils, coverage, erlang, link_budget, mcs, propagation, services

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
    # --- Compléments (les valeurs par défaut gardent le comportement de base) ---
    "type_zone": 0,              # 0 urbain, 1 suburbain, 2 rural
    "efficacite_auto": 0,        # 1 : efficacité déduite du SINR moyen (table MCS)
    "sinr_moyen_db": 10,         # SINR moyen de la cellule (si efficacite_auto = 1)
    "bord_auto": 0,              # 1 : SINR requis déduit du débit cible au bord de cellule
    "debit_dl_user_mbps": 2,     # débit cible DL par utilisateur
    "debit_ul_user_mbps": 0.5,   # débit cible UL par utilisateur
    "prb_bord_dl": 10,           # PRB alloués à l'utilisateur du bord (DL)
    "overbooking": 0,            # abonnés par utilisateur actif ; 0 = automatique
    "volume_go_mois": 0,         # volume mensuel par abonné (Go) ; 0 = non utilisé
    "part_heure_chargee": 0.07,  # part du trafic journalier en heure chargée
    "efficacite_ul": 1.0,        # efficacité spectrale moyenne en montant
    "ul_part_trafic": 0.25,      # trafic montant / trafic descendant
    "blocage_max_pct": 0,        # qualité de service : blocage maximal visé (Erlang B) en % ; 0 = non utilisé
    # --- Probabilité de couverture (shadowing log-normal) ---
    "pcov_cible_pct": 0,         # probabilité de couverture visée au bord de cellule en % ; 0 = marge fixe (comportement historique)
    "shadowing_sigma_db": 8,     # écart-type du shadowing (dB), typiquement 6 à 8 dB
    "shadowing_db": 8,           # part de marge de shadowing déjà incluse dans marges_db (pour la retirer si Pcov utilisée)
}
PARAMS_DEFAUT.update(services.parametres_defaut())   # mix de services, désactivé par défaut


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
    if p["type_zone"] not in propagation.TYPES_ZONE:
        raise ValueError("Le type de zone doit être 0 (urbain), 1 (suburbain) ou 2 (rural).")
    if p["debit_dl_user_mbps"] <= 0 or p["debit_ul_user_mbps"] <= 0:
        raise ValueError("Les débits cibles par utilisateur doivent être strictement positifs.")
    if p["prb_bord_dl"] <= 0:
        raise ValueError("Le nombre de PRB du bord de cellule doit être strictement positif.")
    if p["overbooking"] < 0:
        raise ValueError("Le facteur d'overbooking ne peut pas être négatif.")
    if p["volume_go_mois"] < 0:
        raise ValueError("Le volume mensuel ne peut pas être négatif.")
    if not 0 < p["part_heure_chargee"] <= 1:
        raise ValueError("La part du trafic en heure chargée doit être comprise entre 0 et 1.")
    if p["efficacite_ul"] <= 0:
        raise ValueError("L'efficacité spectrale en montant doit être strictement positive.")
    if p["ul_part_trafic"] < 0:
        raise ValueError("La part de trafic montant ne peut pas être négative.")
    if not 0 <= p["blocage_max_pct"] < 50:
        raise ValueError("Le blocage maximal visé doit être compris entre 0 et 50 %.")
    if not 0 <= p["pcov_cible_pct"] < 100:
        raise ValueError("La probabilité de couverture visée doit être comprise entre 0 et 100 % (exclu).")
    if p["shadowing_sigma_db"] <= 0:
        raise ValueError("L'écart-type du shadowing doit être strictement positif.")
    services.valider(p)


def dimensionner(**kwargs):
    p = {**PARAMS_DEFAUT, **kwargs}
    valider(p)

    # 0. Entrées dérivées
    trafic_mix, detail_mix = services.trafic_par_abonne(p)
    if p["mix_actif"]:      # le mix remplace le trafic unique et le volume mensuel
        trafic_abonne = trafic_mix
    elif p["volume_go_mois"] > 0:
        trafic_abonne = capacity.trafic_abonne_depuis_volume(p["volume_go_mois"], p["part_heure_chargee"])
    else:
        trafic_abonne = p["trafic_abonne_mbps"]

    if p["bord_auto"]:
        # SINR requis au bord de cellule = celui qui permet le débit cible sur les PRB alloués
        sinr_dl = mcs.sinr_pour_efficacite(p["debit_dl_user_mbps"] / (p["prb_bord_dl"] * PRB_HZ / 1e6))
        sinr_ul = mcs.sinr_pour_efficacite(p["debit_ul_user_mbps"] / (p["ul_prb"] * PRB_HZ / 1e6))
    else:
        sinr_dl, sinr_ul = p["dl_sinr_db"], p["ul_sinr_db"]

    if p["efficacite_auto"]:
        nom_mcs, efficacite = mcs.mcs_pour_sinr(p["sinr_moyen_db"])
    else:
        nom_mcs, efficacite = None, p["efficacite"]

    # 0b. Marge de shadowing et probabilité de couverture
    if p["pcov_cible_pct"] > 0:
        marge_shadowing = link_budget.marge_shadowing(p["pcov_cible_pct"] / 100.0, p["shadowing_sigma_db"])
        marges_effectives = p["marges_db"] - p["shadowing_db"] + marge_shadowing
    else:
        marge_shadowing = p["shadowing_db"]
        marges_effectives = p["marges_db"]
    pcov_effective = 100.0 * link_budget.probabilite_couverture(marge_shadowing, p["shadowing_sigma_db"])

    # 1. Bilan de liaison
    bande_dl_hz = p["bande_mhz"] * 1e6
    bande_ul_hz = p["ul_prb"] * PRB_HZ
    s_dl = link_budget.sensibilite(bande_dl_hz, p["dl_nf_db"], sinr_dl)
    s_ul = link_budget.sensibilite(bande_ul_hz, p["ul_nf_db"], sinr_ul)
    mapl_dl = link_budget.mapl(p["dl_ptx_dbm"], p["dl_gain_db"], p["dl_pertes_db"],
                               p["dl_div_db"], s_dl, marges_effectives)
    mapl_ul = link_budget.mapl(p["ul_ptx_dbm"], p["ul_gain_db"], p["ul_pertes_db"],
                               p["ul_div_db"], s_ul, marges_effectives)
    mapl_min = min(mapl_dl, mapl_ul)  # le sens le plus faible limite

    # 2. Propagation -> rayon
    k, b = propagation.constantes(p["f_mhz"], p["hb_m"], p["hm_m"], p["cm_db"], p["type_zone"])
    r = 10 ** ((mapl_min - k) / b)

    # 3. Couverture
    nc = coverage.n_couv(p["zone_km2"], r, p["n_secteurs"])

    # 4. Capacité descendante
    d_cell = capacity.debit_cellule(p["bande_mhz"], efficacite)
    d_site = capacity.debit_site(p["bande_mhz"], efficacite, p["n_secteurs"])
    trafic = capacity.trafic_total(p["n_abonnes"], trafic_abonne)
    ncap_trafic = capacity.n_cap(trafic, d_site)

    users_cell = capacity.utilisateurs_par_cellule(d_cell, p["debit_dl_user_mbps"])
    overbooking = p["overbooking"] if p["overbooking"] > 0 else p["debit_dl_user_mbps"] / trafic_abonne
    abonnes_cellule = users_cell * overbooking
    ncap_users = capacity.ceil_propre(p["n_abonnes"] / (abonnes_cellule * p["n_secteurs"]))
    ncap_dl = max(ncap_trafic, ncap_users) if p["overbooking"] > 0 else ncap_trafic

    # 5. Capacité montante
    d_cell_ul = capacity.debit_cellule(p["bande_mhz"], p["efficacite_ul"])
    d_site_ul = p["n_secteurs"] * d_cell_ul
    trafic_ul = trafic * p["ul_part_trafic"]
    ncap_ul = capacity.ceil_propre(trafic_ul / d_site_ul)
    ncap = max(ncap_dl, ncap_ul)

    # 5b. Qualité de service : une cellule sert au plus `slots` utilisateurs à la fois au débit cible ;
    # un abonné est actif avec la probabilité 1/overbooking ; la probabilité qu'aucun « canal » ne soit libre est donnée par Erlang B.
    slots = int(users_cell)
    activite = 1 / overbooking
    cible = p["blocage_max_pct"] / 100
    n_qos = None
    if cible > 0:
        if slots < 1:
            raise ValueError("La cellule ne peut pas servir un utilisateur au débit cible : augmentez la bande ou baissez le débit cible.")
        a_max = erlang.trafic_max(slots, cible)      # trafic offert maximal par cellule pour respecter le blocage visé
        n_qos = capacity.ceil_propre(p["n_abonnes"] * activite / (a_max * p["n_secteurs"]))
        ncap = max(ncap, n_qos)
    n_final = max(nc, ncap)
    charge_erl = p["n_abonnes"] / (n_final * p["n_secteurs"]) * activite
    blocage = erlang.erlang_b(slots, charge_erl) if slots >= 1 else 1.0
    eff_bord_dl, eff_bord_ul = mcs.efficacite_pour_sinr(sinr_dl), mcs.efficacite_pour_sinr(sinr_ul)
    debit_bord_dl = p["prb_bord_dl"] * PRB_HZ / 1e6 * eff_bord_dl
    debit_bord_ul = p["ul_prb"] * PRB_HZ / 1e6 * eff_bord_ul

    # 6. Résultat final
    resultat = {
        "sensibilite_dl": s_dl, "sensibilite_ul": s_ul,
        "mapl_dl": mapl_dl, "mapl_ul": mapl_ul, "mapl": mapl_min,
        "sinr_dl_utilise": sinr_dl, "sinr_ul_utilise": sinr_ul,
        "modele": propagation.modele(p["f_mhz"]),
        "k": k, "b": b, "a_hm": propagation.a_hm(p["f_mhz"], p["hm_m"]),
        "correction_zone_db": propagation.correction_zone(p["f_mhz"], p["type_zone"]),
        "marge_shadowing_db": marge_shadowing, "marges_effectives_db": marges_effectives,
        "pcov_pct": pcov_effective, "pcov_cible_pct": p["pcov_cible_pct"], "shadowing_sigma_db": p["shadowing_sigma_db"],
        "cm_utilise": p["cm_db"] if p["type_zone"] == 0 else 0,
        "rayon_km": r,
        "surface_site_km2": coverage.surface_site(r, p["n_secteurs"]),
        "n_couv": nc,
        "efficacite_utilisee": efficacite, "mcs": nom_mcs,
        "trafic_abonne_utilise_mbps": trafic_abonne,
        "mix_actif": p["mix_actif"],
        "services": detail_mix if p["mix_actif"] else [],
        "debit_cellule_mbps": d_cell,
        "debit_site_mbps": d_site, "trafic_mbps": trafic,
        "users_simultanes_cellule": users_cell,
        "overbooking_utilise": overbooking,
        "abonnes_par_cellule": abonnes_cellule,
        "n_cap_trafic": ncap_trafic, "n_cap_utilisateurs": ncap_users,
        "n_cap_dl": ncap_dl,
        "debit_cellule_ul_mbps": d_cell_ul, "debit_site_ul_mbps": d_site_ul,
        "trafic_ul_mbps": trafic_ul, "n_cap_ul": ncap_ul,
        "n_cap": ncap,
        "qos_slots": slots, "qos_activite": activite, "qos_charge_erl": charge_erl,
        "qos_charge_pct": 100 * charge_erl / slots if slots else 100.0, "qos_blocage_pct": 100 * blocage,
        "qos_cible_pct": p["blocage_max_pct"], "qos_n_sites": n_qos,
        "qos_ok": (blocage <= cible + 1e-12) if cible > 0 else None,
        "debit_bord_dl_mbps": debit_bord_dl, "debit_bord_ul_mbps": debit_bord_ul,
        "bord_dl_ok": debit_bord_dl >= p["debit_dl_user_mbps"] - 1e-9, "bord_ul_ok": debit_bord_ul >= p["debit_ul_user_mbps"] - 1e-9,
        "limitant_capacite": "montant" if ncap_ul > ncap_dl else "descendant",
        "n_final": n_final,
        "limitant": "couverture" if nc >= ncap else "capacité",
    }
    # 7. Interprétation et conseils actionnables pour l'utilisateur
    resultat["conseils"] = conseils.conseils(resultat, p)
    if p["mix_actif"]:
        dominant = max(detail_mix, key=lambda s: s["trafic_mbps"])
        resultat["conseils"].append({"niveau": "info", "texte": (
            f"Mix de services : « {dominant['nom']} » domine avec {dominant['poids_pct']:.0f} % du trafic par abonné.")})
    return resultat


if __name__ == "__main__":
    r = dimensionner()
    for cle, valeur in r.items():
        if cle != "conseils":
            print(f"{cle:28s} {valeur}")
    print("\nConseils :")
    for c in r["conseils"]:
        marque = "(!)" if c["niveau"] == "attention" else " -"
        print(f"  {marque} {c['texte']}")
