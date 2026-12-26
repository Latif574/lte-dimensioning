import pytest
from server import calculer_projet
from src import couts, erlang, frequences, validation_td

# Extraits de la table d'Erlang B de l'annexe du TD : (N, blocage, trafic en Erlang)
TABLE = [(1, 0.01, 0.01010), (5, 0.01, 1.3608), (10, 0.01, 4.4612), (20, 0.01, 12.031), (20, 0.05, 15.249),
         (50, 0.01, 37.901), (63, 0.01, 49.688), (100, 0.02, 87.972), (165, 0.01, 145.97), (300, 0.01, 277.13)]


@pytest.mark.parametrize("n, b, a", TABLE)
def test_erlang_b_contre_la_table(n, b, a):
    assert erlang.trafic_max(n, b) == pytest.approx(a, rel=2e-4)
    assert erlang.erlang_b(n, a) == pytest.approx(b, rel=2e-3)


def test_canaux_min():
    assert erlang.canaux_min(9.875, 0.01) == 18
    assert erlang.canaux_min(44.17, 0.01) == 57
    assert erlang.canaux_min(1600, 0.01) == 1629
    with pytest.raises(ValueError):
        erlang.canaux_min(0)


def test_cas_td_tous_valides():
    r = validation_td.cas_validation()
    assert r["controles"] >= 15 and r["controles_ok"] == r["controles"]
    ids = {c["id"] for c in r["cas"]}
    assert {"td_p1_cas1", "td_p1_cas2", "td_p2_ex6"} <= ids


def test_cas_td_valeurs_cles():
    cas = {c["id"]: {e["libelle"]: e["valeur"] for e in c["etapes"]} for c in validation_td.cas_validation()["cas"]}
    assert cas["td_p1_cas2"]["Affaiblissement max. montant L2"] == 150
    assert cas["td_p2_ex2"]["Cellules (stations de base) nécessaires"] == 11
    assert cas["td_p2_ex3"]["Cellules (stations de base) nécessaires"] == 62
    v = cas["td_p2_ex6"]
    assert (v["Cellules à prévoir"], v["Sites correspondants"]) == (158, 53)
    assert (v["Cellules avec +20 % de mobilité"], v["Sites avec +20 % de mobilité"]) == (190, 64)


def test_couts_exemple():
    r = couts.calculer_couts(201, 3, 10, 50000)
    assert r["cout_site_k"] == pytest.approx(52.48)     # 9,84 + 3 x 3,28 + 26,24 + 6,56
    assert r["capex_k"] == pytest.approx(201 * 52.48 + 328)
    assert r["opex_an_k"] == pytest.approx(201 * 8.53 + 201 * 52.48 * 0.05)
    assert r["total_horizon_k"] == pytest.approx(r["capex_k"] + 5 * r["opex_an_k"])


def test_couts_validation():
    with pytest.raises(ValueError):
        couts.calculer_couts(10, 3, 10, 1000, {"cout_secteur_mf": -1})
    with pytest.raises(ValueError):
        couts.calculer_couts(10, 3, 10, 1000, {"horizon_ans": 0})


def test_frequences():
    f = frequences.plan_frequences(201, 3, 10, 20, 1, 3.52, 10)
    assert f["bande_requise_mhz"] == 10 and f["faisable"] and f["n_cellules"] == 603
    f3 = frequences.plan_frequences(201, 3, 10, 20, 3, 3.52, 10)
    assert not f3["faisable"] and f3["bande_requise_mhz"] == 30
    assert frequences.distance_reutilisation(3) == 3
    assert frequences.ci_indicatif_db(7, 3.52) > frequences.ci_indicatif_db(3, 3.52) > frequences.ci_indicatif_db(1, 3.52)
    with pytest.raises(ValueError):
        frequences.plan_frequences(10, 3, 10, 20, 5, 3.5, 10)


def test_projet_renvoie_couts_et_frequences():
    z = {"id": "z1", "morphologie": "dense_urbain", "surface_km2": 50, "n_abonnes": 50000, "penetration_db": 15}
    r = calculer_projet({"hypotheses": {}, "zones": [z]})
    assert r["total"]["n_final"] == 201
    assert r["couts"]["n_sites"] == 201 and r["couts"]["zones"][0]["n_sites"] == 201
    assert r["frequences"]["motif"] == 1 and r["frequences"]["faisable"]
    r2 = calculer_projet({"hypotheses": {"motif_reutilisation": 3, "cout_site_base_mf": -5}, "zones": [z]})
    assert r2["frequences"]["faisable"] is False and "erreur" in r2["couts"]
