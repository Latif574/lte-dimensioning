/* Application : coque (menus, explorateur, carte, tableaux, événements) et pilotage du projet. */
import { $, $$, h, fr, entier, vider, icone, debounce, telecharger, sansAccents } from './util.js';
import { barreMenus, menuContextuel, modale, confirmer, saisir, alerte, Onglets, separateur, fermerMenus } from './ui.js';
import * as Projet from './projet.js';
import { Carte } from './carte.js';
import * as T from './tables.js';
import * as D from './dialogues.js';
import { dialogueGeometrie } from './geometrie.js';
import { dialogueNouveauProjet } from './assistant.js';
import { PageGraphiques } from './graphiques.js';
import { Historique } from './historique.js';
import { dialogueScenarios } from './scenarios.js';
import { initLangue, langueActive, changerLangue, locale } from './i18n.js';

const MAX_SITES_ZONE = 2500;
const NIVEAUX = { info: 'info', ok: 'ok', warn: 'alerte', erreur: 'erreur' };

const etat = {
  config: null, projet: null, handle: null, modifie: false,
  selection: { type: null, id: null }, sites: {}, listeSites: [], ouvert: new Set(['projet', 'zones', 'resultats']),
  evenements: [], calculId: 0, carte: null, filtreSites: 'toutes', attente: null,
  autoCalcul: false, obsolete: false,
};
const historique = new Historique(50);
let ongletsDocs, ongletsTables, conteneurCarte, noeudAccueil, noeudGraphes, pageGraphes;

/* Onglets de documents (Accueil, Carte) : fermables, et rouverts à la demande. */
function montrerDoc(id) {
  if (!ongletsDocs.a(id)) {
    if (id === 'carte') ongletsDocs.ajouter('carte', 'Carte', conteneurCarte, { fermable: true });
    else if (id === 'graphiques') ongletsDocs.ajouter('graphiques', 'Graphiques', noeudGraphes, { fermable: true, surFermeture: () => pageGraphes.detruire() });
    else if (id === 'accueil') { ongletsDocs.ajouter('accueil', 'Accueil', noeudAccueil, { fermable: true }); rendreAccueil(); }
  }
  ongletsDocs.choisir(id);
}

/* ============ Réseau ============ */
async function appel(url, corps) {
  let r;
  try { r = await fetch(url, corps === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) }); }
  catch { throw new Error('Serveur injoignable : vérifiez que « python server.py » tourne toujours dans le terminal, puis rechargez la page (Ctrl+F5).'); }
  const ct = r.headers.get('Content-Type') || '';
  if (!r.ok) {
    let msg = 'Erreur ' + r.status;
    if (ct.includes('json')) { try { msg = (await r.json()).erreur || msg; } catch { /* corps vide */ } }
    throw new Error(msg);
  }
  return ct.includes('json') ? r.json() : r.blob();
}

/* ============ Journal et état ============ */
function journal(niveau, texte) {
  const e = { date: new Date(), niveau, texte, projet: etat.projet ? etat.projet.nom : '' };
  etat.evenements.push(e);
  if (etat.evenements.length > 500) etat.evenements.shift();
  ajouterLigneEvenement(e);
  if (niveau === 'erreur' || niveau === 'warn') statut(texte, niveau === 'erreur');
}
function ajouterLigneEvenement(e) {
  const corps = $('#evenements-corps tbody');
  const hh = e.date.toLocaleDateString(locale()) + ' ' + e.date.toLocaleTimeString(locale());
  corps.append(h('tr', { class: 'ev-' + e.niveau },
    h('td', { class: 'ev-heure' }, hh), h('td', { class: 'ev-niveau' }, icone(NIVEAUX[e.niveau] || 'info', 14)),
    h('td', { class: 'ev-projet' }, e.projet), h('td', null, e.texte)));
  const zone = $('#evenements-corps');
  zone.scrollTop = zone.scrollHeight;
}
function statut(texte, erreur = false) {
  const n = $('#st-msg'); n.textContent = texte || 'Prêt';
  n.classList.toggle('erreur', !!erreur);
}
function majTitre() {
  const nom = etat.projet ? etat.projet.nom : 'Dimensionnement LTE';
  document.title = (etat.modifie ? '• ' : '') + nom + (etat.projet ? ' — Dimensionnement LTE' : '');
  $('#st-projet').textContent = etat.projet ? `${etat.projet.nom}${etat.modifie ? ' (modifié)' : ''}` : 'Aucun projet';
  const t = etat.projet && etat.projet.total;
  $('#st-total').textContent = t ? `${entier(t.n_final)} sites · ${etat.projet.zones.length} zone(s)` : (etat.projet ? `${etat.projet.zones.length} zone(s)` : '');
}
const autosauvegarde = debounce(() => {
  if (etat.projet) Projet.Recents.sauvegarder(etat.projet, etat.projet.total ? etat.projet.total.n_final : null);
}, 1200);
function marquerModifie() { etat.modifie = true; majTitre(); autosauvegarde(); }

/* Annuler / rétablir : instantanés du projet (zones, paramètres, résultats) pris avant chaque modification. */
const instantane = () => ({ projet: structuredClone(etat.projet), obsolete: etat.obsolete, selection: { ...etat.selection } });
function memoriser(libelle, avant = instantane()) { historique.prendre(avant, libelle); majBoutons(); }
function appliquerInstantane(s) {
  const p = etat.projet, copie = structuredClone(s.projet);
  Object.keys(p).forEach((k) => { delete p[k]; });
  Object.assign(p, copie);                    // même objet : les modules qui le référencent restent valides
  etat.obsolete = s.obsolete;
  etat.selection = s.selection.type === 'zone' && !p.zones.some((z) => z.id === s.selection.id) ? { type: 'zones', id: null } : s.selection;
  etat.calculId++;                            // abandonne un calcul en cours : il portait sur l'ancien état
  calculerSites();
  marquerModifie(); rendreTout();
}
function annuler() {
  if (!aProjet()) return;
  const e = historique.annuler(instantane());
  if (!e) { statut('Rien à annuler.'); return; }
  appliquerInstantane(e.instantane);
  journal('info', `Annulé : ${e.libelle}.`);
}
function retablir() {
  if (!aProjet()) return;
  const e = historique.retablir(instantane());
  if (!e) { statut('Rien à rétablir.'); return; }
  appliquerInstantane(e.instantane);
  journal('info', `Rétabli : ${e.libelle}.`);
}
const aProjet = () => !!etat.projet;
const zoneSelectionnee = () => {
  if (!etat.projet) return null;
  const z = etat.projet.zones.find((x) => x.id === etat.selection.id && etat.selection.type === 'zone');
  return z || null;
};
const zoneDetail = () => zoneSelectionnee() || (etat.projet && etat.projet.zones.find((z) => z.resultat)) || null;

/* ============ Projet : ouverture, création, enregistrement ============ */
async function verifierAbandon() {
  if (!etat.projet || !etat.modifie) return true;
  return confirmer(`Le projet « ${etat.projet.nom} » a des modifications non enregistrées. Les abandonner ?`, { titre: 'Modifications non enregistrées', ok: 'Abandonner' });
}

function ouvrirProjet(p, handle = null, message = null) {
  etat.projet = p; etat.handle = handle; etat.modifie = false;
  etat.selection = { type: 'projet', id: null }; etat.sites = {}; etat.listeSites = [];
  etat.ouvert = new Set(['projet', 'zones', 'resultats']);
  etat.obsolete = false; historique.vider();
  montrerDoc('carte');
  journal('info', message || `Projet « ${p.nom} » ouvert (${p.zones.length} zone(s)).`);
  rendreTout();
  if (p.zones.length) calculerTout('ouverture').then(() => { if (etat.carte && etat.carte.prete) etat.carte.toutVoir(); });
  Projet.Recents.sauvegarder(p, null);
}

