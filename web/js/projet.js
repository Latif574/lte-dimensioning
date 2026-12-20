/* Modèle du projet, enregistrement (.json) et projets récents. */
import { uid } from './util.js';

export const FORMAT = 'lte-dimensioning';
export const VERSION = 1;
const MAX_POINTS = 5000;

export function nouvelleZone(config, partiel = {}) {
  const base = config.zone;
  const morph = partiel.morphologie || base.morphologie;
  return {
    id: uid('z'), nom: base.nom, morphologie: morph,
    surface_km2: base.surface_km2, n_abonnes: base.n_abonnes,
    penetration_db: config.morphologies[morph].penetration_db,
    polygone: null, notes: '', parametres: {}, ...partiel,
  };
}

export function nouveauProjet(config, nom = 'Projet sans titre') {
  const maintenant = new Date().toISOString();
  return {
    format: FORMAT, version: VERSION, id: uid('p'), nom,
    creeLe: maintenant, modifieLe: maintenant,
    hypotheses: { ...config.hypotheses }, zones: [], scenarios: [],
  };
}

/* Cas de référence du cours : 50 km2, 50 000 abonnés -> 201 sites de couverture, 99 de capacité */
export function exemple(config) {
  const p = nouveauProjet(config, 'Exemple du cours');
  p.zones.push(nouvelleZone(config, {
    nom: 'Exemple (50 km²)', morphologie: 'dense_urbain', surface_km2: 50, n_abonnes: 50000, penetration_db: 15,
  }));
  return p;
}

/* Sérialisation : les résultats ne sont jamais enregistrés (ils sont recalculés à l'ouverture). */
export function serialiser(p) {
  const { zones, total, couts, frequences, ...reste } = p;
  const copie = { ...reste, modifieLe: new Date().toISOString(),
    zones: zones.map(({ resultat, erreur, ...z }) => z) };
  return JSON.stringify(copie, null, 2);
}

/* Scénarios : seuls des nombres finis, sur des clés d'hypothèses connues. */
function nettoyerScenarios(liste, config) {
  if (!Array.isArray(liste)) return [];
  return liste.slice(0, 6).filter((s) => s && typeof s === 'object').map((s, i) => {
    const hyp = {};
    if (s.hypotheses && typeof s.hypotheses === 'object') {
      for (const cle of Object.keys(config.hypotheses)) if (typeof s.hypotheses[cle] === 'number' && isFinite(s.hypotheses[cle])) hyp[cle] = s.hypotheses[cle];
    }
    const sortie = { nom: typeof s.nom === 'string' && s.nom.trim() ? s.nom.trim().slice(0, 40) : `Scénario ${i + 1}`, hypotheses: hyp };
    if (typeof s.croissance_abonnes_pct === 'number' && isFinite(s.croissance_abonnes_pct) && s.croissance_abonnes_pct > -100) sortie.croissance_abonnes_pct = s.croissance_abonnes_pct;
    return sortie;
  });
}

const nombre = (v, defaut) => (typeof v === 'number' && isFinite(v) ? v : defaut);

