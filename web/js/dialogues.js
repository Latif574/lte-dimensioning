/* Boîtes de dialogue métier : propriétés de zone, hypothèses du projet, graphiques, aide. */
import { h, fr, entier, vider, icone, ligneForm } from './util.js';
import { modale, Onglets } from './ui.js';
import { grille } from './tables.js';
import { tr } from './i18n.js';

const champ = (k, l, u, o = {}) => ({ k, l, u, ...o });

export const GROUPES_HYPOTHESES = [
  { titre: 'Trafic et débit', champs: [
    champ('trafic_abonne_mbps', 'Trafic par abonné (heure chargée)', 'Mbit/s', { min: 0.0001, step: 0.01, aide: 'Trafic moyen d\'un abonné pendant l\'heure chargée.' }),
    champ('volume_go_mois', 'Volume mensuel par abonné (0 = non utilisé)', 'Go', { min: 0, step: 0.5, aide: 'S\'il est renseigné, il remplace le trafic par abonné : volume x part d\'heure chargée.' }),
    champ('part_heure_chargee', 'Part du trafic en heure chargée', '', { min: 0.001, max: 1, step: 0.01 }),
    champ('debit_dl_user_mbps', 'Débit cible DL par utilisateur', 'Mbit/s', { min: 0.01, step: 0.1, aide: 'Débit visé pour un utilisateur actif ; sert au nombre d\'utilisateurs par cellule.' }),
    champ('debit_ul_user_mbps', 'Débit cible UL par utilisateur', 'Mbit/s', { min: 0.01, step: 0.05 }),
    champ('blocage_max_pct', 'Blocage maximal visé (0 = non utilisé)', '%', { min: 0, max: 49, step: 0.5, aide: 'Qualité de service : probabilité maximale qu\'un utilisateur ne trouve pas de ressource au débit cible (loi d\'Erlang B). 0 : critère non utilisé, la qualité est seulement indiquée.' }),
    champ('overbooking', 'Overbooking (0 = automatique)', '', { min: 0, step: 1, aide: 'Nombre d\'abonnés par utilisateur actif. 0 : débit cible / trafic par abonné.' }),
  ] },
  { titre: 'Mix de services (QCI)', note: "Utilisé seulement si le mix est activé.", champs: [
    champ('mix_actif', 'Mix de services', '', { options: [{ v: 0, t: 'Désactivé (trafic par abonné unique)' }, { v: 1, t: 'Activé (somme des services)' }], aide: "Activé : le trafic par abonné devient la somme, service par service, de part d'abonnés x activité en heure chargée x débit. Il remplace le trafic par abonné et le volume mensuel." }),
    champ('svc_volte_part_pct', 'VoLTE (voix) (QCI 1) : part d\'abonnés', '%', { min: 0, max: 100, step: 5 }),
    champ('svc_volte_activite_pct', 'VoLTE (voix) : activité en heure chargée', '%', { min: 0, max: 100, step: 1, aide: "Part des abonnés du service qui l'utilisent réellement pendant l'heure chargée." }),
    champ('svc_volte_debit_mbps', 'VoLTE (voix) : débit', 'Mbit/s', { min: 0, step: 0.01 }),
    champ('svc_stream_part_pct', 'Streaming vidéo (QCI 6) : part d\'abonnés', '%', { min: 0, max: 100, step: 5 }),
    champ('svc_stream_activite_pct', 'Streaming vidéo : activité en heure chargée', '%', { min: 0, max: 100, step: 1, aide: "Part des abonnés du service qui l'utilisent réellement pendant l'heure chargée." }),
    champ('svc_stream_debit_mbps', 'Streaming vidéo : débit', 'Mbit/s', { min: 0, step: 0.01 }),
    champ('svc_web_part_pct', 'Navigation web (QCI 8) : part d\'abonnés', '%', { min: 0, max: 100, step: 5 }),
    champ('svc_web_activite_pct', 'Navigation web : activité en heure chargée', '%', { min: 0, max: 100, step: 1, aide: "Part des abonnés du service qui l'utilisent réellement pendant l'heure chargée." }),
    champ('svc_web_debit_mbps', 'Navigation web : débit', 'Mbit/s', { min: 0, step: 0.01 }),
    champ('svc_fond_part_pct', 'Données de fond / réseaux sociaux (QCI 9) : part d\'abonnés', '%', { min: 0, max: 100, step: 5 }),
    champ('svc_fond_activite_pct', 'Données de fond / réseaux sociaux : activité en heure chargée', '%', { min: 0, max: 100, step: 1, aide: "Part des abonnés du service qui l'utilisent réellement pendant l'heure chargée." }),
    champ('svc_fond_debit_mbps', 'Données de fond / réseaux sociaux : débit', 'Mbit/s', { min: 0, step: 0.01 }),
  ] },
  { titre: 'Radio', champs: [
    champ('f_mhz', 'Bande de fréquence et modèle de propagation', 'MHz', { options: [{ v: 700, t: '700 MHz (bande 28) · Okumura-Hata' }, { v: 800, t: '800 MHz (bande 20) · Okumura-Hata' }, { v: 900, t: '900 MHz (bande 8) · Okumura-Hata' }, { v: 1800, t: '1800 MHz (bande 3) · COST231-Hata' }, { v: 2100, t: '2100 MHz (bande 1) · COST231-Hata extrapolé' }, { v: 2600, t: '2600 MHz (bande 7) · COST231-Hata extrapolé' }], aide: 'Okumura-Hata sous 1500 MHz, COST231-Hata de 1500 à 2000 MHz ; au-delà de 2000 MHz le COST231-Hata est extrapolé (moins fiable). Une fréquence plus basse porte plus loin : moins de sites.' }),
    champ('bande_mhz', 'Bande passante', 'MHz', { options: [1.4, 3, 5, 10, 15, 20] }),
    champ('n_secteurs', 'Secteurs par site', '', { options: [1, 2, 3] }),
    champ('hb_m', 'Hauteur de l\'eNodeB', 'm', { min: 10, max: 200, step: 1 }),
    champ('hm_m', 'Hauteur du mobile', 'm', { min: 1, max: 3, step: 0.1 }),
    champ('efficacite_auto', 'Efficacité spectrale', '', { options: [{ v: 0, t: 'Saisie manuelle' }, { v: 1, t: 'Table SINR → MCS' }] }),
    champ('efficacite', 'Efficacité (saisie manuelle)', 'bit/s/Hz', { min: 0.1, step: 0.1 }),
    champ('sinr_moyen_db', 'SINR moyen de la cellule (table MCS)', 'dB', { step: 1 }),
  ] },
  { titre: 'Marges et couverture', note: "La marge de pénétration dépend de la morphologie : elle se règle dans les propriétés de chaque zone.", champs: [
    champ('m_shadowing', 'Marge de shadowing', 'dB', { min: 0, step: 1, aide: "Utilisée telle quelle si la probabilité de couverture visée est 0 (comportement classique)." }),
    champ('m_interference', 'Marge d\'interférence', 'dB', { min: 0, step: 1 }),
    champ('pcov_cible_pct', 'Probabilité de couverture visée (0 = marge fixe)', '%', { min: 0, max: 99.9, step: 0.5, aide: "Si renseignée (ex. 95), la marge de shadowing est recalculée pour garantir cette probabilité au bord de cellule ; elle remplace la marge de shadowing saisie." }),
    champ('shadowing_sigma_db', 'Écart-type du shadowing', 'dB', { min: 1, max: 12, step: 0.5, aide: "Dispersion du shadowing log-normal (typiquement 6 à 8 dB)." }),
  ] },
  { titre: 'Bilan descendant', champs: [
    champ('bord_auto', 'SINR requis (DL et UL)', '', { options: [{ v: 0, t: 'Saisi' }, { v: 1, t: 'Déduit du débit cible' }] }),
    champ('prb_bord_dl', 'PRB alloués au bord de cellule (DL)', 'PRB', { min: 1, max: 100, step: 1 }),
    champ('dl_ptx_dbm', 'Puissance d\'émission', 'dBm', { min: 0, step: 1 }),
    champ('dl_gain_db', 'Gain d\'antenne', 'dBi', { min: 0, step: 1 }),
    champ('dl_pertes_db', 'Pertes de câbles', 'dB', { min: 0, step: 0.5 }),
    champ('dl_div_db', 'Gain de diversité', 'dB', { min: 0, step: 1 }),
    champ('dl_nf_db', 'Figure de bruit', 'dB', { min: 0, step: 0.5 }),
    champ('dl_sinr_db', 'SINR requis', 'dB', { step: 0.5 }),
  ] },
  { titre: 'Bilan montant', champs: [
    champ('ul_ptx_dbm', 'Puissance d\'émission', 'dBm', { min: 0, step: 1 }),
    champ('ul_gain_db', 'Gain d\'antenne', 'dBi', { min: 0, step: 1 }),
    champ('ul_pertes_db', 'Pertes de câbles', 'dB', { min: 0, step: 0.5 }),
    champ('ul_div_db', 'Gain de diversité', 'dB', { min: 0, step: 1 }),
    champ('ul_prb', 'PRB alloués', 'PRB', { min: 1, max: 100, step: 1 }),
    champ('ul_nf_db', 'Figure de bruit', 'dB', { min: 0, step: 0.5 }),
    champ('ul_sinr_db', 'SINR requis', 'dB', { step: 0.5 }),
    champ('efficacite_ul', 'Efficacité spectrale UL', 'bit/s/Hz', { min: 0.1, step: 0.1 }),
    champ('ul_part_trafic', 'Trafic UL / trafic DL', '', { min: 0, step: 0.05 }),
  ] },
];

