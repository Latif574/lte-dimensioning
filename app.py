"""Outil de dimensionnement LTE - interface Streamlit."""
import math

import matplotlib.pyplot as plt
import streamlit as st

from src import coverage, graphiques, propagation
from src.dimensioning import PARAMS_DEFAUT as D
from src.dimensioning import PRB_HZ, dimensionner

PRB_PAR_BANDE = {1.4: 6, 3: 15, 5: 25, 10: 50, 15: 75, 20: 100}

st.set_page_config(page_title="Dimensionnement LTE", layout="wide")

st.markdown(
    """
    <style>
    .block-container {padding-top: 1.2rem; max-width: 1250px;}
    .titlebar {background:#1F4E79; color:#fff; padding:12px 18px; border-radius:4px;
               font-size:1.25rem; font-weight:600; margin-bottom:14px;}
    .titlebar span {font-weight:400; font-size:0.85rem; opacity:0.85; margin-left:14px;}
    [data-testid="stMetric"] {background:#F4F6F9; border:1px solid #D5DCE6;
               border-radius:4px; padding:10px 16px;}
    [data-testid="stMetricLabel"] {color:#4A5B6E;}
    .stTabs [data-baseweb="tab"] {font-weight:600;}
    table {font-size:0.92rem;}
    </style>
    <div class="titlebar">Outil de dimensionnement LTE
    <span>Projet 6 - Ingénierie des réseaux mobiles - ESP/UCAD</span></div>
    """,
    unsafe_allow_html=True,
)


def fr(x, n=2):
    """Format français : 1 234,50."""
    return f"{x:,.{n}f}".replace(",", " ").replace(".", ",")


def afficher(fig):
    st.pyplot(fig)
    plt.close(fig)


# ================= Paramètres (barre latérale) =================
with st.sidebar:
    st.subheader("Paramètres")

    with st.expander("Zone et trafic", expanded=True):
        zone = st.number_input("Surface de la zone (km²)", 1.0, 10000.0, 50.0, key="zone")
        abonnes = st.number_input("Nombre d'abonnés", 1000, 5000000, 50000, step=1000, key="abonnes")
        trafic_abonne = st.number_input("Trafic par abonné (Mbit/s)", 0.01, 10.0, 0.1, key="trafic")

    with st.expander("Radio", expanded=True):
        freq = st.slider("Fréquence (MHz)", 1500, 2000, 1800, step=50, key="freq")
        bande = st.selectbox("Bande passante (MHz)", list(PRB_PAR_BANDE), index=3, key="bande")
        efficacite = st.number_input("Efficacité spectrale (bit/s/Hz)", 0.5, 5.0, 1.7, key="eff")
        secteurs = st.selectbox("Secteurs par site", [1, 2, 3], index=2, key="secteurs")
        zone_type = st.selectbox("Type de zone", ["Centre métropolitain (CM = 3 dB)", "Zone moyenne (CM = 0 dB)"], key="zone_type")

    with st.expander("Antennes"):
        hb = st.number_input("Hauteur eNodeB (m)", 10.0, 100.0, 30.0, key="hb")
        hm = st.number_input("Hauteur mobile (m)", 1.0, 3.0, 1.5, key="hm")

    with st.expander("Marges (dB)"):
        shadowing = st.number_input("Shadowing", 0.0, 30.0, 8.0, key="shadowing")
        penetration = st.number_input("Pénétration", 0.0, 30.0, 15.0, key="penetration")
        interference = st.number_input("Interférence", 0.0, 15.0, 3.0, key="interference")

    with st.expander("Bilan de liaison - descendant"):
        dl_ptx = st.number_input("Puissance d'émission (dBm)", 0.0, 60.0, float(D["dl_ptx_dbm"]), key="dl_ptx")
        dl_gain = st.number_input("Gain d'antenne (dBi)", 0.0, 30.0, float(D["dl_gain_db"]), key="dl_gain")
        dl_pertes = st.number_input("Pertes de câbles (dB)", 0.0, 10.0, float(D["dl_pertes_db"]), key="dl_pertes")
        dl_div = st.number_input("Gain de diversité (dB)", 0.0, 10.0, float(D["dl_div_db"]), key="dl_div")
        dl_nf = st.number_input("Figure de bruit (dB)", 0.0, 15.0, float(D["dl_nf_db"]), key="dl_nf")
        dl_sinr = st.number_input("SINR requis (dB)", -10.0, 30.0, float(D["dl_sinr_db"]), key="dl_sinr")

    with st.expander("Bilan de liaison - montant"):
        ul_ptx = st.number_input("Puissance d'émission (dBm)", 0.0, 40.0, float(D["ul_ptx_dbm"]), key="ul_ptx")
        ul_gain = st.number_input("Gain d'antenne (dBi)", 0.0, 30.0, float(D["ul_gain_db"]), key="ul_gain")
        ul_pertes = st.number_input("Pertes de câbles (dB)", 0.0, 10.0, float(D["ul_pertes_db"]), key="ul_pertes")
        ul_div = st.number_input("Gain de diversité (dB)", 0.0, 10.0, float(D["ul_div_db"]), key="ul_div")
        ul_prb = st.number_input("PRB alloués", 1, 100, int(D["ul_prb"]), key="ul_prb")
        ul_nf = st.number_input("Figure de bruit (dB)", 0.0, 15.0, float(D["ul_nf_db"]), key="ul_nf")
        ul_sinr = st.number_input("SINR requis (dB)", -10.0, 30.0, float(D["ul_sinr_db"]), key="ul_sinr")

