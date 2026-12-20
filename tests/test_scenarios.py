"""Comparaison de scénarios, rapport d'une zone (court), exports avec scénarios."""
import io

import pytest

from server import appliquer_scenario, comparer_scenarios, export_projet_excel, rapport_projet_pdf

ZONES = [
    {"id": "a", "nom": "Dakar", "morphologie": "dense_urbain", "surface_km2": 50, "n_abonnes": 50000, "penetration_db": 15},
    {"id": "b", "nom": "Thiès", "morphologie": "rural", "surface_km2": 200, "n_abonnes": 3000, "parametres": {"f_mhz": 1800, "hb_m": 45}},
]
BASE = {"nom": "P", "hypotheses": {}, "zones": ZONES}


def test_scenario_remplace_la_valeur_d_une_zone_et_fait_croitre_les_abonnes():
    d = appliquer_scenario(BASE, {"nom": "x", "hypotheses": {"f_mhz": 800}, "croissance_abonnes_pct": 10})
    assert d["hypotheses"]["f_mhz"] == 800
    assert "f_mhz" not in d["zones"][1]["parametres"] and d["zones"][1]["parametres"]["hb_m"] == 45   # seule la clé imposée disparaît
    assert d["zones"][0]["n_abonnes"] == 55000 and BASE["zones"][0]["n_abonnes"] == 50000            # l'original n'est pas modifié


def test_comparaison_base_et_scenarios():
    r = comparer_scenarios({**BASE, "scenarios": [{"nom": "800 MHz", "hypotheses": {"f_mhz": 800}}, {"nom": "20 MHz", "hypotheses": {"bande_mhz": 20}}]})["scenarios"]
    assert [s["nom"] for s in r] == ["Projet actuel", "800 MHz", "20 MHz"]
    assert all(s["ok"] for s in r)
    assert r[1]["total"]["n_couv"] < r[0]["total"]["n_couv"]            # une bande basse porte plus loin
    assert r[2]["spectre"]["bande_requise_mhz"] == 20 and r[0]["spectre"]["bande_requise_mhz"] == 10
    assert r[1]["couts"]["total_horizon_k"] < r[0]["couts"]["total_horizon_k"]


def test_scenario_invalide_est_signale_sans_bloquer_les_autres():
    r = comparer_scenarios({**BASE, "scenarios": [{"nom": "mauvais", "hypotheses": {"f_mhz": 50}}, {"nom": "ok", "hypotheses": {"bande_mhz": 5}}]})["scenarios"]
    assert r[1]["ok"] is False and "150" in r[1]["erreur"]
    assert r[2]["ok"] is True


def test_scenario_mal_forme():
    inconnu = comparer_scenarios({**BASE, "scenarios": [{"nom": "x", "hypotheses": {"inconnu": 1}}]})["scenarios"][1]
    assert inconnu["ok"] is False and "inconnu" in inconnu["erreur"]                    # signalé dans le résultat, sans planter
    texte = comparer_scenarios({**BASE, "scenarios": [{"nom": "x", "hypotheses": {"f_mhz": "800"}}]})["scenarios"][1]
    assert texte["ok"] is False
    with pytest.raises(ValueError):
        comparer_scenarios({**BASE, "scenarios": [{"nom": str(i)} for i in range(7)]})


def test_pdf_et_excel_avec_scenarios():
    import pypdf
    openpyxl = pytest.importorskip("openpyxl")
    donnees = {**BASE, "scenarios": [{"nom": "800 MHz", "hypotheses": {"f_mhz": 800}}]}
    texte = "\n".join(p.extract_text() for p in pypdf.PdfReader(io.BytesIO(rapport_projet_pdf(donnees))).pages)
    assert "Comparaison de scénarios" in texte and "Qualité de service" in texte
    wb = openpyxl.load_workbook(io.BytesIO(export_projet_excel(donnees)))
    assert "Scénarios" in wb.sheetnames and wb["Scénarios"]["B8"].value > wb["Scénarios"]["C8"].value   # sites retenus : actuel > 800 MHz


def test_rapport_d_une_zone_est_court():
    import pypdf
    donnees = {"nom": "P : Dakar", "hypotheses": {}, "format": "zone", "zones": [ZONES[0]], "scenarios": [{"nom": "x", "hypotheses": {"f_mhz": 800}}]}
    pages = pypdf.PdfReader(io.BytesIO(rapport_projet_pdf(donnees))).pages
    texte = "\n".join(p.extract_text() for p in pages)
    assert len(pages) <= 6
    assert "Sommaire" not in texte and "Contexte et périmètre" not in texte and "Comparaison de scénarios" not in texte and "Annexe B" not in texte
    assert "Qualité de service" in texte and "Bilan de liaison" in texte


def test_rapport_complet_reste_complet():
    import pypdf
    pages = pypdf.PdfReader(io.BytesIO(rapport_projet_pdf({**BASE, "zones": [ZONES[0]]}))).pages
    texte = "\n".join(p.extract_text() for p in pages)
    assert len(pages) >= 9 and "Sommaire" in texte and "Annexe B" in texte
