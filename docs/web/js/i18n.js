/* Langue de l'interface (français / anglais) : traduction des textes affichés, sans toucher au code des écrans.
   Le français est la langue source ; l'anglais est obtenu par dictionnaire (textes fixes) et par motifs (textes composés). */
import { DICT, PATTERNS } from './i18n-en.js';

const CLE = 'lte.langue';
const IGNORES = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']);
const ATTRIBUTS = ['title', 'aria-label', 'placeholder'];
let langue = 'fr';

export const langueActive = () => langue;
export const locale = () => (langue === 'en' ? 'en-GB' : 'fr-FR');

/* Français -> anglais (renvoie le texte inchangé s'il n'y a pas de traduction). */
export function traduire(texte) {
  if (typeof texte !== 'string' || !/[A-Za-zÀ-ÿ]/.test(texte)) return texte;
  const m = texte.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const cle = m[2].replace(/\s+/g, ' ');
  if (!cle) return texte;
  if (Object.prototype.hasOwnProperty.call(DICT, cle)) return m[1] + DICT[cle] + m[3];
  for (const [re, f] of PATTERNS) {
    const g = cle.match(re);
    if (g) return m[1] + f(g, traduire) + m[3];
  }
  return texte;
}

/* Traduit si la langue active est l'anglais (pour les textes dessinés hors du DOM, ex. graphiques). */
export const tr = (texte) => (langue === 'en' ? traduire(texte) : texte);

const noeuds = new WeakMap();    // Text -> { fr, en }
const attributs = new WeakMap(); // Element -> { nom: { fr, en } }

function appliquerTexte(n) {
  const v = n.nodeValue;
  if (!v || !/[A-Za-zÀ-ÿ]/.test(v)) return;
  const rec = noeuds.get(n);
  if (rec && (v === rec.fr || v === rec.en)) {
    const cible = langue === 'en' ? rec.en : rec.fr;
    if (v !== cible) n.nodeValue = cible;
    return;
  }
  const en = traduire(v);
  noeuds.set(n, { fr: v, en });
  if (langue === 'en' && en !== v) n.nodeValue = en;
}

function appliquerAttribut(el, nom) {
  const v = el.getAttribute(nom);
  if (!v) return;
  const tous = attributs.get(el) || {};
  const rec = tous[nom];
  if (rec && (v === rec.fr || v === rec.en)) {
    const cible = langue === 'en' ? rec.en : rec.fr;
    if (v !== cible) el.setAttribute(nom, cible);
    return;
  }
  const en = traduire(v);
  tous[nom] = { fr: v, en };
  attributs.set(el, tous);
  if (langue === 'en' && en !== v) el.setAttribute(nom, en);
}

function parcourir(racine) {
  if (racine.nodeType === 3) {
    if (racine.parentNode && !IGNORES.has(racine.parentNode.tagName)) appliquerTexte(racine);
    return;
  }
  if (racine.nodeType !== 1 || IGNORES.has(racine.tagName)) return;
  ATTRIBUTS.forEach((a) => { if (racine.hasAttribute(a)) appliquerAttribut(racine, a); });
  racine.childNodes.forEach(parcourir);
}

let observateur = null;
function observer() {
  if (observateur || typeof MutationObserver === 'undefined') return;
  observateur = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'childList') m.addedNodes.forEach(parcourir);
      else if (m.type === 'characterData') parcourir(m.target);
      else if (m.type === 'attributes') appliquerAttribut(m.target, m.attributeName);
    }
  });
  observateur.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTS });
}

export function changerLangue(l) {
  langue = l === 'en' ? 'en' : 'fr';
  try { localStorage.setItem(CLE, langue); } catch { /* ignoré */ }
  document.documentElement.lang = langue;
  parcourir(document.documentElement);
}

export function initLangue() {
  try { const v = localStorage.getItem(CLE); if (v === 'en' || v === 'fr') langue = v; } catch { /* ignoré */ }
  document.documentElement.lang = langue;
  parcourir(document.documentElement);
  observer();
}
