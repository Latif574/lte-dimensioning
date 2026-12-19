"""Rapport PDF du projet entier : toutes les zones, coûts, fréquences (nécessite : pip install reportlab)."""
import io
from datetime import datetime

from src.rapport import HYPOTHESES, LABELS, _importer, fr

ZONE_SEULEMENT = {"zone_km2", "n_abonnes", "marges_db", "cm_db", "type_zone"}


def _nom_zone(zones, zid):
    return next((z.get("nom") or zid for z in zones if str(z.get("id")) == zid), zid)


def build_pdf_projet(nom_projet, zones_entree, calcul, hypotheses_morphologies=None):
    """calcul : résultat de server.calculer_projet. Renvoie le PDF (octets)."""
    m = _importer()
    colors, A4, cm = m["colors"], m["A4"], m["cm"]
    Paragraph, Spacer, Table, TableStyle = m["Paragraph"], m["Spacer"], m["Table"], m["TableStyle"]
    ParagraphStyle, SimpleDocTemplate = m["ParagraphStyle"], m["SimpleDocTemplate"]
    morph = hypotheses_morphologies or {}

    bleu = colors.HexColor("#1F4E79")
    st_n = ParagraphStyle("n", fontName="Helvetica", fontSize=9.5, leading=13, spaceAfter=4)
    st_h1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=13, leading=17, spaceBefore=10, spaceAfter=5, textColor=bleu)
    st_t = ParagraphStyle("t", fontName="Helvetica-Bold", fontSize=20, leading=25, textColor=bleu, spaceAfter=2)
    st_c = ParagraphStyle("c", fontName="Helvetica", fontSize=8, leading=10)
    st_ch = ParagraphStyle("ch", parent=st_c, fontName="Helvetica-Bold", textColor=colors.white)

    def tableau(lignes, largeurs, total_derniere=False):
        data = [[Paragraph(str(c), st_ch if i == 0 else st_c) for c in l] for i, l in enumerate(lignes)]
        t = Table(data, colWidths=[w * cm for w in largeurs], repeatRows=1)
        style = [("BACKGROUND", (0, 0), (-1, 0), bleu), ("GRID", (0, 0), (-1, -1), 0.4, colors.grey), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                 ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F3F6FA")]),
                 ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]
        if total_derniere:
            style.append(("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"))
        t.setStyle(TableStyle(style))
        return t

    total = calcul["total"]
    ok = [z for z in calcul["zones"] if z["ok"]]
    h = []
    h.append(Paragraph("Rapport de dimensionnement LTE", st_t))
    h.append(Paragraph(f"Projet « {nom_projet} » - Projet 6, Ingénierie des réseaux mobiles - ESP/UCAD", st_n))
    h.append(Paragraph("Édité le " + datetime.now().strftime("%d/%m/%Y à %H:%M"), st_n))

    h.append(Paragraph("1. Synthèse par zone", st_h1))
    lignes = [["Zone", "Morphologie", "Surface (km2)", "Abonnés", "MAPL (dB)", "Rayon (km)", "Sites couv.", "Sites cap.", "Sites total", "Limité par"]]
    for z in calcul["zones"]:
        nom = _nom_zone(zones_entree, z["id"])
        ze = next((x for x in zones_entree if str(x.get("id")) == z["id"]), {})
        lib = morph.get(ze.get("morphologie"), {}).get("libelle", ze.get("morphologie", ""))
        if z["ok"]:
            r = z["res"]
            lignes.append([nom, lib, fr(r["params"]["zone_km2"], 2), fr(r["params"]["n_abonnes"], 0), fr(r["mapl"], 1), fr(r["rayon_km"], 3),
                           fr(r["n_couv"], 0), fr(r["n_cap"], 0), fr(r["n_final"], 0), r["limitant"]])
        else:
            lignes.append([nom, lib, "", "", "", "", "", "", "Erreur", z["erreur"]])
    lignes.append(["Total", "", fr(total["surface_km2"], 2), fr(total["n_abonnes"], 0), "", "", fr(total["n_couv"], 0), fr(total["n_cap"], 0), fr(total["n_final"], 0), ""])
    h.append(tableau(lignes, [2.5, 2.4, 1.6, 1.6, 1.4, 1.5, 1.4, 1.4, 1.4, 2.2], total_derniere=True))
    h.append(Spacer(1, 4))
    h.append(Paragraph("Les sites du projet sont la somme des sites de chaque zone (chaque zone arrondit vers le haut).", st_n))
    for z in ok:
        for a in z["res"].get("avertissements", []):
            h.append(Paragraph(f"Avertissement ({_nom_zone(zones_entree, z['id'])}) : {a}", st_n))

    if ok:
        h.append(Paragraph("2. Bilan de liaison et capacité par zone", st_h1))
        lignes = [["Zone", "MAPL DL", "MAPL UL", "Rayon (km)", "Surface site (km2)", "Débit site DL (Mbit/s)", "Trafic (Mbit/s)", "Sites cap. DL", "Sites cap. UL"]]
        for z in ok:
            r = z["res"]
            lignes.append([_nom_zone(zones_entree, z["id"]), fr(r["mapl_dl"], 1), fr(r["mapl_ul"], 1), fr(r["rayon_km"], 3), fr(r["surface_site_km2"], 3),
                           fr(r["debit_site_mbps"], 1), fr(r["trafic_mbps"], 1), fr(r["n_cap_dl"], 0), fr(r["n_cap_ul"], 0)])
        h.append(tableau(lignes, [2.8, 1.5, 1.5, 1.7, 2.0, 2.2, 1.9, 1.7, 1.7]))

        h.append(Paragraph("3. Paramètres radio communs", st_h1))
        p0 = ok[0]["res"]["params"]
        lignes = [["Paramètre", "Valeur", "Unité"]]
        for cle, (lib, unite) in LABELS.items():
            if cle in p0 and cle not in ZONE_SEULEMENT:
                v = p0[cle]
                lignes.append([lib, fr(v, 2 if isinstance(v, float) and not float(v).is_integer() else 0), unite])
        h.append(tableau(lignes, [8, 4, 3]))
        for z in ok:
            propres = z["res"].get("surcharges", [])
            if propres:
                detail = ", ".join(f"{LABELS.get(k, (k, ''))[0]} = {fr(z['res']['params'][k], 2 if not float(z['res']['params'][k]).is_integer() else 0)} {LABELS.get(k, ('', ''))[1]}".strip()
                                   for k in propres if k in z["res"]["params"])
                h.append(Paragraph(f"Paramètres propres à la zone « {_nom_zone(zones_entree, z['id'])} » : {detail}.", st_n))

    c = calcul.get("couts")
    h.append(Paragraph("4. Coûts", st_h1))
    if c and "lignes" in c:
        lignes = [["Poste", "Quantité", "Prix unitaire (k€)", "Total (k€)"]]
        for l in c["lignes"]:
            q = fr(l["quantite"], 1) + " %" if l["unitaire_k"] is None else fr(l["quantite"], 0 if float(l["quantite"]).is_integer() else 1)
            lignes.append([l["poste"], q, "" if l["unitaire_k"] is None else fr(l["unitaire_k"], 1), fr(l["total_k"], 1)])
        lignes.append(["CAPEX total", "", "", fr(c["capex_k"], 1)])
        lignes.append(["OPEX annuel", "", "", fr(c["opex_an_k"], 1)])
        lignes.append([f"Coût total sur {c['horizon_ans']} an(s)", "", "", fr(c["total_horizon_k"], 1)])
        h.append(tableau(lignes, [8, 2.2, 3.2, 3], total_derniere=True))
        h.append(Paragraph(f"Coût total par site : {fr(c['cout_par_site_k'], 1)} k€ - par abonné : {fr(c['cout_par_abonne_eur'], 0)} €. "
                           "Les prix unitaires sont des hypothèses de travail.", st_n))
    else:
        h.append(Paragraph((c or {}).get("erreur", "Coûts non disponibles."), st_n))

    f = calcul.get("frequences")
    h.append(Paragraph("5. Répartition des fréquences", st_h1))
    if f and "options" in f:
        h.append(Paragraph(f"Motif de réutilisation K = {f['motif']} : spectre requis {fr(f['bande_requise_mhz'], 1)} MHz pour "
                           f"{fr(f['bande_totale_mhz'], 1)} MHz disponibles ({'suffisant' if f['faisable'] else 'insuffisant'}). "
                           f"{fr(f['n_cellules'], 0)} cellules à porter.", st_n))
        lignes = [["Motif K", "Spectre requis (MHz)", "D/R", "C/I indicatif (dB)", "Cellules par groupe", "Spectre", "C/I >= SINR moyen"]]
        for o in f["options"]:
            lignes.append([("> " if o["choisi"] else "") + str(o["motif"]), fr(o["bande_requise_mhz"], 1), fr(o["d_sur_r"], 2), fr(o["ci_db"], 1),
                           fr(o["cellules_par_groupe"], 0), "suffisant" if o["faisable"] else "insuffisant", "oui" if o["ci_suffisant"] else "non"])
        h.append(tableau(lignes, [1.8, 2.8, 1.6, 2.6, 2.6, 2.2, 2.8]))
        h.append(Paragraph("C/I indicatif = (D/R)^n / 6 avec 6 interférents de première couronne. Ce n'est pas une affectation cellule par cellule.", st_n))
    else:
        h.append(Paragraph((f or {}).get("erreur", "Fréquences non disponibles."), st_n))

    h.append(Paragraph("6. Hypothèses et limites", st_h1))
    for t in HYPOTHESES:
        h.append(Paragraph("- " + t, st_n))

    tampon = io.BytesIO()

    def pied(canvas, doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.grey)
        canvas.drawString(1.5 * cm, 1 * cm, f"Projet « {nom_projet} »")
        canvas.drawRightString(A4[0] - 1.5 * cm, 1 * cm, f"Page {doc.page}")
        canvas.restoreState()

    SimpleDocTemplate(tampon, pagesize=A4, leftMargin=1.5 * cm, rightMargin=1.5 * cm, topMargin=1.5 * cm, bottomMargin=1.8 * cm,
                      title=f"Rapport {nom_projet}").build(h, onFirstPage=pied, onLaterPages=pied)
    return tampon.getvalue()
