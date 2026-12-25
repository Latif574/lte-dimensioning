"""Mix de services (QCI) : trafic moyen par abonné en heure chargée, agrégé service par service.

Pour chaque service s : trafic_s = part d'abonnés x taux d'activité en heure chargée x débit du service.
Trafic par abonné = somme des trafic_s. Le catalogue est fixe (4 services) ; un service à part 0 est ignoré.
"""

# (clé, nom, QCI, part d'abonnés %, activité en heure chargée %, débit Mbit/s)
CATALOGUE = (
    ("volte", "VoLTE (voix)", 1, 100, 3, 0.024),
    ("stream", "Streaming vidéo", 6, 40, 10, 2.5),
    ("web", "Navigation web", 8, 80, 8, 1.0),
    ("fond", "Données de fond / réseaux sociaux", 9, 100, 5, 0.3),
)


def parametres_defaut():
    """Paramètres du moteur : mix_actif (0 = désactivé, comportement historique) + 3 valeurs par service."""
    d = {"mix_actif": 0}
    for cle, _nom, _qci, part, act, debit in CATALOGUE:
        d[f"svc_{cle}_part_pct"] = part
        d[f"svc_{cle}_activite_pct"] = act
        d[f"svc_{cle}_debit_mbps"] = debit
    return d


def valider(p):
    if p["mix_actif"] not in (0, 1):
        raise ValueError("Le mix de services doit valoir 0 (désactivé) ou 1 (activé).")
    for cle, nom, *_ in CATALOGUE:
        for suffixe, libelle in (("part_pct", "la part d'abonnés"), ("activite_pct", "le taux d'activité")):
            if not 0 <= p[f"svc_{cle}_{suffixe}"] <= 100:
                raise ValueError(f"Service « {nom} » : {libelle} doit être compris entre 0 et 100 %.")
        if p[f"svc_{cle}_debit_mbps"] < 0:
            raise ValueError(f"Service « {nom} » : le débit ne peut pas être négatif.")
    if p["mix_actif"] and trafic_par_abonne(p)[0] <= 0:
        raise ValueError("Le mix de services est activé mais son trafic est nul : renseignez au moins un service.")


def trafic_par_abonne(p):
    """Retourne (trafic total par abonné en Mbit/s, détail par service)."""
    detail, total = [], 0.0
    for cle, nom, qci, *_ in CATALOGUE:
        part, act, debit = p[f"svc_{cle}_part_pct"], p[f"svc_{cle}_activite_pct"], p[f"svc_{cle}_debit_mbps"]
        t = part / 100 * act / 100 * debit
        total += t
        detail.append({"cle": cle, "nom": nom, "qci": qci, "part_pct": part, "activite_pct": act,
                       "debit_mbps": debit, "trafic_mbps": t})
    for d in detail:
        d["poids_pct"] = 100 * d["trafic_mbps"] / total if total > 0 else 0.0
    return total, detail
