"""Parcours dans un vrai navigateur (Playwright). Ignoré si Playwright ou Chromium ne sont pas installés :
pip install playwright puis playwright install chromium."""
import threading
from http.server import ThreadingHTTPServer

import pytest

sync_api = pytest.importorskip("playwright.sync_api")
import server  # noqa: E402


@pytest.fixture(scope="module")
def page():
    serveur = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=serveur.serve_forever, daemon=True).start()
    with sync_api.sync_playwright() as p:
        try:
            navigateur = p.chromium.launch()
        except Exception as erreur:  # noqa: BLE001
            pytest.skip(f"Chromium indisponible : {erreur}")
        pg = navigateur.new_context(viewport={"width": 1500, "height": 900}, accept_downloads=True).new_page()
        pg.erreurs = []
        pg.on("pageerror", lambda e: pg.erreurs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{serveur.server_address[1]}/")
        pg.wait_for_selector("#toolbar .tb-btn")
        yield pg
        navigateur.close()
    serveur.shutdown()


def menu(pg, nom, item):
    pg.locator("#menubar").get_by_text(nom, exact=True).click()
    pg.get_by_text(item, exact=True).first.click()


def zone(pg):
    return pg.locator(".arbre-ligne", has_text="Exemple (50").first


def test_parcours_complet(page):
    pg = page
    titres = pg.eval_on_selector_all(".tb-btn", "els => els.map(e => e.title)")
    assert not any("Rapport PDF" in t for t in titres), "le bouton Rapport PDF doit avoir disparu"
    assert any("Annuler" in t for t in titres) and any("Rétablir" in t for t in titres)
    assert pg.eval_on_selector("[data-histo=annuler]", "e => e.disabled")

    menu(pg, "Fichier", "Exemple du cours")
    pg.wait_for_function("document.querySelector('#st-total').textContent.includes('201 sites')")

    # supprimer, annuler (Ctrl+Z), rétablir (Ctrl+Y)
    zone(pg).click()
    pg.keyboard.press("Delete")
    pg.locator(".modale-fond button", has_text="Supprimer").click()
    pg.wait_for_function("document.querySelector('#st-total').textContent.includes('0 zone')")
    assert pg.eval_on_selector("[data-histo=annuler]", "e => !e.disabled")
    pg.keyboard.press("Control+z")
    pg.wait_for_function("document.querySelector('#st-total').textContent.includes('1 zone')")
    assert zone(pg).count() == 1
    pg.keyboard.press("Control+y")
    pg.wait_for_function("document.querySelector('#st-total').textContent.includes('0 zone')")
    pg.keyboard.press("Control+z")
    pg.wait_for_function("document.querySelector('#st-total').textContent.includes('1 zone')")

    # propriétés de la zone : l'onglet « Paramètres radio » doit être visible
    zone(pg).dblclick()
    pg.get_by_text("Paramètres radio", exact=True).last.click()
    assert pg.locator(".modale .onglets-corps").first.bounding_box()["height"] > 150
    assert pg.locator(".modale input:visible").count() > 5
    pg.locator(".modale-fond button", has_text="Annuler").first.click()

    # rapport PDF et Excel d'une seule zone
    zone(pg).click(button="right")
    with pg.expect_download(timeout=20000) as telechargement:
        pg.get_by_text("Rapport PDF de la zone…", exact=True).first.click()
    with open(telechargement.value.path(), "rb") as f:
        assert f.read(5) == b"%PDF-"
    zone(pg).click(button="right")
    with pg.expect_download(timeout=20000) as telechargement:
        pg.get_by_text("Export Excel de la zone…", exact=True).first.click()
    assert telechargement.value.suggested_filename.endswith(".xlsx")

    assert pg.erreurs == []


def test_nouveau_projet_abonnes_a_saisir(page):
    pg = page
    pg.reload()
    pg.wait_for_selector("#toolbar .tb-btn")
    pg.locator("#menubar").get_by_text("Fichier", exact=True).click()
    pg.get_by_text("Nouveau projet", exact=True).first.click()
    assert pg.input_value("#np-abo") == ""
    pg.locator(".modale-fond button", has_text="Suivant").click()
    assert "abonnés" in pg.inner_text(".erreur-form")
