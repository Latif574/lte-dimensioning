"""Rapport PDF de dimensionnement LTE (nécessite : pip install reportlab)."""
import io
from datetime import datetime

LABELS = {
    "zone_km2": ("Surface de la zone", "km2"),
    "n_abonnes": ("Nombre d'abonnés", ""),
    "trafic_abonne_mbps": ("Trafic par abonné (heure chargée)", "Mbit/s"),
    "f_mhz": ("Fréquence", "MHz"),
    "bande_mhz": ("Bande passante", "MHz"),
    "efficacite": ("Efficacité spectrale moyenne", "bit/s/Hz"),
    "n_secteurs": ("Secteurs par site", ""),
    "cm_db": ("Correction de zone CM", "dB"),
    "hb_m": ("Hauteur de l'eNodeB", "m"),
    "hm_m": ("Hauteur du mobile", "m"),
    "marges_db": ("Marges totales", "dB"),
    "dl_ptx_dbm": ("DL - puissance d'émission", "dBm"),
    "dl_gain_db": ("DL - gain d'antenne", "dBi"),
    "dl_pertes_db": ("DL - pertes de câbles", "dB"),
    "dl_div_db": ("DL - gain de diversité", "dB"),
    "dl_nf_db": ("DL - figure de bruit", "dB"),
    "dl_sinr_db": ("DL - SINR requis", "dB"),
    "ul_ptx_dbm": ("UL - puissance d'émission", "dBm"),
    "ul_gain_db": ("UL - gain d'antenne", "dBi"),
    "ul_pertes_db": ("UL - pertes de câbles", "dB"),
    "ul_div_db": ("UL - gain de diversité", "dB"),
    "ul_prb": ("UL - PRB alloués", "PRB"),
    "ul_nf_db": ("UL - figure de bruit", "dB"),
    "ul_sinr_db": ("UL - SINR requis", "dB"),
    "type_zone": ("Environnement (0 urbain, 1 suburbain, 2 rural)", ""),
    "volume_go_mois": ("Volume mensuel par abonné (0 = non utilisé)", "Go"),
    "part_heure_chargee": ("Part du trafic en heure chargée", ""),
    "debit_dl_user_mbps": ("Débit cible DL par utilisateur", "Mbit/s"),
    "debit_ul_user_mbps": ("Débit cible UL par utilisateur", "Mbit/s"),
    "overbooking": ("Overbooking (0 = automatique)", ""),
    "efficacite_auto": ("Efficacité depuis la table MCS (1 = oui)", ""),
    "sinr_moyen_db": ("SINR moyen de la cellule", "dB"),
    "bord_auto": ("SINR requis depuis le débit cible (1 = oui)", ""),
    "prb_bord_dl": ("PRB du bord de cellule (DL)", "PRB"),
    "efficacite_ul": ("Efficacité spectrale UL", "bit/s/Hz"),
    "ul_part_trafic": ("Trafic UL / trafic DL", ""),
    "blocage_max_pct": ("Blocage maximal visé (0 = non utilisé)", "%"),
}

HYPOTHESES = [
    "Les valeurs radio (puissances, marges, efficacité spectrale, trafic par abonné) sont des hypothèses de travail, à remplacer par celles du cours.",
    "Propagation : Okumura-Hata sous 1500 MHz, COST231-Hata de 1500 à 2000 MHz (extrapolé au-delà) ; une seule marge de pénétration pour toute la zone.",
    "Surface d'un site : coefficient hexagonal (2,6 / 1,73 / 1,95 x R2 pour 1, 2 ou 3 secteurs).",
    "Capacité : débit moyen par abonné et efficacité spectrale uniques ; trafic supposé réparti uniformément ; le nombre de sites de capacité est le maximum des sens descendant et montant.",
    "Hors zone urbaine, les corrections d'Okumura-Hata (suburbain, rural) sont aussi appliquées au COST231-Hata : c'est une approximation courante en cours, pas une validation du modèle.",
    "La table SINR - modulation - efficacité est celle de l'énoncé ; au bord de cellule, le SINR requis est le plus petit SINR de la table qui permet le débit cible.",
    "La carte est indicative : les sites sont placés sur un réseau hexagonal ; ce n'est pas une planification radio.",
]


