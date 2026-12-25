"""Tests de l'interprétation et des conseils utilisateur."""
from src.conseils import conseils
from src.dimensioning import dimensionner


def _niveaux(res):
    return [c["niveau"] for c in res["conseils"]]


def test_conseils_presents():
    r = dimensionner()
    assert isinstance(r["conseils"], list) and r["conseils"]
    assert all({"niveau", "texte"} <= set(c) for c in r["conseils"])
    assert all(c["niveau"] in ("info", "attention") for c in r["conseils"])


def test_conseils_couverture_mentionne_bande_basse():
    r = dimensionner()  # exemple du projet : limité par la couverture à 1800 MHz
    assert r["limitant"] == "couverture"
    texte = " ".join(c["texte"] for c in r["conseils"])
    assert "couverture" in texte
    assert "800 MHz" in texte
    assert "moins" in texte


def test_conseils_capacite():
    # Zone dense : bande étroite et beaucoup d'abonnés -> capacité limitante
    r = dimensionner(zone_km2=1, n_abonnes=200000, bande_mhz=5, f_mhz=700)
    assert r["limitant"] == "capacité"
    texte = " ".join(c["texte"] for c in r["conseils"])
    assert "capacité" in texte
    assert "bande passante" in texte


def test_conseils_sens_montant():
    r = dimensionner()
    assert r["mapl_ul"] < r["mapl_dl"]
    texte = " ".join(c["texte"] for c in r["conseils"])
    assert "montant" in texte


def test_conseils_extrapolation_frequence_haute():
    r = dimensionner(f_mhz=2600)
    assert any(c["niveau"] == "attention" and "extrapolé" in c["texte"] for c in r["conseils"])


def test_conseils_qos_si_cible_depassee():
    r = dimensionner(blocage_max_pct=1, n_abonnes=200000, zone_km2=50)
    # soit le blocage est sous la cible, soit un conseil d'attention est émis
    if r["qos_blocage_pct"] > r["qos_cible_pct"] + 1e-9:
        assert any("blocage" in c["texte"] and c["niveau"] == "attention" for c in r["conseils"])


def test_aucun_conseil_extrapolation_en_bande_basse():
    r = dimensionner(f_mhz=900)
    assert not any("extrapolé" in c["texte"] for c in r["conseils"])