function zoneDepuisGeometrie(g, i, nomBase, plusieurs, base) {
  const surface = Math.round(Geo.aireKm2(g.polygone) * 1000) / 1000 || 0.001;
  return Projet.nouvelleZone(etat.config, { ...base, nom: g.nom || (plusieurs ? `${nomBase} ${i + 1}` : nomBase), polygone: g.polygone, surface_km2: surface });
}

async function nouveauProjet() {
  if (!(await verifierAbandon())) return;
  const r = await dialogueNouveauProjet(etat.config);
  if (!r) return;
  const p = Projet.nouveauProjet(etat.config, r.nom);
  const base = { morphologie: r.zone.morphologie, n_abonnes: r.zone.n_abonnes, penetration_db: etat.config.morphologies[r.zone.morphologie].penetration_db };
  const d = r.definition;
  if (d.zones) d.zones.forEach((g, i) => p.zones.push(zoneDepuisGeometrie(g, i, r.zone.nom, d.zones.length > 1, base)));
  if (d.surface_perso_km2 && p.zones.length === 1) p.zones[0].surface_km2 = Math.round(d.surface_perso_km2 * 1000) / 1000;
  else if (d.surface_km2) p.zones.push(Projet.nouvelleZone(etat.config, { ...base, nom: r.zone.nom, surface_km2: d.surface_km2 }));
  ouvrirProjet(p, null, p.zones.length ? `Nouveau projet créé avec ${p.zones.length} zone(s).` : 'Nouveau projet créé.');
  marquerModifie();
  if (d.aucune) statut('Projet créé sans zone : dessinez-la sur la carte (polygone ou rectangle) ou utilisez Dimensionnement > Nouvelle zone d\'étude.');
  if (d.dessin) {
    dessinerZone('poly', { nom: r.zone.nom, ...base });
    statut(`Dessinez la zone « ${r.zone.nom} » sur la carte.`);
  }
}
async function ouvrirExemple() {
  if (!(await verifierAbandon())) return;
  ouvrirProjet(Projet.exemple(etat.config), null, 'Exemple du cours chargé : 50 km², 50 000 abonnés, résultat attendu 201 sites.');
}
async function ouvrirDepuisFichier() {
  if (!(await verifierAbandon())) return;
  try {
    const f = await Projet.ouvrirFichier();
    if (!f) return;
    ouvrirProjet(Projet.charger(f.texte, etat.config), f.handle);
  } catch (e) { journal('erreur', e.message); alerte('Ouverture impossible', e.message); }
}
async function ouvrirRecent(id) {
  if (!(await verifierAbandon())) return;
  const texte = Projet.Recents.lire(id);
  if (!texte) { journal('erreur', 'Ce projet récent n\'est plus disponible dans ce navigateur.'); Projet.Recents.retirer(id); rendreAccueil(); return; }
  try { ouvrirProjet(Projet.charger(texte, etat.config)); } catch (e) { journal('erreur', e.message); }
}
async function enregistrer(sous = false) {
  if (!etat.projet) return;
  try {
    const r = await Projet.ecrireFichier(etat.projet, etat.handle, { sous });
    if (!r) return;
    etat.handle = r.handle; etat.modifie = false;
    Projet.Recents.sauvegarder(etat.projet, etat.projet.total ? etat.projet.total.n_final : null);
    journal('ok', r.telecharge ? `Projet téléchargé : ${Projet.nomFichier(etat.projet)}.` : `Projet enregistré : ${etat.projet.nom}.`);
    majTitre();
  } catch (e) { journal('erreur', 'Enregistrement impossible : ' + e.message); }
}
async function fermerProjet() {
  if (!(await verifierAbandon())) return;
  etat.projet = null; etat.handle = null; etat.modifie = false; etat.sites = {}; etat.listeSites = []; historique.vider();
  etat.selection = { type: null, id: null };
  ongletsDocs.retirer('carte');
  montrerDoc('accueil');
  rendreTout(); journal('info', 'Projet fermé.');
}

/* ============ Zones ============ */
function codeZone(nom, utilises) {
  const mots = sansAccents(nom).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  let c = mots.length > 1 ? mots.map((m) => m[0]).join('').slice(0, 3) : (mots[0] || 'Z').slice(0, 3);
  let n = 2; const base = c;
  while (utilises.has(c)) c = base + (n++);
  utilises.add(c);
  return c;
}

/* Après une modification : calcul automatique si l'option est active ; sinon les anciens résultats restent affichés, marqués obsolètes. */
function apresModification({ invalider = true } = {}) {
  if (!invalider) { marquerModifie(); rendreTout(); return; }
  if (etat.autoCalcul) {
    if (etat.projet) { etat.projet.zones.forEach((z) => { z.resultat = null; z.erreur = null; }); etat.projet.total = null; etat.projet.couts = null; etat.projet.frequences = null; etat.sites = {}; etat.listeSites = []; }
    marquerModifie(); rendreTout(); planifierCalcul();
  } else {
    etat.obsolete = true;
    marquerModifie(); rendreTout();
  }
}
function basculerAutoCalcul() {
  etat.autoCalcul = !etat.autoCalcul;
  try { localStorage.setItem('lte.autocalcul', etat.autoCalcul ? '1' : '0'); } catch { /* ignoré */ }
  journal('info', etat.autoCalcul ? 'Calcul automatique activé.' : 'Calcul automatique désactivé : lancez le calcul avec F5.');
  if (etat.autoCalcul && etat.obsolete && aProjet()) calculerTout('modification');
  else rendreTout();
}
/* Création d'une zone : on calcule tout de suite, sauf si d'autres résultats sont déjà obsolètes (on ne recalcule pas en silence). */
function calculerApresCreation() { if (etat.autoCalcul || !etat.obsolete) planifierCalcul(); }
const planifierCalcul = debounce(() => { if (etat.projet && etat.projet.zones.length) calculerTout('modification'); }, 150);