export const GROUPES_COUTS = [
  { titre: 'Investissement (CAPEX)', note: 'Prix en millions de FCFA : valeurs de travail à remplacer par celles du cours ou d\'un devis.', champs: [
    champ('cout_site_base_mf', 'Base du site (eNodeB, installation)', 'M FCFA / site', { min: 0, step: 0.01 }),
    champ('cout_secteur_mf', 'Secteur (radio + antenne)', 'M FCFA / secteur', { min: 0, step: 0.01 }),
    champ('cout_genie_civil_mf', 'Génie civil et pylône', 'M FCFA / site', { min: 0, step: 0.01 }),
    champ('cout_transmission_mf', 'Transmission (faisceau ou fibre)', 'M FCFA / site', { min: 0, step: 0.01 }),
    champ('licence_mf_par_mhz', 'Licence de spectre', 'M FCFA / MHz', { min: 0, step: 0.01, aide: 'Payée une seule fois, proportionnelle à la bande passante.' }),
  ] },
  { titre: 'Exploitation (OPEX)', champs: [
    champ('opex_loyer_mf', 'Loyer du site', 'M FCFA / site / an', { min: 0, step: 0.01 }),
    champ('opex_energie_mf', 'Énergie', 'M FCFA / site / an', { min: 0, step: 0.01 }),
    champ('opex_transmission_mf', 'Abonnement de transmission', 'M FCFA / site / an', { min: 0, step: 0.01 }),
    champ('opex_maintenance_pct', 'Maintenance', '% du CAPEX / an', { min: 0, max: 100, step: 0.5, aide: 'Pourcentage du CAPEX des sites (hors licence), par an.' }),
    champ('horizon_ans', 'Horizon d\'évaluation', 'ans', { min: 1, step: 1, aide: 'Coût total = CAPEX + horizon x OPEX annuel.' }),
  ] },
];

