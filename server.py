"""Serveur local : interface web (dossier web/) + API de calcul.

Lancement :  py server.py
"""
import json
import traceback
import math
import os
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from src import analyse, coverage, couts, frequences, projet, validation_td
from src.projet import MORPHOLOGIES
from src.dimensioning import PARAMS_DEFAUT, PRB_HZ, dimensionner

DOSSIER_WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
ENTIERS = {"n_secteurs", "ul_prb", "n_abonnes", "type_zone", "efficacite_auto", "bord_auto", "prb_bord_dl"}
PRB_PAR_BANDE = {1.4: 6, 3: 15, 5: 25, 10: 50, 15: 75, 20: 100}


VERSION = "2026-12-25m : graphiques plein écran avec menu, zoom, rayon et abonnés plus lisibles"
SURFACE_MAX_MODELE_KM2 = 5000


def lire_parametres(donnees):
    """Convertit et valide les paramètres reçus (clés inconnues ignorées)."""
    params = {}
    for cle in PARAMS_DEFAUT:
        if cle not in donnees:
            continue
        try:
            valeur = float(donnees[cle])
        except (TypeError, ValueError):
            raise ValueError(f"Valeur invalide pour « {cle} ».")
        if not math.isfinite(valeur):
            raise ValueError(f"Valeur invalide pour « {cle} ».")
        if cle in ENTIERS:
            if not valeur.is_integer():
                raise ValueError(f"« {cle} » doit être un entier.")
            valeur = int(valeur)
        params[cle] = valeur
    return params


def calculer(donnees):
    """Valide les entrées, lance le dimensionnement, ajoute les valeurs intermédiaires."""
    params = lire_parametres(donnees)
    try:
        res = dimensionner(**params)
        p = {**PARAMS_DEFAUT, **params}
        res.update({
            "coeff_surface": coverage.COEFF_SURFACE[p["n_secteurs"]],
            "prb": PRB_PAR_BANDE.get(p["bande_mhz"]),
            "bande_ul_mhz": p["ul_prb"] * PRB_HZ / 1e6,
        })
    except (OverflowError, ZeroDivisionError):
        raise ValueError("Paramètres hors plage : le calcul n'est pas possible.")
    res["avertissements"] = avertissements(p)
    return res


def avertissements(p):
    """Messages de prudence (le calcul reste possible)."""
    msgs = []
    if p["zone_km2"] > SURFACE_MAX_MODELE_KM2:
        seuil = f"{SURFACE_MAX_MODELE_KM2:,}".replace(",", " ")
        msgs.append(f"Zone très étendue (plus de {seuil} km²) : "
                    "un modèle urbain unique n'est plus réaliste, découpez la zone.")
    f = p["f_mhz"]
    if f > 2000:
        msgs.append(f"Fréquence de {f:g} MHz : au-dessus de 2000 MHz, le COST231-Hata est extrapolé (hors de son domaine de validité) ; "
                    "le rayon est moins fiable.")
    if not 30 <= p["hb_m"] <= 200:
        msgs.append(f"Hauteur d'eNodeB de {p['hb_m']:g} m : le modèle de Hata est valable de 30 à 200 m.")
    return msgs


def _autres_marges(donnees):
    try:
        v = float(donnees.get("autres_marges_db", 11))
    except (TypeError, ValueError):
        raise ValueError("Valeur invalide pour « autres_marges_db ».")
    if not math.isfinite(v) or v < 0:
        raise ValueError("Valeur invalide pour « autres_marges_db ».")
    return v


def graphiques(donnees):
    """Données des trois graphiques d'analyse."""
    params = lire_parametres(donnees)
    try:
        dimensionner(**params)  # valide les paramètres avant de tracer
        return analyse.tous_les_graphiques(params, _autres_marges(donnees))
    except (OverflowError, ZeroDivisionError):
        raise ValueError("Paramètres hors plage : le calcul n'est pas possible.")


def rapport_pdf(donnees):
    """Rapport PDF (octets). Corps : {params: {...}, autres_marges_db, zone: {...}}."""
    from src import rapport
    brut = donnees.get("params")
    if not isinstance(brut, dict):
        raise ValueError("Paramètres manquants.")
    res = calculer(brut)
    p = {**PARAMS_DEFAUT, **lire_parametres(brut)}
    g = graphiques({**brut, "autres_marges_db": donnees.get("autres_marges_db", 11)})
    zone = donnees.get("zone") if isinstance(donnees.get("zone"), dict) else None
    return rapport.build_pdf(p, res, g, zone)