cm = 3 if zone_type.startswith("Centre") else 0
marges = shadowing + penetration + interference

params = dict(
    zone_km2=zone, n_abonnes=abonnes, trafic_abonne_mbps=trafic_abonne,
    f_mhz=freq, bande_mhz=bande, efficacite=efficacite, n_secteurs=secteurs,
    hb_m=hb, hm_m=hm, cm_db=cm, marges_db=marges,
    dl_ptx_dbm=dl_ptx, dl_gain_db=dl_gain, dl_pertes_db=dl_pertes, dl_div_db=dl_div,
    dl_nf_db=dl_nf, dl_sinr_db=dl_sinr,
    ul_ptx_dbm=ul_ptx, ul_gain_db=ul_gain, ul_pertes_db=ul_pertes, ul_div_db=ul_div,
    ul_prb=ul_prb, ul_nf_db=ul_nf, ul_sinr_db=ul_sinr,
)

try:
    res = dimensionner(**params)
except ValueError as erreur:
    st.error(str(erreur))
    st.stop()

# ================= Onglets =================
t_synth, t_bilan, t_couv, t_cap, t_graph = st.tabs(
    ["Synthèse", "Bilan de liaison", "Couverture", "Capacité", "Analyses"]
)

# ---- Synthèse ----
with t_synth:
    c1, c2, c3 = st.columns(3)
    c1.metric("Sites - couverture", res["n_couv"])
    c2.metric("Sites - capacité", res["n_cap"])
    c3.metric("Nombre de sites (final)", res["n_final"])
    st.info(f"Dimensionnement limité par la **{res['limitant']}**. N = max(N_couv ; N_cap).")

    st.table({
        "Grandeur": ["MAPL retenu", "Sens limitant", "Rayon de cellule", "Surface d'un site",
                     "Débit par site", "Trafic demandé"],
        "Valeur": [
            f"{fr(res['mapl'])} dB",
            "Montant (UL)" if res["mapl_ul"] <= res["mapl_dl"] else "Descendant (DL)",
            f"{fr(res['rayon_km'], 3)} km",
            f"{fr(res['surface_site_km2'], 3)} km²",
            f"{fr(res['debit_site_mbps'], 1)} Mbit/s",
            f"{fr(res['trafic_mbps'], 0)} Mbit/s",
        ],
    })
    st.caption("Valeurs radio par défaut : hypothèses de travail, à remplacer par celles du cours.")

