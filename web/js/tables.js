/* Tableaux : résultats par zone, liste des sites, détail du calcul (bilan, couverture, capacité). */
import { h, fr, entier, icone } from './util.js';

const N = (t, limite = false) => ({ t, num: true, limit: limite });

export function grille(entetes, lignes, { classe = '' } = {}) {
  const tete = h('tr', null, ...entetes.map((e, i) => h('th', { class: e && e.num ? 'num' : '' }, e && e.t !== undefined ? e.t : e)));
  const corps = lignes.map((l) => h('tr', { class: [l.total ? 'total' : '', l.classe || '', l.attente ? 'attente' : ''].join(' ').trim(), onclick: l.onclick || null, dataset: l.dataset || {} },
    ...l.cells.map((c) => {
      const o = c !== null && typeof c === 'object' && 't' in c ? c : { t: c };
      return h('td', { class: [o.num ? 'num' : '', o.limit ? 'limite' : ''].join(' ').trim(), title: o.titre || null }, o.t);
    })));
  return h('table', { class: 'grille ' + classe }, h('thead', null, tete), h('tbody', null, ...corps));
}

export function message(texte, { icon = 'info' } = {}) {
  return h('div', { class: 'tableau-vide' }, icone(icon, 20), h('p', null, texte));
}

/* ---------- Synthèse par zone ---------- */
export function tableResultats(projet, morphologies, selectionId, surChoix) {
  if (!projet.zones.length) return message('Aucune zone d\'étude. Dessinez une zone sur la carte ou utilisez Dimensionnement > Nouvelle zone.');
  const lignes = projet.zones.map((z) => {
    const r = z.resultat;
    const m = morphologies[z.morphologie];
    const base = [
      h('span', { class: 'pastille', style: { background: m.couleur } }), ' ', z.nom];
    if (z.erreur) {
      return { cells: [{ t: base }, m.libelle, N(fr(z.surface_km2, 2)), N(entier(z.n_abonnes)), { t: h('span', { class: 'texte-erreur' }, z.erreur) }, '', '', '', '', ''],
        classe: z.id === selectionId ? 'choisie' : '', onclick: () => surChoix(z.id) };
    }
    if (!r) return { cells: [{ t: base }, m.libelle, N(fr(z.surface_km2, 2)), N(entier(z.n_abonnes)), '…', '', '', '', '', ''], attente: true, classe: z.id === selectionId ? 'choisie' : '', onclick: () => surChoix(z.id) };
    return {
      cells: [{ t: base }, m.libelle, N(fr(r.params.zone_km2, 2)), N(entier(r.params.n_abonnes)), N(fr(r.mapl, 1) + ' dB'), N(fr(r.rayon_km, 3) + ' km'),
        N(entier(r.n_couv), r.limitant === 'couverture'), N(entier(r.n_cap), r.limitant === 'capacité'), N(entier(r.n_final)), r.limitant],
      classe: z.id === selectionId ? 'choisie' : '', onclick: () => surChoix(z.id),
    };
  });
  const t = projet.total;
  if (t) lignes.push({ total: true, cells: ['Total (zones additionnées)', '', N(fr(t.surface_km2, 2)), N(entier(t.n_abonnes)), '', '', N(entier(t.n_couv)), N(entier(t.n_cap)), N(entier(t.n_final)), ''] });
  return grille(['Zone d\'étude', 'Morphologie', { t: 'Surface (km²)', num: true }, { t: 'Abonnés', num: true }, { t: 'MAPL', num: true }, { t: 'Rayon', num: true },
    { t: 'Sites couverture', num: true }, { t: 'Sites capacité', num: true }, { t: 'Sites total', num: true }, 'Limité par'], lignes);
}

/* ---------- Interprétation et conseils ---------- */
export function panneauConseils(r) {
  if (!r || !r.conseils || !r.conseils.length) return null;
  const items = r.conseils.map((c) => h('li', { class: c.niveau === 'attention' ? 'attention' : '' },
    icone(c.niveau === 'attention' ? 'alerte' : 'info', 16), h('span', null, c.texte)));
  return h('div', { class: 'conseils' },
    h('div', { class: 'conseils-titre' }, icone('ampoule', 18), ' Interprétation et conseils'),
    h('ul', null, ...items));
}

/* ---------- Sites ---------- */
export const LIMITE_LIGNES = 2000;