async function ajouterZone(partiel, { sansDialogue = false, zoom = false } = {}) {
  const zone = Projet.nouvelleZone(etat.config, { nom: `Zone ${etat.projet.zones.length + 1}`, ...partiel });
  if (zone.polygone) zone.surface_km2 = Math.round(Geo.aireKm2(zone.polygone) * 1000) / 1000 || 0.001;
  if (!sansDialogue) {
    const ok = await D.dialogueZone(zone, etat.config, { nouvelle: true, hypotheses: etat.projet.hypotheses, autresZones: 0 });
    if (!ok) { statut('Création de la zone annulée.'); return; }
  }
  memoriser(`Ajout de la zone « ${zone.nom} »`);
  etat.projet.zones.push(zone);
  etat.selection = { type: 'zone', id: zone.id };
  journal('info', `Zone « ${zone.nom} » ajoutée (${fr(zone.surface_km2, 2)} km², ${etat.config.morphologies[zone.morphologie].libelle}).`);
  marquerModifie(); rendreTout(); calculerApresCreation();
  if (zoom && zone.polygone) { montrerDoc('carte'); etat.carte.zoomZone(zone.id); }
}
async function definirZonePrecise() {
  if (!aProjet()) return;
  const r = await dialogueGeometrie({ titre: 'Nouvelle zone d\'étude : définition précise' });
  if (!r) return;
  if (r.zones.length === 1) {
    await ajouterZone({ polygone: r.zones[0].polygone, ...(r.zones[0].nom ? { nom: r.zones[0].nom } : {}) }, { zoom: true });
    return;
  }
  memoriser(`Ajout de ${r.zones.length} zones`);
  const debut = etat.projet.zones.length;
  const base = { morphologie: etat.config.zone.morphologie, n_abonnes: etat.config.zone.n_abonnes, penetration_db: etat.config.morphologies[etat.config.zone.morphologie].penetration_db };
  r.zones.forEach((g, i) => etat.projet.zones.push(zoneDepuisGeometrie(g, debut + i, 'Zone', true, base)));
  etat.selection = { type: 'zones', id: null };
  journal('info', `${r.zones.length} zones ajoutées depuis la définition précise (morphologie et abonnés par défaut : à ajuster dans les propriétés).`);
  if (r.info) journal('warn', r.info);
  marquerModifie(); rendreTout(); calculerApresCreation();
  montrerDoc('carte'); setTimeout(() => etat.carte.toutVoir(), 50);
}
async function redefinirGeometrie(id) {
  const z = etat.projet.zones.find((x) => x.id === id);
  if (!z) return;
  const r = await dialogueGeometrie({ titre: `Redéfinir la géométrie de « ${z.nom} »`, unique: true });
  if (!r) return;
  memoriser(`Géométrie de « ${z.nom} »`);
  z.polygone = r.zones[0].polygone;
  z.surface_km2 = Math.round(Geo.aireKm2(z.polygone) * 1000) / 1000 || 0.001;
  journal('info', `Zone « ${z.nom} » : géométrie redéfinie (${fr(z.surface_km2, 2)} km²).`);
  apresModification();
  montrerDoc('carte'); setTimeout(() => etat.carte.zoomZone(id), 50);
}
function nouvelleZoneSaisie() { if (aProjet()) ajouterZone({}); }
function dessinerZone(mode, attente = null) {
  if (!aProjet()) return;
  etat.attente = attente;
  montrerDoc('carte');
  etat.carte.init();
  etat.carte.demarrer(mode);
}
async function proprietesZone(id, onglet = 'general') {
  const z = etat.projet.zones.find((x) => x.id === id);
  if (!z) return;
  const avant = instantane(), nom = z.nom;
  const r = await D.dialogueZone(z, etat.config, { hypotheses: etat.projet.hypotheses, autresZones: etat.projet.zones.length - 1, onglet });
  if (!r) return;
  memoriser(`Propriétés de « ${nom} »`, avant);
  if (r === 'tous') etat.projet.zones.forEach((o) => { if (o !== z) o.parametres = { ...z.parametres }; });
  journal('info', `Propriétés de « ${z.nom} » modifiées.`);
  apresModification();
}
async function renommer(id) {
  if (!etat.projet) return;
  if (id) {
    const z = etat.projet.zones.find((x) => x.id === id);
    const v = await saisir('Renommer la zone', 'Nom de la zone', z.nom);
    if (v) { memoriser(`Renommage de « ${z.nom} »`); z.nom = v; apresModification({ invalider: false }); }
  } else {
    const v = await saisir('Renommer le projet', 'Nom du projet', etat.projet.nom);
    if (v) { memoriser('Renommage du projet'); etat.projet.nom = v; marquerModifie(); rendreTout(); }
  }
}
function dupliquerZone(id) {
  const z = etat.projet.zones.find((x) => x.id === id);
  if (!z) return;
  const { resultat, erreur, ...base } = z;
  const copie = Projet.nouvelleZone(etat.config, { ...base, nom: z.nom + ' (copie)', polygone: z.polygone ? z.polygone.map((p) => [...p]) : null, parametres: { ...(z.parametres || {}) } });
  memoriser(`Duplication de « ${z.nom} »`);
  etat.projet.zones.push(copie);
  etat.selection = { type: 'zone', id: copie.id };
  journal('info', `Zone « ${z.nom} » dupliquée.`);
  apresModification();
}
async function supprimerZone(id) {
  const z = etat.projet.zones.find((x) => x.id === id);
  if (!z) return;
  if (!(await confirmer(`Supprimer la zone « ${z.nom} » ?`, { titre: 'Supprimer la zone', ok: 'Supprimer' }))) return;
  memoriser(`Suppression de « ${z.nom} »`);
  etat.projet.zones = etat.projet.zones.filter((x) => x.id !== id);
  etat.selection = { type: 'zones', id: null };
  journal('info', `Zone « ${z.nom} » supprimée.`);
  apresModification();
}
async function modifierHypotheses() {
  if (!aProjet()) return;
  const avant = instantane();
  const h2 = await D.dialogueHypotheses(etat.projet.hypotheses, etat.config);
  if (!h2) return;
  memoriser('Paramètres radio du projet', avant);
  const changes = Object.keys(h2).filter((k) => h2[k] !== etat.projet.hypotheses[k]);
  Object.assign(etat.projet.hypotheses, h2);
  const touchees = etat.projet.zones.filter((z) => z.parametres && changes.some((k) => k in z.parametres));
  if (touchees.length && await confirmer(`${touchees.length} zone(s) ont leur propre valeur pour au moins un des paramètres modifiés. Les remplacer par la valeur du projet ?`, { titre: 'Paramètres propres aux zones', ok: 'Remplacer' })) {
    touchees.forEach((z) => changes.forEach((k) => { delete z.parametres[k]; }));
    journal('info', `${touchees.length} zone(s) reviennent à la valeur du projet.`);
  }
  journal('info', 'Paramètres radio du projet modifiés.');
  apresModification();
}
async function modifierComplements(type) {
  if (!aProjet()) return;
  const cout = type === 'couts', avant = instantane();
  const h2 = await D.dialogueHypotheses(etat.projet.hypotheses, etat.config, cout
    ? { groupes: D.GROUPES_COUTS, titre: 'Prix et exploitation', note: '' }
    : { groupes: D.GROUPES_FREQUENCES, titre: 'Spectre et réutilisation', note: '' });
  if (!h2) return;
  memoriser(cout ? 'Paramètres de coûts' : 'Paramètres de fréquences', avant);
  Object.assign(etat.projet.hypotheses, h2);
  journal('info', cout ? 'Paramètres de coûts modifiés.' : 'Paramètres de fréquences modifiés.');
  apresModification();
}
async function diagnostic() {
  let serveur = null;
  try { serveur = await appel('/api/diagnostic'); } catch { /* serveur arrêté : le dialogue le signale */ }
  D.aideDiagnostic(serveur, historique.passe.length);
}
async function comparerScenarios() {
  if (!aProjet()) return;
  const avant = instantane();
  const liste = await dialogueScenarios({ scenarios: etat.projet.scenarios || [], hypotheses: etat.projet.hypotheses,
    comparer: (sc) => appel('/api/projet/scenarios', { ...corpsProjet(etat.projet), scenarios: sc }) });
  if (JSON.stringify(liste) === JSON.stringify(etat.projet.scenarios || [])) return;
  memoriser('Scénarios', avant);
  etat.projet.scenarios = liste;
  marquerModifie(); majBoutons();
  journal('info', `Scénarios enregistrés dans le projet (${liste.length}).`);
}
async function validationTD() {
  try { D.dialogueValidation(await appel('/api/validation')); } catch (e) { journal('erreur', 'Cas de validation impossibles : ' + e.message); }
}

/* ============ Calcul ============ */
const corpsProjet = (p) => ({
  nom: p.nom, hypotheses: p.hypotheses,
  zones: p.zones.map((z) => ({ id: z.id, nom: z.nom, morphologie: z.morphologie, surface_km2: z.surface_km2, n_abonnes: z.n_abonnes, penetration_db: z.penetration_db, parametres: z.parametres || {} })),
  scenarios: p.scenarios || [],
});

async function calculerTout(raison = 'manuel') {
  if (!aProjet()) return;
  const p = etat.projet;
  if (!p.zones.length) { journal('warn', 'Aucune zone à dimensionner : ajoutez une zone d\'étude.'); return; }
  const id = ++etat.calculId;
  statut('Calcul en cours…');
  const corps = corpsProjet(p);
  let rep;
  try { rep = await appel('/api/projet/calculer', corps); } catch (e) { journal('erreur', 'Calcul impossible : ' + e.message); return; }
  if (id !== etat.calculId || etat.projet !== p) return;
  p.total = rep.total; p.couts = rep.couts || null; p.frequences = rep.frequences || null;
  etat.obsolete = false;
  rep.zones.forEach((r) => {
    const z = p.zones.find((x) => x.id === r.id);
    if (!z) return;
    z.resultat = r.ok ? r.res : null; z.erreur = r.ok ? null : r.erreur;
    if (!r.ok) { journal('erreur', `Zone « ${z.nom} » : ${r.erreur}`); return; }
    const res = r.res;
    journal('ok', `Zone « ${z.nom} » : ${entier(res.n_final)} sites (couverture ${entier(res.n_couv)}, capacité ${entier(res.n_cap)}), limité par la ${res.limitant}. Rayon ${fr(res.rayon_km, 3)} km.`);
    (res.avertissements || []).forEach((a) => journal('warn', `Zone « ${z.nom} » : ${a}`));
  });
  calculerSites();
  if (rep.total.n_zones_ok) journal('ok', `Calcul terminé (${raison}) : ${entier(rep.total.n_final)} sites au total sur ${rep.total.n_zones_ok} zone(s).`);
  statut('Prêt');
  autosauvegarde(); majTitre(); rendreTout();
}