export const GROUPES_FREQUENCES = [
  { titre: 'Spectre et réutilisation', note: 'La bande d\'un canal est la bande passante des paramètres radio. Le motif K est le nombre de groupes de fréquences : K = 1 réutilise la même bande partout.', champs: [
    champ('bande_totale_mhz', 'Spectre disponible', 'MHz', { min: 1.4, step: 1 }),
    champ('motif_reutilisation', 'Motif de réutilisation K', '', { options: [1, 3, 4, 7, 9, 12] }),
  ] },
];

function controle(c, valeur) {
  if (c.options) {
    const s = h('select', { id: 'f-' + c.k, title: c.aide || null });
    c.options.forEach((o) => {
      const v = typeof o === 'object' ? o.v : o;
      s.append(h('option', { value: String(v) }, typeof o === 'object' ? o.t : String(v).replace('.', ',')));
    });
    if (![...s.options].some((o) => o.value === String(valeur))) s.append(h('option', { value: String(valeur) }, String(valeur).replace('.', ',') + (c.u ? ' ' + c.u : '') + (c.k === 'f_mhz' ? ' · ' + (valeur < 1500 ? 'Okumura-Hata' : valeur <= 2000 ? 'COST231-Hata' : 'COST231-Hata extrapolé') : '')));   // valeur hors liste (ancien projet)
    s.value = String(valeur);
    return s;
  }
  return h('input', { id: 'f-' + c.k, type: 'number', value: valeur, min: c.min ?? null, max: c.max ?? null, step: c.step ?? 'any', title: c.aide || null });
}

