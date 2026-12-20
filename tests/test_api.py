import pytest
from server import calculer, graphiques, rapport_pdf, avertissements
from src.dimensioning import PARAMS_DEFAUT


def test_avertissement_zone_immense():
    res = calculer({"zone_km2": 374250})
    assert res["avertissements"] and "étendue" in res["avertissements"][0]
    assert "réaliste, découpez la zone." in res["avertissements"][0]
    assert "5 000 km²" in res["avertissements"][0]


def test_pas_d_avertissement_par_defaut():
    assert calculer({})["avertissements"] == []


def test_graphiques_serveur():
    g = graphiques({"autres_marges_db": 11})
    assert set(g) == {"rayon_mapl", "penetration", "abonnes", "bandes", "qos"}


def test_graphiques_parametres_invalides():
    with pytest.raises(ValueError):
        graphiques({"zone_km2": -1})
    with pytest.raises(ValueError):
        graphiques({"autres_marges_db": "abc"})


def test_rapport_necessite_params():
    with pytest.raises(ValueError):
        rapport_pdf({})


def test_rapport_pdf_genere():
    pytest.importorskip("reportlab")
    pdf = rapport_pdf({"params": {"zone_km2": 50}, "autres_marges_db": 11,
                       "zone": {"source": "carte", "surface_km2": 50, "centre": [14.69, -17.44]}})
    assert pdf[:5] == b"%PDF-" and len(pdf) > 5000


def test_nouveaux_parametres_serveur():
    res = calculer({"efficacite_auto": 1, "sinr_moyen_db": 15, "type_zone": 1, "bord_auto": 1})
    assert res["mcs"] == "64-QAM 2/3" and res["cm_utilise"] == 0
    assert res["sinr_dl_utilise"] == 10 and res["k"] == pytest.approx(124.26, abs=0.01)


def test_type_zone_entier_exige():
    with pytest.raises(ValueError, match="entier"):
        calculer({"type_zone": 1.5})


def test_rapport_pdf_options_completes():
    pytest.importorskip("reportlab")
    pdf = rapport_pdf({"params": {"zone_km2": 20, "efficacite_auto": 1, "type_zone": 2, "bord_auto": 1},
                       "autres_marges_db": 11})
    assert pdf[:5] == b"%PDF-"