export function tableSites(sites, surChoix) {
  if (!sites.length) return message('Aucun site positionné. Les sites sont placés pour les zones dessinées sur la carte, après le calcul.');
  const visibles = sites.slice(0, LIMITE_LIGNES);
  const t = grille(['Identifiant', 'Zone', 'Morphologie', { t: 'Latitude', num: true }, { t: 'Longitude', num: true }, { t: 'Secteurs', num: true }],
    visibles.map((s) => ({ cells: [s.id, s.zoneNom, s.morphologie, N(s.lat.toFixed(5)), N(s.lon.toFixed(5)), N(String(s.secteurs))], onclick: () => surChoix(s.id) })));
  if (sites.length <= LIMITE_LIGNES) return t;
  return h('div', null, t, h('p', { class: 'note-table' }, `Affichage limité aux ${entier(LIMITE_LIGNES)} premiers sites sur ${entier(sites.length)} ; l'export CSV contient tout.`));
}

export function csvSites(sites) {
  const ligne = (c) => c.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(';');
  const lignes = [ligne(['Identifiant', 'Zone', 'Morphologie', 'Latitude', 'Longitude', 'Secteurs'])]
    .concat(sites.map((s) => ligne([s.id, s.zoneNom, s.morphologie, s.lat.toFixed(6).replace('.', ','), s.lon.toFixed(6).replace('.', ','), s.secteurs])));
  return '\uFEFF' + lignes.join('\r\n');
}

/* ---------- Détail d'une zone ---------- */
export function enTeteZone(zone, morphologies) {
  const m = morphologies[zone.morphologie];
  return h('div', { class: 'detail-zone' }, h('span', { class: 'pastille', style: { background: m.couleur } }),
    h('strong', null, zone.nom), h('span', { class: 'discret' }, ` · ${m.libelle} · ${fr(zone.surface_km2, 2)} km² · ${entier(zone.n_abonnes)} abonnés`));
}

export function tableBilan(r) {
  const p = r.params, ul = r.mapl_ul <= r.mapl_dl;
  return grille(['', { t: 'Descendant (DL)', num: true }, { t: 'Montant (UL)', num: true }], [
    { cells: ['Puissance d\'émission (dBm)', N(fr(p.dl_ptx_dbm, 1)), N(fr(p.ul_ptx_dbm, 1))] },
    { cells: ['Gain d\'antenne eNodeB (dBi)', N(fr(p.dl_gain_db, 1)), N(fr(p.ul_gain_db, 1))] },
    { cells: ['Pertes de câbles (dB)', N(fr(p.dl_pertes_db, 1)), N(fr(p.ul_pertes_db, 1))] },
    { cells: ['Gain de diversité (dB)', N(fr(p.dl_div_db, 1)), N(fr(p.ul_div_db, 1))] },
    { cells: ['Bande occupée (MHz)', N(fr(p.bande_mhz, 1)), N(fr(r.bande_ul_mhz, 2))] },
    { cells: ['Figure de bruit (dB)', N(fr(p.dl_nf_db, 1)), N(fr(p.ul_nf_db, 1))] },
    { cells: [p.bord_auto ? 'SINR requis, débit cible (dB)' : 'SINR requis (dB)', N(fr(r.sinr_dl_utilise, 1)), N(fr(r.sinr_ul_utilise, 1))] },
    { cells: ['Sensibilité (dBm)', N(fr(r.sensibilite_dl)), N(fr(r.sensibilite_ul))] },
    { cells: ['Marge de shadowing (dB)', N(fr(r.marge_shadowing_db, 1)), N(fr(r.marge_shadowing_db, 1))] },
    { cells: ['Probabilité de couverture au bord', N(fr(r.pcov_pct, 1) + ' %'), N(fr(r.pcov_pct, 1) + ' %')] },
    { cells: ['Marges totales (dB)', N(fr(r.marges_effectives_db, 1)), N(fr(r.marges_effectives_db, 1))] },
    { total: true, cells: ['MAPL (dB)', N(fr(r.mapl_dl), !ul), N(fr(r.mapl_ul), ul)] },
  ]);
}

