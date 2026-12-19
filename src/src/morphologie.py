"""Morphologies de zone : valeurs par défaut des paramètres qui dépendent de l'environnement."""

# type_zone : 0 urbain (COST231 + CM), 1 suburbain, 2 rural (corrections Hata)
MORPHOLOGIES = {
    "dense_urbain": {"libelle": "Dense urbain", "type_zone": 0, "cm_db": 3, "penetration_db": 20, "couleur": "#c0392b"},
    "urbain": {"libelle": "Urbain", "type_zone": 0, "cm_db": 0, "penetration_db": 15, "couleur": "#e67e22"},
    "suburbain": {"libelle": "Suburbain", "type_zone": 1, "cm_db": 0, "penetration_db": 10, "couleur": "#27ae60"},
    "rural": {"libelle": "Rural", "type_zone": 2, "cm_db": 0, "penetration_db": 5, "couleur": "#2980b9"},
}
MORPHOLOGIE_DEFAUT = "urbain"


def morphologie(cle):
    if cle not in MORPHOLOGIES:
        raise ValueError(f"Morphologie inconnue : « {cle} ».")
    return MORPHOLOGIES[cle]
