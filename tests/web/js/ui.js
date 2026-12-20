/* Composants d'interface : menus, menu contextuel, boîtes de dialogue, onglets, séparateurs. */
import { h, icone, vider, $, $$ } from './util.js';

/* ---------- Menus ---------- */
let menuOuvert = null;   // { fermer }
let ecouteursMenus = false;

export function fermerMenus() { if (menuOuvert) { menuOuvert.fermer(); menuOuvert = null; } }

function evaluer(v) { return typeof v === 'function' ? v() : v; }

function construireListe(items, apresAction) {
  const liste = h('div', { class: 'menu-liste', role: 'menu' });
  items.forEach((it) => {
    if (it.sep) { liste.append(h('div', { class: 'menu-sep', role: 'separator' })); return; }
    const desactive = !!evaluer(it.disabled);
    const coche = evaluer(it.checked);
    const ligne = h('div', {
      class: 'menu-item' + (desactive ? ' desactive' : ''), role: 'menuitem',
      title: it.aide || null,
      onclick: (e) => {
        e.stopPropagation();
        if (desactive || it.sousmenu) return;
        apresAction();
        if (it.action) it.action();
      },
    },
      h('span', { class: 'menu-coche' }, coche ? '✓' : ''),
      h('span', { class: 'menu-label' }, it.label),
      h('span', { class: 'menu-raccourci' }, it.key || (it.sousmenu ? '▸' : '')),
    );
    const sm = typeof it.sousmenu === 'function' ? it.sousmenu() : it.sousmenu;
    if (sm && !desactive) {
      const sous = construireListe(sm, apresAction);
      sous.classList.add('sous');
      ligne.append(sous);
      ligne.classList.add('a-sousmenu');
    }
    liste.append(ligne);
  });
  return liste;
}

