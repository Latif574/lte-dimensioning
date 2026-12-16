"""Table SINR -> modulation/codage -> efficacité spectrale (table de l'énoncé)."""

# (SINR minimal en dB, modulation et codage, efficacité en bit/s/Hz)
# La première ligne couvre tous les SINR inférieurs à 3 dB (0,15 bit/s/Hz).
TABLE_MCS = [
    (None, "QPSK 1/8", 0.15),
    (3, "QPSK 1/2", 0.60),
    (10, "16-QAM 1/2", 2.00),
    (15, "64-QAM 2/3", 4.00),
    (20, "64-QAM 4/5", 5.10),
]

SINR_PREMIERE_LIGNE_DB = 0.0   # SINR nominal retenu pour la ligne « < 3 dB »


def mcs_pour_sinr(sinr_db):
    """(modulation/codage, efficacité) atteints pour un SINR donné."""
    choix = TABLE_MCS[0]
    for ligne in TABLE_MCS:
        if ligne[0] is not None and sinr_db >= ligne[0]:
            choix = ligne
    return choix[1], choix[2]


def efficacite_pour_sinr(sinr_db):
    return mcs_pour_sinr(sinr_db)[1]


def sinr_pour_efficacite(efficacite):
    """SINR minimal (dB) pour atteindre au moins cette efficacité spectrale."""
    for seuil, _, eff in TABLE_MCS:
        if eff >= efficacite - 1e-9:
            return SINR_PREMIERE_LIGNE_DB if seuil is None else float(seuil)
    raise ValueError(
        f"Débit cible inatteignable : il faut {efficacite:.2f} bit/s/Hz "
        f"(maximum de la table : {TABLE_MCS[-1][2]} bit/s/Hz). "
        "Augmentez le nombre de PRB ou baissez le débit cible.")
