"""Rapport PDF du projet entier (nécessite : pip install reportlab).

Structure : page de garde, sommaire, résumé, contexte, méthode, hypothèses, résultats par zone, bilan de liaison,
capacité, analyse de sensibilité, coûts, fréquences, limites et recommandations, annexes (formules, validation du TD).
"""
import io
import itertools
import math
from datetime import datetime
from xml.sax.saxutils import escape

from src.rapport import LABELS, _importer, fr

ZONE_SEULEMENT = {"zone_km2", "n_abonnes", "marges_db", "cm_db", "type_zone"}
BLEU, BLEU_CLAIR, ORANGE, VERT, ROUGE, GRIS = "#1F4E79", "#EAF1F8", "#F59E0B", "#10B981", "#EF4444", "#64748B"
TYPES_ZONE = {0: "urbain", 1: "suburbain (correction de Hata)", 2: "rural, zone dégagée (correction de Hata)"}


def _nom_zone(zones, zid):
    return next((z.get("nom") or zid for z in zones if str(z.get("id")) == zid), zid)


def _e(x):
    return escape(str(x))


def _bas(s):
    """Première lettre en minuscule (sans toucher à « eNodeB », « UL », etc.)."""
    return s if len(s) > 1 and s[1].isupper() else s[:1].lower() + s[1:]


def _m(k):
    """M FCFA -> texte lisible (M FCFA ou milliards)."""
    return f"{fr(k / 1000, 2)} Md FCFA" if abs(k) >= 1000 else f"{fr(k, 1)} M FCFA"


def _pluriel(n, singulier, pluriel=None):
    return f"{fr(n, 0)} {singulier if n < 2 else (pluriel or singulier + 's')}"


# ---------------------------------------------------------------- textes rédigés
def texte_resume(nom, calcul, zones):
    t = calcul["total"]
    ok = [z for z in calcul["zones"] if z["ok"]]
    p0 = ok[0]["res"]["params"] if ok else {}
    freqs = sorted({z["res"]["params"]["f_mhz"] for z in ok})
    txt_bande = (f"bande des {fr(freqs[0], 0)} MHz" if len(freqs) == 1 else f"bandes des {', '.join(fr(f, 0) for f in freqs)} MHz") if freqs else "bande non définie"
    nb_cov = sum(1 for z in ok if z["res"]["limitant"] == "couverture")
    nb_cap = len(ok) - nb_cov
    paragraphes = [
        f"Ce rapport présente le dimensionnement d'un réseau LTE (FDD, {txt_bande}, canal de {fr(p0.get('bande_mhz', 0), 0)} MHz) "
        f"pour le projet « {_e(nom)} ». L'étude porte sur {_pluriel(t['n_zones'], 'zone')} d'étude, soit {fr(t['surface_km2'], 1)} km² et {fr(t['n_abonnes'], 0)} abonnés.",
        f"Le dimensionnement conduit à <b>{fr(t['n_final'], 0)} sites</b> : {fr(t['n_couv'], 0)} sont imposés par la couverture et {fr(t['n_cap'], 0)} par la capacité "
        f"(pour chaque zone, le plus grand des deux est retenu). "
        + (f"La couverture est le facteur limitant dans {_pluriel(nb_cov, 'zone')} sur {len(ok)}, la capacité dans {nb_cap}." if ok else ""),
    ]
    c = calcul.get("couts")
    if c and "capex_k" in c:
        paragraphes.append(
            f"L'investissement initial (CAPEX) est estimé à <b>{_m(c['capex_k'])}</b>, dont {_m(c['licence_k'])} de licence de spectre, soit {_m(c['cout_site_k'])} par site. "
            f"L'exploitation annuelle (OPEX) représente {_m(c['opex_an_k'])}. Sur {c['horizon_ans']} an(s), le coût total atteint {_m(c['total_horizon_k'])}, "
            f"soit environ {fr(c['cout_par_abonne_fcfa'], 0)} FCFA par abonné.")
    f = calcul.get("frequences")
    if f and "options" in f:
        verdict = "est disponible" if f["faisable"] else "dépasse le spectre disponible"
        paragraphes.append(
            f"Avec un motif de réutilisation K = {f['motif']}, le spectre requis ({fr(f['bande_requise_mhz'], 1)} MHz) {verdict} "
            f"({fr(f['bande_totale_mhz'], 1)} MHz). Le réseau compte {fr(f['n_cellules'], 0)} cellules.")
    return paragraphes


def texte_zone(z, zones, morph):
    r, p = z["res"], z["res"]["params"]
    ze = next((x for x in zones if str(x.get("id")) == z["id"]), {})
    lib = morph.get(ze.get("morphologie"), {}).get("libelle", ze.get("morphologie", ""))
    sens = "montante (UL)" if r["mapl_ul"] <= r["mapl_dl"] else "descendante (DL)"
    ecart = abs(r["mapl_dl"] - r["mapl_ul"])
    charge = r["trafic_mbps"] / (r["n_final"] * r["debit_site_mbps"]) * 100 if r["n_final"] and r["debit_site_mbps"] else 0
    phrases = [
        f"<b>{_e(_nom_zone(zones, z['id']))}</b> ({_e(lib.lower())}, {fr(p['zone_km2'], 2)} km², {fr(p['n_abonnes'], 0)} abonnés). "
        f"La liaison {sens} limite le bilan : le MAPL retenu est de {fr(r['mapl'], 1)} dB (écart de {fr(ecart, 1)} dB entre les deux sens), "
        f"ce qui donne un rayon de cellule de {fr(r['rayon_km'], 3)} km et une surface de {fr(r['surface_site_km2'], 3)} km² par site.",
        f"La couverture exige {fr(r['n_couv'], 0)} sites et la capacité {fr(r['n_cap'], 0)} : la zone est dimensionnée par la <b>{r['limitant']}</b> "
        f"({fr(r['n_final'], 0)} sites). Avec ce nombre de sites, le trafic demandé de {fr(r['trafic_mbps'], 0)} Mbit/s représente "
        f"{fr(charge, 0)} % de la capacité installée.",
    ]
    if r.get("surcharges"):
        noms = ", ".join(_bas(LABELS.get(k, (k, ""))[0]) for k in r["surcharges"])
        phrases.append(f"Cette zone utilise des paramètres radio qui lui sont propres ({_e(noms)}).")
    return phrases


