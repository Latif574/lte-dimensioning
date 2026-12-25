import io
import re

import pytest
from server import calculer_projet, export_projet_excel, rapport_projet_pdf

ZONES = [
    {"id": "a", "nom": "Dakar", "morphologie": "dense_urbain", "surface_km2": 50, "n_abonnes": 50000, "penetration_db": 15},
    {"id": "b", "nom": "Thiès", "morphologie": "rural", "surface_km2": 200, "n_abonnes": 3000},
    {"id": "c", "nom": "Invalide", "morphologie": "urbain", "surface_km2": 0, "n_abonnes": 10},
]
DONNEES = {"nom": "Test", "hypotheses": {}, "zones": ZONES}


def evaluer(wb, feuille, adresse, pile=()):
    """Mini-évaluateur des formules utilisées (SUM, MAX, MIN, IF, opérations) pour vérifier les classeurs sans Excel."""
    from openpyxl.utils import column_index_from_string, get_column_letter
    v = wb[feuille][adresse].value
    if not (isinstance(v, str) and v.startswith("=")):
        return v
    expr = v[1:]

    def val(f, a):
        return evaluer(wb, f, a, pile + ((feuille, adresse),)) or 0

    def plage(f, a, b):
        ca, ra = re.match(r"([A-Z]+)(\d+)", a).groups()
        cb, rb = re.match(r"([A-Z]+)(\d+)", b).groups()
        return [val(f, f"{get_column_letter(c)}{r}") for r in range(int(ra), int(rb) + 1) for c in range(column_index_from_string(ca), column_index_from_string(cb) + 1)]

    feu = r"(?:'([^']+)'!|([A-Za-zÀ-ÿ]+)!)?"
    expr = re.sub(feu + r"([A-Z]+\d+):([A-Z]+\d+)", lambda m: f"plage({(m.group(1) or m.group(2) or feuille)!r},{m.group(3)!r},{m.group(4)!r})", expr)
    expr = re.sub(feu + r"(?<![\w'\"])([A-Z]{1,2}\d+)(?![\w'\"(])", lambda m: f"val({(m.group(1) or m.group(2) or feuille)!r},{m.group(3)!r})", expr)
    env = {"val": val, "plage": plage, "SUM": lambda *a: sum(sum(x) if isinstance(x, list) else x for x in a),
           "MAX": lambda *a: max(y for x in a for y in (x if isinstance(x, list) else [x])), "MIN": lambda *a: min(y for x in a for y in (x if isinstance(x, list) else [x])),
           "IF": lambda c, a, b: a if c else b}
    return eval(expr, {"__builtins__": {}}, env)


def test_pdf_projet():
    pdf = rapport_projet_pdf(DONNEES)
    assert pdf[:5] == b"%PDF-" and len(pdf) > 10000


def test_pdf_projet_une_zone_et_pages():
    import pypdf
    donnees = {"nom": "Exemple", "hypotheses": {}, "zones": [ZONES[0]]}
    pages = pypdf.PdfReader(io.BytesIO(rapport_projet_pdf(donnees))).pages
    assert 9 <= len(pages) <= 13
    texte = "\n".join(p.extract_text() for p in pages)
    for mot in ["Rapport de", "Sommaire", "1. Résumé", "Méthode de dimensionnement", "Analyse de sensibilité", "Annexe B", "201 sites"]:
        assert mot in texte


def test_excel_projet_structure():
    openpyxl = pytest.importorskip("openpyxl")
    wb = openpyxl.load_workbook(io.BytesIO(export_projet_excel(DONNEES)))
    assert wb.sheetnames == ["Résumé", "Zones", "Bilan de liaison", "Capacité", "Qualité de service", "Coûts", "Fréquences", "Paramètres radio"]
    assert wb["Zones"]["A5"].value == "Dakar" and wb["Zones"]["G5"].value == 201
    assert wb["Zones"]["J7"].value.startswith("Erreur")                  # la zone invalide est signalée, pas bloquante
    assert len(wb["Zones"]._charts) == 1 and len(wb["Coûts"]._charts) == 1


def test_excel_formules_coherentes_avec_le_moteur():
    openpyxl = pytest.importorskip("openpyxl")
    wb = openpyxl.load_workbook(io.BytesIO(export_projet_excel(DONNEES)))
    calc = calculer_projet(DONNEES)
    t, c = calc["total"], calc["couts"]
    assert evaluer(wb, "Zones", "I5") == 201
    assert evaluer(wb, "Résumé", "B10") == t["n_final"]
    assert evaluer(wb, "Coûts", "D14") == pytest.approx(c["capex_k"])
    assert evaluer(wb, "Coûts", "D15") == pytest.approx(c["opex_an_k"])
    assert evaluer(wb, "Coûts", "D16") == pytest.approx(c["total_horizon_k"])
    assert evaluer(wb, "Coûts", "D17") == pytest.approx(c["cout_par_site_k"])
    assert evaluer(wb, "Résumé", "B11") == pytest.approx(c["capex_k"])
    assert evaluer(wb, "Bilan de liaison", "H5") == pytest.approx(calc["zones"][0]["res"]["mapl"], abs=0.01)


def test_projet_sans_zone_valide():
    with pytest.raises(ValueError):
        rapport_projet_pdf({"nom": "x", "zones": []})


def test_excel_camembert_lisible():
    openpyxl = pytest.importorskip("openpyxl")
    wb = openpyxl.load_workbook(io.BytesIO(export_projet_excel(DONNEES)))
    # openpyxl ne relit pas les graphiques : on contrôle le XML produit
    import zipfile
    z = zipfile.ZipFile(io.BytesIO(export_projet_excel(DONNEES)))
    xml = next(z.read(n).decode() for n in z.namelist() if "charts/chart" in n and "pieChart" in z.read(n).decode())
    xml = xml.replace(" />", "/>")   # sans lxml, openpyxl écrit « <tag /> »
    assert '<showPercent val="1"/>' in xml and '<showVal val="0"/>' in xml and '<showCatName val="0"/>' in xml and '<showSerName val="0"/>' in xml
