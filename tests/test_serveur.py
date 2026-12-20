import pytest
from server import calculer


def test_calcul_par_defaut():
    res = calculer({})
    assert (res["n_couv"], res["n_cap"], res["n_final"]) == (201, 99, 201)
    assert res["prb"] == 50
    assert res["bande_ul_mhz"] == pytest.approx(1.8)
    assert res["k"] == pytest.approx(139.20, abs=0.01)


def test_parametres_texte_acceptes():
    assert calculer({"n_abonnes": "150000"})["n_final"] == 295


def test_valeur_invalide():
    with pytest.raises(ValueError):
        calculer({"zone_km2": "abc"})


def test_zone_negative():
    with pytest.raises(ValueError, match="surface"):
        calculer({"zone_km2": -5})


def test_entier_attendu():
    with pytest.raises(ValueError, match="entier"):
        calculer({"n_secteurs": 2.5})


def test_infini_refuse():
    with pytest.raises(ValueError):
        calculer({"zone_km2": float("inf")})


def test_frequence_hors_plage():
    with pytest.raises(ValueError, match="150"):
        calculer({"f_mhz": 100})
    with pytest.raises(ValueError, match="2700"):
        calculer({"f_mhz": 3000})
