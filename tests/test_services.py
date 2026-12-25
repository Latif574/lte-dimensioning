"""Tests du mix de services (QCI)."""
import pytest

from src import services
from src.dimensioning import dimensionner

BASE = dict(zone_km2=50, n_abonnes=50000)


def test_defaut_inchange():
    r = dimensionner(**BASE)
    assert r["n_final"] == 201 and r["mix_actif"] == 0


def test_mix_somme_des_services():
    total, detail = services.trafic_par_abonne(services.parametres_defaut())
    assert total == pytest.approx(sum(d["trafic_mbps"] for d in detail))
    assert sum(d["poids_pct"] for d in detail) == pytest.approx(100)


def test_un_seul_service_equivaut_a_trafic_unique():
    p = {"mix_actif": 1, "svc_volte_part_pct": 0, "svc_stream_part_pct": 0, "svc_fond_part_pct": 0,
         "svc_web_part_pct": 100, "svc_web_activite_pct": 10, "svc_web_debit_mbps": 1.0}
    a = dimensionner(**BASE, **p)
    b = dimensionner(**BASE, trafic_abonne_mbps=0.1)
    assert a["trafic_abonne_utilise_mbps"] == pytest.approx(0.1)
    assert a["n_final"] == b["n_final"] and a["trafic_mbps"] == pytest.approx(b["trafic_mbps"])


def test_mix_remplace_volume_mensuel():
    r = dimensionner(**BASE, mix_actif=1, volume_go_mois=50)
    assert r["trafic_abonne_utilise_mbps"] == pytest.approx(services.trafic_par_abonne(services.parametres_defaut())[0])


def test_service_dominant_dans_conseils():
    r = dimensionner(**BASE, mix_actif=1)
    assert any("Mix de services" in c["texte"] for c in r["conseils"])


def test_plus_de_trafic_plus_de_sites():
    faible = dimensionner(**BASE, mix_actif=1, svc_stream_part_pct=0)
    fort = dimensionner(**BASE, mix_actif=1, svc_stream_part_pct=100, svc_stream_activite_pct=40)
    assert fort["n_cap"] >= faible["n_cap"]


def test_validation():
    with pytest.raises(ValueError):
        dimensionner(**BASE, mix_actif=1, svc_web_part_pct=150)
    with pytest.raises(ValueError):
        dimensionner(**BASE, mix_actif=1, svc_web_debit_mbps=-1)
    with pytest.raises(ValueError):
        dimensionner(**BASE, mix_actif=1, svc_volte_part_pct=0, svc_stream_part_pct=0, svc_web_part_pct=0, svc_fond_part_pct=0)