export function tableCouverture(r) {
  const p = r.params, ul = r.mapl_ul <= r.mapl_dl;
  const zone = p.type_zone === 1 ? 'suburbain' : p.type_zone === 2 ? 'rural' : null;
  return grille(['Grandeur', 'Formule', 'Application', { t: 'Résultat', num: true }], [
    { cells: ['MAPL retenu', 'min(MAPL DL ; MAPL UL)', ul ? 'UL' : 'DL', N(fr(r.mapl) + ' dB')] },
    { cells: ['a(hm)', '(1,1 log f - 0,7) hm - (1,56 log f - 0,8)', `f = ${p.f_mhz} MHz ; hm = ${fr(p.hm_m, 1)} m`, N(fr(r.a_hm, 3) + ' dB')] },
    { cells: ['K', '46,3 + 33,9 log f - 13,82 log hb - a(hm) + CM' + (zone ? ' - corr.' : ''),
      `hb = ${fr(p.hb_m, 0)} m ; CM = ${r.cm_utilise} dB` + (zone ? ` ; corr. = ${fr(r.correction_zone_db)} dB (${zone})` : ''), N(fr(r.k) + ' dB')] },
    { cells: ['B', '44,9 - 6,55 log hb', `hb = ${fr(p.hb_m, 0)} m`, N(fr(r.b))] },
    { cells: ['Rayon R', '10^((MAPL - K) / B)', `10^((${fr(r.mapl)} - ${fr(r.k)}) / ${fr(r.b)})`, N(fr(r.rayon_km, 3) + ' km')] },
    { cells: ['Surface d\'un site', `${fr(r.coeff_surface)} x R²`, `${fr(r.coeff_surface)} x ${fr(r.rayon_km, 3)}²`, N(fr(r.surface_site_km2, 3) + ' km²')] },
    { total: true, cells: ['Sites - couverture', '⌈ zone / surface ⌉', `⌈ ${fr(p.zone_km2, 2)} / ${fr(r.surface_site_km2, 3)} ⌉`, N(String(r.n_couv))] },
  ]);
}

export function tableCapacite(r) {
  const p = r.params;
  return grille(['Grandeur', 'Formule', 'Application', { t: 'Résultat', num: true }], [
    { cells: ['Efficacité spectrale', p.efficacite_auto ? 'table SINR → MCS' : 'saisie', p.efficacite_auto ? `SINR ${fr(p.sinr_moyen_db, 1)} dB → ${r.mcs}` : 'valeur saisie', N(fr(r.efficacite_utilisee) + ' bit/s/Hz')] },
    { cells: ['Débit par cellule', 'bande x efficacité', `${fr(p.bande_mhz, 1)} x ${fr(r.efficacite_utilisee)}`, N(fr(r.debit_cellule_mbps, 1) + ' Mbit/s')] },
    { cells: ['Débit par site', 'secteurs x débit cellule', `${p.n_secteurs} x ${fr(r.debit_cellule_mbps, 1)}`, N(fr(r.debit_site_mbps, 1) + ' Mbit/s')] },
    ...(r.mix_actif ? (r.mix_services || []).map((s) => ({ cells: [`Service QCI ${s.qci} : ${s.nom}`, 'part x activité x débit', `${fr(s.part_pct, 0)} % x ${fr(s.activite_pct, 0)} % x ${fr(s.debit_mbps, 3)}`, N(fr(s.trafic_mbps * 1000, 2) + ' kbit/s (' + fr(s.poids_pct, 0) + ' %)')] })) : []),
    { cells: ['Trafic demandé (DL)', 'abonnés x trafic par abonné', `${entier(p.n_abonnes)} x ${fr(r.trafic_abonne_utilise_mbps, 4)}`, N(fr(r.trafic_mbps, 0) + ' Mbit/s')] },
    { cells: ['Sites - capacité DL', '⌈ trafic / débit site ⌉', `⌈ ${fr(r.trafic_mbps, 0)} / ${fr(r.debit_site_mbps, 1)} ⌉`, N(String(r.n_cap_dl))] },
    { cells: ['Utilisateurs actifs / cellule', 'débit cellule / débit cible', `${fr(r.debit_cellule_mbps, 1)} / ${fr(p.debit_dl_user_mbps, 1)}`, N(fr(r.users_simultanes_cellule, 1))] },
    { cells: ['Abonnés / cellule', 'utilisateurs x overbooking', `${fr(r.users_simultanes_cellule, 1)} x ${fr(r.overbooking_utilise, 1)}`, N(fr(r.abonnes_par_cellule, 0))] },
    { cells: ['Sites - méthode utilisateurs', '⌈ abonnés / (abonnés par cellule x secteurs) ⌉', `⌈ ${entier(p.n_abonnes)} / (${fr(r.abonnes_par_cellule, 0)} x ${p.n_secteurs}) ⌉`, N(String(r.n_cap_utilisateurs))] },
    { cells: ['Débit par site (UL)', 'secteurs x bande x efficacité UL', `${p.n_secteurs} x ${fr(p.bande_mhz, 1)} x ${fr(p.efficacite_ul)}`, N(fr(r.debit_site_ul_mbps, 1) + ' Mbit/s')] },
    { cells: ['Trafic demandé (UL)', 'trafic DL x part UL', `${fr(r.trafic_mbps, 0)} x ${fr(p.ul_part_trafic)}`, N(fr(r.trafic_ul_mbps, 0) + ' Mbit/s')] },
    { cells: ['Sites - capacité UL', '⌈ trafic UL / débit site UL ⌉', `⌈ ${fr(r.trafic_ul_mbps, 0)} / ${fr(r.debit_site_ul_mbps, 1)} ⌉`, N(String(r.n_cap_ul))] },
    { total: true, cells: ['Sites - capacité', 'max(DL ; UL)', `max(${r.n_cap_dl} ; ${r.n_cap_ul})`, N(String(r.n_cap))] },
  ]);
}