MAX_ZONES = 50


def calculer_projet(donnees):
    """Dimensionne chaque zone du projet séparément, puis additionne les sites."""
    zones = donnees.get("zones")
    if not isinstance(zones, list) or not zones:
        raise ValueError("Le projet ne contient aucune zone d'étude.")
    if len(zones) > MAX_ZONES:
        raise ValueError(f"Trop de zones (maximum {MAX_ZONES}).")
    hypotheses = donnees.get("hypotheses") if isinstance(donnees.get("hypotheses"), dict) else {}
    sortie, total = [], {"n_zones": len(zones), "n_zones_ok": 0, "surface_km2": 0.0, "n_abonnes": 0,
                         "n_couv": 0, "n_cap": 0, "n_final": 0}
    for i, z in enumerate(zones):
        zid = str(z.get("id", f"z{i + 1}")) if isinstance(z, dict) else f"z{i + 1}"
        try:
            if not isinstance(z, dict):
                raise ValueError("Zone invalide.")
            for cle in ("surface_km2", "n_abonnes"):
                if cle not in z:
                    raise ValueError(f"Champ manquant : {cle}.")
            params, autres = projet.parametres_zone(hypotheses, z)
            res = calculer(params)
            res["params"] = {**PARAMS_DEFAUT, **lire_parametres(params)}
            res["autres_marges_db"] = autres
            res["surcharges"] = sorted(projet.surcharges_zone(z))
            sortie.append({"id": zid, "ok": True, "res": res})
            total["n_zones_ok"] += 1
            total["surface_km2"] += res["params"]["zone_km2"]
            total["n_abonnes"] += res["params"]["n_abonnes"]
            for cle in ("n_couv", "n_cap", "n_final"):
                total[cle] += res[cle]
        except (ValueError, TypeError) as erreur:
            sortie.append({"id": zid, "ok": False, "erreur": str(erreur)})
    return {"zones": sortie, "total": total, **complements_projet(hypotheses, sortie, total)}


def complements_projet(hypotheses, sortie, total):
    """Coûts et répartition des fréquences, calculés sur le total de sites du projet."""
    if not total["n_zones_ok"]:
        return {"couts": None, "frequences": None}
    h = {**projet.hypotheses_defaut(), **{k: v for k, v in hypotheses.items() if isinstance(v, (int, float))}}
    ok = [z for z in sortie if z["ok"]]
    par_zone = {z["id"]: z["res"]["n_final"] for z in ok}
    secteurs = {z["id"]: int(z["res"]["params"]["n_secteurs"]) for z in ok}
    cellules = sum(par_zone[i] * secteurs[i] for i in par_zone)
    exposant = sum(par_zone[z["id"]] * z["res"]["b"] / 10 for z in ok) / max(1, sum(par_zone.values()))
    sortie_c, sortie_f = None, None
    try:
        sortie_c = couts.calculer_couts(total["n_final"], int(h["n_secteurs"]), h["bande_mhz"], total["n_abonnes"], h, par_zone, secteurs)
    except (ValueError, TypeError) as erreur:
        sortie_c = {"erreur": str(erreur)}
    try:
        sortie_f = frequences.plan_frequences(total["n_final"], int(h["n_secteurs"]), h["bande_mhz"], h["bande_totale_mhz"],
                                              int(h["motif_reutilisation"]), exposant, h["sinr_moyen_db"], n_cellules=cellules)
    except (ValueError, TypeError) as erreur:
        sortie_f = {"erreur": str(erreur)}
    return {"couts": sortie_c, "frequences": sortie_f}


def _projet_calcule(donnees):
    zones = donnees.get("zones") if isinstance(donnees.get("zones"), list) else []
    nom = str(donnees.get("nom") or "Projet")[:80]
    return nom, zones, calculer_projet(donnees)


MAX_SCENARIOS = 6


