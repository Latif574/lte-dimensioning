import pytest
from server import calculer_projet
from src import couts, projet

Z = {"id": "a", "morphologie": "dense_urbain", "surface_km2": 50, "n_abonnes": 50000, "penetration_db": 15}


def res(zone, hyp=None):
    return calculer_projet({"hypotheses": hyp or {}, "zones": [zone]})


def test_sans_surcharge_rien_ne_change():
    r = res(Z)
    assert r["zones"][0]["res"]["n_final"] == 201 and r["zones"][0]["res"]["surcharges"] == []


def test_surcharge_hauteur_antenne():
    haute = res({**Z, "parametres": {"hb_m": 45}})["zones"][0]["res"]
    assert haute["rayon_km"] > res(Z)["zones"][0]["res"]["rayon_km"]
    assert haute["n_couv"] < 201 and haute["surcharges"] == ["hb_m"] and haute["params"]["hb_m"] == 45


def test_surcharge_marges_et_secteurs():
    r = res({**Z, "parametres": {"m_shadowing": 6, "n_secteurs": 1}})["zones"][0]["res"]
    assert r["params"]["marges_db"] == 6 + 15 + 3 and r["params"]["n_secteurs"] == 1


def test_surcharge_ne_touche_pas_les_autres_zones():
    b = {"id": "b", "morphologie": "rural", "surface_km2": 200, "n_abonnes": 3000}
    r = calculer_projet({"hypotheses": {}, "zones": [{**Z, "parametres": {"hb_m": 45}}, b]})
    assert r["zones"][1]["res"]["params"]["hb_m"] == 30
    sans = calculer_projet({"hypotheses": {}, "zones": [Z, b]})
    assert r["zones"][1]["res"]["n_final"] == sans["zones"][1]["res"]["n_final"]


def test_surcharges_interdites_ou_invalides():
    assert projet.surcharges_zone({"parametres": {"bande_mhz": 20, "zone_km2": 5, "inconnu": 1}}) == {}
    with pytest.raises(ValueError):
        projet.surcharges_zone({"parametres": {"hb_m": "haut"}})
    with pytest.raises(ValueError):
        projet.surcharges_zone({"parametres": [1, 2]})
    r = res({**Z, "parametres": {"hb_m": "x"}})
    assert r["zones"][0]["ok"] is False


def test_hypotheses_projet_puis_surcharge():
    r = res({**Z, "parametres": {"dl_ptx_dbm": 46}}, {"dl_ptx_dbm": 40})["zones"][0]["res"]
    assert r["params"]["dl_ptx_dbm"] == 46
    assert res(Z, {"dl_ptx_dbm": 40})["zones"][0]["res"]["params"]["dl_ptx_dbm"] == 40


def test_couts_secteurs_par_zone():
    c = couts.calculer_couts(30, 3, 10, 1000, None, {"a": 10, "b": 20}, {"a": 3, "b": 1})
    attendu = 10 * (9.84 + 3 * 3.28 + 26.24 + 6.56) + 20 * (9.84 + 1 * 3.28 + 26.24 + 6.56)
    assert c["capex_k"] == pytest.approx(attendu + 328)
    assert [z["capex_k"] for z in c["zones"]] == pytest.approx([524.8, 918.4])
    ligne = next(l for l in c["lignes"] if "secteurs" in l["poste"])
    assert ligne["quantite"] == 50


def test_projet_secteurs_differents_cellules():
    b = {"id": "b", "morphologie": "rural", "surface_km2": 200, "n_abonnes": 3000, "parametres": {"n_secteurs": 1}}
    r = calculer_projet({"hypotheses": {}, "zones": [Z, b]})
    n_a, n_b = (z["res"]["n_final"] for z in r["zones"])
    assert r["frequences"]["n_cellules"] == n_a * 3 + n_b * 1


def test_exports_avec_surcharge():
    openpyxl = pytest.importorskip("openpyxl")
    import io
    from server import export_projet_excel, rapport_projet_pdf
    donnees = {"nom": "T", "hypotheses": {}, "zones": [{**Z, "nom": "Dakar", "parametres": {"hb_m": 45}}]}
    wb = openpyxl.load_workbook(io.BytesIO(export_projet_excel(donnees)))
    assert "Hauteur" in wb["Zones"]["K5"].value
    params = {r[0]: r[2] for r in wb["Paramètres radio"].values}
    assert params["Hauteur de l'eNodeB"] == 45
    assert rapport_projet_pdf(donnees)[:5] == b"%PDF-"
