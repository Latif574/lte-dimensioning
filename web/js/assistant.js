/* Assistant « Nouveau projet » en deux étapes :
   1) nom du projet, première zone et choix de la source de la zone (3 choix principaux, coordonnées en option) ;
      le dessin à la souris n'est pas proposé ici : il se fait sur la carte, avec ses outils polygone et rectangle ;
   2) fenêtre de saisie des valeurs du choix. « Retour » ramène à l'étape 1 sans perdre la saisie. */
import { h, $ } from './util.js';
import { modale } from './ui.js';
import { construirePanneau } from './geometrie.js';

/* [identifiant, onglet du panneau, titre, explication] */
export const MODES_ZONE = [
  ['lieu', 'lieu', 'Rechercher un lieu', 'Commune, quartier ou département : limites exactes d\'après OpenStreetMap.'],
  ['fichier', 'fichier', 'Importer un fichier', 'Contours existants au format GeoJSON ou KML.'],
  ['surface', 'surface', 'Saisir une surface', 'Seulement des km², sans position sur la carte.'],
  ['coords', 'rect', 'Par coordonnées', 'Rectangle, cercle ou liste de sommets (latitude, longitude).'],
];

export function dialogueNouveauProjet(config) {
  const nom = h('input', { type: 'text', id: 'np-nom', value: 'Nouveau projet', maxlength: '80' });
  const znom = h('input', { type: 'text', id: 'np-znom', value: 'Zone 1', maxlength: '80' });
  const morph = h('select', { id: 'np-morph' }, ...Object.entries(config.morphologies).map(([k, m]) => h('option', { value: k }, m.libelle)));
  morph.value = config.zone.morphologie;
  const abonnes = h('input', { type: 'number', id: 'np-abo', value: config.zone.n_abonnes, min: '1', step: '1' });
  const simple = construirePanneau({ avecSurface: true, onglet: 'lieu', sansOnglets: true, seulement: ['lieu', 'fichier', 'surface'] });
  const coord = construirePanneau({ onglet: 'rect', seulement: ['rect', 'cercle', 'sommets'] });
  const ligne = (lib, ctrl) => h('label', { class: 'form-ligne' }, h('span', { class: 'form-lib' }, lib), h('span', { class: 'form-ctrl' }, ctrl));

  let mode = 'lieu';
  let fenetre1 = null;
  const sansZone = h('input', { type: 'checkbox', id: 'np-sanszone' });

  const option = (id, titre, aide) => {
    const radio = h('input', { type: 'radio', name: 'np-mode', value: id, checked: id === mode });
    const el = h('label', { class: 'mode-option' + (id === mode ? ' choisi' : '') }, radio,
      h('span', null, h('span', { class: 'mode-titre' }, titre), h('span', { class: 'mode-aide' }, aide)));
    radio.addEventListener('change', () => {
      mode = id;
      options.forEach((o) => o.el.classList.toggle('choisi', o.id === id));
      const cible = MODES_ZONE.find((m) => m[0] === id)[1];
      (id === 'coords' ? coord : simple).onglets.choisir(cible);
    });
    return { id, el };
  };
  const options = MODES_ZONE.map(([id, , titre, aide]) => option(id, titre, aide));
  const principales = options.filter((o) => o.id !== 'coords');
  const autres = options.find((o) => o.id === 'coords');
  const details = h('details', { class: 'modes-autres' }, h('summary', null, 'Autres méthodes'), autres.el);
  autres.el.firstChild.addEventListener('change', () => { details.open = true; });

  const blocZone = h('div', null,
    h('h4', null, 'Première zone d\'étude'),
    h('div', { class: 'formulaire' }, ligne('Nom de la zone', znom), ligne('Morphologie', morph), ligne('Abonnés', abonnes)),
    h('h4', null, 'Comment définir la zone ?'),
    h('div', { class: 'modes-liste', role: 'radiogroup' }, ...principales.map((o) => o.el), details));
  const aideDessin = h('p', { class: 'discret' }, 'Vous pourrez aussi dessiner la zone sur la carte, avec les outils polygone et rectangle.');
  sansZone.addEventListener('change', () => {
    blocZone.hidden = sansZone.checked;
    const ok = fenetre1 && $('[data-role=ok]', fenetre1.element);
    if (ok) ok.textContent = sansZone.checked ? 'Créer le projet' : 'Suivant';
  });

  const etape1 = () => new Promise((resolve) => {
    const erreur = h('div', { class: 'erreur-form', role: 'alert' });
    fenetre1 = modale({
      titre: 'Nouveau projet', large: true,
      contenu: h('div', { class: 'assistant' },
        h('div', { class: 'formulaire' }, ligne('Nom du projet', nom)),
        blocZone, aideDessin,
        h('label', { class: 'case-sans-zone' }, sansZone, h('span', null, 'Créer le projet sans zone pour l\'instant')),
        erreur),
      boutons: [{ label: 'Annuler', valeur: false }, { label: sansZone.checked ? 'Créer le projet' : 'Suivant', primaire: true, valeur: 'suivant', action: () => {
        try {
          if (!nom.value.trim()) throw new Error('Le nom du projet est obligatoire.');
          if (!sansZone.checked) {
            const a = Number(abonnes.value);
            if (!(Number.isInteger(a) && a >= 1)) throw new Error('Le nombre d\'abonnés doit être un entier positif.');
            if (!znom.value.trim()) throw new Error('Le nom de la zone est obligatoire.');
          }
        } catch (e) { erreur.textContent = e.message; return false; }
      } }],
      surFermeture: (v) => resolve(v === 'suivant'),
    });
  });

  const etape2 = () => new Promise((resolve) => {
    const erreur = h('div', { class: 'erreur-form', role: 'alert' });
    const panneau = mode === 'coords' ? coord : simple;
    const titreMode = MODES_ZONE.find((m) => m[0] === mode)[2];
    let resultat = null;
    modale({
      titre: 'Nouveau projet : définir la zone', large: true,
      contenu: h('div', { class: 'assistant' }, h('h4', null, titreMode), panneau.noeud, erreur),
      boutons: [{ label: 'Annuler', valeur: false }, { label: 'Retour', valeur: 'retour' }, { label: 'Créer le projet', primaire: true, valeur: 'creer', action: () => {
        try {
          resultat = { nom: nom.value.trim(), zone: { nom: znom.value.trim(), morphologie: morph.value, n_abonnes: Number(abonnes.value) }, definition: panneau.lire() };
        } catch (e) { erreur.textContent = e.message; return false; }
      } }],
      surFermeture: (v) => resolve(v === 'creer' ? resultat : (v === 'retour' ? 'retour' : null)),
    });
  });

  return (async () => {
    for (;;) {
      if (!(await etape1())) return null;
      if (sansZone.checked) return { nom: nom.value.trim(), zone: { nom: znom.value.trim(), morphologie: morph.value, n_abonnes: Number(abonnes.value) || config.zone.n_abonnes }, definition: { aucune: true } };
      const r = await etape2();
      if (r === 'retour') continue;
      return r;
    }
  })();
}