/* ---------- Propriétés d'une zone ---------- */
export function dialogueZone(zone, config, { nouvelle = false, hypotheses = null, autresZones = 0, onglet = 'general' } = {}) {
  return new Promise((resolve) => {
    const nom = h('input', { type: 'text', value: zone.nom, maxlength: '80', id: 'z-nom' });
    const morph = h('select', { id: 'z-morph' }, ...Object.entries(config.morphologies).map(([k, m]) => h('option', { value: k }, m.libelle)));
    morph.value = zone.morphologie;
    const surface = h('input', { type: 'number', id: 'z-surface', value: zone.surface_km2, min: '0.001', step: 'any' });
    const aireContour = zone.polygone && window.Geo ? Math.round(window.Geo.aireKm2(zone.polygone) * 1000) / 1000 : null;
    const revenirContour = aireContour ? h('button', { class: 'lien petit', type: 'button', onclick: () => { surface.value = String(aireContour); } }, 'Revenir à la surface du contour') : null;
    const abonnes = h('input', { type: 'number', id: 'z-abonnes', value: nouvelle ? '' : zone.n_abonnes, placeholder: nouvelle ? 'Ex. 50000' : '', min: '1', step: '1' });
    const pen = h('input', { type: 'number', id: 'z-pen', value: zone.penetration_db, min: '0', max: '60', step: '1' });
    const notes = h('textarea', { id: 'z-notes', rows: '3', maxlength: '2000' }, zone.notes || '');
    const aidePen = h('span', { class: 'discret' });
    const erreur = h('div', { class: 'erreur-form', role: 'alert' });
    let defautPrecedent = config.morphologies[zone.morphologie].penetration_db;
    const majAide = () => { aidePen.textContent = `Défaut de la morphologie : ${config.morphologies[morph.value].penetration_db} dB`; };
    morph.addEventListener('change', () => {
      const nouveau = config.morphologies[morph.value].penetration_db;
      if (parseFloat(pen.value) === defautPrecedent) pen.value = nouveau;
      defautPrecedent = nouveau; majAide();
    });
    majAide();
    const ligne = (lib, ctrl, plus) => ligneForm({}, lib, ctrl, plus || null);
    const general = h('div', { class: 'formulaire' },
      ligne('Nom', nom),
      ligne('Morphologie', morph),
      ligne('Surface à dimensionner (km²)', surface, aireContour ? h('span', { class: 'discret' }, `contour : ${fr(aireContour, 3)} km² `, revenirContour) : null),
      ligne('Abonnés', abonnes),
      ligne('Marge de pénétration (dB)', pen, aidePen),
      ligne('Notes', notes));

    /* Paramètres radio propres à la zone : une valeur différente de celle du projet devient une surcharge */
    const champsRadio = [];
    let toutes = null;
    let pageRadio = null;
    if (hypotheses) {
      const projet = { ...config.hypotheses, ...hypotheses };
      const permis = new Set(config.surchargeables || []);
      pageRadio = h('div', { class: 'hyp-page' },
        h('p', { class: 'note-form' }, 'Par défaut, la zone utilise les paramètres radio du projet. Modifiez une valeur pour qu\'elle soit propre à cette zone : le point ● signale une valeur différente du projet. La bande passante reste commune à tout le projet.'));
      GROUPES_HYPOTHESES.forEach((g) => {
        const champsG = g.champs.filter((c) => permis.has(c.k) && c.k in config.hypotheses);
        if (!champsG.length) return;
        const grille2 = h('div', { class: 'formulaire dense' });
        champsG.forEach((c) => {
          const ref = projet[c.k];
          const valeur = zone.parametres && c.k in zone.parametres ? zone.parametres[c.k] : ref;
          const ctrl = controle(c, valeur);
          const marque = h('span', { class: 'marque-propre', title: 'Valeur propre à cette zone' }, '●');
          const maj = () => { const v = parseFloat(ctrl.value); marque.hidden = !(isFinite(v) && Math.abs(v - ref) > 1e-12); };
          ctrl.addEventListener('input', maj); ctrl.addEventListener('change', maj); maj();
          const reset = h('button', { class: 'lien petit', type: 'button', title: 'Revenir à la valeur du projet', onclick: () => { ctrl.value = String(ref); maj(); } }, '↺');
          champsRadio.push([c, ctrl, ref, maj]);
          grille2.append(ligneForm({ title: c.aide || null }, [marque, ' ', c.l], ctrl, h('span', { class: 'unite' }, c.u || ''), reset));
        });
        pageRadio.append(h('h4', null, g.titre), grille2);
      });
      const toutRetour = h('button', { class: 'btn petit', type: 'button', onclick: () => { champsRadio.forEach(([, ctrl, ref, maj]) => { ctrl.value = String(ref); maj(); }); } }, 'Revenir aux paramètres du projet');
      toutes = autresZones > 0 ? h('input', { type: 'checkbox', id: 'z-tous' }) : null;
      pageRadio.append(h('div', { class: 'actions-radio' }, toutRetour,
        toutes ? h('label', { class: 'case-sans-zone' }, toutes, h('span', null, 'Appliquer ces paramètres propres à toutes les autres zones du projet')) : null));
    }
    const racine = h('div', { class: 'zone-onglets' });
    const onglets = new Onglets(racine);
    onglets.ajouter('general', 'Général', general);
    if (pageRadio) onglets.ajouter('radio', 'Paramètres radio', pageRadio);
    onglets.choisir(pageRadio && onglet === 'radio' ? 'radio' : 'general');
    const contenu = h('div', null, racine, erreur);
    modale({
      titre: nouvelle ? 'Nouvelle zone d\'étude' : 'Propriétés de la zone',
      contenu, large: !!pageRadio,
      boutons: [{ label: 'Annuler', valeur: false }, { label: 'OK', primaire: true, action: () => {
        const n = nom.value.trim(), s = parseFloat(surface.value), a = parseFloat(abonnes.value), p = parseFloat(pen.value);
        const msg = !n ? 'Le nom est obligatoire.' : !(s > 0) ? 'La surface doit être strictement positive.'
          : abonnes.value.trim() === '' ? 'Saisissez le nombre d\'abonnés de la zone.'
          : !(Number.isInteger(a) && a >= 1) ? 'Le nombre d\'abonnés doit être un entier positif.'
          : !(p >= 0 && p <= 60) ? 'La marge de pénétration doit être comprise entre 0 et 60 dB.' : '';
        if (msg) { onglets.choisir('general'); erreur.textContent = msg; return false; }
        const surcharges = {};
        for (const [c, ctrl, ref] of champsRadio) {
          const v = parseFloat(ctrl.value);
          const err = !isFinite(v) ? `Valeur invalide : ${c.l}.` : (c.min !== undefined && v < c.min) ? `${c.l} : minimum ${c.min}.` : (c.max !== undefined && v > c.max) ? `${c.l} : maximum ${c.max}.` : '';
          if (err) { onglets.choisir('radio'); erreur.textContent = err; return false; }
          if (Math.abs(v - ref) > 1e-12) surcharges[c.k] = v;
        }
        Object.assign(zone, { nom: n, morphologie: morph.value, surface_km2: s, n_abonnes: a, penetration_db: p, notes: notes.value });
        if (hypotheses) zone.parametres = surcharges;
        resolve(toutes && toutes.checked ? 'tous' : true);
      } }],
      surFermeture: (v) => { if (v !== undefined && v !== false) return; resolve(false); },
    });
  });
}

