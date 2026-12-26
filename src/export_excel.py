"""Export Excel du projet entier (nécessite : pip install openpyxl).

Feuilles : Résumé, Zones, Bilan de liaison, Capacité, Coûts (avec formules : changer un prix met à jour les totaux),
Fréquences, Paramètres radio. Des graphiques Excel natifs illustrent les sites par zone et la répartition du CAPEX.
"""
import io
from datetime import datetime

from src.rapport import LABELS
from src.rapport_projet import ZONE_SEULEMENT, _nom_zone

BLEU, BLEU_CLAIR, ORANGE, VERT_CLAIR, ROUGE_CLAIR, GRIS = "1F4E79", "EAF1F8", "F59E0B", "D1FAE5", "FEE2E2", "64748B"
FMT_ENTIER, FMT_1, FMT_2, FMT_3, FMT_K = "#,##0", "#,##0.0", "#,##0.00", "#,##0.000", '#,##0.0" M FCFA"'


def _importer():
    try:
        from openpyxl import Workbook
        from openpyxl.chart import BarChart, PieChart, Reference
        from openpyxl.chart.label import DataLabelList
        from openpyxl.formatting.rule import CellIsRule, DataBarRule, FormulaRule
        from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
        from openpyxl.utils import get_column_letter
    except ImportError as erreur:
        raise RuntimeError("Le module openpyxl est requis : pip install openpyxl") from erreur
    return locals()


