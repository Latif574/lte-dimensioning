import pytest
from server import calculer_projet
from src import capacity, coverage, projet
from src.morphologie import MORPHOLOGIES, morphologie


def test_bug_arrondi_couverture():
    # 1,893528 / (2,6 x 0,102^2) = 70,00000000000001 en flottant : 70 sites, pas 71
    assert coverage.n_couv(1.893528, 0.102, 1) == 70


def test_bug_arrondi_capacite():
    assert capacity.n_cap(0.3 * 7, 0.7) == 3          # 2,1 / 0,7 = 3,0000000000000004
    assert capacity.n_cap(5000, 51) == 99             # un vrai dépassement reste arrondi vers le haut


def test_plafond_vrai_depassement():
    assert coverage.plafond(70.0001) == 71


def test_morphologies_coherentes():
    assert set(MORPHOLOGIES) == {"dense_urbain", "urbain", "suburbain", "rural"}
    assert MORPHOLOGIES["dense_urbain"]["cm_db"] == 3
    assert MORPHOLOGIES["rural"]["type_zone"] == 2
    with pytest.raises(ValueError):
        morphologie("lunaire")


def test_exemple_du_cours_via_projet():
    z = {"id": "z1", "morphologie": "dense_urbain", "surface_km2": 50, "n_abonnes": 50000, "penetration_db": 15}
    r = calculer_projet({"hypotheses": {}, "zones": [z]})
    res = r["zones"][0]["res"]
    assert (res["n_couv"], res["n_cap"], res["n_final"]) == (201, 99, 201)
    assert r["total"]["n_final"] == 201 and r["total"]["n_zones_ok"] == 1


def test_zones_additionnees():
    zones = [
        {"id": "a", "morphologie": "dense_urbain", "surface_km2": 20, "n_abonnes": 40000},
        {"id": "b", "morphologie": "rural", "surface_km2": 200, "n_abonnes": 3000},
    ]
    r = calculer_projet({"hypotheses": {}, "zones": zones})
    a, b = (z["res"] for z in r["zones"])
    assert r["total"]["n_final"] == a["n_final"] + b["n_final"]
    assert r["total"]["surface_km2"] == 220 and r["total"]["n_abonnes"] == 43000
    assert b["rayon_km"] > a["rayon_km"]            # le rural porte beaucoup plus loin


def test_morphologie_change_les_marges():
    base = {"id": "a", "surface_km2": 10, "n_abonnes": 1000}
    dense = calculer_projet({"zones": [{**base, "morphologie": "dense_urbain"}]})["zones"][0]["res"]
    sub = calculer_projet({"zones": [{**base, "morphologie": "suburbain"}]})["zones"][0]["res"]
    assert dense["params"]["marges_db"] == 31 and sub["params"]["marges_db"] == 21
    assert sub["params"]["type_zone"] == 1


def test_une_zone_invalide_n_arrete_pas_les_autres():
    zones = [{"id": "ok", "surface_km2": 10, "n_abonnes": 1000},
             {"id": "ko", "surface_km2": 0, "n_abonnes": 1000},
             {"id": "ko2", "n_abonnes": 5}]
    r = calculer_projet({"zones": zones})
    assert [z["ok"] for z in r["zones"]] == [True, False, False]
    assert "surface" in r["zones"][1]["erreur"] and "manquant" in r["zones"][2]["erreur"]
    assert r["total"]["n_zones_ok"] == 1


def test_projet_sans_zone_ou_trop_gros():
    with pytest.raises(ValueError, match="aucune zone"):
        calculer_projet({"zones": []})
    with pytest.raises(ValueError, match="Trop de zones"):
        calculer_projet({"zones": [{"surface_km2": 1, "n_abonnes": 1}] * 51})


def test_config():
    c = projet.config()
    assert "m_shadowing" in c["hypotheses"] and "zone_km2" not in c["hypotheses"]
    assert c["morphologies"]["urbain"]["penetration_db"] == 15


def test_rapport_mentionne_la_zone_et_la_morphologie():
    pytest.importorskip("reportlab")
    pypdf = pytest.importorskip("pypdf")
    import io
    from server import rapport_pdf
    pdf = rapport_pdf({"params": {"zone_km2": 20}, "autres_marges_db": 11,
                       "zone": {"source": "carte", "surface_km2": 20, "nom": "Dakar-centre", "morphologie": "Dense urbain"}})
    texte = pypdf.PdfReader(io.BytesIO(pdf)).pages[0].extract_text()
    assert "Dakar-centre" in texte and "Dense urbain" in texte