/* ---------- Hypothèses du projet ---------- */
export function dialogueHypotheses(hypotheses, config, { groupes = GROUPES_HYPOTHESES, titre = 'Paramètres radio du projet', note = 'Ces paramètres sont communs à toutes les zones du projet. Ce qui dépend d\'une zone (surface, abonnés, morphologie) se règle dans les propriétés de la zone.' } = {}) {
  return new Promise((resolve) => {
    const conteneur = h('div', { class: 'hyp-onglets' });
    const onglets = new Onglets(conteneur);
    const champs = [];
    groupes.forEach((g, i) => {
      const grille = h('div', { class: 'formulaire dense' });
      if (g.note) grille.append(h('p', { class: 'note-form' }, g.note));
      g.champs.forEach((c) => {
        if (!(c.k in config.hypotheses)) return;
        const ctrl = controle(c, hypotheses[c.k] ?? config.hypotheses[c.k]);
        champs.push([c, ctrl]);
        grille.append(ligneForm({ title: c.aide || null }, c.l, ctrl, h('span', { class: 'unite' }, c.u || '')));
      });
      onglets.ajouter('g' + i, g.titre, h('div', { class: 'hyp-page' }, grille));
    });
    const erreur = h('div', { class: 'erreur-form', role: 'alert' });
    const rendu = h('div', null, note ? h('p', { class: 'note-form' }, note) : null, conteneur, erreur);
    modale({
      titre, large: true, contenu: rendu,
      boutons: [
        { label: 'Valeurs par défaut', action: () => {
          champs.forEach(([c, ctrl]) => { ctrl.value = String(config.hypotheses[c.k]); });
          erreur.textContent = ''; return false; } },
        { label: 'Annuler', valeur: false },
        { label: 'OK', primaire: true, action: () => {
          const sortie = {};
          for (const [c, ctrl] of champs) {
            const v = parseFloat(ctrl.value);
            if (!isFinite(v)) { erreur.textContent = `Valeur invalide : ${c.l}.`; return false; }
            if (c.min !== undefined && v < c.min) { erreur.textContent = `${c.l} : minimum ${c.min}.`; return false; }
            if (c.max !== undefined && v > c.max) { erreur.textContent = `${c.l} : maximum ${c.max}.`; return false; }
            sortie[c.k] = v;
          }
          resolve(sortie);
        } }],
      surFermeture: (v) => { if (v === undefined || v === false) resolve(null); },
    });
  });
}

/* ---------- Graphiques d'analyse ---------- */
export function dialogueGraphiques(g, nomZone) {
  const cv = (id) => h('canvas', { id, class: 'cv-graphique' });
  const c1 = cv('cv_rayon'), c2 = cv('cv_pen'), c3 = cv('cv_abo');
  modale({ titre: `Graphiques d'analyse · ${nomZone}`, large: true, contenu: h('div', { class: 'graphiques' }, c1, c2, c3), boutons: [{ label: 'Fermer', primaire: true }] });
  requestAnimationFrame(() => {
    const C = window.Charts;
    C.draw(c1, { titre: tr('Rayon de cellule selon le MAPL'), xlabel: tr('MAPL (dB)'), ylabel: tr('Rayon (km)'), kind: 'line',
      series: [{ color: '#1F4E79', x: g.rayon_mapl.x, y: g.rayon_mapl.y }], vline: { x: g.rayon_mapl.mapl, label: 'MAPL = ' + fr(g.rayon_mapl.mapl) + ' dB' } });
    C.draw(c2, { titre: tr('Sites (couverture) selon la marge de pénétration'), xlabel: tr('Marge de pénétration (dB)'), ylabel: tr('Sites'), kind: 'bar',
      cats: g.penetration.x, values: g.penetration.y, surligne: g.penetration.x.indexOf(g.penetration.actuelle) });
    C.draw(c3, { titre: tr('Sites selon le nombre d\'abonnés'), xlabel: tr('Nombre d\'abonnés'), ylabel: tr('Sites'), kind: 'line',
      series: [{ label: tr('Couverture'), color: '#1f77b4', x: g.abonnes.x, y: g.abonnes.couverture },
        { label: tr('Capacité'), color: '#ff7f0e', x: g.abonnes.x, y: g.abonnes.capacite },
        { label: tr('Résultat = max'), color: '#111', dash: true, x: g.abonnes.x, y: g.abonnes.final }],
      vline: { x: g.abonnes.seuil, label: tr('Bascule : ' + entier(g.abonnes.seuil) + ' abonnés'), color: '#555' } });
  });
}

