"""Cas de validation du TD (Dr FALL, ESP/UCAD) : chaque calcul est refait avec le moteur de l'outil
et comparé, quand c'est possible, à une valeur du corrigé ou de la table d'Erlang B de l'annexe du TD.

Les exercices 7 à 9 (SDCCH d'aéroport, marge de mobilité) ne sont pas traités ici.
"""
import math

from src.erlang import canaux_min, plafond, trafic_max
from src.propagation import rayon_loi_td

TS_PAR_PORTEUSE = 8          # intervalles de temps (IT) par porteuse GSM
IT_SIGNALISATION = 3         # 1 BCCH + 2 SDCCH par cellule

# Extraits de la table d'Erlang B de l'annexe du TD : {N: trafic en Erlang pour 1 % de blocage}
TABLE_1PCT = {17: 9.6516, 18: 10.437, 20: 12.031, 53: 40.602, 56: 43.315, 57: 44.222, 165: 145.97}


def _etape(libelle, formule, valeur, unite="", attendu=None, tolerance=0.0):
    ok = None
    if attendu is not None:
        ok = abs(valeur - attendu) <= tolerance
    return {"libelle": libelle, "formule": formule, "valeur": valeur, "unite": unite, "attendu": attendu, "ok": ok}


def _cas_liaison(cle, titre, pire_mobile_dbm, attendu_ul_db, attendu_r_ul_km):
    sens_ms, sens_bts, p_bts, g_bts, perte, div = -103, -104, 39, 14, 3, 5
    l_dl = -sens_ms + p_bts - perte + g_bts
    l_ul = -sens_bts + pire_mobile_dbm + div + g_bts - perte
    equilibree = abs(l_dl - l_ul) < 1e-9
    return {
        "id": cle, "titre": titre, "source": "TD partie 1 (exercice 3.1 / 3.2 du livre)",
        "enonce": f"BTS : 39 dBm, feeder 3 dB, antenne 14 dBi, sensibilité -104 dBm, diversité 5 dB. "
                  f"MS : PIRE {pire_mobile_dbm} dBm, sensibilité -103 dBm. Loi L = 137 + 35,2 log10(R).",
        "etapes": [
            _etape("Affaiblissement max. descendant L1", "103 + 39 - 3 + 14", l_dl, "dB", 153, 1e-9),
            _etape("Affaiblissement max. montant L2", f"104 + {pire_mobile_dbm} + 5 + 14 - 3", l_ul, "dB", attendu_ul_db, 1e-9),
            _etape("Rayon descendant", "10^((L1 - 137) / 35,2)", rayon_loi_td(l_dl), "km", 2.85, 0.01),
            _etape("Rayon montant", "10^((L2 - 137) / 35,2)", rayon_loi_td(l_ul), "km", attendu_r_ul_km, 0.01),
        ],
        "conclusion": "Liaison équilibrée." if equilibree else "Liaison non équilibrée : le montant limite la portée.",
    }


def _cas_trafic(cle, titre, enonce, abonnes, par_abonne, t_s, blocage=0.01):
    trafic = abonnes * par_abonne * t_s / 3600
    n = canaux_min(trafic, blocage)
    etapes = [
        _etape("Trafic à l'heure de pointe", "abonnés x appels/abonné x durée / 3600", trafic, "Erl"),
        _etape("Canaux de trafic minimum (Erlang B)", f"plus petit N avec B(N, A) <= {blocage * 100:g} %", n, "canaux"),
    ]
    for k in (n - 1, n):
        if k in TABLE_1PCT and blocage == 0.01:
            etapes.append(_etape(f"Contrôle table d'Erlang : N = {k}", "annexe du TD, colonne 1 %", trafic_max(k), "Erl", TABLE_1PCT[k], 0.01))
    return {"id": cle, "titre": titre, "source": "TD partie 2", "enonce": enonce, "etapes": etapes, "conclusion": ""}


def _cas_motif(cle, titre, enonce, trafic, frequences, motif, secteurs_par_site=1):
    porteuses = frequences // motif
    it = porteuses * TS_PAR_PORTEUSE
    tch = it - IT_SIGNALISATION
    capa = trafic_max(tch, 0.01)
    cellules = plafond(trafic / capa)
    n_min = canaux_min(trafic, 0.01)
    etapes = [
        _etape("Canaux minimum sans contrainte de fréquences", "Erlang B, blocage 1 %", n_min, "canaux"),
        _etape("Porteuses par cellule", f"{frequences} / {motif}", porteuses, ""),
        _etape("IT par cellule", f"{porteuses} x 8", it, "IT"),
        _etape("Canaux de trafic par cellule", f"{it} - 3 (BCCH + SDCCH)", tch, "TCH"),
        _etape("Trafic écoulé par cellule (1 %)", "table d'Erlang B", capa, "Erl", TABLE_1PCT.get(tch), 0.01),
        _etape("Cellules (stations de base) nécessaires", "⌈ trafic / trafic par cellule ⌉", cellules, ""),
        _etape("Canaux totaux installés", f"{cellules} x {it}", cellules * it, "IT"),
    ]
    surplus = cellules * tch - n_min
    return {"id": cle, "titre": titre, "source": "TD partie 2", "enonce": enonce, "etapes": etapes,
            "conclusion": f"Le motif de réutilisation oblige à installer {cellules * tch} canaux de trafic pour {n_min} "
                          f"strictement nécessaires ({surplus:+d}) : la granularité des cellules et la réutilisation coûtent du spectre."}