def build_xlsx(nom_projet, zones_entree, calcul, morphologies=None, comparaison=None):
    m = _importer()
    Workbook, Alignment, Border, Font, PatternFill, Side = m["Workbook"], m["Alignment"], m["Border"], m["Font"], m["PatternFill"], m["Side"]
    lettre, BarChart, PieChart, Reference = m["get_column_letter"], m["BarChart"], m["PieChart"], m["Reference"]
    CellIsRule, DataBarRule, FormulaRule, DataLabelList = m["CellIsRule"], m["DataBarRule"], m["FormulaRule"], m["DataLabelList"]
    morph = morphologies or {}
    wb = Workbook()
    wb.remove(wb.active)
    fond_entete = PatternFill("solid", fgColor=BLEU)
    fond_clair = PatternFill("solid", fgColor=BLEU_CLAIR)
    fond_total = PatternFill("solid", fgColor="DCE8F4")
    trait = Side(style="thin", color="C9D4E2")
    bordure = Border(bottom=trait)
    total = calcul["total"]
    ok = [z for z in calcul["zones"] if z["ok"]]
    couts, freq = calcul.get("couts"), calcul.get("frequences")

    def nouvelle(titre, premiere=False):
        ws = wb.active if premiere else wb.create_sheet()
        ws.title = titre
        ws.sheet_view.showGridLines = False
        ws.page_setup.orientation = "landscape"
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        return ws

    def titre(ws, texte, sous=""):
        ws["A1"] = texte
        ws["A1"].font = Font(name="Calibri", size=16, bold=True, color=BLEU)
        if sous:
            ws["A2"] = sous
            ws["A2"].font = Font(name="Calibri", size=10, italic=True, color=GRIS)
        ws.row_dimensions[1].height = 24

    def entete(ws, ligne, colonnes, largeurs=None):
        for i, nom in enumerate(colonnes, start=1):
            c = ws.cell(row=ligne, column=i, value=nom)
            c.font, c.fill = Font(bold=True, color="FFFFFF"), fond_entete
            c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center" if i > 1 else "left")
            ws.column_dimensions[lettre(i)].width = (largeurs or {}).get(i, max(13, min(40, len(str(nom)) + 3)))
        ws.row_dimensions[ligne].height = 32

    def corps(ws, ligne, valeurs, formats=None, gras=False, fond=None):
        for i, v in enumerate(valeurs, start=1):
            c = ws.cell(row=ligne, column=i, value=v)
            c.border = bordure
            if gras:
                c.font = Font(bold=True)
            if fond:
                c.fill = fond
            if formats and i in formats and v is not None:
                c.number_format = formats[i]
            if i > 1:
                c.alignment = Alignment(horizontal="right" if isinstance(v, (int, float)) or (isinstance(v, str) and v.startswith("=")) else "left")

    # ------------------------------------------------------------------ Zones (créée d'abord : le résumé y fait référence)
    ws_z = nouvelle("Zones")
    titre(ws_z, "Résultats par zone", "Le nombre de sites retenu est le plus grand des deux (couverture, capacité) ; le total additionne les zones.")
    cols = ["Zone", "Morphologie", "Surface (km²)", "Abonnés", "MAPL (dB)", "Rayon (km)", "Sites couverture", "Sites capacité", "Sites total", "Limité par", "Paramètres propres à la zone"]
    entete(ws_z, 4, cols, {1: 26, 2: 16, 10: 16, 11: 46})
    ligne = 5
    premiere_zone = ligne
    for z in calcul["zones"]:
        ze = next((x for x in zones_entree if str(x.get("id")) == z["id"]), {})
        lib = morph.get(ze.get("morphologie"), {}).get("libelle", ze.get("morphologie", ""))
        nom = _nom_zone(zones_entree, z["id"])
        if z["ok"]:
            r = z["res"]
            propres = ", ".join(LABELS.get(k, (k, ""))[0] for k in r.get("surcharges", []))
            corps(ws_z, ligne, [nom, lib, r["params"]["zone_km2"], r["params"]["n_abonnes"], round(r["mapl"], 2), round(r["rayon_km"], 4), r["n_couv"], r["n_cap"],
                                f"=MAX(G{ligne}:H{ligne})", r["limitant"], propres],
                  {3: FMT_2, 4: FMT_ENTIER, 5: FMT_1, 6: FMT_3, 7: FMT_ENTIER, 8: FMT_ENTIER, 9: FMT_ENTIER})
        else:
            corps(ws_z, ligne, [nom, lib, None, None, None, None, None, None, None, "Erreur : " + z["erreur"], ""])
        ligne += 1
    derniere_zone = ligne - 1
    corps(ws_z, ligne, ["Total", "", f"=SUM(C{premiere_zone}:C{derniere_zone})", f"=SUM(D{premiere_zone}:D{derniere_zone})", None, None, f"=SUM(G{premiere_zone}:G{derniere_zone})",
                        f"=SUM(H{premiere_zone}:H{derniere_zone})", f"=SUM(I{premiere_zone}:I{derniere_zone})", "", ""],
          {3: FMT_2, 4: FMT_ENTIER, 7: FMT_ENTIER, 8: FMT_ENTIER, 9: FMT_ENTIER}, gras=True, fond=fond_total)
    ligne_total_z = ligne
    ws_z.freeze_panes = "B5"
    ws_z.conditional_formatting.add(f"I{premiere_zone}:I{derniere_zone}", DataBarRule(start_type="num", start_value=0, end_type="max", color="5B9BD5"))
    ws_z.conditional_formatting.add(f"J{premiere_zone}:J{derniere_zone}", FormulaRule(formula=[f'J{premiere_zone}="capacité"'], fill=PatternFill("solid", bgColor="FEF3C7")))
    if ok:
        graphe = BarChart()
        graphe.type, graphe.style, graphe.title = "col", 10, "Sites exigés par zone"
        graphe.y_axis.title, graphe.height, graphe.width = "Sites", 8.5, 16
        graphe.add_data(Reference(ws_z, min_col=7, max_col=8, min_row=4, max_row=derniere_zone), titles_from_data=True)
        graphe.set_categories(Reference(ws_z, min_col=1, min_row=premiere_zone, max_row=derniere_zone))
        ws_z.add_chart(graphe, f"A{ligne_total_z + 3}")

    # ------------------------------------------------------------------ Résumé
    ws = wb.create_sheet("Résumé", 0)
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width, ws.column_dimensions["B"].width, ws.column_dimensions["C"].width = 40, 22, 40
    ws["A1"] = f"Dimensionnement LTE : {nom_projet}"
    ws["A1"].font = Font(size=18, bold=True, color=BLEU)
    ws["A2"] = f"Édité le {datetime.now().strftime('%d/%m/%Y à %H:%M')} - ESP/UCAD, ingénierie des réseaux mobiles"
    ws["A2"].font = Font(size=10, italic=True, color=GRIS)
    ws.row_dimensions[1].height = 30
    entete(ws, 4, ["Indicateur", "Valeur", "Remarque"], {1: 40, 2: 22, 3: 40})
    lignes = [("Zones d'étude", f"={total['n_zones']}", FMT_ENTIER, f"{total['n_zones_ok']} calculée(s)"),
              ("Surface totale (km²)", f"=Zones!C{ligne_total_z}", FMT_1, ""), ("Abonnés", f"=Zones!D{ligne_total_z}", FMT_ENTIER, ""),
              ("Sites imposés par la couverture", f"=Zones!G{ligne_total_z}", FMT_ENTIER, "somme des zones"),
              ("Sites imposés par la capacité", f"=Zones!H{ligne_total_z}", FMT_ENTIER, "somme des zones"),
              ("Nombre de sites retenu", f"=Zones!I{ligne_total_z}", FMT_ENTIER, "maximum par zone, puis somme")]
    if couts and "capex_k" in couts:
        lignes += [("CAPEX (M FCFA)", "='Coûts'!D14", FMT_1, "investissement initial"), ("OPEX annuel (M FCFA)", "='Coûts'!D15", FMT_1, ""),
                   (f"Coût total sur {couts['horizon_ans']} an(s) (M FCFA)", "='Coûts'!D16", FMT_1, "CAPEX + horizon x OPEX")]
    if freq and "options" in freq:
        lignes += [("Motif de réutilisation K", freq["motif"], FMT_ENTIER, ""), ("Spectre requis (MHz)", freq["bande_requise_mhz"], FMT_1, f"{freq['bande_totale_mhz']:g} MHz disponibles"),
                   ("Spectre suffisant", "oui" if freq["faisable"] else "non", None, "")]
    for i, (lib, val, fmt, rem) in enumerate(lignes, start=5):
        corps(ws, i, [lib, val, rem], {2: fmt} if fmt else None)
        ws.cell(row=i, column=2).font = Font(bold=True, color=BLEU)
        ws.cell(row=i, column=3).font = Font(italic=True, color=GRIS)
    ws.cell(row=5 + len(lignes) + 1, column=1, value="Les prix et les valeurs radio par défaut sont des hypothèses de travail.").font = Font(italic=True, color=GRIS)

    # ------------------------------------------------------------------ Bilan de liaison
    ws_b = nouvelle("Bilan de liaison")
    titre(ws_b, "Bilan de liaison par zone", "Le MAPL retenu est le plus petit des deux sens ; le rayon s'en déduit par inversion du modèle de Hata (Okumura-Hata sous 1500 MHz, COST231-Hata au-dessus).")
    entete(ws_b, 4, ["Zone", "Sensibilité DL (dBm)", "Sensibilité UL (dBm)", "SINR DL (dB)", "SINR UL (dB)", "MAPL DL (dB)", "MAPL UL (dB)", "MAPL retenu (dB)", "Sens limitant", "K", "B", "Rayon (km)", "Surface d'un site (km²)", "Fréquence (MHz)", "Modèle de propagation"], {1: 26, 9: 14, 14: 24})
    for i, z in enumerate(ok, start=5):
        r = z["res"]
        corps(ws_b, i, [_nom_zone(zones_entree, z["id"]), round(r["sensibilite_dl"], 2), round(r["sensibilite_ul"], 2), r["sinr_dl_utilise"], r["sinr_ul_utilise"], round(r["mapl_dl"], 2), round(r["mapl_ul"], 2),
                        f"=MIN(F{i}:G{i})", f'=IF(G{i}<=F{i},"montant","descendant")', round(r["k"], 3), round(r["b"], 3), round(r["rayon_km"], 4), round(r["surface_site_km2"], 4), r["params"]["f_mhz"], r.get("modele", "COST231-Hata")],
              {2: FMT_1, 3: FMT_1, 4: FMT_1, 5: FMT_1, 6: FMT_1, 7: FMT_1, 8: FMT_1, 10: FMT_2, 11: FMT_2, 12: FMT_3, 13: FMT_3})
    ws_b.freeze_panes = "B5"

    # ------------------------------------------------------------------ Capacité
    ws_c = nouvelle("Capacité")
    titre(ws_c, "Capacité par zone", "Débit d'un site = secteurs x bande x efficacité spectrale ; le trafic est celui de l'heure chargée.")
    entete(ws_c, 4, ["Zone", "Débit cellule (Mbit/s)", "Débit site (Mbit/s)", "Trafic demandé (Mbit/s)", "Sites trafic DL", "Sites utilisateurs DL", "Sites capacité DL", "Sites capacité UL", "Sites capacité", "Charge à la capacité retenue"], {1: 26})
    for i, z in enumerate(ok, start=5):
        r = z["res"]
        corps(ws_c, i, [_nom_zone(zones_entree, z["id"]), r["debit_cellule_mbps"], r["debit_site_mbps"], r["trafic_mbps"], r["n_cap_trafic"], r["n_cap_utilisateurs"], r["n_cap_dl"], r["n_cap_ul"],
                        f"=MAX(G{i}:H{i})", f"=D{i}/(I{i}*C{i})"],
              {2: FMT_1, 3: FMT_1, 4: FMT_ENTIER, 5: FMT_ENTIER, 6: FMT_ENTIER, 7: FMT_ENTIER, 8: FMT_ENTIER, 9: FMT_ENTIER, 10: "0%"})
    ws_c.freeze_panes = "B5"

    # ------------------------------------------------------------------ Qualité de service
    ws_q = nouvelle("Qualité de service")
    titre(ws_q, "Qualité de service par zone", "Blocage d'Erlang B sur les utilisateurs simultanés d'une cellule ; le critère « blocage maximal visé » (0 = non utilisé) peut imposer des sites.")
    entete(ws_q, 4, ["Zone", "Utilisateurs simultanés", "Activité d'un abonné", "Charge offerte (Erl)", "Charge de la cellule", "Blocage (%)", "Blocage visé (%)", "Sites exigés par la QoS",
                     "Débit au bord DL (Mbit/s)", "Cible DL (Mbit/s)", "Débit au bord UL (Mbit/s)", "Cible UL (Mbit/s)"], {1: 26})
    for i, z in enumerate(ok, start=5):
        r, p = z["res"], z["res"]["params"]
        corps(ws_q, i, [_nom_zone(zones_entree, z["id"]), r["qos_slots"], r["qos_activite"], round(r["qos_charge_erl"], 3), f"=D{i}/B{i}", round(r["qos_blocage_pct"], 3),
                        r["qos_cible_pct"] if r["qos_cible_pct"] > 0 else "non utilisé", r["qos_n_sites"] if r["qos_n_sites"] else "-",
                        round(r["debit_bord_dl_mbps"], 3), p["debit_dl_user_mbps"], round(r["debit_bord_ul_mbps"], 3), p["debit_ul_user_mbps"]],
              {2: FMT_ENTIER, 3: "0.0%", 4: FMT_2, 5: "0%", 6: FMT_2, 9: FMT_2, 10: FMT_1, 11: FMT_2, 12: FMT_1})
    if ok:
        fin_q = 4 + len(ok)
        ws_q.conditional_formatting.add(f"E5:E{fin_q}", CellIsRule(operator="greaterThanOrEqual", formula=["1"], fill=PatternFill("solid", bgColor=ROUGE_CLAIR)))
        ws_q.conditional_formatting.add(f"I5:I{fin_q}", FormulaRule(formula=["I5<J5"], fill=PatternFill("solid", bgColor="FEF3C7")))
        ws_q.conditional_formatting.add(f"K5:K{fin_q}", FormulaRule(formula=["K5<L5"], fill=PatternFill("solid", bgColor="FEF3C7")))
    ws_q.freeze_panes = "B5"

    # ------------------------------------------------------------------ Coûts (formules)
    if couts and "lignes" in couts:
        ws_k = nouvelle("Coûts")
        titre(ws_k, "Coûts du projet (M FCFA)", "Cellules bleues = prix modifiables : les totaux se recalculent dans Excel.")
        entete(ws_k, 4, ["Poste", "Quantité", "Prix unitaire (M FCFA)", "Total (M FCFA)"], {1: 46, 2: 14, 3: 20, 4: 16})
        sites = couts["n_sites"]
        lg = {l["poste"]: l for l in couts["lignes"]}
        cap = [l for l in couts["lignes"] if l["poste"].startswith("CAPEX")]
        entree = Font(color="0000FF")
        r0 = 5
        for i, l in enumerate(cap, start=r0):
            corps(ws_k, i, [l["poste"], l["quantite"], l["unitaire_k"], f"=B{i}*C{i}"], {2: FMT_ENTIER, 3: FMT_2, 4: FMT_1})
            ws_k.cell(row=i, column=2).font = ws_k.cell(row=i, column=3).font = entree
        fin_capex = r0 + len(cap) - 1                                    # dernière ligne CAPEX (licence)
        i_loyer, i_maint = fin_capex + 1, fin_capex + 2
        loyer = next(l for l in couts["lignes"] if l["poste"].startswith("OPEX / an : loyer"))
        maint = next(l for l in couts["lignes"] if l["poste"].startswith("OPEX / an : maintenance"))
        corps(ws_k, i_loyer, [loyer["poste"], loyer["quantite"], loyer["unitaire_k"], f"=B{i_loyer}*C{i_loyer}"], {2: FMT_ENTIER, 3: FMT_2, 4: FMT_1})
        corps(ws_k, i_maint, ["OPEX / an : maintenance (% du CAPEX équipements et génie civil)", maint["quantite"], None, f"=B{i_maint}/100*SUM(D{r0}:D{fin_capex - 1})"], {2: FMT_1, 4: FMT_1})
        ws_k.cell(row=i_loyer, column=2).font = ws_k.cell(row=i_loyer, column=3).font = entree
        ws_k.cell(row=i_maint, column=2).font = entree
        # totaux à emplacement fixe (référencés par la feuille Résumé : D14, D15, D16)
        assert i_maint < 13, "mise en page des coûts inattendue"
        corps(ws_k, 13, ["Horizon d'évaluation (ans)", couts["horizon_ans"], None, None], {2: FMT_ENTIER})
        ws_k.cell(row=13, column=2).font = entree
        corps(ws_k, 14, ["CAPEX total", None, None, f"=SUM(D{r0}:D{fin_capex})"], {4: FMT_1}, gras=True, fond=fond_total)
        corps(ws_k, 15, ["OPEX annuel", None, None, f"=D{i_loyer}+D{i_maint}"], {4: FMT_1}, gras=True, fond=fond_total)
        corps(ws_k, 16, ["Coût total sur l'horizon", None, "CAPEX + horizon x OPEX", f"=D14+B13*D15"], {4: FMT_1}, gras=True, fond=fond_total)
        corps(ws_k, 17, ["Coût total par site (M FCFA)", None, None, f"=D16/{sites}"], {4: FMT_1})
        corps(ws_k, 18, ["Coût total par abonné (FCFA)", None, None, f"=D16*1000000/{total['n_abonnes']}"], {4: FMT_ENTIER})
        graphe = PieChart()
        graphe.title, graphe.height, graphe.width = "Répartition du CAPEX", 9.5, 15
        graphe.add_data(Reference(ws_k, min_col=4, min_row=r0, max_row=fin_capex))
        graphe.set_categories(Reference(ws_k, min_col=1, min_row=r0, max_row=fin_capex))
        graphe.dataLabels = DataLabelList()                 # uniquement le pourcentage dans la part ; les noms sont dans la légende
        graphe.dataLabels.showPercent = True
        for drapeau in ("showVal", "showCatName", "showSerName", "showLegendKey", "showLeaderLines"):
            setattr(graphe.dataLabels, drapeau, False)
        graphe.legend.position = "b"
        ws_k.add_chart(graphe, "F4")
        ws_k.column_dimensions["E"].width = 3
        if len(couts["zones"]) > 1:
            ws_k.cell(row=21, column=1, value="Par zone").font = Font(bold=True, color=BLEU)
            entete(ws_k, 22, ["Zone", "Sites", "CAPEX (M FCFA)", "OPEX annuel (M FCFA)"])
            for i, zc in enumerate(couts["zones"], start=23):
                corps(ws_k, i, [_nom_zone(zones_entree, zc["id"]), zc["n_sites"], round(zc["capex_k"], 2), round(zc["opex_an_k"], 2)], {2: FMT_ENTIER, 3: FMT_1, 4: FMT_1})

    # ------------------------------------------------------------------ Scénarios
    if comparaison and len(comparaison["scenarios"]) > 1:
        sc = comparaison["scenarios"]
        ws_s = nouvelle("Scénarios")
        titre(ws_s, "Comparaison de scénarios", "Les valeurs imposées par un scénario s'appliquent à toutes les zones ; les écarts sont mesurés par rapport au projet actuel (colonne B).")
        entete(ws_s, 4, ["Indicateur"] + [s["nom"] for s in sc], {1: 30, **{i: 22 for i in range(2, 3 + len(sc))}})
        def val(s, f, defaut="-"):
            return f(s) if s.get("ok") else defaut
        def libelle_modifs(m):
            if not m:
                return "-"
            return "; ".join(f"abonnés {v:+g} %" if k == "croissance_abonnes_pct" else f"{LABELS.get(k, (k, ''))[0]} = {v:g}" for k, v in m.items())
        lignes_s = [("Modifications", [libelle_modifs(s["modifs"]) for s in sc], None),
                    ("Sites (couverture)", [val(s, lambda s: s["total"]["n_couv"]) for s in sc], FMT_ENTIER),
                    ("Sites (capacité)", [val(s, lambda s: s["total"]["n_cap"]) for s in sc], FMT_ENTIER),
                    ("Sites retenus", [val(s, lambda s: s["total"]["n_final"]) for s in sc], FMT_ENTIER),
                    ("CAPEX (M FCFA)", [val(s, lambda s: s["couts"]["capex_k"] if s.get("couts") else "-") for s in sc], FMT_1),
                    ("OPEX annuel (M FCFA)", [val(s, lambda s: s["couts"]["opex_an_k"] if s.get("couts") else "-") for s in sc], FMT_1),
                    ("Coût total sur l'horizon (M FCFA)", [val(s, lambda s: s["couts"]["total_horizon_k"] if s.get("couts") else "-") for s in sc], FMT_1),
                    ("Coût par abonné (FCFA)", [val(s, lambda s: s["couts"]["cout_par_abonne_fcfa"] if s.get("couts") else "-") for s in sc], FMT_ENTIER),
                    ("Spectre requis (MHz)", [val(s, lambda s: s["spectre"]["bande_requise_mhz"] if s.get("spectre") else "-") for s in sc], FMT_1)]
        for i, (lib, valeurs, fmt) in enumerate(lignes_s, start=5):
            corps(ws_s, i, [lib] + valeurs, {k: fmt for k in range(2, 2 + len(sc))} if fmt else None)
        ligne_ecart = 5 + len(lignes_s)
        for rang, (lib, ligne_src) in enumerate([("Écart des sites retenus (%)", 8), ("Écart du coût total (%)", 11)]):
            valeurs = [None] + [f'=IF(AND(ISNUMBER({lettre(c)}{ligne_src}),ISNUMBER($B{ligne_src}),$B{ligne_src}<>0),{lettre(c)}{ligne_src}/$B{ligne_src}-1,"-")' for c in range(3, 2 + len(sc))]
            corps(ws_s, ligne_ecart + rang, [lib, None] + valeurs[1:], {k: "+0%;-0%;0%" for k in range(3, 2 + len(sc))})
        for s in sc:
            if not s.get("ok"):
                ws_s.cell(row=ligne_ecart + 3, column=1, value="Erreurs").font = Font(bold=True, color="B91C1C")
                break
        for k, s in enumerate(sc):
            if not s.get("ok"):
                ws_s.cell(row=ligne_ecart + 3, column=2 + k, value=s.get("erreur", "")).font = Font(color="B91C1C")
        graphe = BarChart()
        graphe.type, graphe.style, graphe.title = "col", 10, "Sites retenus par scénario"
        graphe.height, graphe.width = 8.5, 16
        graphe.add_data(Reference(ws_s, min_col=2, max_col=1 + len(sc), min_row=8, max_row=8), from_rows=True, titles_from_data=False)
        graphe.set_categories(Reference(ws_s, min_col=2, max_col=1 + len(sc), min_row=4, max_row=4))
        graphe.legend = None
        ws_s.add_chart(graphe, f"A{ligne_ecart + 6}")
        ws_s.freeze_panes = "B5"

    # ------------------------------------------------------------------ Fréquences
    if freq and "options" in freq:
        ws_f = nouvelle("Fréquences")
        titre(ws_f, "Répartition des fréquences", f"Spectre disponible : {freq['bande_totale_mhz']:g} MHz ; bande d'un canal : {freq['bande_canal_mhz']:g} MHz ; {freq['n_cellules']} cellules.")
        entete(ws_f, 4, ["Motif K", "Spectre requis (MHz)", "Distance D/R", "C/I indicatif (dB)", "Cellules par groupe", "Spectre suffisant", "C/I >= SINR moyen", "Motif choisi"], {1: 12})
        for i, o in enumerate(freq["options"], start=5):
            corps(ws_f, i, [o["motif"], f"=A{i}*{freq['bande_canal_mhz']:g}", round(o["d_sur_r"], 3), round(o["ci_db"], 2), o["cellules_par_groupe"],
                            f'=IF(B{i}<={freq["bande_totale_mhz"]:g},"oui","non")', "oui" if o["ci_suffisant"] else "non", "oui" if o["choisi"] else ""],
                  {1: FMT_ENTIER, 2: FMT_1, 3: FMT_2, 4: FMT_1, 5: FMT_ENTIER})
        fin = 4 + len(freq["options"])
        ws_f.conditional_formatting.add(f"F5:F{fin}", CellIsRule(operator="equal", formula=['"oui"'], fill=PatternFill("solid", bgColor=VERT_CLAIR)))
        ws_f.conditional_formatting.add(f"F5:F{fin}", CellIsRule(operator="equal", formula=['"non"'], fill=PatternFill("solid", bgColor=ROUGE_CLAIR)))
        graphe = BarChart()
        graphe.type, graphe.style, graphe.title = "col", 10, "Spectre requis selon le motif (MHz)"
        graphe.height, graphe.width = 8.5, 16
        graphe.add_data(Reference(ws_f, min_col=2, min_row=4, max_row=fin), titles_from_data=True)
        graphe.set_categories(Reference(ws_f, min_col=1, min_row=5, max_row=fin))
        ws_f.add_chart(graphe, f"A{fin + 3}")

    # ------------------------------------------------------------------ Paramètres radio
    if ok:
        ws_p = nouvelle("Paramètres radio")
        titre(ws_p, "Paramètres radio utilisés", "Une colonne par zone : les valeurs qui diffèrent d'une zone à l'autre sont propres à ces zones.")
        entete(ws_p, 4, ["Paramètre", "Unité"] + [_nom_zone(zones_entree, z["id"]) for z in ok], {1: 48, 2: 12})
        p0 = ok[0]["res"]["params"]
        i = 5
        for cle, (lib, unite) in LABELS.items():
            if cle in p0 and cle not in ZONE_SEULEMENT:
                vals = [z["res"]["params"].get(cle) for z in ok]
                corps(ws_p, i, [lib, unite] + vals, {k: FMT_2 for k in range(3, 3 + len(ok))})
                if len(set(vals)) > 1:
                    for k in range(3, 3 + len(ok)):
                        ws_p.cell(row=i, column=k).fill = PatternFill("solid", fgColor="FFF4D6")
                i += 1
        ws_p.freeze_panes = "C5"

    tampon = io.BytesIO()
    wb.save(tampon)
    return tampon.getvalue()