# ---- Bilan de liaison ----
with t_bilan:
    bande_ul_mhz = ul_prb * PRB_HZ / 1e6
    st.table({
        "": ["Puissance d'émission (dBm)", "Gain d'antenne eNodeB (dBi)", "Pertes de câbles (dB)",
             "Gain de diversité (dB)", "Bande occupée (MHz)", "Figure de bruit (dB)",
             "SINR requis (dB)", "Sensibilité (dBm)", "Marges totales (dB)", "MAPL (dB)"],
        "Descendant (DL)": [fr(dl_ptx, 1), fr(dl_gain, 1), fr(dl_pertes, 1), fr(dl_div, 1),
                            fr(bande, 1), fr(dl_nf, 1), fr(dl_sinr, 1),
                            fr(res["sensibilite_dl"]), fr(marges, 1), fr(res["mapl_dl"])],
        "Montant (UL)": [fr(ul_ptx, 1), fr(ul_gain, 1), fr(ul_pertes, 1), fr(ul_div, 1),
                         fr(bande_ul_mhz, 2), fr(ul_nf, 1), fr(ul_sinr, 1),
                         fr(res["sensibilite_ul"]), fr(marges, 1), fr(res["mapl_ul"])],
    })
    st.caption("Sensibilité = -174 + 10 log10(B) + NF + SINR. "
               "MAPL = P + G - pertes + diversité - sensibilité - marges. Le plus petit des deux est retenu.")

# ---- Couverture ----
with t_couv:
    k, b = propagation.constantes_cost231(freq, hb, hm, cm)
    a = propagation.a_hm(freq, hm)
    coeff = coverage.COEFF_SURFACE[secteurs]
    r = res["rayon_km"]
    st.table({
        "Grandeur": ["a(hm)", "K", "B", "Rayon R", "Surface d'un site", "Sites - couverture"],
        "Formule": [
            "(1,1 log f - 0,7) hm - (1,56 log f - 0,8)",
            "46,3 + 33,9 log f - 13,82 log hb - a(hm) + CM",
            "44,9 - 6,55 log hb",
            "R = 10^((MAPL - K) / B)",
            f"{fr(coeff)} x R²",
            "⌈ zone / surface d'un site ⌉",
        ],
        "Application": [
            f"f = {freq} MHz ; hm = {fr(hm, 1)} m",
            f"CM = {cm} dB ; hb = {fr(hb, 0)} m",
            f"hb = {fr(hb, 0)} m",
            f"10^(({fr(res['mapl'])} - {fr(k)}) / {fr(b)})",
            f"{fr(coeff)} x {fr(r, 3)}²",
            f"⌈ {fr(zone, 0)} / {fr(res['surface_site_km2'], 3)} ⌉",
        ],
        "Résultat": [f"{fr(a, 3)} dB", f"{fr(k)} dB", fr(b), f"{fr(r, 3)} km",
                     f"{fr(res['surface_site_km2'], 3)} km²", str(res["n_couv"])],
    })
    st.caption("Modèle COST231-Hata, valable de 1500 à 2000 MHz.")

# ---- Capacité ----
with t_cap:
    debit_cell = bande * efficacite
    st.table({
        "Grandeur": ["Débit par cellule (secteur)", "Débit par site", "Trafic total demandé",
                     "Sites - capacité"],
        "Formule": ["bande x efficacité spectrale", "secteurs x débit cellule",
                    "abonnés x trafic par abonné", "⌈ trafic total / débit site ⌉"],
        "Application": [
            f"{fr(bande, 1)} x {fr(efficacite)}",
            f"{secteurs} x {fr(debit_cell, 1)}",
            f"{fr(abonnes, 0)} x {fr(trafic_abonne)}",
            f"⌈ {fr(res['trafic_mbps'], 0)} / {fr(res['debit_site_mbps'], 1)} ⌉",
        ],
        "Résultat": [f"{fr(debit_cell, 1)} Mbit/s", f"{fr(res['debit_site_mbps'], 1)} Mbit/s",
                     f"{fr(res['trafic_mbps'], 0)} Mbit/s", str(res["n_cap"])],
    })
    st.caption(f"Bande de {fr(bande, 1)} MHz = {PRB_PAR_BANDE[bande]} PRB (1 PRB = 180 kHz).")

# ---- Analyses ----
with t_graph:
    st.markdown("**Nombre de sites selon le nombre d'abonnés**")
    afficher(graphiques.sites_vs_abonnes(params))
    g1, g2 = st.columns(2)
    with g1:
        st.markdown("**Sites (couverture) selon la pénétration**")
        afficher(graphiques.sites_vs_penetration(params, shadowing, interference))
    with g2:
        st.markdown("**Rayon de cellule selon le MAPL**")
        afficher(graphiques.rayon_vs_mapl(freq, hb, hm, cm, res["mapl"]))
