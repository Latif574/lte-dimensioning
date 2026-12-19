import pytest
from src import coverage


@pytest.mark.parametrize("secteurs, coeff", [(1, 2.6), (2, 1.73), (3, 1.95)])
def test_surface_site(secteurs, coeff):
    assert coverage.surface_site(1.0, secteurs) == pytest.approx(coeff)
    assert coverage.surface_site(2.0, secteurs) == pytest.approx(coeff * 4)


def test_n_couv_exemple():
    assert coverage.n_couv(50, 0.35717, 3) == 201


@pytest.mark.parametrize("secteurs, attendu", [(1, 4), (2, 6), (3, 6)])
def test_n_couv_par_secteurs(secteurs, attendu):
    # zone 10 km², R = 1 km : ceil(10/2,6) = 4 ; ceil(10/1,73) = 6 ; ceil(10/1,95) = 6
    assert coverage.n_couv(10, 1.0, secteurs) == attendu


def test_secteurs_invalide():
    with pytest.raises(ValueError):
        coverage.surface_site(1.0, 4)