export function barreMenus(conteneur, menus) {
  vider(conteneur);
  const boutons = [];
  const fermer = () => {
    boutons.forEach((b) => { b.classList.remove('ouvert'); const l = $('.menu-liste', b); if (l) l.remove(); });
    menuOuvert = null;
  };
  const ouvrir = (b, m) => {
    fermer();
    b.classList.add('ouvert');
    b.append(construireListe(m.items, fermerMenus));
    menuOuvert = { fermer };
  };
  menus.forEach((m) => {
    const b = h('div', { class: 'menu-bouton', tabindex: '0', role: 'menuitem' }, h('span', null, m.label));
    b.addEventListener('mousedown', (e) => {
      if (e.target.closest('.menu-liste')) return;
      e.preventDefault();
      if (b.classList.contains('ouvert')) fermer(); else ouvrir(b, m);
    });
    b.addEventListener('mouseenter', () => { if (menuOuvert && !b.classList.contains('ouvert')) ouvrir(b, m); });
    boutons.push(b);
    conteneur.append(b);
  });
  if (!ecouteursMenus) {
    ecouteursMenus = true;
    document.addEventListener('mousedown', (e) => { if (menuOuvert && !e.target.closest('.menu-bouton, .menu-contextuel')) fermerMenus(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerMenus(); });
    window.addEventListener('blur', fermerMenus);
  }
}

export function menuContextuel(x, y, items) {
  fermerMenus();
  const racine = h('div', { class: 'menu-contextuel' });
  const fermer = () => { racine.remove(); menuOuvert = null; };
  racine.append(construireListe(items, fermerMenus));
  document.body.append(racine);
  const r = racine.getBoundingClientRect();
  racine.style.left = Math.max(4, Math.min(x, window.innerWidth - r.width - 4)) + 'px';
  racine.style.top = Math.max(4, Math.min(y, window.innerHeight - r.height - 4)) + 'px';
  menuOuvert = { fermer };
}

/* ---------- Boîtes de dialogue ---------- */
export function modale({ titre, contenu, boutons = [], large = false, surFermeture }) {
  const fond = h('div', { class: 'modale-fond' });
  const fenetre = h('div', { class: 'modale' + (large ? ' large' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': titre });
  const fermer = (valeur) => {
    fond.remove();
    document.removeEventListener('keydown', cle, true);
    if (surFermeture) surFermeture(valeur);
  };
  const barre = h('div', { class: 'modale-boutons' });
  boutons.forEach((b) => {
    barre.append(h('button', {
      class: 'btn' + (b.primaire ? ' primaire' : ''), type: 'button', 'data-role': b.primaire ? 'ok' : 'autre',
      onclick: () => { const r = b.action ? b.action() : undefined; if (r !== false) fermer(b.valeur); },
    }, b.label));
  });
  function cle(e) {
    if (!fond.isConnected) return;
    const dernier = $$('.modale-fond').pop();
    if (dernier !== fond) return;
    if (e.key === 'Escape') { e.stopPropagation(); fermer(undefined); }
    else if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON' && !e.target.dataset.pasEntree) {
      const ok = $('[data-role=ok]', fenetre);
      if (ok) { e.preventDefault(); ok.click(); }
    }
  }
  document.addEventListener('keydown', cle, true);
  fenetre.append(
    h('div', { class: 'modale-titre' }, h('span', null, titre), h('button', { class: 'icone-btn', type: 'button', title: 'Fermer', onclick: () => fermer(undefined) }, icone('fermer'))),
    h('div', { class: 'modale-corps' }, contenu),
    boutons.length ? barre : null,
  );
  fond.append(fenetre);
  document.body.append(fond);
  const premier = $('input, select, textarea', fenetre);
  if (premier) { premier.focus(); if (premier.select) premier.select(); }
  return { fermer, element: fenetre };
}

export function confirmer(message, { titre = 'Confirmation', ok = 'OK', danger = false } = {}) {
  return new Promise((resolve) => {
    modale({
      titre, contenu: h('p', { class: 'modale-texte' }, message),
      boutons: [{ label: 'Annuler', valeur: false }, { label: ok, valeur: true, primaire: true }],
      surFermeture: (v) => resolve(v === true),
    });
  });
}

export function saisir(titre, etiquette, valeur = '') {
  return new Promise((resolve) => {
    const champ = h('input', { type: 'text', value: valeur, maxlength: '80', class: 'champ-large' });
    let resultat = null;
    modale({
      titre, contenu: h('label', { class: 'champ-ligne' }, h('span', null, etiquette), champ),
      boutons: [{ label: 'Annuler', valeur: false }, { label: 'OK', primaire: true, action: () => {
        const v = champ.value.trim(); if (!v) { champ.focus(); return false; } resultat = v; } }],
      surFermeture: () => resolve(resultat),
    });
  });
}

export function alerte(titre, message) {
  return new Promise((resolve) => modale({
    titre, contenu: h('p', { class: 'modale-texte' }, message),
    boutons: [{ label: 'Fermer', primaire: true }], surFermeture: () => resolve(),
  }));
}

/* ---------- Onglets ---------- */
export class Onglets {
  constructor(conteneur, { surChangement } = {}) {
    this.barre = h('div', { class: 'onglets-barre', role: 'tablist' });
    this.corps = h('div', { class: 'onglets-corps' });
    conteneur.append(this.barre, this.corps);
    this.items = new Map();
    this.actif = null;
    this.surChangement = surChangement;
  }
  ajouter(id, libelle, contenu, { fermable = false, surFermeture } = {}) {
    if (this.items.has(id)) return this.items.get(id);
    const badge = h('span', { class: 'onglet-badge', hidden: true });
    const bouton = h('div', { class: 'onglet', role: 'tab', tabindex: '0', dataset: { id }, onclick: () => this.choisir(id) },
      h('span', { class: 'onglet-libelle' }, libelle), badge,
      fermable ? h('button', { class: 'onglet-fermer', type: 'button', title: 'Fermer', onclick: (e) => { e.stopPropagation(); this.retirer(id); if (surFermeture) surFermeture(); } }, icone('fermer', 12)) : null);
    bouton.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') this.choisir(id); });
    contenu.classList.add('onglet-contenu'); contenu.hidden = true;
    this.barre.append(bouton); this.corps.append(contenu);
    const item = { id, bouton, contenu, badge };
    this.items.set(id, item);
    if (!this.actif) this.choisir(id);
    return item;
  }
  choisir(id) {
    const cible = this.items.get(id);
    if (!cible) return;
    this.items.forEach((it) => { const a = it.id === id; it.bouton.classList.toggle('actif', a); it.bouton.setAttribute('aria-selected', a); it.contenu.hidden = !a; });
    this.actif = id;
    if (this.surChangement) this.surChangement(id);
  }
  retirer(id) {
    const it = this.items.get(id);
    if (!it) return;
    it.bouton.remove(); it.contenu.remove(); this.items.delete(id);
    if (this.actif === id) { this.actif = null; const premier = this.items.keys().next().value; if (premier) this.choisir(premier); }
  }
  badge(id, texte) {
    const it = this.items.get(id);
    if (!it) return;
    it.badge.textContent = texte === null || texte === undefined ? '' : String(texte);
    it.badge.hidden = texte === null || texte === undefined || texte === '';
  }
  a(id) { return this.items.has(id); }
}

/* ---------- Séparateurs redimensionnables ---------- */
/* dir 'v' : poignée verticale, règle la LARGEUR de cible (poignée à sa droite).
   dir 'h' : poignée horizontale, règle la HAUTEUR de cible (poignée à son bord haut : tirer vers le haut agrandit). */
export function separateur(poignee, cible, { dir, min = 60, max = 900, cle } = {}) {
  const propriete = dir === 'v' ? 'width' : 'height';
  if (cle) {
    const v = parseInt(localStorage.getItem('lte.dim.' + cle), 10);
    if (v >= min && v <= max) cible.style[propriete] = v + 'px';
  }
  poignee.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const debut = dir === 'v' ? e.clientX : e.clientY;
    const taille0 = cible.getBoundingClientRect()[propriete];
    document.body.classList.add('redimension-' + dir);
    const bouge = (ev) => {
      const delta = (dir === 'v' ? ev.clientX : ev.clientY) - debut;
      const t = Math.max(min, Math.min(max, dir === 'v' ? taille0 + delta : taille0 - delta));
      cible.style[propriete] = t + 'px';
    };
    const fin = () => {
      document.removeEventListener('mousemove', bouge); document.removeEventListener('mouseup', fin);
      document.body.classList.remove('redimension-' + dir);
      if (cle) localStorage.setItem('lte.dim.' + cle, String(Math.round(cible.getBoundingClientRect()[propriete])));
      window.dispatchEvent(new Event('resize'));
    };
    document.addEventListener('mousemove', bouge); document.addEventListener('mouseup', fin);
  });
}