def fr(x, n=2):
    """Nombre au format français (virgule décimale, espace des milliers)."""
    return f"{x:,.{n}f}".replace(",", " ").replace(".", ",")


def _importer():
    try:
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
        from reportlab.lib.units import cm
        from reportlab.graphics.shapes import Drawing, String
        from reportlab.graphics.charts.lineplots import LinePlot
        from reportlab.graphics.charts.barcharts import VerticalBarChart
        from reportlab.platypus import (PageBreak, Paragraph, SimpleDocTemplate,
                                        Spacer, Table, TableStyle, KeepTogether)
    except ImportError as erreur:
        raise RuntimeError("Le module reportlab est requis : pip install reportlab") from erreur
    return locals()


def build_pdf(params, res, graphes=None, zone=None):
    """Renvoie le PDF (octets). params : paramètres utilisés ; res : résultat de calculer()."""
    m = _importer()
    colors, A4, cm = m["colors"], m["A4"], m["cm"]
    Paragraph, Spacer, Table, TableStyle = m["Paragraph"], m["Spacer"], m["Table"], m["TableStyle"]
    ParagraphStyle = m["ParagraphStyle"]

    bleu = colors.HexColor("#1F4E79")
    st_n = ParagraphStyle("n", fontName="Helvetica", fontSize=9.5, leading=13, spaceAfter=4)
    st_h1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=13, leading=17,
                           spaceBefore=10, spaceAfter=5, textColor=bleu)
    st_t = ParagraphStyle("t", fontName="Helvetica-Bold", fontSize=20, leading=25, textColor=bleu, spaceAfter=2)
    st_c = ParagraphStyle("c", fontName="Helvetica", fontSize=8.5, leading=11)
    st_ch = ParagraphStyle("ch", parent=st_c, fontName="Helvetica-Bold", textColor=colors.white)

    def tableau(lignes, largeurs, total_derniere=False):
        data = [[Paragraph(str(c), st_ch if i == 0 else st_c) for c in l] for i, l in enumerate(lignes)]
        t = Table(data, colWidths=[w * cm for w in largeurs], repeatRows=1)
        style = [("BACKGROUND", (0, 0), (-1, 0), bleu), ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
                 ("VALIGN", (0, 0), (-1, -1), "TOP"),
                 ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F3F6FA")]),
                 ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]
        if total_derniere:
            style.append(("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"))
        t.setStyle(TableStyle(style))
        return t

    p, r = params, res
    ul_limite = r["mapl_ul"] <= r["mapl_dl"]
    histoire = []
    histoire.append(Paragraph("Rapport de dimensionnement LTE", st_t))
    histoire.append(Paragraph("Projet 6 - Ingénierie des réseaux mobiles - ESP/UCAD", st_n))
    histoire.append(Paragraph("Édité le " + datetime.now().strftime("%d/%m/%Y à %H:%M"), st_n))

    histoire.append(Paragraph("1. Résultat", st_h1))
    histoire.append(tableau([
        ["Sites - couverture", "Sites - capacité", "Nombre de sites (N = max)", "Facteur limitant"],
        [str(r["n_couv"]), str(r["n_cap"]), str(r["n_final"]),
         r["limitant"] + (" (" + r["limitant_capacite"] + ")" if r["limitant"] == "capacité" else "")],
    ], [4, 4, 5, 4]))
    if zone:
        origine = "dessinée sur la carte" if zone.get("source") == "carte" else "saisie manuellement"
        nom = f" « {zone['nom']} »" if zone.get("nom") else ""
        morph = f" ({zone['morphologie']})" if zone.get("morphologie") else ""
        txt = f"Zone d'étude{nom}{morph} {origine} : {fr(zone.get('surface_km2', p['zone_km2']), 2)} km2"
        if zone.get("centre"):
            txt += f" - centre : {fr(zone['centre'][0], 4)}, {fr(zone['centre'][1], 4)}"
        histoire.append(Spacer(1, 4))
        histoire.append(Paragraph(txt, st_n))
    for a in r.get("avertissements", []):
        histoire.append(Paragraph("Avertissement : " + a, st_n))

    histoire.append(Paragraph("2. Paramètres d'entrée", st_h1))
    lignes = [["Paramètre", "Valeur", "Unité"]]
    for cle, (lib, unite) in LABELS.items():
        if cle in p:
            lignes.append([lib, fr(p[cle], 2 if isinstance(p[cle], float) and not float(p[cle]).is_integer() else 0), unite])
    histoire.append(tableau(lignes, [8, 4, 3]))

    bilan_titre = Paragraph("3. Bilan de liaison", st_h1)
    bilan_tab = tableau([
        ["", "Descendant (DL)", "Montant (UL)"],
        ["Puissance d'émission (dBm)", fr(p["dl_ptx_dbm"], 1), fr(p["ul_ptx_dbm"], 1)],
        ["Gain d'antenne (dBi)", fr(p["dl_gain_db"], 1), fr(p["ul_gain_db"], 1)],
        ["Pertes de câbles (dB)", fr(p["dl_pertes_db"], 1), fr(p["ul_pertes_db"], 1)],
        ["Gain de diversité (dB)", fr(p["dl_div_db"], 1), fr(p["ul_div_db"], 1)],
        ["Bande occupée (MHz)", fr(p["bande_mhz"], 2), fr(r["bande_ul_mhz"], 2)],
        ["Figure de bruit (dB)", fr(p["dl_nf_db"], 1), fr(p["ul_nf_db"], 1)],
        ["SINR requis (dB)" + (" - débit cible" if p["bord_auto"] else ""), fr(r["sinr_dl_utilise"], 1), fr(r["sinr_ul_utilise"], 1)],
        ["Sensibilité (dBm)", fr(r["sensibilite_dl"]), fr(r["sensibilite_ul"])],
        ["Marges totales (dB)", fr(p["marges_db"], 1), fr(p["marges_db"], 1)],
        ["MAPL (dB)", fr(r["mapl_dl"]), fr(r["mapl_ul"])],
    ], [7, 4.5, 4.5], total_derniere=True)
    bilan_note = Paragraph(
        f"MAPL retenu : {fr(r['mapl'])} dB (sens {'montant' if ul_limite else 'descendant'}, le plus faible des deux).", st_n)
    histoire.append(m["KeepTogether"]([bilan_titre, bilan_tab, bilan_note]))

    histoire.append(Paragraph("4. Couverture (COST231-Hata)", st_h1))
    histoire.append(tableau([
        ["Grandeur", "Formule", "Résultat"],
        ["a(hm)", "(1,1 log f - 0,7) hm - (1,56 log f - 0,8)", fr(r["a_hm"], 3) + " dB"],
        ["K", "46,3 + 33,9 log f - 13,82 log hb - a(hm) + CM" + (" - correction de zone" if p["type_zone"] else ""), fr(r["k"]) + " dB"],
        ["B", "44,9 - 6,55 log hb", fr(r["b"])],
        ["Rayon R", "10^((MAPL - K) / B)", fr(r["rayon_km"], 3) + " km"],
        ["Surface d'un site", f"{fr(r['coeff_surface'])} x R2", fr(r["surface_site_km2"], 3) + " km2"],
        ["Sites - couverture", "plafond(zone / surface d'un site)", str(r["n_couv"])],
    ], [3.5, 9, 3.5], total_derniere=True))

    histoire.append(Paragraph("5. Capacité", st_h1))
    src_eff = (f"table MCS : SINR {fr(p['sinr_moyen_db'], 1)} dB = {r['mcs']}" if p["efficacite_auto"] else "valeur saisie")
    histoire.append(tableau([
        ["Grandeur", "Formule", "Résultat"],
        ["Efficacité spectrale", src_eff, fr(r["efficacite_utilisee"]) + " bit/s/Hz"],
        ["Débit par cellule (DL)", "bande x efficacité spectrale", fr(r["debit_cellule_mbps"], 1) + " Mbit/s"],
        ["Débit par site (DL)", "secteurs x débit cellule", fr(r["debit_site_mbps"], 1) + " Mbit/s"],
        ["Trafic demandé (DL)", "abonnés x trafic par abonné", fr(r["trafic_mbps"], 0) + " Mbit/s"],
        ["Sites - capacité DL", "plafond(trafic / débit site)", str(r["n_cap_dl"])],
        ["Utilisateurs actifs par cellule", "débit cellule / débit cible", fr(r["users_simultanes_cellule"], 1)],
        ["Abonnés par cellule", "utilisateurs x overbooking (" + fr(r["overbooking_utilise"], 1) + ")", fr(r["abonnes_par_cellule"], 0)],
        ["Sites - méthode utilisateurs", "plafond(abonnés / (abonnés par cellule x secteurs))", str(r["n_cap_utilisateurs"])],
        ["Débit par site (UL)", "secteurs x bande x efficacité UL", fr(r["debit_site_ul_mbps"], 1) + " Mbit/s"],
        ["Trafic demandé (UL)", "trafic DL x part UL", fr(r["trafic_ul_mbps"], 0) + " Mbit/s"],
        ["Sites - capacité UL", "plafond(trafic UL / débit site UL)", str(r["n_cap_ul"])],
        ["Sites - capacité", "max(DL ; UL)", str(r["n_cap"])],
    ], [4.5, 8, 3.5], total_derniere=True))

    if graphes:
        histoire.append(m["PageBreak"]())
        histoire.append(Paragraph("6. Graphiques d'analyse", st_h1))
        histoire += _graphiques(m, graphes, bleu)

    histoire.append(Paragraph("7. Hypothèses et limites", st_h1))
    for h in HYPOTHESES:
        histoire.append(Paragraph("- " + h, st_n))

    tampon = io.BytesIO()
    doc = m["SimpleDocTemplate"](tampon, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm,
                                 topMargin=1.8 * cm, bottomMargin=1.8 * cm,
                                 title="Rapport de dimensionnement LTE")

    def pied(canvas, d):
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.grey)
        canvas.drawString(2 * cm, 1 * cm, "Dimensionnement LTE - Projet 6")
        canvas.drawRightString(A4[0] - 2 * cm, 1 * cm, f"Page {d.page}")

    doc.build(histoire, onFirstPage=pied, onLaterPages=pied)
    return tampon.getvalue()