/* ---------- Qualité de service ---------- */
export function tableQos(r) {
  const p = r.params, active = r.qos_cible_pct > 0;
  const verdict = (ok) => (ok ? ' ✔' : ' ✘');
  return grille(['Grandeur', 'Formule', 'Application', { t: 'Résultat', num: true }], [
    { cells: ['Utilisateurs simultanés par cellule', '⌊ débit cellule / débit cible ⌋', `⌊ ${fr(r.debit_cellule_mbps, 1)} / ${fr(p.debit_dl_user_mbps, 1)} ⌋`, N(String(r.qos_slots))] },
    { cells: ['Activité d\'un abonné', '1 / overbooking', `1 / ${fr(r.overbooking_utilise, 1)}`, N(fr(100 * r.qos_activite, 1) + ' %')] },
    { cells: ['Abonnés par cellule (au résultat)', 'abonnés / (sites x secteurs)', `${entier(p.n_abonnes)} / (${entier(r.n_final)} x ${p.n_secteurs})`, N(fr(p.n_abonnes / (r.n_final * p.n_secteurs), 0))] },
    { cells: ['Trafic offert par cellule', 'abonnés par cellule x activité', `${fr(p.n_abonnes / (r.n_final * p.n_secteurs), 0)} x ${fr(r.qos_activite, 3)}`, N(fr(r.qos_charge_erl, 2) + ' Erl')] },
    { cells: ['Charge de la cellule', 'trafic offert / utilisateurs simultanés', `${fr(r.qos_charge_erl, 2)} / ${r.qos_slots}`, N(fr(r.qos_charge_pct, 0) + ' %')] },
    { total: true, cells: ['Blocage (Erlang B)', 'B(utilisateurs simultanés ; trafic offert)', `B(${r.qos_slots} ; ${fr(r.qos_charge_erl, 2)})`, N(fr(r.qos_blocage_pct, 2) + ' %' + (active ? verdict(r.qos_ok) : ''), active && !r.qos_ok)] },
    { cells: ['Blocage maximal visé', 'paramètre', active ? 'critère actif' : 'critère non utilisé (indicateur seulement)', N(active ? fr(r.qos_cible_pct, 1) + ' %' : '-')] },
    { cells: ['Sites exigés par la qualité de service', 'plus petit N tel que B ≤ blocage visé', active ? 'inclus dans la capacité' : '-', N(active ? String(r.qos_n_sites) : '-')] },
    { cells: ['Débit au bord de cellule (DL)', 'PRB du bord x 180 kHz x efficacité au SINR requis', `${p.prb_bord_dl} PRB, SINR ${fr(r.sinr_dl_utilise, 1)} dB`, N(fr(r.debit_bord_dl_mbps, 2) + ' Mbit/s' + verdict(r.bord_dl_ok), !r.bord_dl_ok)] },
    { cells: ['Débit au bord de cellule (UL)', 'PRB UL x 180 kHz x efficacité au SINR requis', `${p.ul_prb} PRB, SINR ${fr(r.sinr_ul_utilise, 1)} dB`, N(fr(r.debit_bord_ul_mbps, 2) + ' Mbit/s' + verdict(r.bord_ul_ok), !r.bord_ul_ok)] },
    { cells: ['Débits cibles par utilisateur', 'paramètres', 'DL / UL', N(`${fr(p.debit_dl_user_mbps, 1)} / ${fr(p.debit_ul_user_mbps, 1)} Mbit/s`)] },
  ]);
}

/* ---------- Coûts ---------- */
const kEur = (x, n = 1) => fr(x, n) + ' M FCFA';