/* Zone sans contour (ex. fichier de TD : surface + abonnés seulement) : carré indicatif de même surface, posé sur la carte pour visualiser les sites. */
function calculerIndicatifs() {
  etat.indicatifs = {};
  const zones = etat.projet.zones;
  const reelles = zones.filter((z) => z.polygone && z.polygone.length);
  let lat0 = 14.772, lon0 = -17.275;   // région de Dakar, dans les terres (évite la mer)
  if (reelles.length) {
    const pts = reelles[0].polygone;
    lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length; lon0 = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  }
  let decalageKm = 0;
  zones.filter((z) => !z.polygone && z.resultat).forEach((z) => {
    const cote = Math.sqrt(Math.max(z.surface_km2, 0.001)), dLat = cote / 2 / 111.32, dLon = cote / 2 / (111.32 * Math.cos(lat0 * Math.PI / 180));
    const cLon = lon0 + decalageKm / (111.32 * Math.cos(lat0 * Math.PI / 180));
    etat.indicatifs[z.id] = [[lat0 - dLat, cLon - dLon], [lat0 - dLat, cLon + dLon], [lat0 + dLat, cLon + dLon], [lat0 + dLat, cLon - dLon]];
    decalageKm += cote + 2;
  });
}

function calculerSites() {
  etat.sites = {}; etat.listeSites = [];
  calculerIndicatifs();
  const codes = new Set();
  etat.projet.zones.forEach((z) => {
    if (!z.resultat) return;
    const n = z.resultat.n_final, code = codeZone(z.nom, codes);
    const poly = z.polygone || etat.indicatifs[z.id];
    if (!poly) return;
    if (n > MAX_SITES_ZONE) { journal('warn', `Zone « ${z.nom} » : ${entier(n)} sites, trop pour les positionner sur la carte (maximum ${entier(MAX_SITES_ZONE)}). Réduisez la zone.`); return; }
    const aire = Geo.aireKm2(poly);
    const pl = Geo.placerSites(poly, n, aire / n);
    const brut = pl.sites.map((s, i) => ({ lat: s[0], lon: s[1], hex: pl.hexagones[i] }));
    brut.sort((a, b) => (b.lat - a.lat) || (a.lon - b.lon));
    const m = etat.config.morphologies[z.morphologie];
    const liste = brut.map((s, i) => ({ ...s, id: `${code}-${String(i + 1).padStart(3, '0')}`, zoneId: z.id, zoneNom: z.nom, morphologie: m.libelle, secteurs: z.resultat.params.n_secteurs }));
    if (liste.length < n) journal('warn', `Zone « ${z.nom} » : ${liste.length} sites positionnés sur ${n} (zone trop étroite pour la grille).`);
    etat.sites[z.id] = liste; etat.listeSites.push(...liste);
  });
}

/* ============ Rendu ============ */
function rendreTout() {
  rendreArbre(); rendreAccueil(); rendreTables(); rendreCarte(); majTitre(); majBoutons();
}

function majBoutons() {
  const a = aProjet();
  $('#st-version').textContent = 'v' + String((etat.config || {}).version || '').split(' :')[0];
  const obsolete = a && etat.obsolete;
  $('#bandeau-calcul').hidden = !obsolete;
  $('#tables').classList.toggle('obsolete', !!obsolete);
  $$('.tb-btn.primaire').forEach((b) => { b.classList.toggle('a-calculer', !!obsolete); const s = b.querySelector('span'); if (s) s.textContent = obsolete ? 'Recalculer' : 'Calculer'; });
  const itRes = ongletsTables && ongletsTables.items.get('resultats');
  if (itRes) itRes.bouton.classList.toggle('obsolete', !!obsolete);
  $$('[data-histo]').forEach((b) => { b.disabled = !a || !(b.dataset.histo === 'annuler' ? historique.peutAnnuler() : historique.peutRetablir()); });
  $$('[data-requiert]').forEach((b) => {
    const r = b.dataset.requiert;
    b.disabled = r === 'projet' ? !a : r === 'zone' ? !zoneDetail() || !zoneDetail().resultat : false;
  });
}

function rendreCarte() {
  const c = etat.carte;
  if (!c || !c.prete || !etat.projet) return;
  c.dessinerZones(etat.projet.zones, etat.selection.type === 'zone' ? etat.selection.id : null, etat.indicatifs || {});
  c.dessinerSites(etat.sites, etat.projet.zones);
  c.majLegende(etat.config.morphologies, new Set(etat.projet.zones.filter((z) => z.polygone || (etat.indicatifs || {})[z.id]).map((z) => z.morphologie)));
  if (Object.keys(etat.indicatifs || {}).length && etat.indicatifsVus !== Object.keys(etat.indicatifs).join()) {
    etat.indicatifsVus = Object.keys(etat.indicatifs).join(); c.toutVoir();
    journal('info', 'Zone sans contour : un carré indicatif de même surface est affiché sur la carte. Dessinez ou importez le contour réel pour placer les sites au bon endroit.');
  }
}