/* ---------- Aide ---------- */
const para = (...t) => h('p', null, ...t);

export function aidePerimetre() {
  modale({ titre: 'Périmètre de l\'outil', large: true, boutons: [{ label: 'Fermer', primaire: true }], contenu: h('div', { class: 'aide' },
    para('Cet outil fait du ', h('strong', null, 'dimensionnement'), ' LTE : il estime combien de sites, quelle capacité et quel budget de fréquences il faut pour une zone, à partir de formules et de modèles statistiques.'),
    h('div', { class: 'aide-deux' },
      h('div', null, h('h4', null, 'Dedans'), h('ul', null,
        h('li', null, 'Bilan de liaison descendant et montant'), h('li', null, 'Rayon de cellule (Okumura-Hata ou COST231-Hata selon la bande) et nombre de sites de couverture'),
        h('li', null, 'Capacité : PRB, MCS, débit par cellule et par site, utilisateurs'), h('li', null, 'Plusieurs zones, chacune avec sa morphologie'),
        h('li', null, 'Table des sites, graphiques, rapports'))),
      h('div', null, h('h4', null, 'Dehors'), h('ul', null,
        h('li', null, 'Prédiction de couverture pixel par pixel'), h('li', null, 'Cartes de terrain, de bâtiments, clutter'),
        h('li', null, 'Simulations de trafic et d\'interférences'), h('li', null, 'Optimisation des antennes, PCI, voisinages'),
        h('li', null, 'Import d\'un réseau existant')))),
    para('Les positions des sites sont ', h('strong', null, 'indicatives'), ' (grille hexagonale) : l\'outil se place en amont d\'une planification détaillée.')) });
}

export function aideFormules() {
  const f = (t, formule) => h('tr', null, h('td', null, t), h('td', { class: 'mono' }, formule));
  modale({ titre: 'Formules utilisées', large: true, boutons: [{ label: 'Fermer', primaire: true }], contenu: h('div', { class: 'aide' },
    h('table', { class: 'grille' }, h('tbody', null,
      f('Sensibilité', '−174 + 10·log10(B) + NF + SINR'),
      f('MAPL', 'P + G − pertes + diversité − sensibilité − marges'),
      f('a(hm)', '(1,1·log f − 0,7)·hm − (1,56·log f − 0,8)'),
      f('K (COST231-Hata, 1500 à 2000 MHz)', '46,3 + 33,9·log f − 13,82·log hb − a(hm) + CM (− correction suburbain / rural)'),
      f('K (Okumura-Hata, 150 à 1500 MHz)', '69,55 + 26,16·log f − 13,82·log hb − a(hm) (− correction suburbain / rural)'),
      f('B', '44,9 − 6,55·log hb'),
      f('Rayon', '10^((MAPL − K) / B)'),
      f('Surface d\'un site', '2,6·R² (1 secteur) · 1,73·R² (2) · 1,95·R² (3)'),
      f('Sites couverture', '⌈ surface de la zone / surface d\'un site ⌉'),
      f('Débit de cellule', 'bande × efficacité spectrale'),
      f('Sites capacité', '⌈ trafic / débit d\'un site ⌉  (maximum descendant / montant)'),
      f('Sites total', 'max(couverture, capacité), par zone, puis somme des zones')))) });
}

export function aideRaccourcis() {
  const l = (k, t) => h('tr', null, h('td', { class: 'mono' }, k), h('td', null, t));
  modale({ titre: 'Raccourcis clavier', boutons: [{ label: 'Fermer', primaire: true }], contenu: h('table', { class: 'grille' }, h('tbody', null,
    l('Ctrl + O', 'Ouvrir un projet'), l('Ctrl + S', 'Enregistrer'), l('Ctrl + Maj + S', 'Enregistrer sous'), l('F5', 'Calculer tout'),
    l('Ctrl + Z', 'Annuler la dernière action'), l('Ctrl + Y', 'Rétablir l\'action annulée'),
    l('F2', 'Renommer l\'élément sélectionné'), l('Alt + Entrée', 'Propriétés'), l('Suppr', 'Supprimer la zone sélectionnée'),
    l('Entrée', 'Terminer un polygone en cours de dessin'), l('Échap', 'Annuler le dessin ou fermer une fenêtre'))) });
}

