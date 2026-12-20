import pytest
from src.dimensioning import dimensionner


def test_secteurs_invalide():
    with pytest.raises(ValueError, match="secteurs"):
        dimensionner(n_secteurs=4)


def test_bande_nulle():
    with pytest.raises(ValueError, match="bande"):
        dimensionner(bande_mhz=0)


def test_zone_negative():
    with pytest.raises(ValueError, match="surface"):
        dimensionner(zone_km2=-5)


def test_abonnes_nuls():
    with pytest.raises(ValueError, match="abonnés"):
        dimensionner(n_abonnes=0)


def test_efficacite_nulle():
    with pytest.raises(ValueError, match="efficacité"):
        dimensionner(efficacite=0)


def test_trafic_nul():
    with pytest.raises(ValueError, match="trafic"):
        dimensionner(trafic_abonne_mbps=0)


def test_prb_montant_nul():
    with pytest.raises(ValueError, match="PRB"):
        dimensionner(ul_prb=0)


def test_bande_ul_depend_des_prb():
    # 10 PRB = 1,8 MHz -> MAPL UL = 123,45 ; 50 PRB = 9 MHz -> ~7 dB de moins
    assert dimensionner(ul_prb=10)["mapl_ul"] == pytest.approx(123.45, abs=0.01)
    assert dimensionner(ul_prb=50)["mapl_ul"] < dimensionner(ul_prb=10)["mapl_ul"] - 6


def test_bande_dl_suit_la_bande():
    # 20 MHz -> bruit +3 dB -> sensibilité DL = -92 dBm
    assert dimensionner(bande_mhz=20)["sensibilite_dl"] == pytest.approx(-91.99, abs=0.02)
