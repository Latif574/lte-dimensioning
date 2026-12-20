"""Okumura-Hata (sous 1500 MHz) et COST231-Hata (1500 à 2000 MHz) ; bandes LTE usuelles."""
import math

import pytest

from src import analyse, propagation
from src.dimensioning import dimensionner
from server import avertissements, calculer


def hata_urbain(f, hb, hm, d):
    """Formule d'Okumura-Hata (ville moyenne), écrite indépendamment du code testé."""
    a = (1.1 * math.log10(f) - 0.7) * hm - (1.56 * math.log10(f) - 0.8)
    return 69.55 + 26.16 * math.log10(f) - 13.82 * math.log10(hb) - a + (44.9 - 6.55 * math.log10(hb)) * math.log10(d)


@pytest.mark.parametrize("f", [150, 450, 800, 900, 1400])
@pytest.mark.parametrize("d", [1, 2.5, 10])
def test_okumura_hata_urbain(f, d):
    k, b = propagation.constantes(f, 30, 1.5, 3)
    assert k + b * math.log10(d) == pytest.approx(hata_urbain(f, 30, 1.5, d), abs=1e-9)


def test_valeur_de_reference_900_mhz():
    k, b = propagation.constantes(900, 30, 1.5, 3)
    assert k == pytest.approx(126.40, abs=0.02)      # affaiblissement à 1 km
    assert b == pytest.approx(35.22, abs=0.01)


def test_modele_selon_la_frequence():
    assert propagation.modele(800) == "Okumura-Hata"
    assert propagation.modele(1800) == "COST231-Hata"
    assert propagation.modele(2600) == "COST231-Hata (extrapolé)"


def test_cost231_inchange_a_1800():
    assert propagation.constantes(1800, 30, 1.5, 3) == propagation.constantes_cost231(1800, 30, 1.5, 3)
    assert dimensionner(marges_db=21)["n_couv"] == 105


def test_cm_ignore_sous_1500():
    assert propagation.constantes(900, 30, 1.5, 3) == propagation.constantes(900, 30, 1.5, 0)


def test_basse_frequence_porte_plus_loin():
    r = {f: propagation.rayon(125, f, 30, 1.5, 3) for f in (700, 800, 900, 1800, 2100, 2600)}
    assert r[700] > r[800] > r[900] > r[1800] > r[2100] > r[2600]
    assert r[800] / r[1800] > 2


def test_corrections_rural_suburbain_sous_1500():
    urbain = propagation.constantes(800, 30, 1.5, 3, 0)[0]
    assert propagation.constantes(800, 30, 1.5, 3, 1)[0] < urbain
    assert propagation.constantes(800, 30, 1.5, 3, 2)[0] < propagation.constantes(800, 30, 1.5, 3, 1)[0]


def test_moins_de_sites_a_800_qu_a_1800():
    a800 = dimensionner(f_mhz=800)["n_couv"]
    a1800 = dimensionner(f_mhz=1800)["n_couv"]
    assert a800 < a1800 / 2


def test_resultat_indique_le_modele():
    assert calculer({"f_mhz": 800})["modele"] == "Okumura-Hata"
    assert calculer({})["modele"] == "COST231-Hata"


def test_avertissements_extrapolation_et_hauteur():
    msgs = calculer({"f_mhz": 2600})["avertissements"]
    assert any("extrapolé" in m for m in msgs)
    assert any("30 à 200" in m for m in calculer({"hb_m": 20})["avertissements"])
    assert calculer({})["avertissements"] == []


def test_comparaison_des_bandes():
    g = analyse.bandes({**{"zone_km2": 50, "n_abonnes": 50000}, "f_mhz": 1800})
    assert [b["f_mhz"] for b in g["bandes"]] == [700, 800, 900, 1800, 2100, 2600]
    couv = [b["n_couv"] for b in g["bandes"]]
    assert couv == sorted(couv)                       # plus la fréquence monte, plus il faut de sites
    assert g["actuelle"] == 1800
    assert next(b for b in g["bandes"] if b["f_mhz"] == 1800)["n_couv"] == dimensionner()["n_couv"] == 201


def test_comparaison_ajoute_la_frequence_courante():
    g = analyse.bandes({"f_mhz": 1900})
    assert [b["f_mhz"] for b in g["bandes"]] == [700, 800, 900, 1800, 1900, 2100, 2600]
