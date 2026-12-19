import pytest
from src import capacity, mcs, propagation
from src.dimensioning import dimensionner


@pytest.mark.parametrize("sinr, nom, eff", [
    (-3, "QPSK 1/8", 0.15), (2, "QPSK 1/8", 0.15), (3, "QPSK 1/2", 0.60),
    (9.9, "QPSK 1/2", 0.60), (10, "16-QAM 1/2", 2.00), (15, "64-QAM 2/3", 4.00),
    (20, "64-QAM 4/5", 5.10), (30, "64-QAM 4/5", 5.10),
])
def test_mcs_pour_sinr(sinr, nom, eff):
    assert mcs.mcs_pour_sinr(sinr) == (nom, eff)


@pytest.mark.parametrize("eff, sinr", [(0.1, 0), (0.15, 0), (0.2, 3), (0.6, 3), (1.11, 10), (2.5, 15), (5.1, 20)])
def test_sinr_pour_efficacite(eff, sinr):
    assert mcs.sinr_pour_efficacite(eff) == sinr


def test_debit_inatteignable():
    with pytest.raises(ValueError, match="inatteignable"):
        mcs.sinr_pour_efficacite(6)


def test_efficacite_auto():
    res = dimensionner(efficacite_auto=1, sinr_moyen_db=15)
    assert res["mcs"] == "64-QAM 2/3" and res["efficacite_utilisee"] == 4.0
    assert res["debit_cellule_mbps"] == pytest.approx(40)
    assert dimensionner()["mcs"] is None            # mode manuel par défaut


def test_sinr_bord_depuis_debit_cible():
    res = dimensionner(bord_auto=1)
    # DL : 2 Mbit/s sur 10 PRB (1,8 MHz) = 1,11 bit/s/Hz -> 16-QAM 1/2 -> 10 dB
    assert res["sinr_dl_utilise"] == 10
    # UL : 0,5 Mbit/s sur 10 PRB = 0,28 bit/s/Hz -> QPSK 1/2 -> 3 dB
    assert res["sinr_ul_utilise"] == 3
    assert res["n_couv"] > dimensionner()["n_couv"]   # SINR plus exigeant : cellules plus petites


def test_debit_cible_trop_eleve():
    with pytest.raises(ValueError):
        dimensionner(bord_auto=1, debit_dl_user_mbps=50)


def test_utilisateurs_par_cellule():
    res = dimensionner()
    assert res["users_simultanes_cellule"] == pytest.approx(8.5)       # 17 / 2
    assert res["overbooking_utilise"] == pytest.approx(20)             # 2 / 0,1
    assert res["abonnes_par_cellule"] == pytest.approx(170)
    assert res["n_cap_utilisateurs"] == res["n_cap_trafic"] == 99      # les deux méthodes concordent


def test_overbooking_manuel_plus_severe():
    res = dimensionner(overbooking=10)
    assert res["n_cap_utilisateurs"] == 197 and res["n_cap"] == 197


def test_capacite_montante():
    res = dimensionner()
    assert res["n_cap_ul"] == 42 and res["n_cap_dl"] == 99
    res = dimensionner(ul_part_trafic=1)
    assert res["n_cap_ul"] == 167 and res["n_cap"] == 167
    assert res["limitant_capacite"] == "montant"


def test_trafic_depuis_volume():
    assert capacity.trafic_abonne_depuis_volume(3) == pytest.approx(0.01556, abs=1e-5)
    res = dimensionner(volume_go_mois=3)
    assert res["trafic_abonne_utilise_mbps"] == pytest.approx(0.01556, abs=1e-5)
    assert res["n_cap_dl"] < 99


def test_types_de_zone():
    r = [dimensionner(type_zone=t)["rayon_km"] for t in (0, 1, 2)]
    assert r[0] < r[1] < r[2]
    assert propagation.correction_zone(1800, 0) == 0
    assert propagation.correction_zone(1800, 1) == pytest.approx(11.94, abs=0.01)
    assert propagation.correction_zone(1800, 2) == pytest.approx(31.92, abs=0.01)
    assert dimensionner(type_zone=1)["cm_utilise"] == 0     # pas de CM hors zone urbaine


def test_type_zone_invalide():
    with pytest.raises(ValueError, match="type de zone"):
        dimensionner(type_zone=5)


@pytest.mark.parametrize("cle, valeur", [
    ("debit_dl_user_mbps", 0), ("prb_bord_dl", 0), ("overbooking", -1), ("volume_go_mois", -2),
    ("part_heure_chargee", 0), ("part_heure_chargee", 1.5), ("efficacite_ul", 0), ("ul_part_trafic", -0.1),
])
def test_nouvelles_validations(cle, valeur):
    with pytest.raises(ValueError):
        dimensionner(**{cle: valeur})
