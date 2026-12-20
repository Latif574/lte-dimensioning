"""Visite guidée, À LANCER SOI-MÊME : ouvre Chrome en mode visible, au ralenti, et rejoue les nouveautés pas à pas
pour qu'on puisse les voir à l'écran.

    pip install playwright
    playwright install chromium
    python tests/visite_guidee.py          (le serveur est lancé automatiquement)
"""
import os
import sys
import threading
from http.server import ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import server  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402


def etape(texte):
    print(f"\n>>> {texte}")


def main():
    serveur = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=serveur.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        nav = p.chromium.launch(headless=False, slow_mo=700)
        pg = nav.new_context(viewport={"width": 1500, "height": 900}, accept_downloads=True).new_page()
        pg.goto(f"http://127.0.0.1:{serveur.server_address[1]}/")
        zone = lambda: pg.locator(".arbre-ligne", has_text="Exemple (50").first

        etape("1. La version est affichée en bas à droite de la fenêtre.")
        pg.wait_for_timeout(1500)
        etape("2. Ouverture de l'exemple du cours (201 sites attendus).")
        pg.locator("#menubar").get_by_text("Fichier", exact=True).click()
        pg.get_by_text("Exemple du cours", exact=True).first.click()
        pg.wait_for_timeout(2000)
        etape("3. Suppression de la zone, puis ANNULER (Ctrl+Z) : la zone et ses résultats reviennent.")
        zone().click()
        pg.keyboard.press("Delete")
        pg.locator(".modale-fond button", has_text="Supprimer").click()
        pg.wait_for_timeout(1500)
        pg.keyboard.press("Control+z")
        pg.wait_for_timeout(1500)
        etape("4. RÉTABLIR (Ctrl+Y), puis annuler à nouveau.")
        pg.keyboard.press("Control+y")
        pg.wait_for_timeout(1500)
        pg.keyboard.press("Control+z")
        pg.wait_for_timeout(1500)
        etape("5. Propriétés de la zone : onglet « Paramètres radio » (le contenu doit s'afficher).")
        zone().dblclick()
        pg.get_by_text("Paramètres radio", exact=True).last.click()
        pg.wait_for_timeout(2500)
        pg.locator(".modale-fond button", has_text="Annuler").first.click()
        etape("6. Clic droit sur la zone : rapport PDF et export Excel de la zone.")
        zone().click(button="right")
        pg.wait_for_timeout(2500)
        pg.keyboard.press("Escape")
        etape("7. Aide > Diagnostic et nouveautés : version, dossier, bibliothèques.")
        pg.locator("#menubar").get_by_text("Aide", exact=True).click()
        pg.get_by_text("Diagnostic et nouveautés…", exact=True).first.click()
        pg.wait_for_timeout(6000)
        nav.close()
    print("\nVisite terminée.")


if __name__ == "__main__":
    main()