def recommandations(calcul, zones):
    ok = [z for z in calcul["zones"] if z["ok"]]
    nom = lambda z: _e(_nom_zone(zones, z["id"]))
    liste = []
    couverture = [z for z in ok if z["res"]["limitant"] == "couverture" and z["res"]["n_cap"] < 0.6 * z["res"]["n_couv"]]
    capacite = [z for z in ok if z["res"]["limitant"] == "capacité"]
    montant = [z for z in ok if z["res"]["mapl_ul"] < z["res"]["mapl_dl"] - 3]
    anormal = [z for z in ok if z["res"].get("limitant_capacite") == "montant" and z["res"]["limitant"] == "capacité"]
    if couverture:
        liste.append(f"<b>Zones contraintes par la portée radio ({', '.join(nom(z) for z in couverture)})</b> : la capacité n'utilise qu'une partie des sites imposés par la couverture. "
                     "Relever la hauteur des antennes, le gain ou la puissance, ou réduire les marges (pénétration, shadowing), diminuerait nettement le nombre de sites.")
    haute = [z for z in ok if z["res"]["limitant"] == "couverture" and z["res"]["params"]["f_mhz"] >= 1500]
    if haute:
        from src.dimensioning import dimensionner
        gains = []
        for z in haute:
            try:
                r8 = dimensionner(**{**z["res"]["params"], "f_mhz": 800})
                gains.append(f"{nom(z)} : {fr(z['res']['n_final'], 0)} sites à {fr(z['res']['params']['f_mhz'], 0)} MHz contre {fr(r8['n_final'], 0)} à 800 MHz "
                             f"(couverture {fr(r8['n_couv'], 0)}, capacité {fr(r8['n_cap'], 0)})")
            except ValueError:
                pass
        if gains:
            liste.append("<b>Bande plus basse</b> : une fréquence basse porte plus loin, donc moins de sites de couverture. " + " ; ".join(gains)
                         + ". La capacité ne dépend pas de la fréquence : elle limite le gain. Il faut aussi que le spectre en 800 MHz soit disponible.")
    saturees = [z for z in ok if z["res"]["qos_charge_pct"] >= 100 and z["res"]["qos_cible_pct"] <= 0]
    if saturees:
        liste.append(f"<b>Qualité de service ({', '.join(nom(z) for z in saturees)})</b> : la charge des cellules atteint ou dépasse 100 % "
                     f"(blocage de {fr(max(z['res']['qos_blocage_pct'] for z in saturees), 0)} % au plus). Le critère de capacité par débit moyen est respecté, pas la qualité de service ; "
                     "fixer un blocage maximal visé (2 % par exemple) dimensionne sur la qualité.")
    sous_cible = [z for z in ok if not z["res"]["bord_dl_ok"] and not z["res"]["params"].get("bord_auto")]
    if sous_cible:
        liste.append(f"<b>Débit au bord de cellule ({', '.join(nom(z) for z in sous_cible)})</b> : le SINR requis saisi donne un débit inférieur à la cible. "
                     "Activer « SINR requis déduit du débit cible » dimensionne la couverture sur le débit visé.")
    if capacite:
        liste.append(f"<b>Zones contraintes par la capacité ({', '.join(nom(z) for z in capacite)})</b> : une bande plus large, une meilleure efficacité spectrale "
                     "(MIMO, modulation) ou une baisse du trafic par abonné réduirait le besoin.")
    if montant:
        liste.append(f"<b>Sens montant limitant ({', '.join(nom(z) for z in montant)})</b> : le mobile, moins puissant que la station, limite la portée. "
                     "Allouer plus de blocs de ressources (PRB) au mobile, ou ajouter de la diversité de réception à la station, améliorerait le bilan.")
    if anormal:
        liste.append(f"<b>Capacité montante limitante ({', '.join(nom(z) for z in anormal)})</b> : situation inhabituelle, vérifier la part de trafic montant et l'efficacité spectrale en montant.")
    f = calcul.get("frequences")
    if f and "options" in f and not f["faisable"]:
        liste.append(f"<b>Spectre</b> : le motif K = {f['motif']} exige {fr(f['bande_requise_mhz'], 1)} MHz alors que {fr(f['bande_totale_mhz'], 1)} MHz sont disponibles ; "
                     "choisir un motif plus petit (réutilisation 1) ou obtenir davantage de spectre.")
    for z in calcul["zones"]:
        if not z["ok"]:
            liste.append(f"<b>{_e(_nom_zone(zones, z['id']))}</b> n'a pas pu être dimensionnée : {_e(z['erreur'])}")
    liste.append("<b>Hypothèses</b> : les prix, les marges et l'efficacité spectrale par défaut sont des hypothèses de travail. Les remplacer par les valeurs du cours ou d'un devis avant toute décision.")
    liste.append("<b>Portée du résultat</b> : le dimensionnement donne un ordre de grandeur fiable du nombre de sites, pas leur emplacement exact. Une planification radio détaillée "
                 "(relief, bâti, optimisation) reste nécessaire avant déploiement.")
    return liste