/* Nouveautés, du plus récent au plus ancien : permet de vérifier d'un coup d'œil qu'on exécute bien la bonne version. */
const NOUVEAUTES = [
  ['Carte et graphiques', 'Zone sans contour : carré indicatif avec ses sites sur la carte. Graphiques : plein écran avec le menu, zoom (molette, glisser, boutons +/−), graphiques « Rayon » et « Sites selon les abonnés » plus lisibles.'],
  ['Mix de services (QCI)', 'Paramètres radio > groupe « Mix de services (QCI) » : 4 services (VoLTE, streaming, web, données de fond) avec part d\'abonnés, activité et débit ; une ligne par service dans l\'onglet Capacité.'],
  ['Probabilité de couverture et conseils', 'Probabilité de couverture visée (shadowing log-normal) ; panneau « Interprétation et conseils » dans les résultats.'],
  ['Qualité de service, scénarios, rapport de zone court', 'Onglet Qualité de service (blocage d\'Erlang B, débit au bord) ; Dimensionnement > Comparer des scénarios ; rapport PDF d\'une zone en 6 pages.'],
  ['Abonnés à saisir', 'Le nombre d\'abonnés n\'est plus pré-rempli (nouveau projet et nouvelle zone) ; l\'import de fichier explique ce que contient le fichier.'],
  ['Excel : feuille Coûts lisible', 'Camembert du CAPEX avec pourcentages dans les parts et noms dans la légende.'],
  ['Bandes de fréquences', 'Choix de la bande (700 à 2600 MHz) par projet ou par zone ; Okumura-Hata sous 1500 MHz ; nouveau graphique « Sites selon la bande ».'],
  ['Annuler / rétablir', 'Ctrl+Z, Ctrl+Y, flèches de la barre d\'outils et menu Édition ; 50 actions.'],
  ['Rapport d\'une zone', 'Clic droit sur la zone : rapport PDF et export Excel limités à la zone. Le bouton « Rapport PDF » de la barre d\'outils est retiré.'],
  ['Erreurs serveur lisibles', 'Plus de « Failed to fetch » muet : message clair si le serveur est arrêté ou plante.'],
  ['Rapport PDF et Excel refondus', 'PDF d\'environ 10 pages (garde, sommaire, textes, graphiques), Excel à formules.'],
  ['Paramètres radio par zone', 'Onglet « Paramètres radio » dans les propriétés de la zone ; point ● dans l\'explorateur.'],
  ['Page Graphiques et bandeau Recalculer', 'Six graphiques Chart.js ; bandeau jaune quand les résultats ne sont plus à jour.'],
];

export function aideDiagnostic(serveur, nbActions) {
  const ligne = (k, v) => h('tr', null, h('td', { class: 'mono' }, k), h('td', null, String(v)));
  const oui = (b) => (b ? 'oui' : 'NON');
  modale({ titre: 'Diagnostic et nouveautés', large: true, boutons: [{ label: 'Fermer', primaire: true }], contenu: h('div', { class: 'aide' },
    h('h3', null, 'Ce qui tourne en ce moment'),
    h('table', { class: 'grille' }, h('tbody', null,
      ligne('Version du serveur', serveur ? serveur.version : 'serveur injoignable'),
      ligne('Dossier du serveur', serveur ? serveur.dossier : '-'), ligne('Adresse de la page', location.origin),
      ligne('Python', serveur ? serveur.python : '-'), ligne('reportlab (PDF)', serveur ? (serveur.reportlab || 'ABSENT : pip install reportlab') : '-'),
      ligne('openpyxl (Excel)', serveur ? (serveur.openpyxl || 'ABSENT : pip install openpyxl') : '-'),
      ligne('Leaflet (carte)', oui(window.L)), ligne('Chart.js (graphiques)', oui(window.Chart)), ligne('structuredClone (annuler)', oui(typeof structuredClone === 'function')),
      ligne('Actions annulables', nbActions), ligne('Navigateur', navigator.userAgent))),
    h('h3', null, 'Nouveautés (si une ligne manque ici, la version est ancienne)'),
    h('ul', null, ...NOUVEAUTES.map(([a, b]) => h('li', null, h('strong', null, a + ' : '), b)))) });
}