def _cas_ville():
    abonnes = 1_000_000 * 0.20
    trafic = abonnes * 0.032
    tch = (63 // 9) * TS_PAR_PORTEUSE - 3
    capa = trafic_max(tch, 0.01)
    cellules = plafond(trafic / capa)
    sites = plafond(cellules / 3)
    trafic2 = trafic * 1.2
    cellules2 = plafond(trafic2 / capa)
    sites2 = plafond(cellules2 / 3)
    return {
        "id": "td_p2_ex6", "titre": "Partie 2, exercice 6 : dimensionnement d'une ville", "source": "TD partie 2",
        "enonce": "1 million d'habitants, pénétration 20 %, 32 mErl par abonné, 63 fréquences, motif 9, blocage 1 %, "
                  "3 IT réservés par cellule (BCCH + SDCCH), sites à 3 cellules. Puis marge de mobilité de 20 %.",
        "etapes": [
            _etape("Abonnés", "1 000 000 x 20 %", abonnes, ""),
            _etape("Trafic total à l'heure de pointe", "abonnés x 0,032 Erl", trafic, "Erl", 6400, 1e-6),
            _etape("Canaux de trafic par cellule", "(63 / 9) x 8 - 3", tch, "TCH", 53, 0),
            _etape("Trafic maximal par cellule", "table d'Erlang B, 53 canaux, 1 %", capa, "Erl", TABLE_1PCT[53], 0.01),
            _etape("Cellules à prévoir", "⌈ trafic / trafic par cellule ⌉", cellules, ""),
            _etape("Sites correspondants", "⌈ cellules / 3 ⌉", sites, ""),
            _etape("Cellules avec +20 % de mobilité", "⌈ 1,2 x trafic / trafic par cellule ⌉", cellules2, ""),
            _etape("Sites avec +20 % de mobilité", "⌈ cellules / 3 ⌉", sites2, ""),
        ],
        "conclusion": "",
    }


def cas_validation():
    c4 = 500 * (0.5 * 0.80 + 0.6 * 0.65)
    c5 = 2000 * (0.8 + 0.7 * 0.75)
    cas = [
        _cas_liaison("td_p1_cas1", "Partie 1, cas 1 : liaison équilibrée", 33, 153, 2.85),
        _cas_liaison("td_p1_cas2", "Partie 1, cas 2 : liaison non équilibrée", 30, 150, 2.34),
        {"id": "td_p2_ex1", "titre": "Partie 2, exercice 1 : canaux pour 1 600 Erlangs", "source": "TD partie 2",
         "enonce": "Demande potentielle de 1 600 Erlangs, blocage 1 %.",
         "etapes": [_etape("Canaux de trafic minimum (Erlang B)", "plus petit N avec B(N, A) <= 1 %", canaux_min(1600, 0.01), "canaux")],
         "conclusion": ""},
        _cas_motif("td_p2_ex2", "Partie 2, exercice 2 : motif 3, 63 fréquences",
                   "1 600 Erlangs, blocage 1 %, 63 fréquences, motif de réutilisation 3, 1 IT BCCH et 2 IT SDCCH par cellule.", 1600, 63, 3),
        _cas_motif("td_p2_ex3", "Partie 2, exercice 3 : 50 000 abonnés, motif 9",
                   "50 000 abonnés à 50 mErlangs, blocage 1 %, 63 fréquences, motif 9.", 50_000 * 0.05, 63, 9),
        _cas_trafic("td_p2_ex4", "Partie 2, exercice 4 : canaux TCH (0,5 km²)",
                    "1 000 abonnés/km², S = 0,5 km², t = 90 s, appels entrants 0,5 (succès 0,80), sortants 0,6 (succès 0,65), blocage 1 %.",
                    500, 0.5 * 0.80 + 0.6 * 0.65, 90),
        _cas_trafic("td_p2_ex5", "Partie 2, exercice 5 : canaux TCH (5 km², part 40 %)",
                    "1 000 abonnés/km², S = 5 km², part de marché 40 %, t = 60 s, entrants 0,8 (succès non donné : pris à 1), "
                    "sortants 0,7 (succès 0,75), blocage 1 %.",
                    2000, 0.8 + 0.7 * 0.75, 60),
        _cas_ville(),
    ]
    controles = [e["ok"] for c in cas for e in c["etapes"] if e["ok"] is not None]
    return {"cas": cas, "controles": len(controles), "controles_ok": sum(1 for o in controles if o),
            "note": "Les cas 1 et 2 de la partie 1 sont comparés au corrigé. Pour la partie 2, les résultats sont recalculés "
                    "avec la loi d'Erlang B exacte et contrôlés sur la table d'Erlang de l'annexe du TD."}
