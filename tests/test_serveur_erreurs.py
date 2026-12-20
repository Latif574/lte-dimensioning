import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import server


def _poster(monkeypatch, chemin, corps):
    serveur = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=serveur.serve_forever, daemon=True).start()
    try:
        requete = urllib.request.Request(f"http://127.0.0.1:{serveur.server_address[1]}{chemin}", data=json.dumps(corps).encode(), headers={"Content-Type": "application/json"})
        try:
            return urllib.request.urlopen(requete, timeout=10).status, None
        except urllib.error.HTTPError as erreur:
            return erreur.code, json.loads(erreur.read())
    finally:
        serveur.shutdown()


def test_erreur_inattendue_renvoie_500_lisible(monkeypatch):
    def casse(_):
        raise KeyError("boom")
    monkeypatch.setattr(server, "calculer_projet", casse)
    code, corps = _poster(monkeypatch, "/api/projet/calculer", {"zones": []})
    assert code == 500 and "Erreur interne" in corps["erreur"]


def test_rapport_d_une_seule_zone_par_http(monkeypatch):
    donnees = {"nom": "P : Thiès", "hypotheses": {}, "zones": [{"id": "1", "nom": "Thiès", "morphologie": "urbain", "surface_km2": 34.74, "n_abonnes": 10000, "parametres": {"hb_m": 45}}]}
    assert _poster(monkeypatch, "/api/projet/rapport", donnees)[0] == 200
    assert _poster(monkeypatch, "/api/projet/excel", donnees)[0] == 200
