import pytest
from src import capacity, coverage, link_budget, propagation
from src.dimensioning import dimensionner


def test_td_cas1_et_cas2():
    # DL = 153 dB ; UL cas 1 = 153 dB ; UL cas 2 = 150 dB
    assert propagation.rayon_loi_td(153) == pytest.approx(2.85, abs=0.01)
    assert propagation.rayon_loi_td(150) == pytest.approx(2.34, abs=0.01)


def test_sensibilites():
    assert link_budget.sensibilite(10e6, 7, 2) == pytest.approx(-95.0, abs=0.01)
    assert link_budget.sensibilite(1.8e6, 3, 1) == pytest.approx(-107.45, abs=0.01)


def test_constantes_cost231():
    k, b = propagation.constantes_cost231(1800, 30, 1.5, 3)
    assert k == pytest.approx(139.20, abs=0.01)
    assert b == pytest.approx(35.22, abs=0.01)


def test_inversion_propagation():
    k, b = propagation.constantes_cost231(1800, 30, 1.5, 3)
    r = propagation.rayon(123.45, 1800, 30, 1.5, 3)
    assert k + b * __import__("math").log10(r) == pytest.approx(123.45, abs=1e-6)


def test_exemple_reference():
    res = dimensionner()
    assert res["mapl_dl"] == pytest.approx(128.0, abs=0.01)
    assert res["mapl_ul"] == pytest.approx(123.45, abs=0.01)
    assert res["rayon_km"] == pytest.approx(0.357, abs=0.001)
    assert res["surface_site_km2"] == pytest.approx(0.249, abs=0.001)
    assert res["n_couv"] == 201
    assert res["debit_site_mbps"] == pytest.approx(51)
    assert res["n_cap"] == 99
    assert res["n_final"] == 201


def test_abonnes_x2():
    base = dimensionner()
    double = dimensionner(n_abonnes=100000)
    assert double["n_couv"] == base["n_couv"]
    assert double["n_cap"] == 197  # ceil(10000/51)


def test_penetration_10db():
    # marges = 8 + 10 + 3 = 21 dB -> 105 sites
    assert dimensionner(marges_db=21)["n_couv"] == 105


def test_bornes():
    with pytest.raises(ValueError):
        propagation.rayon(123, 100, 30, 1.5, 3)
    with pytest.raises(ValueError):
        propagation.rayon(123, 3000, 30, 1.5, 3)
    with pytest.raises(ValueError):
        propagation.rayon(123, 1800, -5, 1.5, 3)


def test_capacite_exercice():
    assert capacity.n_cap(5000, 51) == 99