export function aideAPropos(version = '') {
  modale({ titre: 'À propos', boutons: [{ label: 'Fermer', primaire: true }], contenu: h('div', { class: 'aide' },
    h('h3', null, 'Dimensionnement LTE'), para('Projet 6 · Ingénierie des réseaux mobiles · ESP/UCAD'),
    para('Outil de dimensionnement des réseaux LTE : couverture, capacité, zones multiples, rapports.'),
    para('Nouveautés : mix de services QCI, probabilité de couverture, conseils actionnables, carré indicatif des zones sans contour, graphiques en plein écran (voir Aide > Diagnostic et nouveautés).'),
    h('h3', null, 'Comment utiliser le mix de services (QCI)'),
    h('ol', null,
      h('li', null, 'Dimensionnement > Paramètres radio du projet, groupe « Mix de services (QCI) ».'),
      h('li', null, 'Mettez « Mix de services » sur « Activé » : le trafic par abonné et le volume mensuel sont alors ignorés.'),
      h('li', null, 'Pour chaque service, réglez la part d\'abonnés, l\'activité en heure chargée et le débit. Une part à 0 retire le service.'),
      h('li', null, 'Cliquez sur Calculer (F5), puis ouvrez l\'onglet Capacité : une ligne par service, puis le trafic total.'),
      h('li', null, 'Lisez le panneau « Interprétation et conseils » : il indique le service dominant.'),
      h('li', null, 'Pour comparer, désactivez le mix : on retrouve le résultat historique (201 sites sur l\'exemple).')),
    h('h3', null, 'Graphiques en plein écran'),
    para('Page Graphiques : « Plein écran » affiche le menu et le graphique ; changez de graphique sans quitter. Molette ou boutons +/− pour zoomer, glisser pour déplacer, double-clic pour réinitialiser. Échap pour quitter.'),
    para('Les valeurs radio par défaut sont des hypothèses de travail à remplacer par celles du cours.'),
    version ? h('p', { class: 'discret' }, 'Version : ' + version) : null) });
}

export function aideGuide() {
  const e = (n, t) => h('li', null, h('strong', null, n + ' '), t);
  modale({ titre: 'Guide d\'utilisation', large: true, boutons: [{ label: 'Fermer', primaire: true }], contenu: h('div', { class: 'aide' },
    h('ol', null,
      e('Créer un projet.', 'Fichier > Nouveau projet, ou « Exemple du cours » pour voir un cas complet.'),
      e('Régler les paramètres radio.', 'Dimensionnement > Paramètres radio du projet : fréquence, bande, bilan de liaison, trafic.'),
      e('Ajouter des zones.', 'Dessinez un polygone ou un rectangle sur la carte, ou saisissez une surface. Choisissez la morphologie de chaque zone.'),
      e('Calculer.', 'F5 : chaque zone est dimensionnée séparément, puis les sites sont additionnés.'),
      e('Lire les résultats.', 'Tableaux du bas : synthèse, sites, bilan de liaison, couverture, capacité. Cliquez un site pour le voir sur la carte.'),
      e('Enregistrer.', 'Fichier > Enregistrer : un fichier .lte.json que vous pouvez rouvrir plus tard.')),
    para('Le panneau Événements garde la trace de chaque calcul et de ses avertissements.')) });
}

/* ---------- Cas de validation du TD ---------- */
const formatValeur = (v, unite) => {
  const txt = Number.isInteger(v) ? entier(v) : fr(v, Math.abs(v) < 10 ? 3 : 2);
  return unite ? `${txt} ${unite}` : txt;
};

export function dialogueValidation(donnees) {
  const total = donnees.controles, bons = donnees.controles_ok;
  const blocs = donnees.cas.map((c, i) => {
    const controles = c.etapes.filter((e) => e.ok !== null);
    const tous = controles.every((e) => e.ok);
    const lignes = c.etapes.map((e) => ({ cells: [e.libelle, e.formule,
      { t: formatValeur(e.valeur, e.unite), num: true },
      { t: e.attendu === null ? '' : formatValeur(e.attendu, e.unite), num: true },
      e.ok === null ? '' : (e.ok ? '✓' : '✗')] }));
    return h('details', { class: 'cas-td', open: i < 2 },
      h('summary', null, c.titre, controles.length ? h('span', { class: tous ? 'badge-ok' : 'badge-ko' }, tous ? ' ✓ conforme' : ' ✗ écart') : null),
      h('p', { class: 'discret' }, c.enonce),
      grille(['Étape', 'Formule', { t: 'Calculé', num: true }, { t: 'Attendu', num: true }, ''], lignes),
      c.conclusion ? h('p', { class: 'note-form' }, c.conclusion) : null);
  });
  modale({
    titre: 'Cas de validation du TD', large: true,
    contenu: h('div', { class: 'validation-td' },
      h('p', null, `${bons} contrôle(s) conforme(s) sur ${total}.`),
      h('p', { class: 'discret' }, donnees.note),
      ...blocs),
    boutons: [{ label: 'Fermer', primaire: true }],
  });
}