/* ----- Explorateur ----- */
function rendreArbre() {
  const racine = vider($('#arbre'));
  const p = etat.projet;
  if (!p) {
    racine.append(h('div', { class: 'arbre-vide' }, h('p', null, 'Aucun projet ouvert.'),
      h('button', { class: 'btn primaire', type: 'button', onclick: nouveauProjet }, 'Nouveau projet'),
      h('button', { class: 'btn', type: 'button', onclick: ouvrirDepuisFichier }, 'Ouvrir…')));
    return;
  }
  const ligne = ({ cle, type, id, libelle, ico, couleur, badge, profondeur, enfants, titre, ouvertParDefaut, ajout }) => {
    const a_enfants = enfants !== undefined;
    const ouvert = a_enfants && etat.ouvert.has(cle);
    const sel = etat.selection.type === type && (etat.selection.id || null) === (id || null);
    const l = h('div', { class: 'arbre-ligne' + (sel ? ' choisi' : ''), style: { paddingLeft: (6 + profondeur * 14) + 'px' }, tabindex: '0', role: 'treeitem', title: titre || null,
      dataset: { type, id: id || '' }, onclick: () => { choisir(type, id); }, ondblclick: () => ouvrirNoeud(type, id), oncontextmenu: (e) => { e.preventDefault(); choisir(type, id); menuNoeud(e.clientX, e.clientY, type, id); } },
      h('span', { class: 'arbre-caret', onclick: (e) => { e.stopPropagation(); if (!a_enfants) return; etat.ouvert.has(cle) ? etat.ouvert.delete(cle) : etat.ouvert.add(cle); rendreArbre(); } }, a_enfants ? icone(ouvert ? 'bas' : 'droite', 12) : null),
      couleur ? h('span', { class: 'pastille', style: { background: couleur } }) : h('span', { class: 'arbre-ico' }, icone(ico || 'info', 14)),
      h('span', { class: 'arbre-libelle' }, libelle), badge !== undefined && badge !== null ? h('span', { class: 'arbre-badge' }, badge) : null,
      ajout ? h('button', { class: 'arbre-action', type: 'button', title: ajout, 'aria-label': ajout, onclick: (e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); menuNoeud(r.left, r.bottom + 2, 'zones'); } }, icone('plus', 12)) : null);
    racine.append(l);
    if (ouvert) enfants.forEach((e) => ligne({ ...e, profondeur: profondeur + 1 }));
  };
  const total = p.total;
  const nSites = etat.listeSites.length;
  ligne({ cle: 'projet', type: 'projet', libelle: p.nom, ico: 'dossier', profondeur: 0, badge: total ? entier(total.n_final) : null, titre: 'Projet', enfants: [
    { cle: 'zones', type: 'zones', libelle: 'Zones d\'étude', ico: 'carte', badge: String(p.zones.length), ajout: 'Nouvelle zone d\'étude', enfants: p.zones.map((z) => ({
      cle: 'z' + z.id, type: 'zone', id: z.id, libelle: z.nom + (z.parametres && Object.keys(z.parametres).length ? ' ●' : ''), couleur: etat.config.morphologies[z.morphologie].couleur,
      badge: z.erreur ? '!' : z.resultat ? entier(z.resultat.n_final) : '…',
      titre: `${etat.config.morphologies[z.morphologie].libelle} · ${fr(z.surface_km2, 2)} km²` + (z.parametres && Object.keys(z.parametres).length ? ` · ${Object.keys(z.parametres).length} paramètre(s) radio propre(s)` : '') })) },
    { cle: 'hyp', type: 'hypotheses', libelle: 'Paramètres radio', ico: 'reglages' },
    { cle: 'resultats', type: 'resultats', libelle: 'Résultats', ico: 'graphique', badge: total ? entier(total.n_final) : null, enfants: [
      { cle: 'r-synthese', type: 'res', id: 'resultats', libelle: 'Synthèse par zone', ico: 'graphique' },
      { cle: 'r-sites', type: 'res', id: 'sites', libelle: 'Sites', ico: 'site', badge: nSites ? entier(nSites) : null },
      { cle: 'r-bilan', type: 'res', id: 'bilan', libelle: 'Bilan de liaison', ico: 'graphique' },
      { cle: 'r-couv', type: 'res', id: 'couverture', libelle: 'Couverture', ico: 'graphique' },
      { cle: 'r-cap', type: 'res', id: 'capacite', libelle: 'Capacité', ico: 'graphique' },
      { cle: 'r-qos', type: 'res', id: 'qos', libelle: 'Qualité de service', ico: 'graphique' },
      { cle: 'r-couts', type: 'res', id: 'couts', libelle: 'Coûts', ico: 'graphique' },
      { cle: 'r-freq', type: 'res', id: 'frequences', libelle: 'Fréquences', ico: 'graphique' },
    ] },
  ] });
}

function choisir(type, id) {
  etat.selection = { type, id: id || null };
  if (type === 'res') ongletsTables.choisir(id);
  $$('.arbre-ligne').forEach((l) => l.classList.toggle('choisi', l.dataset.type === type && (l.dataset.id || '') === (id || '')));
  rendreTables(); rendreCarte(); majBoutons();
}
function ouvrirNoeud(type, id) {
  if (type === 'zone') proprietesZone(id);
  else if (type === 'hypotheses') modifierHypotheses();
  else if (type === 'projet') renommer(null);
}
function menuNoeud(x, y, type, id) {
  const sep = { sep: true };
  if (type === 'zone') {
    menuContextuel(x, y, [
      { label: 'Propriétés…', key: 'Alt+Entrée', action: () => proprietesZone(id) },
      { label: 'Paramètres radio de la zone…', action: () => proprietesZone(id, 'radio') },
      { label: 'Redéfinir la géométrie…', action: () => redefinirGeometrie(id) },
      { label: 'Zoom sur la zone', disabled: !(etat.projet.zones.find((z) => z.id === id) || {}).polygone, action: () => { montrerDoc('carte'); etat.carte.zoomZone(id); } },
      { label: 'Calculer', key: 'F5', action: () => calculerTout('manuel') }, sep,
      { label: 'Rapport PDF de la zone…', disabled: !(etat.projet.zones.find((z) => z.id === id) || {}).resultat, action: () => rapportPdf(id) },
      { label: 'Export Excel de la zone…', disabled: !(etat.projet.zones.find((z) => z.id === id) || {}).resultat, action: () => exporterExcelZone(id) }, sep,
      { label: 'Renommer', key: 'F2', action: () => renommer(id) }, { label: 'Dupliquer', action: () => dupliquerZone(id) },
      { label: 'Supprimer', key: 'Suppr', action: () => supprimerZone(id) }]);
  } else if (type === 'zones') {
    menuContextuel(x, y, [
      { label: 'Dessiner un polygone', action: () => dessinerZone('poly') }, { label: 'Dessiner un rectangle', action: () => dessinerZone('rect') },
      { label: 'Définir avec précision…', action: definirZonePrecise }, { label: 'Saisir une surface…', action: nouvelleZoneSaisie }]);
  } else if (type === 'hypotheses') {
    menuContextuel(x, y, [{ label: 'Modifier les paramètres radio…', action: modifierHypotheses }]);
  } else if (type === 'projet') {
    menuContextuel(x, y, [{ label: 'Renommer le projet', key: 'F2', action: () => renommer(null) }, { label: 'Enregistrer', key: 'Ctrl+S', action: () => enregistrer(false) },
      { label: 'Fermer le projet', action: fermerProjet }]);
  }
}

/* ----- Accueil ----- */
function rendreAccueil() {
  const c = vider(noeudAccueil);
  const recents = Projet.Recents.liste();
  const carte = (ico, titre, texte, f) => h('button', { class: 'accueil-carte', type: 'button', onclick: f }, icone(ico, 26), h('strong', null, titre), h('span', null, texte));
  c.append(h('div', { class: 'accueil-contenu' },
    h('h1', null, 'Dimensionnement LTE'),
    h('p', { class: 'accueil-sous' }, 'Combien de sites, quelle capacité, quel spectre : du bilan de liaison au rapport.'),
    h('div', { class: 'accueil-cartes' },
      carte('nouveau', 'Nouveau projet', 'Définir des zones d\'étude et les paramètres radio.', nouveauProjet),
      carte('ouvrir', 'Ouvrir un projet', 'Reprendre un fichier .lte.json.', ouvrirDepuisFichier),
      carte('graphique', 'Exemple du cours', '50 km², 50 000 abonnés : 201 sites attendus.', ouvrirExemple)),
    h('h2', null, 'Projets récents'),
    recents.length ? h('ul', { class: 'accueil-recents' }, ...recents.map((r) => h('li', null,
      h('button', { class: 'lien', type: 'button', onclick: () => ouvrirRecent(r.id) }, r.nom),
      h('span', { class: 'discret' }, ` · ${r.zones} zone(s)${r.sites !== null ? ' · ' + entier(r.sites) + ' sites' : ''} · ${new Date(r.date).toLocaleString(locale())}`),
      h('button', { class: 'icone-btn', type: 'button', title: 'Retirer de la liste', onclick: () => { Projet.Recents.retirer(r.id); rendreAccueil(); } }, icone('fermer', 12)))))
      : h('p', { class: 'discret' }, 'Aucun projet récent dans ce navigateur.'),
    h('p', { class: 'accueil-pied' }, h('button', { class: 'lien', type: 'button', onclick: D.aidePerimetre }, 'Ce que fait (et ne fait pas) l\'outil'))));
}

