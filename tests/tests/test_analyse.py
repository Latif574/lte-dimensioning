import pytest
from src import analyse
from src.dimensioning import dimensionner


def test_rayon_vs_mapl_croissant():
    g = analyse.rayon_vs_mapl({})
    assert g["x"][0] == 110 and g["x"][-1] == 140 and len(g["x"]) == 61
    assert all(b > a for a, b in zip(g["y"], g["y"][1:]))
    i = g["x"].index(123.5)
    assert g["y"][i] == pytest.approx(0.358, abs=0.002)


def test_penetration_valeurs_reference():
    g = analyse.sites_vs_penetration({}, autres_marges_db=11)
    assert g["x"] == [0, 5, 10, 15, 20, 25]
    assert g["y"][:5] == [29, 55, 105, 201, 387]


def test_abonnes_et_seuil():
    g = analyse.sites_vs_abonnes({})
    assert g["seuil"] == 102510
    assert all(f == max(c, k) for f, c, k in zip(g["final"], g["couverture"], g["capacite"]))
    # sous le seuil la couverture limite, au-dessus c'est la capacité
    assert dimensionner(n_abonnes=102510)["limitant"] == "couverture"
    assert dimensionner(n_abonnes=102600)["limitant"] == "capacité"


def test_tous_les_graphiques():
    g = analyse.tous_les_graphiques({"marges_db": 26}, 11)
    assert g["rayon_mapl"]["mapl"] == pytest.approx(123.45, abs=0.01)
    assert g["penetration"]["actuelle"] == 15
    assert g["abonnes"]["actuel"] == 50000
