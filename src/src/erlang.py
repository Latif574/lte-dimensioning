"""Loi d'Erlang B : probabilité de blocage, canaux nécessaires, trafic écoulé."""
import math


def erlang_b(canaux, trafic_erl):
    """Probabilité de blocage B(N, A) par la récurrence stable B(k) = A B(k-1) / (k + A B(k-1))."""
    if canaux < 0 or trafic_erl < 0:
        raise ValueError("Le nombre de canaux et le trafic doivent être positifs.")
    b = 1.0
    for k in range(1, int(canaux) + 1):
        b = trafic_erl * b / (k + trafic_erl * b)
    return b


def canaux_min(trafic_erl, blocage=0.01):
    """Plus petit nombre de canaux N tel que B(N, A) <= blocage."""
    if trafic_erl <= 0:
        raise ValueError("Le trafic doit être strictement positif.")
    if not 0 < blocage < 1:
        raise ValueError("Le taux de blocage doit être compris entre 0 et 1.")
    n = max(1, int(trafic_erl))
    while n > 1 and erlang_b(n - 1, trafic_erl) <= blocage:
        n -= 1
    while erlang_b(n, trafic_erl) > blocage:
        n += 1
    return n


def trafic_max(canaux, blocage=0.01):
    """Trafic offert maximal (Erlang) que N canaux écoulent avec un blocage donné (table d'Erlang B)."""
    if canaux < 1:
        raise ValueError("Il faut au moins un canal.")
    bas, haut = 0.0, float(canaux) * 4 + 10
    for _ in range(100):
        milieu = (bas + haut) / 2
        if erlang_b(canaux, milieu) > blocage:
            haut = milieu
        else:
            bas = milieu
    return (bas + haut) / 2


def plafond(x):
    return math.ceil(round(x, 9))