/* ----- Tableaux ----- */
function rendreTables() {
  const p = etat.projet;
  const vide = (id, texte) => { const c = vider($('#t-' + id)); c.append(T.message(texte)); };
  const zones = p ? p.zones : [];
  if (!p) { ['resultats', 'sites', 'bilan', 'couverture', 'capacite', 'qos', 'couts', 'frequences'].forEach((i) => vide(i, 'Ouvrez ou créez un projet.')); ongletsTables.badge('sites', null); return; }
  const morph = etat.config.morphologies;
  const selId = etat.selection.type === 'zone' ? etat.selection.id : null;
  const contRes = vider($('#t-resultats'));
  const zSel = etat.selection.type === 'zone' ? p.zones.find((o) => o.id === etat.selection.id) : null;
  if (zSel && zSel.resultat && T.panneauConseils) { const pan = T.panneauConseils(zSel.resultat); if (pan) contRes.append(pan); }
  contRes.append(T.tableResultats(p, morph, selId, (id) => choisir('zone', id)));
  // sites
  const cont = vider($('#t-sites'));
  const barre = h('div', { class: 'tableau-barre' });
  const filtre = h('select', { 'aria-label': 'Filtrer par zone', onchange: (e) => { etat.filtreSites = e.target.value; rendreTables(); } },
    h('option', { value: 'toutes' }, 'Toutes les zones'), ...zones.filter((z) => etat.sites[z.id]).map((z) => h('option', { value: z.id }, z.nom)));
  filtre.value = etat.sites[etat.filtreSites] ? etat.filtreSites : 'toutes';
  if (filtre.value === 'toutes') etat.filtreSites = 'toutes';
  const liste = filtre.value === 'toutes' ? etat.listeSites : (etat.sites[filtre.value] || []);
  barre.append(filtre, h('span', { class: 'discret' }, `${entier(liste.length)} site(s) · positions indicatives`),
    h('span', { class: 'espace' }), h('button', { class: 'btn petit', type: 'button', disabled: !liste.length, onclick: exporterSites }, icone('telecharger', 14), 'Exporter CSV'));
  cont.append(barre, T.tableSites(liste, (id) => { montrerDoc('carte'); etat.carte.zoomSite(id); }));
  ongletsTables.badge('sites', etat.listeSites.length || null);
  ongletsTables.badge('resultats', p.total ? entier(p.total.n_final) : null);
  // détail
  const z = zoneDetail();
  const detail = (id, f) => {
    const c = vider($('#t-' + id));
    if (!z || !z.resultat) { c.append(T.message(zones.length ? 'Résultat indisponible : calcul en attente ou zone en erreur.' : 'Aucune zone d\'étude.')); return; }
    c.append(T.enTeteZone(z, morph), f(z.resultat));
  };
  detail('bilan', T.tableBilan); detail('couverture', T.tableCouverture); detail('capacite', T.tableCapacite); detail('qos', T.tableQos);
  const complement = (id, type, libelle, contenu) => vider($('#t-' + id)).append(
    h('div', { class: 'tableau-barre' }, h('button', { class: 'btn petit', type: 'button', onclick: () => modifierComplements(type) }, icone('reglages', 14), libelle)), contenu);
  complement('couts', 'couts', 'Modifier les prix…', T.tableCouts(p.couts, zones));
  complement('frequences', 'frequences', 'Modifier le spectre et le motif…', T.tableFrequences(p.frequences));
}

