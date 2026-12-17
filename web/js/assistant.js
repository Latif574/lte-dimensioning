/* Assistant « Nouveau projet » en deux étapes :
   1) nom du projet, première zone et choix de la façon de la définir (liste à choisir) ;
   2) fenêtre de saisie des valeurs du mode choisi. « Retour » ramène à l'étape 1 sans perdre la saisie. */
import { h } from './util.js';
import { modale } from './ui.js';
import { construirePanneau } from './geometrie.js';

/* [identifiant d'onglet, titre, explication] */
export const MODES_ZONE = [
  ['lieu', 'Un lieu (commune, quartier, département)', 'Limites administratives exactes, d\'après OpenStreetMap.'],
  ['rect', 'Un rectangle', 'Coin sud-ouest et coin nord-est en degrés décimaux.'],
  ['cercle', 'Un cercle', 'Un centre et un rayon en kilomètres.'],
  ['sommets', 'Une liste de sommets', 'Coordonnées latitude, longitude saisies ou collées depuis un tableur.'],
  ['fichier', 'Un fichier GeoJSON ou KML', 'Importer un ou plusieurs contours existants.'],
  ['dessin', 'Dessiner sur la carte', 'Tracer un polygone ou un rectangle à la souris, après la création du projet.'],
  ['surface', 'Une surface seule', 'Saisir seulement des km², sans position sur la carte.'],
  ['plustard', 'Plus tard', 'Créer le projet sans zone et en ajouter ensuite.'],
];

export function dialogueNouveauProjet(config) {
  const nom = h('input', { type: 'text', id: 'np-nom', value: 'Nouveau projet', maxlength: '80' });
  const znom = h('input', { type: 'text', id: 'np-znom', value: 'Zone 1', maxlength: '80' });
  const morph = h('select', { id: 'np-morph' }, ...Object.entries(config.morphologies).map(([k, m]) => h('option', { value: k }, m.libelle)));
  morph.value = config.zone.morphologie;
  const abonnes = h('input', { type: 'number', id: 'np-abo', value: config.zone.n_abonnes, min: '1', step: '1' });
  const panneau = construirePanneau({ avecDessin: true, avecSurface: true, avecPlusTard: true, onglet: 'lieu', sansOnglets: true });
  const ligne = (lib, ctrl) => h('label', { class: 'form-ligne' }, h('span', { class: 'form-lib' }, lib), h('span', { class: 'form-ctrl' }, ctrl));

  let mode = 'lieu';
  const options = MODES_ZONE.map(([id, titre, aide]) => {
    const radio = h('input', { type: 'radio', name: 'np-mode', value: id, checked: id === mode });
    const el = h('label', { class: 'mode-option' + (id === mode ? ' choisi' : '') }, radio,
      h('span', null, h('span', { class: 'mode-titre' }, titre), h('span', { class: 'mode-aide' }, aide)));
    radio.addEventListener('change', () => {
      mode = id; panneau.onglets.choisir(id);
      options.forEach((o) => o.el.classList.toggle('choisi', o.id === id));
    });
    return { id, el, radio };
  });

  const etape1 = () => new Promise((resolve) => {
    const erreur = h('div', { class: 'erreur-form', role: 'alert' });
    modale({
      titre: 'Nouveau projet', large: true,
      contenu: h('div', { class: 'assistant' },
        h('div', { class: 'formulaire' }, ligne('Nom du projet', nom)),
        h('h4', null, 'Première zone d\'étude'),
        h('div', { class: 'formulaire' }, ligne('Nom de la zone', znom), ligne('Morphologie', morph), ligne('Abonnés', abonnes)),
        h('h4', null, 'Comment définir la zone ?'),
        h('div', { class: 'modes-liste', role: 'radiogroup' }, ...options.map((o) => o.el)), erreur),
      boutons: [{ label: 'Annuler', valeur: false }, { label: 'Suivant', primaire: true, valeur: 'suivant', action: () => {
        const a = Number(abonnes.value);
        try {
          if (!nom.value.trim()) throw new Error('Le nom du projet est obligatoire.');
          if (!(Number.isInteger(a) && a >= 1)) throw new Error('Le nombre d\'abonnés doit être un entier positif.');
          if (mode !== 'plustard' && !znom.value.trim()) throw new Error('Le nom de la zone est obligatoire.');
        } catch (e) { erreur.textContent = e.message; return false; }
      } }],
      surFermeture: (v) => resolve(v === 'suivant'),
    });
  });

  const etape2 = () => new Promise((resolve) => {
    const erreur = h('div', { class: 'erreur-form', role: 'alert' });
    const titreMode = (MODES_ZONE.find((m) => m[0] === mode) || [])[1];
    let resultat = null;
    modale({
      titre: 'Nouveau projet : définir la zone', large: true,
      contenu: h('div', { class: 'assistant' }, h('h4', null, titreMode), panneau.noeud, erreur),
      boutons: [{ label: 'Annuler', valeur: false }, { label: 'Retour', valeur: 'retour' }, { label: 'Créer le projet', primaire: true, valeur: 'creer', action: () => {
        try {
          const def = panneau.lire();
          resultat = { nom: nom.value.trim(), zone: { nom: znom.value.trim(), morphologie: morph.value, n_abonnes: Number(abonnes.value) }, definition: def };
        } catch (e) { erreur.textContent = e.message; return false; }
      } }],
      surFermeture: (v) => resolve(v === 'creer' ? resultat : (v === 'retour' ? 'retour' : null)),
    });
  });

  return (async () => {
    for (;;) {
      if (!(await etape1())) return null;
      const r = await etape2();
      if (r === 'retour') continue;
      return r;
    }
  })();
}