def appliquer_scenario(donnees, scenario):
    """Copie du projet avec les changements du scénario : valeurs imposées à toutes les zones, croissance des abonnés."""
    defauts = projet.hypotheses_defaut()
    hyp = dict(donnees.get("hypotheses") or {})
    imposees = scenario.get("hypotheses") or {}
    if not isinstance(imposees, dict):
        raise ValueError("Scénario invalide.")
    for cle, valeur in imposees.items():
        if cle not in defauts:
            raise ValueError(f"Paramètre inconnu dans le scénario : « {cle} ».")
        if isinstance(valeur, bool) or not isinstance(valeur, (int, float)) or not math.isfinite(valeur):
            raise ValueError(f"Valeur invalide pour « {cle} » dans le scénario.")
        hyp[cle] = valeur
    try:
        croissance = float(scenario.get("croissance_abonnes_pct") or 0)
    except (TypeError, ValueError):
        raise ValueError("Croissance des abonnés invalide.")
    if not math.isfinite(croissance) or croissance <= -100:
        raise ValueError("Croissance des abonnés invalide.")
    zones = []
    for z in donnees.get("zones") or []:
        if not isinstance(z, dict):
            zones.append(z)
            continue
        z = dict(z)
        propres = {k: v for k, v in (z.get("parametres") or {}).items() if k not in imposees} if isinstance(z.get("parametres"), dict) else {}
        z["parametres"] = propres                    # la valeur du scénario l'emporte sur celle d'une zone
        if croissance and isinstance(z.get("n_abonnes"), (int, float)):
            z["n_abonnes"] = max(1, round(z["n_abonnes"] * (1 + croissance / 100)))
        zones.append(z)
    return {**donnees, "hypotheses": hyp, "zones": zones}


def comparer_scenarios(donnees):
    """Calcule le projet actuel puis chaque scénario ; renvoie les chiffres à comparer."""
    scenarios = donnees.get("scenarios") or []
    if not isinstance(scenarios, list):
        raise ValueError("Scénarios invalides.")
    if len(scenarios) > MAX_SCENARIOS:
        raise ValueError(f"Trop de scénarios (maximum {MAX_SCENARIOS}).")
    sortie = []
    for i, sc in enumerate([{"nom": "Projet actuel"}] + [s for s in scenarios]):
        if not isinstance(sc, dict):
            raise ValueError("Scénario invalide.")
        nom = str(sc.get("nom") or f"Scénario {i}")[:40]
        ligne = {"nom": nom, "modifs": {**(sc.get("hypotheses") or {}), **({"croissance_abonnes_pct": sc["croissance_abonnes_pct"]} if sc.get("croissance_abonnes_pct") else {})}}
        try:
            calc = calculer_projet(appliquer_scenario(donnees, sc))
        except ValueError as erreur:
            ligne.update({"ok": False, "erreur": str(erreur)})
            sortie.append(ligne)
            continue
        t, c, f = calc["total"], calc.get("couts") or {}, calc.get("frequences") or {}
        if not t["n_zones_ok"]:
            premiere = next((z["erreur"] for z in calc["zones"] if not z["ok"]), "aucune zone calculable")
            ligne.update({"ok": False, "erreur": premiere})
            sortie.append(ligne)
            continue
        ligne.update({
            "ok": True, "total": t, "n_zones_en_erreur": t["n_zones"] - t["n_zones_ok"],
            "limitants": sorted({z["res"]["limitant"] for z in calc["zones"] if z["ok"]}),
            "couts": {k: c[k] for k in ("capex_k", "opex_an_k", "total_horizon_k", "cout_par_abonne_fcfa", "horizon_ans") if k in c},
            "spectre": {k: f[k] for k in ("bande_requise_mhz", "faisable", "bande_totale_mhz", "motif") if k in f},
        })
        sortie.append(ligne)
    return {"scenarios": sortie}


def rapport_projet_pdf(donnees):
    from src import rapport_projet
    nom, zones, calcul = _projet_calcule(donnees)
    court = donnees.get("format") == "zone"
    comparaison = comparer_scenarios(donnees) if donnees.get("scenarios") and not court else None
    return rapport_projet.build_pdf_projet(nom, zones, calcul, MORPHOLOGIES, comparaison=comparaison, court=court)