export function tableCouts(c, zones) {
  if (!c) return message('Aucun calcul : les coûts se calculent à partir du nombre de sites.');
  if (c.erreur) return message(c.erreur, { icon: 'alerte' });
  const lignes = c.lignes.map((l) => ({ cells: [l.poste, N(l.unitaire_k === null ? fr(l.quantite, 1) + ' %' : fr(l.quantite, l.quantite % 1 ? 1 : 0)), N(l.unitaire_k === null ? '' : fr(l.unitaire_k, 2)), N(fr(l.total_k, 1))] }));
  lignes.push({ total: true, cells: ['CAPEX total', '', '', N(kEur(c.capex_k))] });
  lignes.push({ total: true, cells: ['OPEX annuel', '', '', N(kEur(c.opex_an_k))] });
  lignes.push({ total: true, cells: [`Coût total sur ${c.horizon_ans} an(s)`, '', 'CAPEX + horizon x OPEX', N(kEur(c.total_horizon_k))] });
  const resume = grille(['Indicateur', { t: 'Valeur', num: true }], [
    { cells: ['Sites', N(entier(c.n_sites))] },
    { cells: ['CAPEX par site (licence exclue)', N(kEur(c.cout_site_k))] },
    { cells: ['Coût total par site', N(kEur(c.cout_par_site_k))] },
    { cells: ['Coût total par abonné', N(fr(c.cout_par_abonne_fcfa, 0) + ' FCFA')] },
  ]);
  const parZone = c.zones.length > 1 ? grille(['Zone d\'étude', { t: 'Sites', num: true }, { t: 'CAPEX', num: true }, { t: 'OPEX annuel', num: true }],
    c.zones.map((z) => ({ cells: [(zones.find((x) => x.id === z.id) || { nom: z.id }).nom, N(entier(z.n_sites)), N(kEur(z.capex_k)), N(kEur(z.opex_an_k))] }))) : null;
  return h('div', null,
    grille(['Poste', { t: 'Quantité', num: true }, { t: 'Prix unitaire (M FCFA)', num: true }, { t: 'Total (M FCFA)', num: true }], lignes),
    resume, parZone,
    h('p', { class: 'note-table' }, 'Prix unitaires : hypothèses de travail modifiables. La licence est comptée une fois pour le projet.'));
}

/* ---------- Répartition des fréquences ---------- */
export function tableFrequences(f) {
  if (!f) return message('Aucun calcul : la répartition des fréquences dépend du nombre de sites.');
  if (f.erreur) return message(f.erreur, { icon: 'alerte' });
  const resume = grille(['Grandeur', { t: 'Valeur', num: true }], [
    { cells: ['Cellules à porter (sites x secteurs)', N(entier(f.n_cellules))] },
    { cells: ['Bande d\'un canal', N(fr(f.bande_canal_mhz, 1) + ' MHz')] },
    { cells: ['Spectre disponible', N(fr(f.bande_totale_mhz, 1) + ' MHz')] },
    { cells: ['Motif de réutilisation K', N(String(f.motif))] },
    { cells: ['Spectre requis (K x bande d\'un canal)', N(fr(f.bande_requise_mhz, 1) + ' MHz')] },
    { total: true, cells: [f.faisable ? 'Spectre suffisant' : 'Spectre insuffisant', N((f.marge_spectre_mhz >= 0 ? '+' : '') + fr(f.marge_spectre_mhz, 1) + ' MHz', !f.faisable)] },
  ]);
  const options = grille(['Motif K', { t: 'Spectre requis', num: true }, { t: 'Distance D/R', num: true }, { t: 'C/I indicatif', num: true }, { t: 'Cellules par groupe', num: true }, 'Spectre', 'C/I ≥ SINR moyen'],
    f.options.map((o) => ({ classe: o.choisi ? 'choisie' : '', cells: [String(o.motif), N(fr(o.bande_requise_mhz, 1) + ' MHz'), N(fr(o.d_sur_r, 2)), N(fr(o.ci_db, 1) + ' dB'),
      N(entier(o.cellules_par_groupe)), o.faisable ? '✓ suffisant' : '✗ insuffisant', o.ci_suffisant ? '✓' : '✗'] })));
  return h('div', null, resume, options,
    h('p', { class: 'note-table' }, `D/R = √(3K). C/I indicatif = (D/R)^n / 6 avec n = ${fr(f.exposant, 2)} (pente du modèle de propagation) et 6 interférents de première couronne ; `
      + `comparé au SINR moyen supposé (${fr(f.sinr_moyen_db, 1)} dB). En LTE, le motif 1 est courant : l'interférence est gérée par la planification fine (hors périmètre de cet outil).`));
}