function exporterSites() {
  if (!etat.listeSites.length) { journal('warn', 'Aucun site à exporter.'); return; }
  const nom = (etat.projet.nom.replace(/[\\/:*?"<>|]+/g, '_')) + '_sites.csv';
  telecharger(nom, T.csvSites(etat.listeSites), 'text/csv;charset=utf-8');
  journal('ok', `Table des sites exportée : ${entier(etat.listeSites.length)} ligne(s).`);
}

/* ============ Graphiques et rapport ============ */
async function graphiques() {
  const z = zoneDetail();
  if (!z || !z.resultat) { journal('warn', 'Sélectionnez une zone calculée pour afficher ses graphiques.'); return; }
  try {
    if (typeof window.Chart === 'undefined') {   // bibliothèque absente (hors ligne) : ancienne fenêtre de graphiques
      const g = await appel('/api/graphiques', { ...z.resultat.params, autres_marges_db: z.resultat.autres_marges_db });
      D.dialogueGraphiques(g, z.nom);
      return;
    }
    montrerDoc('graphiques');
    await pageGraphes.afficher(z.id);
  } catch (e) { journal('erreur', 'Graphiques impossibles : ' + e.message); }
}
async function rapportProjetPdf() {
  if (!aProjet() || !etat.projet.total) { journal('warn', 'Calculez le projet avant de générer son rapport.'); return; }
  if (etat.obsolete) { journal('warn', 'Les résultats sont obsolètes : le rapport utilise les paramètres actuels, recalculés pour l\'occasion.'); }
  statut('Génération du rapport PDF du projet…');
  try {
    const blob = await appel('/api/projet/rapport', corpsProjet(etat.projet));
    telecharger(`rapport_${etat.projet.nom.replace(/[\\/:*?"<>|\s]+/g, '_')}.pdf`, blob, 'application/pdf');
    journal('ok', `Rapport PDF généré pour le projet « ${etat.projet.nom} ».`); statut('Prêt');
  } catch (e) { journal('erreur', 'Rapport PDF impossible : ' + e.message); }
}
async function exporterExcel() {
  if (!aProjet() || !etat.projet.total) { journal('warn', 'Calculez le projet avant de l\'exporter.'); return; }
  statut('Export Excel du projet…');
  try {
    const blob = await appel('/api/projet/excel', corpsProjet(etat.projet));
    telecharger(`${etat.projet.nom.replace(/[\\/:*?"<>|\s]+/g, '_')}.xlsx`, blob, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    journal('ok', `Projet « ${etat.projet.nom} » exporté vers Excel.`); statut('Prêt');
  } catch (e) { journal('erreur', 'Export Excel impossible : ' + e.message); }
}
/* Rapport et export d'une seule zone : même document que celui du projet, limité à cette zone. */
const nomFichier = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '_');
function corpsZone(z) {
  const c = corpsProjet(etat.projet);
  return { ...c, format: 'zone', nom: `${etat.projet.nom} : ${z.nom}`, zones: c.zones.filter((o) => o.id === z.id), scenarios: [] };
}
async function rapportPdf(id) {
  const z = typeof id === 'string' ? etat.projet.zones.find((o) => o.id === id) : zoneDetail();
  if (!z || !z.resultat) { journal('warn', 'Sélectionnez une zone calculée pour générer son rapport.'); return; }
  if (etat.obsolete) journal('warn', 'Les résultats sont obsolètes : le rapport utilise les paramètres actuels, recalculés pour l\'occasion.');
  statut('Génération du rapport PDF…');
  try {
    const blob = await appel('/api/projet/rapport', corpsZone(z));
    telecharger(`rapport_${nomFichier(etat.projet.nom)}_${nomFichier(z.nom)}.pdf`, blob, 'application/pdf');
    journal('ok', `Rapport PDF généré pour la zone « ${z.nom} ».`); statut('Prêt');
  } catch (e) { journal('erreur', 'Rapport PDF impossible : ' + e.message); }
}
async function exporterExcelZone(id) {
  const z = etat.projet.zones.find((o) => o.id === id);
  if (!z || !z.resultat) { journal('warn', 'Sélectionnez une zone calculée pour l\'exporter.'); return; }
  statut('Export Excel de la zone…');
  try {
    const blob = await appel('/api/projet/excel', corpsZone(z));
    telecharger(`${nomFichier(etat.projet.nom)}_${nomFichier(z.nom)}.xlsx`, blob, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    journal('ok', `Zone « ${z.nom} » exportée vers Excel.`); statut('Prêt');
  } catch (e) { journal('erreur', 'Export Excel impossible : ' + e.message); }
}

/* ============ Menus ============ */
function basculerPanneau(id) {
  const el = $('#' + id); el.hidden = !el.hidden;
  const sep = $('#sep-' + id); if (sep) sep.hidden = el.hidden;
  if (id === 'explorateur') {
    $('#rail-explorateur').hidden = !el.hidden;
    try { localStorage.setItem('lte.explorateur.ferme', el.hidden ? '1' : '0'); } catch { /* ignoré */ }
  }
  window.dispatchEvent(new Event('resize'));
  setTimeout(() => { if (etat.carte) etat.carte.invalider(); }, 50);
}
function initExplorateurRepliable() {
  const replier = $('#btn-replier-explorateur'), rail = $('#rail-explorateur');
  replier.append(icone('gauche', 14)); rail.append(icone('droite', 14));
  replier.addEventListener('click', () => basculerPanneau('explorateur'));
  rail.addEventListener('click', () => basculerPanneau('explorateur'));
  let ferme = false;
  try { ferme = localStorage.getItem('lte.explorateur.ferme') === '1'; } catch { /* ignoré */ }
  if (ferme) basculerPanneau('explorateur');
}
function basculerTheme() {
  const sombre = document.documentElement.dataset.theme !== 'sombre';
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair';
  try { localStorage.setItem('lte.theme', sombre ? 'sombre' : 'clair'); } catch { /* ignoré */ }
}
function appliquerLangue(l) {
  changerLangue(l);
  barreMenus($('#menubar'), definirMenus());
  construireBarreOutils();
  rendreTout();
  statut('Prêt');
}
function reinitialiserDisposition() {
  ['explorateur', 'tables', 'evenements'].forEach((id) => { $('#' + id).style.width = ''; $('#' + id).style.height = ''; $('#' + id).hidden = false; const s = $('#sep-' + id); if (s) s.hidden = false; });
  $('#rail-explorateur').hidden = true;
  try { localStorage.setItem('lte.explorateur.ferme', '0'); } catch { /* ignoré */ }
  Object.keys(localStorage).filter((k) => k.startsWith('lte.dim.')).forEach((k) => localStorage.removeItem(k));
  window.dispatchEvent(new Event('resize'));
}

function definirMenus() {
  const bientot = (label, aide) => ({ label, disabled: true, aide: aide || 'Prévu à l\'étape suivante' });
  return [
    { label: 'Fichier', items: [
      { label: 'Nouveau projet', action: nouveauProjet },
      { label: 'Ouvrir…', key: 'Ctrl+O', action: ouvrirDepuisFichier },
      { label: 'Projets récents', disabled: () => !Projet.Recents.liste().length, sousmenu: () => Projet.Recents.liste().map((r) => ({ label: r.nom, action: () => ouvrirRecent(r.id) })) },
      { sep: true },
      { label: 'Enregistrer', key: 'Ctrl+S', disabled: () => !aProjet(), action: () => enregistrer(false) },
      { label: 'Enregistrer sous…', key: 'Ctrl+Maj+S', disabled: () => !aProjet(), action: () => enregistrer(true) },
      { sep: true },
      { label: 'Exemple du cours', action: ouvrirExemple },
      { label: 'Exporter la table des sites (CSV)…', disabled: () => !etat.listeSites.length, action: exporterSites },
      { sep: true },
      { label: 'Fermer le projet', disabled: () => !aProjet(), action: fermerProjet },
    ] },
    { label: 'Édition', items: [
      { label: 'Annuler l\'action', key: 'Ctrl+Z', disabled: () => !aProjet() || !historique.peutAnnuler(), action: annuler },
      { label: 'Rétablir l\'action', key: 'Ctrl+Y', disabled: () => !aProjet() || !historique.peutRetablir(), action: retablir },
      { sep: true },
      { label: 'Renommer', key: 'F2', disabled: () => !aProjet(), action: () => renommer(etat.selection.type === 'zone' ? etat.selection.id : null) },
      { label: 'Propriétés…', key: 'Alt+Entrée', disabled: () => !aProjet() || !['zone', 'hypotheses'].includes(etat.selection.type), action: () => ouvrirNoeud(etat.selection.type, etat.selection.id) },
      { sep: true },
      { label: 'Redéfinir la géométrie…', disabled: () => !zoneSelectionnee(), action: () => redefinirGeometrie(etat.selection.id) },
      { label: 'Dupliquer la zone', disabled: () => !zoneSelectionnee(), action: () => dupliquerZone(etat.selection.id) },
      { label: 'Supprimer la zone', key: 'Suppr', disabled: () => !zoneSelectionnee(), action: () => supprimerZone(etat.selection.id) },
    ] },
    { label: 'Affichage', items: [
      { label: 'Explorateur', key: 'Ctrl+B', checked: () => !$('#explorateur').hidden, action: () => basculerPanneau('explorateur') },
      { label: 'Tableaux', checked: () => !$('#tables').hidden, action: () => basculerPanneau('tables') },
      { label: 'Événements', checked: () => !$('#evenements').hidden, action: () => basculerPanneau('evenements') },
      { sep: true },
      { label: 'Accueil', checked: () => ongletsDocs.actif === 'accueil', action: () => montrerDoc('accueil') },
      { label: 'Carte', disabled: () => !aProjet(), checked: () => ongletsDocs.actif === 'carte', action: () => montrerDoc('carte') },
      { label: 'Fond de carte : satellite', disabled: () => !aProjet(), checked: () => etat.carte && etat.carte.fond === 'sat', action: () => { montrerDoc('carte'); etat.carte.choisirFond(etat.carte.fond === 'sat' ? 'plan' : 'sat'); } },
      { sep: true },
      { label: 'Langue', sousmenu: [
        { label: 'Français', checked: () => langueActive() === 'fr', action: () => appliquerLangue('fr') },
        { label: 'English', checked: () => langueActive() === 'en', action: () => appliquerLangue('en') }] },
      { label: 'Thème sombre', checked: () => document.documentElement.dataset.theme === 'sombre', action: basculerTheme },
      { label: 'Réinitialiser la disposition', action: reinitialiserDisposition },
    ] },
    { label: 'Dimensionnement', items: [
      { label: 'Nouvelle zone d\'étude', disabled: () => !aProjet(), sousmenu: [
        { label: 'Dessiner un polygone', action: () => dessinerZone('poly') },
        { label: 'Dessiner un rectangle', action: () => dessinerZone('rect') },
        { label: 'Définir avec précision…', aide: 'Lieu, coordonnées, cercle, sommets ou fichier GeoJSON / KML', action: definirZonePrecise },
        { label: 'Saisir une surface…', action: nouvelleZoneSaisie }] },
      { label: 'Paramètres radio du projet…', disabled: () => !aProjet(), action: modifierHypotheses },
      { sep: true },
      { label: 'Calculer tout', key: 'F5', disabled: () => !aProjet(), action: () => calculerTout('manuel') },
      { label: 'Calcul automatique', aide: 'Recalcule dès qu\'un paramètre change', checked: () => etat.autoCalcul, action: basculerAutoCalcul },
      { sep: true },
      { label: 'Couverture', disabled: () => !aProjet(), action: () => ongletsTables.choisir('couverture') },
      { label: 'Capacité', disabled: () => !aProjet(), action: () => ongletsTables.choisir('capacite') },
      { label: 'Coûts', disabled: () => !aProjet(), action: () => ongletsTables.choisir('couts') },
      { label: 'Répartition des fréquences', disabled: () => !aProjet(), action: () => ongletsTables.choisir('frequences') },
      { label: 'Qualité de service', disabled: () => !aProjet(), action: () => ongletsTables.choisir('qos') },
      { label: 'Comparer des scénarios…', disabled: () => !aProjet(), action: comparerScenarios },
      { sep: true },
      { label: 'Cas de validation du TD…', aide: 'Bilan de liaison et Erlang B du TD, recalculés et contrôlés', action: validationTD },
    ] },
    { label: 'Rapport', items: [
      { label: 'Graphiques d\'analyse…', disabled: () => !zoneDetail() || !zoneDetail().resultat, action: graphiques },
      { label: 'Rapport PDF de la zone…', disabled: () => !zoneDetail() || !zoneDetail().resultat, action: () => rapportPdf() },
      { label: 'Export Excel de la zone…', disabled: () => !zoneDetail() || !zoneDetail().resultat, action: () => zoneDetail() && exporterExcelZone(zoneDetail().id) },
      { sep: true },
      { label: 'Rapport PDF du projet…', disabled: () => !aProjet() || !etat.projet.total, action: rapportProjetPdf },
      { label: 'Export Excel du projet…', disabled: () => !aProjet() || !etat.projet.total, action: exporterExcel },
    ] },
    { label: 'Aide', items: [
      { label: 'Guide d\'utilisation', action: D.aideGuide }, { label: 'Périmètre de l\'outil', action: D.aidePerimetre },
      { label: 'Formules utilisées', action: D.aideFormules }, { label: 'Raccourcis clavier', action: D.aideRaccourcis }, { sep: true },
      { label: 'Diagnostic et nouveautés…', action: diagnostic },
      { label: 'À propos', action: () => D.aideAPropos(etat.config.version) },
    ] },
  ];
}

function construireBarreOutils() {
  const b = (ico, titre, f, { libelle, primaire, requiert, histo } = {}) => h('button', { class: 'tb-btn' + (primaire ? ' primaire' : ''), type: 'button', title: titre, 'aria-label': titre, onclick: f, dataset: { ...(requiert ? { requiert } : {}), ...(histo ? { histo } : {}) } }, icone(ico, 17), libelle ? h('span', null, libelle) : null);
  const sep = () => h('span', { class: 'tb-sep' });
  vider($('#toolbar')).append(
    b('nouveau', 'Nouveau projet', nouveauProjet), b('ouvrir', 'Ouvrir un projet (Ctrl+O)', ouvrirDepuisFichier), b('enregistrer', 'Enregistrer (Ctrl+S)', () => enregistrer(false), { requiert: 'projet' }),
    b('annuler', 'Annuler la dernière action (Ctrl+Z)', annuler, { histo: 'annuler' }), b('retablir', 'Rétablir l\'action annulée (Ctrl+Y)', retablir, { histo: 'retablir' }),
    sep(), b('polygone', 'Dessiner une zone (polygone)', () => dessinerZone('poly'), { requiert: 'projet' }), b('rectangle', 'Dessiner une zone (rectangle)', () => dessinerZone('rect'), { requiert: 'projet' }),
    sep(),
    b('reglages', 'Paramètres radio du projet', modifierHypotheses, { requiert: 'projet', libelle: 'Paramètres radio' }),
    b('calculer', 'Calculer tout (F5)', () => calculerTout('manuel'), { requiert: 'projet', primaire: true, libelle: 'Calculer' }), sep(),
    b('graphique', 'Graphiques d\'analyse de la zone', graphiques, { requiert: 'zone', libelle: 'Graphiques' }),
    h('span', { class: 'espace' }), b('langue', 'Langue / Language', () => appliquerLangue(langueActive() === 'fr' ? 'en' : 'fr'), { libelle: langueActive().toUpperCase() }),
    b('lune', 'Basculer le thème clair / sombre', basculerTheme));
}

/* ============ Clavier ============ */
function brancherClavier() {
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('.modale-fond')) return;
    const champ = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); enregistrer(e.shiftKey); }
    else if (ctrl && e.key.toLowerCase() === 'o') { e.preventDefault(); ouvrirDepuisFichier(); }
    else if (ctrl && e.key.toLowerCase() === 'b') { e.preventDefault(); basculerPanneau('explorateur'); }
    else if (ctrl && !champ && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); annuler(); }
    else if (ctrl && !champ && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); retablir(); }
    else if (e.key === 'F5') { e.preventDefault(); calculerTout('manuel'); }
    else if (e.key === 'Escape' && etat.carte && etat.carte.enDessin) { etat.carte.annuler(); etat.attente = null; statut('Dessin annulé.'); }
    else if (e.key === 'Enter' && etat.carte && etat.carte.mode === 'poly' && !champ) etat.carte.terminerPolygone();
    else if (champ) return;
    else if (e.key === 'F2' && aProjet()) { e.preventDefault(); renommer(zoneSelectionnee() ? etat.selection.id : null); }
    else if (e.key === 'Delete' && zoneSelectionnee()) { e.preventDefault(); supprimerZone(etat.selection.id); }
    else if (e.altKey && e.key === 'Enter' && aProjet()) { e.preventDefault(); ouvrirNoeud(etat.selection.type, etat.selection.id); }
  });
  window.addEventListener('beforeunload', (e) => { if (etat.modifie) { e.preventDefault(); e.returnValue = ''; } });
}

