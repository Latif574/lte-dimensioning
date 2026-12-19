"""Export Excel du projet entier (nécessite : pip install openpyxl)."""
import io
from datetime import datetime

from src.rapport import LABELS
from src.rapport_projet import ZONE_SEULEMENT, _nom_zone


def _importer():
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill
        from openpyxl.utils import get_column_letter
    except ImportError as erreur:
        raise RuntimeError("Le module openpyxl est requis : pip install openpyxl") from erreur
    return Workbook, Alignment, Font, PatternFill, get_column_letter


def build_xlsx(nom_projet, zones_entree, calcul, morphologies=None):
    Workbook, Alignment, Font, PatternFill, lettre = _importer()
    morph = morphologies or {}
    wb = Workbook()
    entete = PatternFill("solid", fgColor="1F4E79")

    def feuille(titre, colonnes, lignes, largeurs=None, premiere=False):
        ws = wb.active if premiere else wb.create_sheet()
        ws.title = titre
        ws.append(colonnes)
        for cell in ws[1]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = entete
            cell.alignment = Alignment(wrap_text=True, vertical="top")
        for l in lignes:
            ws.append(l)
        for i, col in enumerate(colonnes, start=1):
            ws.column_dimensions[lettre(i)].width = (largeurs or {}).get(i, max(14, min(48, len(str(col)) + 4)))
        ws.freeze_panes = "A2"
        return ws

    total = calcul["total"]
    ok = [z for z in calcul["zones"] if z["ok"]]

    resume = [["Projet", nom_projet], ["Édité le", datetime.now().strftime("%d/%m/%Y %H:%M")], ["Zones calculées", f"{total['n_zones_ok']} sur {total['n_zones']}"],
              ["Surface totale (km²)", total["surface_km2"]], ["Abonnés", total["n_abonnes"]], ["Sites - couverture", total["n_couv"]],
              ["Sites - capacité", total["n_cap"]], ["Sites - total", total["n_final"]]]
    c = calcul.get("couts")
    if c and "capex_k" in c:
        resume += [["CAPEX (k€)", c["capex_k"]], ["OPEX annuel (k€)", c["opex_an_k"]], [f"Coût total sur {c['horizon_ans']} an(s) (k€)", c["total_horizon_k"]]]
    ws = feuille("Résumé", ["Grandeur", "Valeur"], resume, {1: 38, 2: 28}, premiere=True)
    ws["B2"].alignment = Alignment(horizontal="left")

    lignes = []
    for z in calcul["zones"]:
        ze = next((x for x in zones_entree if str(x.get("id")) == z["id"]), {})
        lib = morph.get(ze.get("morphologie"), {}).get("libelle", ze.get("morphologie", ""))
        nom = _nom_zone(zones_entree, z["id"])
        if z["ok"]:
            r = z["res"]
            propres = ", ".join(LABELS.get(k, (k, ""))[0] for k in r.get("surcharges", []))
            lignes.append([nom, lib, r["params"]["zone_km2"], r["params"]["n_abonnes"], round(r["mapl"], 2), round(r["rayon_km"], 4),
                           r["n_couv"], r["n_cap"], r["n_final"], r["limitant"], propres])
        else:
            lignes.append([nom, lib, None, None, None, None, None, None, None, "Erreur : " + z["erreur"], ""])
    lignes.append(["Total", "", total["surface_km2"], total["n_abonnes"], None, None, total["n_couv"], total["n_cap"], total["n_final"], "", ""])
    feuille("Zones", ["Zone", "Morphologie", "Surface (km²)", "Abonnés", "MAPL (dB)", "Rayon (km)", "Sites couverture", "Sites capacité", "Sites total", "Limité par", "Paramètres propres à la zone"], lignes,
            {1: 26, 2: 16, 10: 28, 11: 44})

    feuille("Bilan de liaison", ["Zone", "Sensibilité DL (dBm)", "Sensibilité UL (dBm)", "SINR DL (dB)", "SINR UL (dB)", "MAPL DL (dB)", "MAPL UL (dB)", "MAPL retenu (dB)", "K", "B", "Rayon (km)", "Surface d'un site (km²)"],
            [[_nom_zone(zones_entree, z["id"]), round(z["res"]["sensibilite_dl"], 2), round(z["res"]["sensibilite_ul"], 2), z["res"]["sinr_dl_utilise"], z["res"]["sinr_ul_utilise"],
              round(z["res"]["mapl_dl"], 2), round(z["res"]["mapl_ul"], 2), round(z["res"]["mapl"], 2), round(z["res"]["k"], 3), round(z["res"]["b"], 3),
              round(z["res"]["rayon_km"], 4), round(z["res"]["surface_site_km2"], 4)] for z in ok], {1: 26})

    feuille("Capacité", ["Zone", "Débit cellule (Mbit/s)", "Débit site (Mbit/s)", "Trafic demandé (Mbit/s)", "Sites trafic DL", "Sites utilisateurs DL", "Sites capacité DL", "Sites capacité UL", "Sites capacité"],
            [[_nom_zone(zones_entree, z["id"]), z["res"]["debit_cellule_mbps"], z["res"]["debit_site_mbps"], z["res"]["trafic_mbps"], z["res"]["n_cap_trafic"],
              z["res"]["n_cap_utilisateurs"], z["res"]["n_cap_dl"], z["res"]["n_cap_ul"], z["res"]["n_cap"]] for z in ok], {1: 26})

    if c and "lignes" in c:
        l2 = [[l["poste"], l["quantite"], l["unitaire_k"], l["total_k"]] for l in c["lignes"]]
        l2 += [["CAPEX total", None, None, c["capex_k"]], ["OPEX annuel", None, None, c["opex_an_k"]],
               [f"Coût total sur {c['horizon_ans']} an(s)", None, None, c["total_horizon_k"]],
               ["Coût total par site (k€)", None, None, c["cout_par_site_k"]], ["Coût total par abonné (€)", None, None, c["cout_par_abonne_eur"]]]
        feuille("Coûts", ["Poste", "Quantité", "Prix unitaire (k€)", "Total (k€)"], l2, {1: 44})
    f = calcul.get("frequences")
    if f and "options" in f:
        feuille("Fréquences", ["Motif K", "Spectre requis (MHz)", "Distance D/R", "C/I indicatif (dB)", "Cellules par groupe", "Spectre suffisant", "C/I >= SINR moyen", "Motif choisi"],
                [[o["motif"], o["bande_requise_mhz"], round(o["d_sur_r"], 3), round(o["ci_db"], 2), o["cellules_par_groupe"],
                  "oui" if o["faisable"] else "non", "oui" if o["ci_suffisant"] else "non", "oui" if o["choisi"] else ""] for o in f["options"]])
    if ok:
        p0 = ok[0]["res"]["params"]
        feuille("Paramètres radio", ["Paramètre", "Unité"] + [_nom_zone(zones_entree, z["id"]) for z in ok],
                [[lib, unite] + [z["res"]["params"].get(cle) for z in ok] for cle, (lib, unite) in LABELS.items() if cle in p0 and cle not in ZONE_SEULEMENT], {1: 46})
    tampon = io.BytesIO()
    wb.save(tampon)
    return tampon.getvalue()
