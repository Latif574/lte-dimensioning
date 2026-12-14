# lte-dimensioning

Outil de dimensionnement LTE (Projet 6 - Ingénierie des réseaux mobiles, ESP/UCAD).

Calcule le nombre de sites (eNodeB) nécessaires :

    N = max(N_couv, N_cap)

## Structure

- `src/link_budget.py`  : sensibilité, MAPL (DL/UL)
- `src/propagation.py`  : COST231-Hata, rayon de cellule
- `src/coverage.py`     : surface d'un site, N_couv
- `src/capacity.py`     : débit par site, N_cap
- `src/dimensioning.py` : orchestre tout, valeurs par défaut du cours
- `tests/`              : tests pytest (cas du TD et exemple de référence)

## Utilisation

    pip install -r requirements.txt
    python -m pytest
    python -m src.dimensioning
