"""Qualité de service : blocage d'Erlang B sur les utilisateurs simultanés d'une cellule."""
import pytest

from src import analyse, erlang
from src.dimensioning import dimensionner
from server import calculer


def test_critere_inactif_par_defaut():
    r = dimensionner()
    assert (r["n_couv"], r["n_cap"], r["n_final"]) == (201, 99, 201)
    assert r["qos_n_sites"] is None and r["qos_ok"] is None


def test_indicateurs_de_blocage():
    r = dimensionner()
    assert r["qos_slots"] == 8                                  # 17 Mbit/s / 2 Mbit/s = 8,5 -> 8 utilisateurs simultanés
    assert r["qos_activite"] == pytest.approx(0.05)             # 0,1 Mbit/s / 2 Mbit/s
    attendu = 50000 / (201 * 3) * 0.05
    assert r["qos_charge_erl"] == pytest.approx(attendu)
    assert r["qos_blocage_pct"] == pytest.approx(100 * erlang.erlang_b(8, attendu))


def test_sites_qos_minimaux():
    r = dimensionner(blocage_max_pct=1, zone_km2=1)               # petite zone : la QoS décide
    n = r["qos_n_sites"]
    blocage = lambda k: erlang.erlang_b(8, 50000 * 0.05 / (k * 3))
    assert blocage(n) <= 0.01 < blocage(n - 1)                    # minimal : un site de moins ne suffit plus
    assert r["n_final"] == n and r["limitant"] == "capacité" and r["qos_ok"] is True


def test_qos_plus_stricte_que_le_critere_de_debit():
    base = dimensionner(zone_km2=1)
    strict = dimensionner(zone_km2=1, blocage_max_pct=1)
    assert strict["n_cap"] > base["n_cap"]


def test_un_blocage_tolere_plus_grand_demande_moins_de_sites():
    n = [dimensionner(zone_km2=1, blocage_max_pct=b)["qos_n_sites"] for b in (0.5, 1, 2, 5, 10)]
    assert n == sorted(n, reverse=True) and n[0] > n[-1]


def test_debit_au_bord_de_cellule():
    r = dimensionner()
    assert r["debit_bord_dl_mbps"] == pytest.approx(10 * 0.18 * 0.15)       # SINR 2 dB -> QPSK 1/8
    assert r["bord_dl_ok"] is False
    r2 = dimensionner(bord_auto=1)
    assert r2["bord_dl_ok"] is True and r2["debit_bord_dl_mbps"] >= 2 - 1e-9


def test_parametre_invalide():
    with pytest.raises(ValueError, match="blocage"):
        calculer({"blocage_max_pct": 60})
    with pytest.raises(ValueError, match="débit cible"):
        dimensionner(blocage_max_pct=1, bande_mhz=1.4, efficacite=0.5, debit_dl_user_mbps=2)


def test_courbe_de_blocage():
    g = analyse.blocage_vs_sites({"blocage_max_pct": 1})
    assert g["y"] == sorted(g["y"], reverse=True)                  # plus de sites, moins de blocage
    assert g["cible"] == 1 and g["slots"] == 8