export function charger(texte, config) {
  let o;
  try { o = JSON.parse(texte); } catch { throw new Error('Ce fichier n\'est pas un projet valide (JSON illisible).'); }
  if (!o || o.format !== FORMAT) throw new Error('Ce fichier n\'est pas un projet de cet outil.');
  if (!Number.isInteger(o.version) || o.version > VERSION) {
    throw new Error('Ce projet a été créé avec une version plus récente de l\'outil.');
  }
  const p = nouveauProjet(config, typeof o.nom === 'string' && o.nom.trim() ? o.nom.trim().slice(0, 80) : 'Projet sans titre');
  if (typeof o.id === 'string') p.id = o.id.slice(0, 40);
  if (typeof o.creeLe === 'string') p.creeLe = o.creeLe;
  if (o.hypotheses && typeof o.hypotheses === 'object') {
    for (const cle of Object.keys(config.hypotheses)) {
      if (typeof o.hypotheses[cle] === 'number' && isFinite(o.hypotheses[cle])) p.hypotheses[cle] = o.hypotheses[cle];
    }
  }
  const zones = Array.isArray(o.zones) ? o.zones.slice(0, 50) : [];
  zones.forEach((z, i) => {
    if (!z || typeof z !== 'object') return;
    const morph = config.morphologies[z.morphologie] ? z.morphologie : config.zone.morphologie;
    const zone = nouvelleZone(config, { morphologie: morph });
    zone.id = typeof z.id === 'string' && z.id ? z.id.slice(0, 40) : zone.id;
    zone.nom = typeof z.nom === 'string' && z.nom.trim() ? z.nom.trim().slice(0, 80) : `Zone ${i + 1}`;
    zone.surface_km2 = nombre(z.surface_km2, config.zone.surface_km2);
    zone.n_abonnes = Math.round(nombre(z.n_abonnes, config.zone.n_abonnes));
    zone.penetration_db = nombre(z.penetration_db, config.morphologies[morph].penetration_db);
    zone.notes = typeof z.notes === 'string' ? z.notes.slice(0, 2000) : '';
    zone.parametres = {};
    if (z.parametres && typeof z.parametres === 'object') {
      for (const cle of (config.surchargeables || [])) {
        if (typeof z.parametres[cle] === 'number' && isFinite(z.parametres[cle])) zone.parametres[cle] = z.parametres[cle];
      }
    }
    if (Array.isArray(z.polygone) && z.polygone.length >= 3 && z.polygone.length <= MAX_POINTS
        && z.polygone.every((pt) => Array.isArray(pt) && pt.length === 2 && isFinite(pt[0]) && isFinite(pt[1])
          && Math.abs(pt[0]) <= 90 && Math.abs(pt[1]) <= 180)) {
      zone.polygone = z.polygone.map((pt) => [Number(pt[0]), Number(pt[1])]);
    }
    p.zones.push(zone);
  });
  p.scenarios = nettoyerScenarios(o.scenarios, config);
  return p;
}

/* ---------- Fichiers ---------- */
const TYPES = [{ description: 'Projet de dimensionnement LTE', accept: { 'application/json': ['.json'] } }];
export const nomFichier = (p) => `${p.nom.replace(/[\\/:*?"<>|]+/g, '_')}.lte.json`;

export async function ouvrirFichier() {
  if (window.showOpenFilePicker) {
    try {
      const [handle] = await window.showOpenFilePicker({ types: TYPES });
      const f = await handle.getFile();
      return { texte: await f.text(), handle };
    } catch (e) { if (e.name === 'AbortError') return null; throw e; }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = async () => {
      const f = input.files[0];
      resolve(f ? { texte: await f.text(), handle: null } : null);
    };
    input.click();
  });
}

/* Renvoie { handle } ou null si annulé ; { telecharge:true } en repli (téléchargement). */
export async function ecrireFichier(p, handle, { sous = false } = {}) {
  const texte = serialiser(p);
  if (window.showSaveFilePicker) {
    try {
      if (!handle || sous) handle = await window.showSaveFilePicker({ suggestedName: nomFichier(p), types: TYPES });
      const w = await handle.createWritable();
      await w.write(texte); await w.close();
      return { handle };
    } catch (e) { if (e.name === 'AbortError') return null; throw e; }
  }
  const { telecharger } = await import('./util.js');
  telecharger(nomFichier(p), texte, 'application/json');
  return { handle: null, telecharge: true };
}

/* ---------- Projets récents (stockage du navigateur) ---------- */
const CLE_LISTE = 'lte.recents';
export const Recents = {
  liste() { try { return JSON.parse(localStorage.getItem(CLE_LISTE)) || []; } catch { return []; } },
  sauvegarder(p, nSites) {
    try {
      localStorage.setItem('lte.p.' + p.id, serialiser(p));
      const l = this.liste().filter((r) => r.id !== p.id);
      l.unshift({ id: p.id, nom: p.nom, date: new Date().toISOString(), zones: p.zones.length, sites: nSites ?? null });
      const gardes = l.slice(0, 8);
      l.slice(8).forEach((r) => localStorage.removeItem('lte.p.' + r.id));
      localStorage.setItem(CLE_LISTE, JSON.stringify(gardes));
    } catch { /* stockage plein ou interdit : sans conséquence */ }
  },
  lire(id) { try { return localStorage.getItem('lte.p.' + id); } catch { return null; } },
  retirer(id) {
    try {
      localStorage.removeItem('lte.p.' + id);
      localStorage.setItem(CLE_LISTE, JSON.stringify(this.liste().filter((r) => r.id !== id)));
    } catch { /* ignoré */ }
  },
};