def _bornes(valeurs, marge=0.05):
    lo, hi = min(valeurs), max(valeurs)
    if hi == lo:
        hi = lo + 1
    return lo, hi + (hi - lo) * marge


def _graphiques(m, g, bleu):
    colors = m["colors"]
    Drawing, String, LinePlot, VerticalBarChart = m["Drawing"], m["String"], m["LinePlot"], m["VerticalBarChart"]
    Paragraph, Spacer, KeepTogether = m["Paragraph"], m["Spacer"], m["KeepTogether"]
    ParagraphStyle = m["ParagraphStyle"]
    st_cap = ParagraphStyle("cap", fontName="Helvetica-Oblique", fontSize=8.5, textColor=colors.grey, spaceAfter=8)
    W, H = 15.5 * m["cm"], 6.4 * m["cm"]
    sorties = []

    def courbe(series, titre, xlab, ylab, couleurs, vline=None):
        d = Drawing(W, H)
        d.add(String(W / 2, H - 10, titre, textAnchor="middle", fontName="Helvetica-Bold", fontSize=10))
        lp = LinePlot()
        lp.x, lp.y, lp.width, lp.height = 48, 32, W - 70, H - 58
        data = [list(zip(s[0], s[1])) for s in series]
        xs = [x for s in series for x in s[0]]
        ys = [y for s in series for y in s[1]]
        if vline is not None:
            ylo, yhi = _bornes(ys)
            data.append([(vline, 0), (vline, yhi)])
        lp.data = data
        xlo, xhi = min(xs), max(xs)
        lp.xValueAxis.valueMin, lp.xValueAxis.valueMax = xlo, xhi
        lp.yValueAxis.valueMin = 0
        lp.yValueAxis.valueMax = _bornes(ys)[1]
        for i in range(len(series)):
            lp.lines[i].strokeColor = couleurs[i]
            lp.lines[i].strokeWidth = 1.6
        if vline is not None:
            lp.lines[len(series)].strokeColor = colors.red
            lp.lines[len(series)].strokeDashArray = (4, 3)
        lp.xValueAxis.labels.fontSize = 7.5
        lp.yValueAxis.labels.fontSize = 7.5
        lp.xValueAxis.labelTextFormat = "%.0f"
        lp.yValueAxis.labelTextFormat = "%.0f" if _bornes(ys)[1] > 5 else "%.2f"
        d.add(lp)
        d.add(String(48 + (W - 70) / 2, 8, xlab, textAnchor="middle", fontName="Helvetica", fontSize=8.5))
        d.add(String(10, H / 2, ylab, textAnchor="middle", fontName="Helvetica", fontSize=8.5))
        return d

    r = g["rayon_mapl"]
    sorties.append(KeepTogether([
        courbe([(r["x"], r["y"])], "Rayon de cellule selon le MAPL", "MAPL (dB)", "Rayon (km)", [bleu], vline=r["mapl"]),
        Paragraph(f"Ligne rouge : MAPL actuel = {fr(r['mapl'])} dB.", st_cap)]))

    pen = g["penetration"]
    d = Drawing(W, H)
    d.add(String(W / 2, H - 10, "Sites (couverture) selon la marge de pénétration",
                 textAnchor="middle", fontName="Helvetica-Bold", fontSize=10))
    bc = VerticalBarChart()
    bc.x, bc.y, bc.width, bc.height = 48, 32, W - 70, H - 58
    bc.data = [pen["y"]]
    bc.categoryAxis.categoryNames = [str(x) for x in pen["x"]]
    bc.bars[0].fillColor = bleu
    bc.valueAxis.valueMin = 0
    bc.valueAxis.valueMax = max(pen["y"]) * 1.15
    bc.valueAxis.labels.fontSize = 7.5
    bc.categoryAxis.labels.fontSize = 8
    bc.barLabelFormat = "%d"
    bc.barLabels.nudge = 7
    bc.barLabels.fontSize = 8
    d.add(bc)
    d.add(String(48 + (W - 70) / 2, 8, "Marge de pénétration (dB)", textAnchor="middle", fontName="Helvetica", fontSize=8.5))
    sorties.append(KeepTogether([d, Paragraph(f"Pénétration actuelle : {fr(pen['actuelle'], 0)} dB.", st_cap)]))

    ab = g["abonnes"]
    sorties.append(KeepTogether([
        courbe([(ab["x"], ab["couverture"]), (ab["x"], ab["capacite"]), (ab["x"], ab["final"])],
               "Sites selon le nombre d'abonnés", "Nombre d'abonnés", "Sites",
               [colors.HexColor("#1f77b4"), colors.HexColor("#ff7f0e"), colors.black]),
        Paragraph("Bleu : couverture ; orange : capacité ; noir : résultat (maximum). "
                  f"La capacité devient limitante au-delà d'environ {fr(ab['seuil'], 0)} abonnés.", st_cap)]))
    return sorties
