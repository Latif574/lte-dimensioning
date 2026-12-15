"""Interface Streamlit : saisie des paramètres + résultats."""
import streamlit as st

from src import graphiques
from src.dimensioning import dimensionner

st.set_page_config(page_title="Dimensionnement LTE", page_icon="📡")
st.title("📡 Outil de dimensionnement LTE")
st.caption("Projet 6 - Ingénierie des réseaux mobiles - ESP/UCAD")

# ---------- Entrées ----------
st.sidebar.header("Paramètres")

st.sidebar.subheader("Zone et trafic")
zone = st.sidebar.number_input("Surface de la zone (km²)", 1.0, 10000.0, 50.0)
abonnes = st.sidebar.number_input("Nombre d'abonnés", 1000, 5000000, 50000, step=1000)
trafic_abonne = st.sidebar.number_input("Trafic par abonné (Mbit/s)", 0.01, 10.0, 0.1)

st.sidebar.subheader("Radio")
freq = st.sidebar.slider("Fréquence (MHz)", 1500, 2000, 1800, step=100)
bande = st.sidebar.selectbox("Bande passante (MHz)", [5, 10, 15, 20], index=1)
efficacite = st.sidebar.number_input("Efficacité spectrale (bit/s/Hz)", 0.5, 5.0, 1.7)
secteurs = st.sidebar.selectbox("Secteurs par site", [1, 2, 3], index=2)

st.sidebar.subheader("Antenne")
hb = st.sidebar.number_input("Hauteur eNodeB (m)", 10.0, 100.0, 30.0)
hm = st.sidebar.number_input("Hauteur mobile (m)", 1.0, 3.0, 1.5)
zone_type = st.sidebar.radio("Type de zone", ["Centre métropolitain (+3 dB)", "Zone moyenne (0 dB)"])

st.sidebar.subheader("Marges (dB)")
shadowing = st.sidebar.number_input("Shadowing", 0.0, 30.0, 8.0)
penetration = st.sidebar.number_input("Pénétration", 0.0, 30.0, 15.0)
interference = st.sidebar.number_input("Interférence", 0.0, 15.0, 3.0)

# ---------- Calcul ----------
params = dict(
    zone_km2=zone,
    n_abonnes=abonnes,
    trafic_abonne_mbps=trafic_abonne,
    f_mhz=freq,
    bande_mhz=bande,
    efficacite=efficacite,
    n_secteurs=secteurs,
    hb_m=hb,
    hm_m=hm,
    cm_db=3 if zone_type.startswith("Centre") else 0,
    marges_db=shadowing + penetration + interference,
)
try:
    res = dimensionner(**params)
except ValueError as erreur:
    st.error(str(erreur))
    st.stop()

# ---------- Résultats ----------
st.header("Résultat")
c1, c2, c3 = st.columns(3)
c1.metric("Sites (couverture)", res["n_couv"])
c2.metric("Sites (capacité)", res["n_cap"])
c3.metric("Nombre final", res["n_final"])
st.info(f"Le dimensionnement est limité par la **{res['limitant']}**.")

st.subheader("Détails")
st.table({
    "Grandeur": ["MAPL DL (dB)", "MAPL UL (dB)", "MAPL retenu (dB)", "Rayon (km)",
                 "Surface d'un site (km²)", "Débit par site (Mbit/s)", "Trafic demandé (Mbit/s)"],
    "Valeur": [f"{res['mapl_dl']:.2f}", f"{res['mapl_ul']:.2f}", f"{res['mapl']:.2f}",
               f"{res['rayon_km']:.3f}", f"{res['surface_site_km2']:.3f}",
               f"{res['debit_site_mbps']:.1f}", f"{res['trafic_mbps']:.0f}"],
})

# ---------- Graphiques ----------
st.header("Graphiques")

st.subheader("Sites selon le nombre d'abonnés")
st.pyplot(graphiques.sites_vs_abonnes(params))

st.subheader("Sites (couverture) selon la marge de pénétration")
st.pyplot(graphiques.sites_vs_penetration(params, shadowing, interference))

st.subheader("Rayon de cellule selon le MAPL")
st.pyplot(graphiques.rayon_vs_mapl(freq, hb, hm, params["cm_db"], res["mapl"]))