/* ============ Démarrage ============ */
async function init() {
  initLangue();
  try { const t = localStorage.getItem('lte.theme'); if (t) document.documentElement.dataset.theme = t; } catch { /* ignoré */ }
  try { etat.autoCalcul = localStorage.getItem('lte.autocalcul') === '1'; } catch { /* ignoré */ }
  try { etat.config = await appel('/api/config'); } catch (e) {
    $('#app').replaceChildren(h('div', { class: 'erreur-demarrage' }, h('h2', null, 'Serveur indisponible'), h('p', null, 'Lancez l\'application avec « python server.py » puis rechargez la page.'), h('p', { class: 'discret' }, e.message)));
    return;
  }
  barreMenus($('#menubar'), definirMenus());
  construireBarreOutils();
  separateur($('#sep-explorateur'), $('#explorateur'), { dir: 'v', min: 160, max: 600, cle: 'explorateur' });
  separateur($('#sep-tables'), $('#tables'), { dir: 'h', min: 90, max: 700, cle: 'tables' });
  separateur($('#sep-evenements'), $('#evenements'), { dir: 'h', min: 50, max: 400, cle: 'evenements' });
  initExplorateurRepliable();
  $('#btn-bandeau-calculer').addEventListener('click', () => calculerTout('manuel'));

  conteneurCarte = h('div', { class: 'carte-conteneur' });
  ongletsDocs = new Onglets($('#docs'), { surChangement: (id) => {
    if (id === 'carte' && etat.carte) { etat.carte.init(); rendreCarte(); setTimeout(() => etat.carte.invalider(), 50); }
  } });
  noeudGraphes = h('div', { class: 'graphes-conteneur' });
  pageGraphes = new PageGraphiques(noeudGraphes, { projet: () => etat.projet,
    donneesZone: (z) => appel('/api/graphiques', { ...z.resultat.params, autres_marges_db: z.resultat.autres_marges_db }) });
  noeudAccueil = h('div', { id: 'accueil', class: 'accueil' });
  ongletsDocs.ajouter('accueil', 'Accueil', noeudAccueil, { fermable: true });
  etat.carte = new Carte(conteneurCarte, {
    couleur: (z) => etat.config.morphologies[z.morphologie].couleur,
    surZoneDessinee: (ll) => { const a = etat.attente; etat.attente = null; ajouterZone({ polygone: ll, ...(a || {}) }, { sansDialogue: !!a }); },
    surZoneChoisie: (id) => choisir('zone', id),
    surCoordonnees: (lat, lon, zoom) => { if (lat !== null) $('#st-coord').textContent = `Lat ${lat.toFixed(5)}  Lon ${lon.toFixed(5)}`; $('#st-zoom').textContent = `Zoom ${zoom}`; },
    surMessage: (t, e) => statut(t, e),
  });
  ongletsTables = new Onglets($('#tables-onglets'));
  [['resultats', 'Résultats'], ['sites', 'Sites'], ['bilan', 'Bilan de liaison'], ['couverture', 'Couverture'], ['capacite', 'Capacité'], ['qos', 'Qualité de service'], ['couts', 'Coûts'], ['frequences', 'Fréquences']]
    .forEach(([id, l]) => ongletsTables.ajouter(id, l, h('div', { id: 't-' + id, class: 'tableau' })));

  $('#btn-effacer-ev').addEventListener('click', () => { etat.evenements = []; vider($('#evenements-corps tbody')); });
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest('.arbre-ligne, input, textarea')) e.preventDefault(); });
  brancherClavier();
  journal('info', 'Session démarrée.');
  rendreTout();
  statut('Prêt');
}
window.__app = { etat };   // exposé pour les tests de bout en bout
init();