def export_projet_excel(donnees):
    from src import export_excel
    nom, zones, calcul = _projet_calcule(donnees)
    court = donnees.get("format") == "zone"
    comparaison = comparer_scenarios(donnees) if donnees.get("scenarios") and not court else None
    return export_excel.build_xlsx(nom, zones, calcul, MORPHOLOGIES, comparaison=comparaison)


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript",
        ".css": "text/css",
        ".html": "text/html",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DOSSIER_WEB, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code, objet):
        corps = json.dumps(objet).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corps)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(corps)

    def do_GET(self):
        if self.path == "/api/defaults":
            return self._json(200, PARAMS_DEFAUT)
        if self.path == "/api/config":
            return self._json(200, {**projet.config(), "version": VERSION})
        if self.path == "/api/diagnostic":
            return self._json(200, diagnostic(self.server.server_address[1]))
        if self.path == "/api/validation":
            return self._json(200, validation_td.cas_validation())
        return super().do_GET()

    def _binaire(self, octets, type_mime, nom):
        self.send_response(200)
        self.send_header("Content-Type", type_mime)
        self.send_header("Content-Disposition", f'attachment; filename="{nom}"')
        self.send_header("Content-Length", str(len(octets)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(octets)

    def _pdf(self, octets):
        self.send_response(200)
        self.send_header("Content-Type", "application/pdf")
        self.send_header("Content-Disposition", 'attachment; filename="rapport_dimensionnement_LTE.pdf"')
        self.send_header("Content-Length", str(len(octets)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(octets)

    def do_POST(self):
        routes = {"/api/dimensionner", "/api/graphiques", "/api/rapport", "/api/projet/calculer", "/api/projet/rapport", "/api/projet/excel", "/api/projet/scenarios"}
        if self.path not in routes:
            return self._json(404, {"erreur": "Adresse inconnue."})
        try:
            taille = int(self.headers.get("Content-Length", 0))
            if taille > 400_000:
                raise ValueError("Requête trop grande.")
            donnees = json.loads(self.rfile.read(taille) or b"{}")
            if not isinstance(donnees, dict):
                raise ValueError("Requête invalide.")
            if self.path == "/api/dimensionner":
                self._json(200, calculer(donnees))
            elif self.path == "/api/projet/calculer":
                self._json(200, calculer_projet(donnees))
            elif self.path == "/api/projet/scenarios":
                self._json(200, comparer_scenarios(donnees))
            elif self.path == "/api/graphiques":
                self._json(200, graphiques(donnees))
            elif self.path == "/api/projet/rapport":
                self._binaire(rapport_projet_pdf(donnees), "application/pdf", "rapport_projet_LTE.pdf")
            elif self.path == "/api/projet/excel":
                self._binaire(export_projet_excel(donnees), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "projet_LTE.xlsx")
            else:
                self._pdf(rapport_pdf(donnees))
        except RuntimeError as erreur:      # reportlab absent
            self._json(501, {"erreur": str(erreur)})
        except ValueError as erreur:
            self._json(400, {"erreur": str(erreur)})
        except Exception as erreur:         # jamais de connexion coupée : le navigateur reçoit toujours une réponse lisible
            traceback.print_exc()
            self._json(500, {"erreur": f"Erreur interne du serveur : {erreur}"})

    def log_message(self, *args):
        pass


def diagnostic(port):
    """Informations pour vérifier quelle version tourne, depuis quel dossier, avec quelles bibliothèques."""
    def version_de(nom):
        try:
            module = __import__(nom)
            return getattr(module, "Version", None) or getattr(module, "__version__", "installé")
        except ImportError:
            return None
    return {"version": VERSION, "dossier": os.path.dirname(DOSSIER_WEB), "port": port, "python": sys.version.split()[0],
            "reportlab": version_de("reportlab"), "openpyxl": version_de("openpyxl")}


def main():
    ouvrir = "--no-open" not in sys.argv
    for port in range(8000, 8011):
        try:
            serveur = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    else:
        sys.exit("Aucun port libre entre 8000 et 8010.")
    adresse = f"http://localhost:{port}"
    print(f"Outil de dimensionnement LTE : {adresse}  (Ctrl+C pour arrêter)")
    print(f"Version : {VERSION}")
    print(f"Dossier : {os.path.dirname(DOSSIER_WEB)}")
    if ouvrir:
        webbrowser.open(adresse)
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt.")


if __name__ == "__main__":
    main()