# ---------------------------------------------------------------- construction
def build_pdf_projet(nom_projet, zones_entree, calcul, hypotheses_morphologies=None, comparaison=None, court=False):
    """calcul : résultat de server.calculer_projet. Renvoie le PDF (octets).
    comparaison : résultat de server.comparer_scenarios (section facultative). court : rapport d'une seule zone (environ 5 pages)."""
    m = _importer()
    colors, A4, cm = m["colors"], m["A4"], m["cm"]
    Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether = m["Paragraph"], m["Spacer"], m["Table"], m["TableStyle"], m["PageBreak"], m["KeepTogether"]
    ParagraphStyle, Drawing, String = m["ParagraphStyle"], m["Drawing"], m["String"]
    from reportlab.graphics.charts.barcharts import VerticalBarChart
    from reportlab.graphics.charts.lineplots import LinePlot
    from reportlab.graphics.charts.piecharts import Pie
    from reportlab.graphics.shapes import Line, Rect
    from reportlab.graphics.widgets.markers import makeMarker
    from reportlab.lib.enums import TA_JUSTIFY
    from reportlab.pdfgen import canvas as pdfcanvas
    from reportlab.platypus import BaseDocTemplate, CondPageBreak, Frame, NextPageTemplate, PageTemplate
    from reportlab.platypus.tableofcontents import TableOfContents

    morph = hypotheses_morphologies or {}
    C = lambda h: colors.HexColor(h)
    bleu, clair = C(BLEU), C(BLEU_CLAIR)
    ok = [z for z in calcul["zones"] if z["ok"]]
    total = calcul["total"]
    couts_, freq_ = calcul.get("couts"), calcul.get("frequences")
    couts_ok = bool(couts_ and "capex_k" in couts_)
    freq_ok = bool(freq_ and "options" in freq_)
    maintenant = datetime.now()

    # --- styles
    base = dict(fontName="Helvetica", textColor=C("#1F2937"))
    st = {
        "n": ParagraphStyle("n", fontSize=10, leading=14.5, spaceAfter=6, alignment=TA_JUSTIFY, **base),
        "p": ParagraphStyle("p", fontSize=9.5, leading=13.5, spaceAfter=3, leftIndent=12, bulletIndent=2, alignment=TA_JUSTIFY, **base),
        "H1": ParagraphStyle("H1", fontName="Helvetica-Bold", fontSize=17, leading=21, textColor=bleu, spaceBefore=10, spaceAfter=8, keepWithNext=1),
        "H2": ParagraphStyle("H2", fontName="Helvetica-Bold", fontSize=12, leading=15, textColor=bleu, spaceBefore=10, spaceAfter=4, keepWithNext=1),
        "c": ParagraphStyle("c", fontName="Helvetica", fontSize=8, leading=10, textColor=C("#1F2937")),
        "cn": ParagraphStyle("cn", fontName="Helvetica", fontSize=8, leading=10, alignment=2, textColor=C("#1F2937")),
        "ch": ParagraphStyle("ch", fontName="Helvetica-Bold", fontSize=8, leading=10, textColor=colors.white),
        "chn": ParagraphStyle("chn", fontName="Helvetica-Bold", fontSize=8, leading=10, textColor=colors.white, alignment=2),
        "leg": ParagraphStyle("leg", fontName="Helvetica-Oblique", fontSize=8, leading=10, textColor=C(GRIS), spaceAfter=8),
        "enc": ParagraphStyle("enc", fontName="Helvetica", fontSize=9.5, leading=14, backColor=clair, borderPadding=(7, 9, 7, 9), spaceBefore=4, spaceAfter=12, textColor=C("#1F2937")),
        "form": ParagraphStyle("form", fontName="Courier", fontSize=9, leading=13, leftIndent=14, spaceAfter=3, textColor=C("#1F2937")),
        "toc1": ParagraphStyle("toc1", fontName="Helvetica-Bold", fontSize=10.5, leading=17, textColor=bleu),
        "toc2": ParagraphStyle("toc2", fontName="Helvetica", fontSize=9.5, leading=14, leftIndent=14, textColor=C("#1F2937")),
    }
    P = lambda txt, s="n": Paragraph(txt, st[s])
    H1 = lambda txt: Paragraph(txt, st["H1"])
    H2 = lambda txt: Paragraph(txt, st["H2"])

    def tableau(lignes, largeurs, num=(), total_derniere=False, surligne=None):
        """lignes[0] = en-têtes ; num = indices de colonnes alignées à droite."""
        data = []
        for i, l in enumerate(lignes):
            data.append([Paragraph(str(c), st[("chn" if j in num else "ch") if i == 0 else ("cn" if j in num else "c")]) for j, c in enumerate(l)])
        t = Table(data, colWidths=[w * cm for w in largeurs], repeatRows=1)
        style = [("BACKGROUND", (0, 0), (-1, 0), bleu), ("LINEBELOW", (0, 0), (-1, -1), 0.3, C("#D1D9E3")), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                 ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, C("#F5F8FB")]), ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                 ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5)]
        if total_derniere:
            style += [("BACKGROUND", (0, -1), (-1, -1), clair), ("LINEABOVE", (0, -1), (-1, -1), 0.8, bleu)]
        if surligne is not None:
            style.append(("BACKGROUND", (0, surligne), (-1, surligne), C("#FFF4D6")))
        t.setStyle(TableStyle(style))
        return t

    LARGEUR = 17.4  # cm utiles

    # --- graphiques (vectoriels)
    def titre_graphe(d, txt, w):
        d.add(String(w / 2, d.height - 11, txt, fontName="Helvetica-Bold", fontSize=9.5, fillColor=C("#1F2937"), textAnchor="middle"))

    def legende(d, items, x, y):
        for i, (txt, col) in enumerate(items):
            d.add(Rect(x + i * 95, y, 8, 8, fillColor=C(col), strokeColor=None))
            d.add(String(x + i * 95 + 12, y + 1, txt, fontName="Helvetica", fontSize=8, fillColor=C("#374151")))

    def style_axes(ch):
        ch.valueAxis.labels.fontName = ch.categoryAxis.labels.fontName = "Helvetica"
        ch.valueAxis.labels.fontSize = ch.categoryAxis.labels.fontSize = 7.5
        ch.valueAxis.strokeColor = ch.categoryAxis.strokeColor = C("#9CA3AF")
        ch.valueAxis.gridStrokeColor = C("#E5E7EB")
        ch.valueAxis.visibleGrid = True

    def barres(titre, cats, series, couleurs, legendes=None, largeur=LARGEUR, hauteur=6.2, fmt_y="%d", couleurs_barres=None, ligne=None, unite_y=""):
        w, hgt = largeur * cm, hauteur * cm
        d = Drawing(w, hgt)
        titre_graphe(d, titre, w)
        ch = VerticalBarChart()
        ch.x, ch.y, ch.width, ch.height = 42, 38, w - 62, hgt - 70
        ch.data = series
        ch.categoryAxis.categoryNames = cats
        top = max([max(s) for s in series] + ([ligne] if ligne else []) + [1]) * 1.18
        ch.valueAxis.valueMin, ch.valueAxis.valueMax = 0, top
        ch.valueAxis.valueStep = None
        ch.valueAxis.labelTextFormat = fmt_y
        ch.groupSpacing, ch.barSpacing = 12, 2
        ch.bars.strokeColor = None
        for i, col in enumerate(couleurs):
            ch.bars[i].fillColor = C(col)
        if couleurs_barres:
            for j, col in enumerate(couleurs_barres):
                ch.bars[(0, j)].fillColor = C(col)
        ch.barLabelFormat = fmt_y
        ch.barLabels.nudge = 7
        ch.barLabels.fontName, ch.barLabels.fontSize = "Helvetica", 7
        ch.barLabels.boxAnchor = "s"
        style_axes(ch)
        d.add(ch)
        if ligne:
            y = ch.y + ch.height * ligne / top
            d.add(Line(ch.x, y, ch.x + ch.width, y, strokeColor=C("#111827"), strokeWidth=1.2, strokeDashArray=[4, 3]))
        if legendes:
            legende(d, legendes, 42, 8)
        return d

    def courbes(titre, series, couleurs, legendes, largeur=LARGEUR, hauteur=6.4, xlabel="", ylabel="", points=None, fmt_x="%d", fmt_y="%g"):
        w, hgt = largeur * cm, hauteur * cm
        d = Drawing(w, hgt)
        titre_graphe(d, titre, w)
        lp = LinePlot()
        lp.x, lp.y, lp.width, lp.height = 46, 40, w - 66, hgt - 74
        lp.data = series + ([points] if points else [])
        for i, col in enumerate(couleurs):
            lp.lines[i].strokeColor = C(col)
            lp.lines[i].strokeWidth = 2
        if points:
            k = len(series)
            lp.lines[k].strokeColor = None
            lp.lines[k].symbol = makeMarker("FilledCircle", size=7)
            lp.lines[k].symbol.fillColor = C(ORANGE)
            lp.lines[k].symbol.strokeColor = colors.white
        lp.xValueAxis.labelTextFormat, lp.yValueAxis.labelTextFormat = fmt_x, fmt_y
        for ax in (lp.xValueAxis, lp.yValueAxis):
            ax.labels.fontName, ax.labels.fontSize = "Helvetica", 7.5
            ax.strokeColor = C("#9CA3AF")
        lp.yValueAxis.visibleGrid = True
        lp.yValueAxis.gridStrokeColor = C("#E5E7EB")
        lp.yValueAxis.valueMin = 0
        d.add(lp)
        d.add(String(lp.x + lp.width / 2, 24, xlabel, fontName="Helvetica", fontSize=8, fillColor=C(GRIS), textAnchor="middle"))
        d.add(String(10, lp.y + lp.height / 2, ylabel, fontName="Helvetica", fontSize=8, fillColor=C(GRIS), textAnchor="middle"))
        d.rotate(0)
        legende(d, legendes, 46, 6)
        return d

    def camembert(titre, etiquettes, valeurs, largeur=LARGEUR, hauteur=6.2):
        w, hgt = largeur * cm, hauteur * cm
        d = Drawing(w, hgt)
        titre_graphe(d, titre, w)
        pie = Pie()
        pie.x, pie.y, pie.width, pie.height = 40, 16, hgt - 55, hgt - 55
        pie.data = valeurs
        pie.labels = None
        pie.slices.strokeColor = colors.white
        pie.slices.strokeWidth = 1.5
        cols = [BLEU, ORANGE, VERT, "#8B5CF6", ROUGE, GRIS]
        for i in range(len(valeurs)):
            pie.slices[i].fillColor = C(cols[i % len(cols)])
        d.add(pie)
        tot = sum(valeurs) or 1
        for i, (e, v) in enumerate(zip(etiquettes, valeurs)):
            y = hgt - 48 - i * 17
            d.add(Rect(hgt - 4, y, 9, 9, fillColor=C(cols[i % len(cols)]), strokeColor=None))
            d.add(String(hgt + 10, y + 1, f"{e} : {_m(v)} ({fr(100 * v / tot, 1)} %)", fontName="Helvetica", fontSize=8.5, fillColor=C("#1F2937")))
        return d

    CLES_COURT = ("f_mhz", "bande_mhz", "hb_m", "hm_m", "n_secteurs", "efficacite", "trafic_abonne_mbps", "debit_dl_user_mbps", "dl_ptx_dbm", "ul_ptx_dbm", "blocage_max_pct")

    def saut():
        return CondPageBreak(7 * cm) if court else PageBreak()

    def histoire_pdf():
        num, fig = itertools.count(1), itertools.count(1)
        # --- sections ------------------------------------------------------------
        histoire = []
        sommaire = TableOfContents()
        sommaire.levelStyles = [st["toc1"], st["toc2"]]
        sommaire.dotsMinLevel = 0

        histoire += [NextPageTemplate("normal"), PageBreak()]
        if not court:
            histoire += [H1("Sommaire"), sommaire, PageBreak()]

        # 1. Résumé
        histoire.append(H1(f"{next(num)}. Résumé"))
        for ph in texte_resume(nom_projet, calcul, zones_entree):
            histoire.append(P(ph))
        lignes = [["Indicateur", "Valeur"],
                  ["Zones d'étude", fr(total["n_zones"], 0)], ["Surface totale", f"{fr(total['surface_km2'], 1)} km²"], ["Abonnés", fr(total["n_abonnes"], 0)],
                  ["Sites imposés par la couverture", fr(total["n_couv"], 0)], ["Sites imposés par la capacité", fr(total["n_cap"], 0)], ["Nombre de sites retenu", fr(total["n_final"], 0)]]
        if couts_ok:
            lignes += [["CAPEX", _m(couts_["capex_k"])], [f"Coût total sur {couts_['horizon_ans']} an(s)", _m(couts_["total_horizon_k"])]]
        if not court:
            histoire.append(KeepTogether([H2("Chiffres clés"), tableau(lignes, [11, 6.4], num=(1,))]))
        ok_n = len(ok)
        if ok_n and not court:
            histoire.append(Spacer(1, 6))
            histoire.append(P(f"Les {fr(total['n_final'], 0)} sites retenus sont la somme des sites de chaque zone : chaque zone arrondit son résultat à l'entier supérieur, "
                              "le total peut donc dépasser de quelques sites un calcul unique sur la surface totale.", "enc"))
        histoire.append(saut())

        if not court:
            # 2. Contexte
            histoire.append(H1(f"{next(num)}. Contexte et périmètre"))
            histoire.append(P("Ce travail s'inscrit dans le projet 6 du cours d'ingénierie des réseaux mobiles (ESP/UCAD). L'objectif est d'estimer, pour une ou plusieurs zones, "
                              "le nombre de sites LTE (eNodeB) nécessaires, ainsi que le coût et le spectre associés. Le dimensionnement se place en amont de la planification radio : "
                              "il repose sur des formules et des modèles statistiques, pas sur une simulation du terrain."))
            histoire.append(H2("Ce que fait l'outil"))
            for t in ["Bilan de liaison descendant et montant, avec marges de shadowing, de pénétration et d'interférence.",
                      "Propagation par les modèles de Hata choisis selon la bande : Okumura-Hata sous 1 500 MHz, COST231-Hata de 1 500 à 2 000 MHz (extrapolé au-delà), corrigés selon l'environnement (urbain, suburbain, rural).",
                      "Nombre de sites imposé par la couverture, puis par la capacité ; le plus grand des deux est retenu.",
                      "Coûts d'investissement (CAPEX) et d'exploitation (OPEX), répartition des fréquences par motif de réutilisation."]:
                histoire.append(Paragraph(t, st["p"], bulletText="•"))
            histoire.append(H2("Ce qu'il ne fait pas"))
            for t in ["Pas de prédiction de couverture sur le terrain (relief, bâti, cartes de champ) ni de placement optimisé des sites.",
                      "Pas d'affectation des fréquences cellule par cellule ni de planification des interférences.",
                      "Les sites affichés sur la carte sont placés sur un réseau hexagonal, à titre indicatif."]:
                histoire.append(Paragraph(t, st["p"], bulletText="•"))

        # 3. Méthode
        histoire.append(H1(f"{next(num)}. Méthode de dimensionnement"))
        histoire.append(P("Le nombre de sites résulte d'une chaîne de calcul en cinq étapes, appliquée séparément à chaque zone puis additionnée."))
        etapes = [("1. Bilan de liaison", "On calcule l'affaiblissement maximal admissible (MAPL) dans chaque sens à partir des puissances, gains, pertes, de la sensibilité du récepteur et des marges. Le sens le plus faible limite la portée."),
                  ("2. Propagation", "Un modèle de Hata relie l'affaiblissement à la distance : Okumura-Hata sous 1 500 MHz (700, 800, 900 MHz), COST231-Hata de 1 500 à 2 000 MHz (1 800 MHz), extrapolé au-delà (2 100, 2 600 MHz). En l'inversant pour le MAPL retenu, on obtient le rayon de cellule."),
                  ("3. Couverture", "Un site tri-sectoriel couvre environ 1,95 R² : le nombre de sites de couverture est la surface de la zone divisée par cette surface, arrondie à l'entier supérieur."),
                  ("4. Capacité", "Le débit d'une cellule est la bande passante multipliée par l'efficacité spectrale moyenne. Le nombre de sites de capacité est le trafic demandé en heure chargée divisé par le débit d'un site."),
                  ("5. Résultat", "Le nombre de sites est le maximum entre la couverture et la capacité.")]
        histoire.append(tableau([["Étape", "Principe"]] + [[a, b] for a, b in etapes], [3.6, 13.8]))
        if ok:
            z0 = max(ok, key=lambda z: z["res"]["n_final"])
            r, p = z0["res"], z0["res"]["params"]
            histoire.append(H2(f"Application numérique : zone « {_e(_nom_zone(zones_entree, z0['id']))} »"))
            for f in [f"Sensibilité DL = -174 + 10 log10({fr(p['bande_mhz'] * 1e6, 0)}) + {fr(p['dl_nf_db'], 1)} + {fr(r['sinr_dl_utilise'], 1)} = {fr(r['sensibilite_dl'], 1)} dBm",
                      f"MAPL DL = {fr(p['dl_ptx_dbm'], 0)} + {fr(p['dl_gain_db'], 0)} - {fr(p['dl_pertes_db'], 0)} + {fr(p['dl_div_db'], 0)} - ({fr(r['sensibilite_dl'], 1)}) - {fr(p['marges_db'], 0)} = {fr(r['mapl_dl'], 1)} dB",
                      f"MAPL UL = {fr(r['mapl_ul'], 1)} dB  ->  MAPL retenu = {fr(r['mapl'], 1)} dB",
                      f"Rayon = 10^(({fr(r['mapl'], 1)} - {fr(r['k'], 1)}) / {fr(r['b'], 1)}) = {fr(r['rayon_km'], 3)} km",
                      f"Surface d'un site = 1,95 x {fr(r['rayon_km'], 3)}² = {fr(r['surface_site_km2'], 3)} km²   (couverture : {fr(r['n_couv'], 0)} sites)",
                      f"Débit d'un site = {p['n_secteurs']} x {fr(p['bande_mhz'], 0)} MHz x {fr(r['efficacite_utilisee'], 2)} bit/s/Hz = {fr(r['debit_site_mbps'], 1)} Mbit/s   (capacité : {fr(r['n_cap'], 0)} sites)"]:
                histoire.append(Paragraph(f.replace("<", "&lt;"), st["form"]))
        histoire.append(saut())

        # 4. Hypothèses
        histoire.append(H1(f"{next(num)}. Hypothèses"))
        if ok:
            p0 = ok[0]["res"]["params"]
            histoire.append(P("Les paramètres radio ci-dessous sont communs à toutes les zones, sauf mention contraire. Les marges de pénétration et la correction de ville dépendent de la morphologie de chaque zone."))
            lignes = [["Paramètre", "Valeur", "Unité"]]
            for cle, (lib, unite) in LABELS.items():
                if cle in p0 and cle not in ZONE_SEULEMENT and (not court or cle in CLES_COURT):
                    v = p0[cle]
                    lignes.append([lib, fr(v, 2 if isinstance(v, float) and not float(v).is_integer() else 0), unite])
            histoire.append(tableau(lignes, [10, 4, 3.4], num=(1,)))
            propres = [(z, z["res"]["surcharges"]) for z in ok if z["res"].get("surcharges")]
            if propres:
                histoire.append(H2("Paramètres propres à certaines zones"))
                for z, cles in propres:
                    detail = ", ".join(f"{_bas(LABELS.get(k, (k, ''))[0])} = {fr(z['res']['params'][k], 2 if not float(z['res']['params'][k]).is_integer() else 0)} {LABELS.get(k, ('', ''))[1]}".strip() for k in cles if k in z["res"]["params"])
                    histoire.append(Paragraph(f"<b>{_e(_nom_zone(zones_entree, z['id']))}</b> : {_e(detail)}.", st["p"], bulletText="•"))
            histoire.append(H2("Morphologies des zones"))
            lignes = [["Zone", "Morphologie", "Fréquence et modèle de propagation", "Marges totales (dB)"]]
            for z in ok:
                ze = next((x for x in zones_entree if str(x.get("id")) == z["id"]), {})
                lignes.append([_nom_zone(zones_entree, z["id"]), morph.get(ze.get("morphologie"), {}).get("libelle", ze.get("morphologie", "")),
                               f"{fr(z['res']['params']['f_mhz'], 0)} MHz : {z['res'].get('modele', 'COST231-Hata')}, {TYPES_ZONE.get(z['res']['params']['type_zone'], '')}", fr(z["res"]["params"]["marges_db"], 0)])
            histoire.append(tableau(lignes, [3.6, 3.2, 8, 2.6], num=(3,)))
        histoire.append(CondPageBreak(11 * cm))

        if not court:
            # 5. Résultats par zone
            histoire.append(H1(f"{next(num)}. Résultats par zone"))
            lignes = [["Zone", "Morph.", "Surface (km²)", "Abonnés", "MAPL (dB)", "Rayon (km)", "Sites couv.", "Sites cap.", "Sites total", "Limité par"]]
            for z in calcul["zones"]:
                ze = next((x for x in zones_entree if str(x.get("id")) == z["id"]), {})
                lib = morph.get(ze.get("morphologie"), {}).get("libelle", ze.get("morphologie", ""))
                if z["ok"]:
                    r = z["res"]
                    lignes.append([_e(_nom_zone(zones_entree, z["id"])), lib, fr(r["params"]["zone_km2"], 2), fr(r["params"]["n_abonnes"], 0), fr(r["mapl"], 1), fr(r["rayon_km"], 3),
                                   fr(r["n_couv"], 0), fr(r["n_cap"], 0), f"<b>{fr(r['n_final'], 0)}</b>", r["limitant"]])
                else:
                    lignes.append([_e(_nom_zone(zones_entree, z["id"])), lib, "", "", "", "", "", "", "Erreur", _e(z["erreur"])])
            lignes.append(["Total", "", fr(total["surface_km2"], 2), fr(total["n_abonnes"], 0), "", "", fr(total["n_couv"], 0), fr(total["n_cap"], 0), fr(total["n_final"], 0), ""])
            histoire.append(tableau(lignes, [2.7, 1.9, 1.8, 1.7, 1.4, 1.5, 1.4, 1.3, 1.5, 2.2], num=(2, 3, 4, 5, 6, 7, 8), total_derniere=True))
            histoire.append(Spacer(1, 8))
            if ok:
                noms = [(_nom_zone(zones_entree, z["id"]))[:16] for z in ok]
                histoire.append(barres("Sites exigés par la couverture et par la capacité", noms, [[z["res"]["n_couv"] for z in ok], [z["res"]["n_cap"] for z in ok]],
                                       [BLEU, ORANGE], [("Couverture", BLEU), ("Capacité", ORANGE)]))
                histoire.append(P(f"Figure {next(fig)} : pour chaque zone, le plus grand des deux nombres de sites est retenu.", "leg"))
                histoire.append(H2("Lecture zone par zone"))
                for z in ok:
                    for k, ph in enumerate(texte_zone(z, zones_entree, morph)):
                        histoire.append(P(ph))
            histoire.append(CondPageBreak(11 * cm))

        # 6. Bilan de liaison
        histoire.append(H1(f"{next(num)}. Bilan de liaison"))
        histoire.append(P("Le bilan est établi dans les deux sens. Le sens montant est souvent plus contraignant : le mobile émet à 23 dBm environ, contre plus de 40 dBm pour la station. "
                          "Le MAPL retenu est le plus petit des deux, car la liaison doit fonctionner dans les deux sens."))
        if ok:
            lignes = [["Zone", "Sensib. DL (dBm)", "Sensib. UL (dBm)", "MAPL DL (dB)", "MAPL UL (dB)", "MAPL retenu", "Sens limitant", "Rayon (km)"]]
            for z in ok:
                r = z["res"]
                lignes.append([_e(_nom_zone(zones_entree, z["id"])), fr(r["sensibilite_dl"], 1), fr(r["sensibilite_ul"], 1), fr(r["mapl_dl"], 1), fr(r["mapl_ul"], 1), f"<b>{fr(r['mapl'], 1)}</b>",
                               "montant" if r["mapl_ul"] <= r["mapl_dl"] else "descendant", fr(r["rayon_km"], 3)])
            histoire.append(tableau(lignes, [2.9, 2.2, 2.2, 2.0, 2.0, 2.0, 2.2, 1.9], num=(1, 2, 3, 4, 5, 7)))
            histoire.append(Spacer(1, 6))
            r0 = max(ok, key=lambda z: z["res"]["n_final"])["res"]
            histoire.append(P(f"Pour la zone la plus dense, la liaison {'montante' if r0['mapl_ul'] <= r0['mapl_dl'] else 'descendante'} limite le bilan avec {fr(abs(r0['mapl_dl'] - r0['mapl_ul']), 1)} dB d'écart. "
                              f"Chaque décibel gagné sur le MAPL agrandit le rayon d'environ {fr((10 ** (1 / r0['b']) - 1) * 100, 1)} %, et réduit d'environ {fr((1 - 10 ** (-2 / r0['b'])) * 100, 1)} % le nombre de sites exigés par la couverture."))
        # 7. Capacité
        histoire.append(H1(f"{next(num)}. Capacité"))
        histoire.append(P("La capacité d'une cellule dépend de la bande passante et de l'efficacité spectrale moyenne, qui résume la modulation, le codage et l'interférence. "
                          "Le dimensionnement compare le trafic demandé en heure chargée à la capacité des sites, dans le sens descendant et dans le sens montant."))
        if ok:
            lignes = [["Zone", "Débit cellule (Mbit/s)", "Débit site (Mbit/s)", "Trafic demandé (Mbit/s)", "Sites trafic DL", "Sites utilisateurs DL", "Sites cap. UL", "Sites cap."]]
            for z in ok:
                r = z["res"]
                lignes.append([_e(_nom_zone(zones_entree, z["id"])), fr(r["debit_cellule_mbps"], 1), fr(r["debit_site_mbps"], 1), fr(r["trafic_mbps"], 0), fr(r["n_cap_trafic"], 0),
                               fr(r["n_cap_utilisateurs"], 0), fr(r["n_cap_ul"], 0), f"<b>{fr(r['n_cap'], 0)}</b>"])
            histoire.append(tableau(lignes, [2.9, 2.2, 2.2, 2.4, 2.0, 2.2, 1.8, 1.7], num=(1, 2, 3, 4, 5, 6, 7)))
        # Qualité de service
        histoire.append(H1(f"{next(num)}. Qualité de service"))
        histoire.append(P("La qualité de service est mesurée ici par la probabilité qu'un utilisateur ne trouve pas de ressource au débit cible. Une cellule sert simultanément "
                          "au plus « débit de la cellule / débit cible » utilisateurs ; chaque abonné est actif avec la probabilité 1 / overbooking ; la loi d'Erlang B donne alors le blocage. "
                          "Le critère « blocage maximal visé » peut aussi imposer un nombre de sites (il est inactif lorsque sa valeur est 0)."))
        if ok:
            lignes = [["Zone", "Utilisateurs simultanés", "Charge de la cellule", "Blocage", "Blocage visé", "Débit au bord DL (Mbit/s)", "Débit au bord UL (Mbit/s)"]]
            for z in ok:
                r, p = z["res"], z["res"]["params"]
                lignes.append([_e(_nom_zone(zones_entree, z["id"])), fr(r["qos_slots"], 0), f"{fr(r['qos_charge_pct'], 0)} %", f"<b>{fr(r['qos_blocage_pct'], 2)} %</b>",
                               f"{fr(r['qos_cible_pct'], 1)} %" if r["qos_cible_pct"] > 0 else "non utilisé",
                               f"{fr(r['debit_bord_dl_mbps'], 2)} ({'cible atteinte' if r['bord_dl_ok'] else 'sous la cible de ' + fr(p['debit_dl_user_mbps'], 1)})",
                               f"{fr(r['debit_bord_ul_mbps'], 2)} ({'cible atteinte' if r['bord_ul_ok'] else 'sous la cible de ' + fr(p['debit_ul_user_mbps'], 1)})"])
            histoire.append(tableau(lignes, [2.7, 2.2, 2.1, 1.9, 2.0, 3.3, 3.2], num=(1, 2, 3)))
            histoire.append(Spacer(1, 6))
            zq = max(ok, key=lambda z: z["res"]["n_final"])
            rq = zq["res"]
            histoire.append(P(f"Pour la zone « {_e(_nom_zone(zones_entree, zq['id']))} », une cellule sert {fr(rq['qos_slots'], 0)} utilisateurs à la fois au débit cible ; "
                              f"avec {fr(rq['n_final'], 0)} sites, elle est chargée à {fr(rq['qos_charge_pct'], 0)} % et le blocage est de {fr(rq['qos_blocage_pct'], 2)} %."
                              + (" La charge dépasse 100 % : le critère de capacité par débit moyen est respecté mais pas la qualité de service." if rq["qos_charge_pct"] >= 100 and rq["qos_cible_pct"] <= 0 else "")
                          + (f" Le blocage visé de {fr(rq['qos_cible_pct'], 1)} % est {'respecté' if rq['qos_ok'] else 'dépassé'}"
                                 + (f" ; il exige au moins {fr(rq['qos_n_sites'], 0)} sites." if rq["qos_n_sites"] else ".") if rq["qos_cible_pct"] > 0 else
                                 " Aucun blocage maximal n'est imposé : la valeur est donnée à titre indicatif.")))
            if not court:
                try:
                    from src import analyse as _an
                    q = _an.blocage_vs_sites(rq["params"])
                    series = [list(zip(q["x"], q["y"]))] + ([[(x, q["cible"]) for x in q["x"]]] if q["cible"] > 0 else [])
                    histoire.append(courbes("Blocage selon le nombre de sites (%)", series, [BLEU, ROUGE][:len(series)],
                                            [("Blocage (Erlang B)", BLEU)] + ([("Blocage visé", ROUGE)] if q["cible"] > 0 else []), xlabel="Sites", ylabel="%",
                                            points=[(q["actuel"], q["blocage_actuel"])], fmt_x="%d", fmt_y="%g"))
                    histoire.append(P(f"Figure {next(fig)} : plus il y a de sites, moins les cellules sont chargées et plus le blocage baisse ; le point orange est la zone étudiée.", "leg"))
                except (ValueError, OverflowError, ZeroDivisionError):
                    pass
        histoire.append(saut())

        # 8. Sensibilité
        histoire.append(H1(f"{next(num)}. Analyse de sensibilité"))
        if ok:
            zs = max(ok, key=lambda z: z["res"]["n_final"])
            try:
                from src import analyse
                g = analyse.tous_les_graphiques(zs["res"]["params"], zs["res"]["autres_marges_db"])
                histoire.append(P(f"Les graphiques ci-dessous portent sur la zone « {_e(_nom_zone(zones_entree, zs['id']))} », la plus importante du projet. "
                                  "Ils montrent comment le résultat réagit aux principales hypothèses."))
                histoire.append(courbes("Rayon de cellule selon le MAPL", [list(zip(g["rayon_mapl"]["x"], g["rayon_mapl"]["y"]))], [BLEU], [("Rayon (km)", BLEU), ("Zone", ORANGE)],
                                        xlabel="MAPL (dB)", ylabel="km", points=[(g["rayon_mapl"]["mapl"], zs["res"]["rayon_km"])], fmt_y="%.2f"))
                histoire.append(P(f"Figure {next(fig)} : le rayon croît de façon exponentielle avec le MAPL ; le point orange est la zone étudiée.", "leg"))
                if not court:
                    pen = g["penetration"]
                    histoire.append(barres("Sites de couverture selon la marge de pénétration (dB)", [str(x) for x in pen["x"]], [pen["y"]], [BLEU],
                                           couleurs_barres=[BLEU if x == pen["actuelle"] else "#9DB8D6" for x in pen["x"]], hauteur=5.6))
                    histoire.append(P(f"Figure {next(fig)} : chaque palier de 5 dB de pénétration augmente sensiblement le nombre de sites ; la barre foncée correspond à la valeur retenue.", "leg"))
                    ab = g["abonnes"]
                    histoire.append(courbes("Sites selon le nombre d'abonnés", [list(zip(ab["x"], ab["couverture"])), list(zip(ab["x"], ab["capacite"])), list(zip(ab["x"], ab["final"]))],
                                            [BLEU, ORANGE, "#111827"], [("Couverture", BLEU), ("Capacité", ORANGE), ("Résultat", "#111827")], xlabel="Abonnés", ylabel="sites",
                                            points=[(ab["actuel"], zs["res"]["n_final"])], fmt_x="%d"))
                    histoire.append(P(f"Figure {next(fig)} : la couverture domine tant que les abonnés sont peu nombreux ; au-delà d'environ {fr(ab['seuil'], 0)} abonnés, c'est la capacité qui impose le nombre de sites.", "leg"))
                bd = g["bandes"]["bandes"]
                act = g["bandes"]["actuelle"]
                histoire.append(barres("Sites selon la bande de fréquence (MHz)", [str(b["f_mhz"]) for b in bd], [[b["n_couv"] for b in bd]], [BLEU],
                                       couleurs_barres=[BLEU if b["f_mhz"] == act else "#9DB8D6" for b in bd], hauteur=5.6))
                histoire.append(P(f"Figure {next(fig)} : à paramètres égaux, une bande basse porte plus loin et demande moins de sites de couverture "
                                  f"({fr(bd[0]['n_couv'], 0)} à {bd[0]['f_mhz']} MHz contre {fr(bd[-1]['n_couv'], 0)} à {bd[-1]['f_mhz']} MHz) ; la barre foncée est la bande de la zone.", "leg"))
            except (ValueError, OverflowError, ZeroDivisionError) as erreur:
                histoire.append(P(f"L'analyse de sensibilité n'a pas pu être calculée : {_e(erreur)}"))
        histoire.append(saut())

        # 9. Coûts
        histoire.append(H1(f"{next(num)}. Coûts"))
        if couts_ok:
            c = couts_
            histoire.append(P(f"Le coût est évalué en millions de FCFA (M FCFA, 1 € = 655,957 FCFA). Il se compose d'un investissement initial (CAPEX : équipements, génie civil, transmission, licence de spectre) "
                              f"et d'un coût d'exploitation annuel (OPEX : loyer, énergie, transmission, maintenance). Le coût total est évalué sur {c['horizon_ans']} an(s) : CAPEX + horizon × OPEX."))
            lignes = [["Poste", "Quantité", "Prix unitaire (M FCFA)", "Total (M FCFA)"]]
            for l in c["lignes"]:
                q = (fr(l["quantite"], 1) + " %") if l["unitaire_k"] is None else fr(l["quantite"], 0 if float(l["quantite"]).is_integer() else 1)
                lignes.append([l["poste"], q, "" if l["unitaire_k"] is None else fr(l["unitaire_k"], 2), fr(l["total_k"], 1)])
            lignes += [["CAPEX total", "", "", fr(c["capex_k"], 1)], ["OPEX annuel", "", "", fr(c["opex_an_k"], 1)], [f"Coût total sur {c['horizon_ans']} an(s)", "", "", fr(c["total_horizon_k"], 1)]]
            histoire.append(tableau(lignes, [8.6, 2.6, 3.4, 2.8], num=(1, 2, 3), total_derniere=True))
            histoire.append(Spacer(1, 8))
            capex = [((lambda s: s[:1].upper() + s[1:])(l["poste"].replace("CAPEX : ", "")), l["total_k"]) for l in c["lignes"] if l["poste"].startswith("CAPEX") and l["total_k"] > 0]
            if capex:
                histoire.append(camembert("Répartition du CAPEX", [a for a, _ in capex], [b for _, b in capex]))
                histoire.append(P(f"Figure {next(fig)} : part de chaque poste dans l'investissement initial.", "leg"))
            histoire.append(P(f"Rapporté au réseau, le coût total revient à {_m(c['cout_par_site_k'])} par site et à environ {fr(c['cout_par_abonne_fcfa'], 0)} FCFA par abonné. "
                              "Les prix unitaires sont des hypothèses de travail : ils sont modifiables dans l'outil et à remplacer par des valeurs de référence."))
            if len(c["zones"]) > 1:
                histoire.append(tableau([["Zone", "Sites", "CAPEX (M FCFA)", "OPEX annuel (M FCFA)"]] + [[_e(_nom_zone(zones_entree, z["id"])), fr(z["n_sites"], 0), fr(z["capex_k"], 1), fr(z["opex_an_k"], 1)] for z in c["zones"]],
                                        [7.4, 2.8, 3.8, 3.4], num=(1, 2, 3)))
        else:
            histoire.append(P((couts_ or {}).get("erreur", "Les coûts n'ont pas pu être calculés.")))
        histoire.append(saut())

        if not court:
            # 10. Fréquences
            histoire.append(H1(f"{next(num)}. Répartition des fréquences"))
            if freq_ok:
                f = freq_
                histoire.append(P("Réutiliser la même bande dans toutes les cellules (motif 1) économise le spectre mais augmente les interférences ; un motif plus grand isole mieux les cellules "
                                  "au prix de davantage de spectre. Le tableau compare plusieurs motifs : le spectre requis est le motif K multiplié par la bande d'un canal, "
                                  "et le rapport C/I indicatif vaut (D/R)^n / 6, avec D/R = racine(3K) et six interférents de première couronne."))
                lignes = [["Motif K", "Spectre requis (MHz)", "D/R", "C/I indicatif (dB)", "Cellules par groupe", "Spectre", "C/I >= SINR moyen"]]
                for o in f["options"]:
                    lignes.append([("<b>%d</b>" % o["motif"]) if o["choisi"] else str(o["motif"]), fr(o["bande_requise_mhz"], 1), fr(o["d_sur_r"], 2), fr(o["ci_db"], 1), fr(o["cellules_par_groupe"], 0),
                                   "suffisant" if o["faisable"] else "insuffisant", "oui" if o["ci_suffisant"] else "non"])
                choisi = next(i for i, o in enumerate(f["options"], start=1) if o["choisi"])
                histoire.append(tableau(lignes, [1.9, 3.0, 1.7, 2.9, 2.9, 2.2, 2.8], num=(1, 2, 3, 4), surligne=choisi))
                histoire.append(Spacer(1, 8))
                histoire.append(barres("Spectre requis selon le motif de réutilisation (MHz)", ["K = %d" % o["motif"] for o in f["options"]], [[o["bande_requise_mhz"] for o in f["options"]]], [BLEU],
                                       couleurs_barres=[(VERT if o["faisable"] else ROUGE) for o in f["options"]], ligne=f["bande_totale_mhz"], hauteur=5.8, fmt_y="%g"))
                histoire.append(P(f"Figure {next(fig)} : la ligne en pointillés marque les {fr(f['bande_totale_mhz'], 1)} MHz disponibles ; les barres rouges les dépassent.", "leg"))
                histoire.append(P(f"Pour le motif choisi (K = {f['motif']}), le spectre requis est de {fr(f['bande_requise_mhz'], 1)} MHz, soit "
                                  f"{'une marge de ' + fr(f['marge_spectre_mhz'], 1) + ' MHz' if f['faisable'] else 'un déficit de ' + fr(-f['marge_spectre_mhz'], 1) + ' MHz'} par rapport au spectre disponible. "
                                  "En LTE, le motif 1 est courant : l'interférence est alors gérée par la planification fine, hors du périmètre de cet outil."))
            else:
                histoire.append(P((freq_ or {}).get("erreur", "La répartition des fréquences n'a pas pu être calculée.")))

        # Comparaison de scénarios
        if comparaison and len(comparaison["scenarios"]) > 1 and not court:
            sc = comparaison["scenarios"]
            histoire.append(H1(f"{next(num)}. Comparaison de scénarios"))
            histoire.append(P("Chaque scénario modifie quelques hypothèses du projet actuel : les valeurs imposées s'appliquent à toutes les zones (elles remplacent celles d'une zone) "
                              "et la croissance des abonnés s'applique à chaque zone. Les écarts sont mesurés par rapport au projet actuel."))
            def modifs(m):
                if not m:
                    return "-"
                out = []
                for k, v in m.items():
                    if k == "croissance_abonnes_pct":
                        out.append(f"abonnés {'+' if v >= 0 else ''}{fr(v, 0)} %")
                    else:
                        lib, unite = LABELS.get(k, (k, ""))
                        out.append(f"{_bas(lib)} = {fr(v, 2 if not float(v).is_integer() else 0)} {unite}".strip())
                return "<br/>".join(_e(x) if "<" not in x else x for x in out)
            base_s = sc[0]
            def delta(v, ref):
                return "" if not ref or v == ref else f" ({'+' if v > ref else ''}{fr(100 * (v - ref) / ref, 0)} %)"
            nn = len(sc)
            larg = [3.6] + [round((17.4 - 3.6) / nn, 2)] * nn
            def cellule(s, f, vide="-"):
                return f(s) if s.get("ok") else vide
            lignes = [["Indicateur"] + [_e(s["nom"]) for s in sc],
                      ["Modifications"] + [modifs(s["modifs"]) for s in sc],
                      ["Sites (couverture)"] + [cellule(s, lambda s: fr(s["total"]["n_couv"], 0)) for s in sc],
                      ["Sites (capacité)"] + [cellule(s, lambda s: fr(s["total"]["n_cap"], 0)) for s in sc],
                      ["<b>Sites retenus</b>"] + [cellule(s, lambda s: f"<b>{fr(s['total']['n_final'], 0)}</b>{delta(s['total']['n_final'], base_s['total']['n_final'] if base_s.get('ok') else 0)}") for s in sc],
                      ["Limité par"] + [cellule(s, lambda s: ", ".join(s["limitants"])) for s in sc],
                      ["CAPEX"] + [cellule(s, lambda s: _m(s["couts"]["capex_k"]) if s.get("couts") else "-") for s in sc],
                      ["OPEX annuel"] + [cellule(s, lambda s: _m(s["couts"]["opex_an_k"]) if s.get("couts") else "-") for s in sc],
                      ["Coût total"] + [cellule(s, lambda s: (_m(s["couts"]["total_horizon_k"]) + delta(s["couts"]["total_horizon_k"], base_s["couts"]["total_horizon_k"] if base_s.get("couts") else 0)) if s.get("couts") else "-") for s in sc],
                      ["Coût par abonné"] + [cellule(s, lambda s: f"{fr(s['couts']['cout_par_abonne_fcfa'], 0)} FCFA" if s.get("couts") else "-") for s in sc],
                      ["Spectre requis"] + [cellule(s, lambda s: (f"{fr(s['spectre']['bande_requise_mhz'], 1)} MHz" + ("" if s["spectre"]["faisable"] else " (insuffisant)")) if s.get("spectre") else "-") for s in sc]]
            histoire.append(tableau(lignes, larg, num=tuple(range(1, nn + 1))))
            erreurs = [s for s in sc if not s.get("ok")]
            for s in erreurs:
                histoire.append(P(f"<b>{_e(s['nom'])}</b> n'a pas pu être calculé : {_e(s.get('erreur') or 'aucune zone calculable')}.", "p"))
            valides = [s for s in sc if s.get("ok")]
            if len(valides) > 1:
                histoire.append(Spacer(1, 8))
                histoire.append(barres("Sites retenus par scénario", [s["nom"][:14] for s in valides], [[s["total"]["n_final"] for s in valides]], [BLEU],
                                       couleurs_barres=[BLEU if s is base_s else "#9DB8D6" for s in valides], hauteur=5.2))
                histoire.append(P(f"Figure {next(fig)} : nombre de sites retenus ; la barre foncée est le projet actuel.", "leg"))
                avec_couts = [s for s in valides if s.get("couts")]
                if avec_couts:
                    moins = min(avec_couts, key=lambda s: s["couts"]["total_horizon_k"])
                    pl = min(valides, key=lambda s: s["total"]["n_final"])
                    histoire.append(P(f"Le scénario le moins coûteux sur {moins['couts']['horizon_ans']} an(s) est « {_e(moins['nom'])} » ({_m(moins['couts']['total_horizon_k'])}) ; "
                                      f"celui qui demande le moins de sites est « {_e(pl['nom'])} » ({fr(pl['total']['n_final'], 0)} sites). "
                                      "Un scénario moins cher n'est pas forcément réalisable : vérifier le spectre disponible et la capacité."))

        # 11. Limites et recommandations
        histoire.append(H1(f"{next(num)}. Limites et recommandations"))
        for t in recommandations(calcul, zones_entree):
            histoire.append(Paragraph(t, st["p"], bulletText="•"))
        histoire.append(saut())

        # Annexes
        histoire.append(H1("Annexe A : formules utilisées"))
        for titre, formules in [
            ("Bilan de liaison", ["Sensibilité (dBm) = -174 + 10 log10(B) + NF + SINR requis", "MAPL (dB) = P + G(émission) - pertes + gain de diversité - sensibilité - marges", "MAPL retenu = min(MAPL descendant, MAPL montant)"]),
            ("Propagation (Okumura-Hata, 150 à 1500 MHz)", ["L = 69,55 + 26,16 log10(f) - 13,82 log10(hb) - a(hm) + [44,9 - 6,55 log10(hb)] log10(d)",
                                                             "Pas de terme CM ; corrections suburbain et rural identiques à celles du COST231-Hata"]),
            ("Propagation (COST231-Hata, 1500 à 2000 MHz ; extrapolé jusqu'à 2700 MHz)", ["L = 46,3 + 33,9 log10(f) - 13,82 log10(hb) - a(hm) + [44,9 - 6,55 log10(hb)] log10(d) + CM",
                                                             "a(hm) = (1,1 log10 f - 0,7) hm - (1,56 log10 f - 0,8)", "d = 10^((MAPL - K) / B)   avec B = 44,9 - 6,55 log10(hb)"]),
            ("Couverture et capacité", ["Surface d'un site = 2,6 / 1,73 / 1,95 x R² pour 1, 2 ou 3 secteurs", "Sites de couverture = plafond(surface de la zone / surface d'un site)",
                                        "Débit d'une cellule = bande x efficacité spectrale ; débit d'un site = secteurs x débit de cellule", "Sites de capacité = plafond(trafic demandé / débit d'un site)",
                                        "Sites retenus = max(couverture, capacité)"]),
            ("Réutilisation des fréquences", ["D / R = racine(3 K)", "C/I indicatif = (D/R)^n / 6, avec n la pente du modèle de propagation"])]:
            histoire.append(H2(titre))
            for f in formules:
                histoire.append(Paragraph(f.replace("<", "&lt;"), st["form"]))

        if not court:
            try:
                from src import validation_td
                v = validation_td.cas_validation()
                histoire.append(H1("Annexe B : validation sur le TD"))
                histoire.append(P(f"Le moteur de calcul a été vérifié sur les exercices du TD : {v['controles_ok']} contrôle(s) conforme(s) sur {v['controles']}. "
                                  "Les cas de la partie 1 (bilan de liaison équilibré ou non) sont comparés au corrigé ; les exercices de la partie 2 (loi d'Erlang B) "
                                  "sont recalculés puis contrôlés sur la table d'Erlang de l'annexe du TD."))
                lignes = [["Exercice", "Contrôles conformes"]]
                for cas in v["cas"]:
                    ctr = [e["ok"] for e in cas["etapes"] if e["ok"] is not None]
                    lignes.append([_e(cas["titre"]), f"{sum(1 for o in ctr if o)} / {len(ctr)}" if ctr else "recalcul (sans valeur de référence)"])
                histoire.append(tableau(lignes, [12.4, 5], num=(1,)))
            except Exception:  # l'annexe est un plus : une erreur ne doit pas empêcher le rapport
                pass
        return histoire

    histoire = histoire_pdf()

    # --- gabarit ---------------------------------------------------------------
    class Rapport(BaseDocTemplate):
        def afterFlowable(self, f):
            if isinstance(f, Paragraph) and f.style.name in ("H1", "H2"):
                niveau = 0 if f.style.name == "H1" else 1
                cle = "sec-" + "".join(ch if ch.isalnum() else "-" for ch in f.getPlainText())[:60]
                self.canv.bookmarkPage(cle)
                self.canv.addOutlineEntry(f.getPlainText(), cle, level=niveau, closed=True)
                if niveau == 0 and f.getPlainText() != "Sommaire":
                    self.notify("TOCEntry", (niveau, f.getPlainText(), self.page, cle))

    class Numerotee(pdfcanvas.Canvas):
        def __init__(self, *a, **k):
            super().__init__(*a, **k)
            self.pages = []

        def showPage(self):
            self.pages.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            n = len(self.pages)
            for etat in self.pages:
                self.__dict__.update(etat)
                if self._pageNumber > 1:
                    self.setStrokeColor(C("#C9D4E2")); self.setLineWidth(0.6)
                    self.line(1.8 * cm, A4[1] - 1.45 * cm, A4[0] - 1.8 * cm, A4[1] - 1.45 * cm)
                    self.line(1.8 * cm, 1.5 * cm, A4[0] - 1.8 * cm, 1.5 * cm)
                    self.setFont("Helvetica", 8); self.setFillColor(C(GRIS))
                    self.drawString(1.8 * cm, A4[1] - 1.2 * cm, "Rapport de dimensionnement LTE")
                    self.drawRightString(A4[0] - 1.8 * cm, A4[1] - 1.2 * cm, nom_projet[:60])
                    self.drawString(1.8 * cm, 1.0 * cm, f"Édité le {maintenant.strftime('%d/%m/%Y')} - ESP/UCAD, ingénierie des réseaux mobiles")
                    self.drawRightString(A4[0] - 1.8 * cm, 1.0 * cm, f"Page {self._pageNumber} / {n}")
                super().showPage()
            super().save()

    def couverture(canv, doc):
        W, Hh = A4
        canv.saveState()
        canv.setFillColor(bleu); canv.rect(0, Hh - 10.2 * cm, W, 10.2 * cm, stroke=0, fill=1)
        canv.setFillColor(C(ORANGE)); canv.rect(0, Hh - 10.2 * cm, W, 0.28 * cm, stroke=0, fill=1)
        canv.setFillColor(colors.white)
        canv.setFont("Helvetica", 10); canv.drawString(2.2 * cm, Hh - 3.0 * cm, "PROJET 6  -  INGÉNIERIE DES RÉSEAUX MOBILES")
        canv.setFont("Helvetica-Bold", 32); canv.drawString(2.2 * cm, Hh - 5.4 * cm, "Rapport de")
        canv.drawString(2.2 * cm, Hh - 6.9 * cm, "dimensionnement LTE")
        canv.setFont("Helvetica", 15); canv.drawString(2.2 * cm, Hh - 8.6 * cm, f"Projet « {nom_projet[:55]} »")
        canv.setFont("Helvetica", 9.5); canv.drawString(2.2 * cm, Hh - 9.5 * cm, f"Édité le {maintenant.strftime('%d/%m/%Y à %H:%M')}")
        cartes = [(fr(total["n_final"], 0), "sites"), (fr(total["n_zones"], 0), "zone(s) d'étude"), (_m(couts_["capex_k"]) if couts_ok else "-", "CAPEX"),
                  (_m(couts_["total_horizon_k"]) if couts_ok else "-", f"coût sur {couts_['horizon_ans']} an(s)" if couts_ok else "coût total")]
        cw, gap = (W - 4.4 * cm - 3 * 0.4 * cm) / 4, 0.4 * cm
        for i, (val, lab) in enumerate(cartes):
            x = 2.2 * cm + i * (cw + gap)
            canv.setFillColor(clair); canv.roundRect(x, Hh - 14.2 * cm, cw, 2.7 * cm, 0.25 * cm, stroke=0, fill=1)
            canv.setFillColor(bleu); canv.setFont("Helvetica-Bold", 17 if len(val) < 9 else 13); canv.drawCentredString(x + cw / 2, Hh - 12.55 * cm, val)
            canv.setFillColor(C(GRIS)); canv.setFont("Helvetica", 8.5); canv.drawCentredString(x + cw / 2, Hh - 13.4 * cm, lab)
        canv.setFillColor(C("#374151")); canv.setFont("Helvetica", 10)
        lignes = [f"{_pluriel(total['n_zones'], 'zone')} d'étude, {fr(total['surface_km2'], 1)} km², {fr(total['n_abonnes'], 0)} abonnés.",
                  f"{fr(total['n_couv'], 0)} sites imposés par la couverture, {fr(total['n_cap'], 0)} par la capacité : {fr(total['n_final'], 0)} sites retenus."]
        for i, l in enumerate(lignes):
            canv.drawString(2.2 * cm, Hh - 16.2 * cm - i * 0.6 * cm, l)
        canv.setStrokeColor(C("#C9D4E2")); canv.line(2.2 * cm, 3.0 * cm, W - 2.2 * cm, 3.0 * cm)
        canv.setFillColor(C(GRIS)); canv.setFont("Helvetica", 9)
        canv.drawString(2.2 * cm, 2.3 * cm, "ESP / UCAD  -  DIC3 TR / M2 SRT  -  Ingénierie des réseaux mobiles")
        canv.drawString(2.2 * cm, 1.75 * cm, "Document généré par l'outil de dimensionnement LTE. Les valeurs radio et les prix sont des hypothèses de travail.")
        canv.restoreState()

    tampon = io.BytesIO()
    doc = Rapport(tampon, pagesize=A4, title=f"Rapport de dimensionnement LTE - {nom_projet}", author="Outil de dimensionnement LTE", subject="Dimensionnement LTE")
    cadre = Frame(1.8 * cm, 1.9 * cm, A4[0] - 3.6 * cm, A4[1] - 3.9 * cm, id="n", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    doc.addPageTemplates([PageTemplate(id="garde", frames=[Frame(2.2 * cm, 3.2 * cm, A4[0] - 4.4 * cm, 2 * cm, id="g")], onPage=couverture),
                          PageTemplate(id="normal", frames=[cadre])])
    doc.multiBuild(histoire, canvasmaker=Numerotee)
    return tampon.getvalue()
