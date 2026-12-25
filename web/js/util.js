/* Utilitaires partagés : DOM, formats, icônes, fichiers. */
import { locale } from './i18n.js';

export const $ = (sel, racine = document) => racine.querySelector(sel);
export const $$ = (sel, racine = document) => Array.from(racine.querySelectorAll(sel));

/* h('div', {class:'a', onclick: f, dataset:{x:1}}, 'texte', autreNoeud) : création de nœuds sans innerHTML */
/* Ligne de formulaire « libellé + champ ». Ce n'est volontairement pas un <label> englobant : sinon un clic n'importe où dans la ligne
   (à côté du champ, sur l'unité, dans le vide) activerait le champ. Seul un clic sur le champ lui-même l'active. */
export function ligneForm(attrs, lib, ...ctrls) {
  const zone = h('span', { class: 'form-ctrl' }, ...ctrls);
  const libelle = h('span', { class: 'form-lib' }, ...(Array.isArray(lib) ? lib : [lib]));
  const champ = zone.querySelector('input, select, textarea');
  if (champ && !champ.hasAttribute('aria-label')) champ.setAttribute('aria-label', libelle.textContent.trim());
  return h('div', { class: 'form-ligne', ...(attrs || {}) }, libelle, zone);
}

export function h(tag, attrs, ...enfants) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'value') n.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'readOnly' || k === 'hidden') n[k] = !!v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  ajouter(n, enfants);
  return n;
}
export function ajouter(parent, enfants) {
  for (const e of enfants.flat(Infinity)) {
    if (e === null || e === undefined || e === false) continue;
    parent.append(e.nodeType ? e : document.createTextNode(String(e)));
  }
  return parent;
}
export function vider(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }

export function fr(x, n = 2) {
  if (x === null || x === undefined || !isFinite(x)) return '-';
  return Number(x).toLocaleString(locale(), { minimumFractionDigits: n, maximumFractionDigits: n });
}
export const entier = (x) => (x === null || x === undefined ? '-' : Number(x).toLocaleString(locale(), { maximumFractionDigits: 0 }));

let compteur = 0;
export const uid = (prefixe = 'id') => `${prefixe}${Date.now().toString(36)}${(compteur++).toString(36)}`;

export function debounce(f, ms) {
  let t = null;
  return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); };
}

export function telecharger(nom, contenu, type = 'application/octet-stream') {
  const blob = contenu instanceof Blob ? contenu : new Blob([contenu], { type });
  const a = h('a', { href: URL.createObjectURL(blob), download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const sansAccents = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* Icônes : tracés 24x24 (style trait) */
const TRACES = {
  nouveau: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M12 12v6 M9 15h6',
  ouvrir: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  annuler: 'M9 14L4 9l5-5 M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  retablir: 'M15 14l5-5-5-5 M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  enregistrer: 'M5 3h11l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M7 3v5h8V3 M7 21v-7h10v7',
  polygone: 'M12 3l8 5v8l-8 5-8-5V8z',
  rectangle: 'M4 6h16v12H4z',
  calculer: 'M7 4l13 8-13 8z',
  graphique: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
  pdf: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 13h6 M9 17h6',
  telecharger: 'M12 4v11 M7 11l5 5 5-5 M5 20h14',
  supprimer: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6',
  copier: 'M9 9h10v11H9z M5 15V4h10',
  modifier: 'M4 20h4L19 9l-4-4L4 16z M13 7l4 4',
  reglages: 'M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 5v4 M8 15v4',
  carte: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z M9 4v14 M15 6v14',
  couches: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5',
  soleil: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5L19 19 M5 19l1.5-1.5 M17.5 6.5L19 5',
  lune: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
  fermer: 'M6 6l12 12 M18 6L6 18',
  droite: 'M9 6l6 6-6 6',
  gauche: 'M15 6l-6 6 6 6',
  plus: 'M12 5v14 M5 12h14',
  bas: 'M6 9l6 6 6-6',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 11v6 M12 7.5v.5',
  alerte: 'M12 3l10 18H2z M12 10v5 M12 18v.5',
  ok: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M8 12l3 3 5-6',
  erreur: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M9 9l6 6 M15 9l-6 6',
  loupe: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M21 21l-5-5',
  etendue: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
  dossier: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  site: 'M12 20v-9 M7 6a7 7 0 0 1 10 0 M9.5 8.5a3.5 3.5 0 0 1 5 0 M12 11a1 1 0 1 0 0-.01',
  langue: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
  rouage: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 8.5 4 8l-1 3 2 1v2l-2 1 1 3 2-.5 1.5 1.5-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z',
  ampoule: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8v.3h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3z',
};
export function icone(nom, taille = 16) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', taille); svg.setAttribute('height', taille);
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', TRACES[nom] || TRACES.info);
  svg.append(p);
  svg.classList.add('ico');
  return svg;
}
