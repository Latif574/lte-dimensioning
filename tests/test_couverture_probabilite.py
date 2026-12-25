"""Tests de la probabilité de couverture (shadowing log-normal)."""
import math

import pytest

from src import link_budget
from src.dimensioning import dimensionner


def test_marge_shadowing_95_pct():
    # 95 % de couverture => quantile 1,645 => marge = 1,645 x sigma
    m = link_budget.marge_shadowing(0.95, 8)
    assert m == pytest.approx(13.16, abs=0.02)


def test_marge_shadowing_90_pct():
    m = link_budget.marge_shadowing(0.90, 8)
    assert m == pytest.approx(10.25, abs=0.02)


def test_probabilite_couverture_inverse():
    for p in (0.80, 0.90, 0.95, 0.99):
        m = link_budget.marge_shadowing(p, 7)
        assert link_budget.probabilite_couverture(m, 7) == pytest.approx(p, abs=1e-9)


def test_q_func_valeurs_connues():
    assert link_budget.q_func(0) == pytest.approx(0.5)
    assert link_budget.q_func(1.6449) == pytest.approx(0.05, abs=1e-4)


def test_validation_pcov_hors_bornes():
    with pytest.raises(ValueError):
        dimensionner(pcov_cible_pct=100)
    with pytest.raises(ValueError):
        dimensionner(shadowing_sigma_db=0)


def test_pcov_95_respectee():
    r = dimensionner(pcov_cible_pct=95)
    assert r["pcov_pct"] == pytest.approx(95.0, abs=0.01)
    assert r["marge_shadowing_db"] == pytest.approx(13.16, abs=0.02)


def test_pcov_augmente_les_sites():
    base = dimensionner()                 # marge fixe 8 dB -> ~84 % de couverture
    strict = dimensionner(pcov_cible_pct=95)
    assert strict["n_couv"] >= base["n_couv"]
    assert base["pcov_pct"] < 90


def test_comportement_defaut_inchange():
    # Sans probabilité cible, le résultat de référence doit rester 201 sites
    r = dimensionner()
    assert r["n_final"] == 201
    assert r["pcov_cible_pct"] == 0
