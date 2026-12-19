import io

import pytest
from server import export_projet_excel, rapport_projet_pdf

ZONES = [
    {"id": "a", "nom": "Dakar", "morphologie": "dense_urbain", "surface_km2": 50, "n_abonnes": 50000, "penetration_db": 15},
    {"id": "b", "nom": "Thiès", "morphologie": "rural", "surface_km2": 200, "n_abonnes": 3000},
    {"id": "c", "nom": "Invalide", "morphologie": "urbain", "surface_km2": 0, "n_abonnes": 10},
]
DONNEES = {"nom": "Test", "hypotheses": {}, "zones": ZONES}


def test_pdf_projet():
    pdf = rapport_projet_pdf(DONNEES)
    assert pdf[:5] == b"%PDF-" and len(pdf) > 3000


def test_excel_projet():
    openpyxl = pytest.importorskip("openpyxl")
    wb = openpyxl.load_workbook(io.BytesIO(export_projet_excel(DONNEES)))
    assert wb.sheetnames == ["Résumé", "Zones", "Bilan de liaison", "Capacité", "Coûts", "Fréquences", "Paramètres radio"]
    zones = list(wb["Zones"].values)
    assert zones[1][0] == "Dakar" and zones[1][8] == 201            # sites de l'exemple du cours
    assert zones[3][9].startswith("Erreur")                         # la zone invalide est signalée, pas bloquante
    assert zones[-1][0] == "Total" and zones[-1][8] > 201
    couts = {r[0]: r[3] for r in wb["Coûts"].values}
    assert couts["CAPEX total"] > 0


def test_projet_sans_zone_valide():
    with pytest.raises(ValueError):
        rapport_projet_pdf({"nom": "x", "zones": []})
