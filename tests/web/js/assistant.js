/* Assistant « Nouveau projet » en deux étapes :
   1) nom du projet, première zone et choix de la source de la zone : lieu ou fichier (choix principaux),
      coordonnées ou simple surface (« Autres méthodes ») ; le dessin à la souris se fait sur la carte ;
   2) fenêtre de saisie des valeurs du choix, avec la surface à dimensionner (celle du contour, modifiable).
   « Retour » ramène à l'étape 1 sans perdre la saisie. */
import { h, $, fr } from './util.js';
import { modale } from './ui.js';
import { construirePanneau } from './geometrie.js';

/* [identifiant, onglet du panneau, titre, explication] */
export const MODES_ZONE = [
  ['lieu', 'lieu', 'Rechercher un lieu', 'Commune, quartier ou département : limites exactes d\'après OpenStreetMap.'],
  ['fichier', 'fichier', 'Importer un fichier', 'Contours existants au format GeoJSON ou KML.'],
  ['coords', 'rect', 'Par coordonnées', 'Rectangle, cercle ou liste de sommets (latitude, longitude).'],
  ['surface', 'surface', 'Saisir une surface', 'Seulement des km², sans contour ni position sur la carte.'],
];
const AUTRES = ['coords', 'surface'];

export function dialogueNouveauProjet(config) {
  const nom = h('input', { type: 'text', id: 'np-nom', value: 'Nouveau projet', maxlength: '80' });
  const znom = h('input', { type: 'text', id: 'np-znom', value: 'Zone 1', maxlength: '80' });
  const morph = h('select', { id: 'np-morph' }, ...Object.entries(config.morphologies).map(([k, m]) => h('option', { value: k }, m.libelle)));
  morph.value = config.zone.morphologie;
  const abonnes = h('input', { type: 'number', id: 'np-abo', value: '', placeholder: 'Ex. 50000', min: '1', step: '1' });
  const ligne = (lib, ctrl) => h('label', { class: 'form-ligne' }, h('span', { class: 'form-lib' }, lib), h('span', { class: 'form-ctrl' }, ctrl));

  let mode = 'lieu';
  let fenetre1 = null;
  const sansZone = h('input', { type: 'checkbox', id: 'np-sanszone' });

  /* surface à dimensionner : celle du contour par défaut, modifiable */
  let surfaceContour = null, modifiee = false;
  const champSurface = h('input', { type: 'number', id: 'np-surface-dim', min: '0.001', step: 'any', disabled: true });
  const infoContour = h('span', { class: 'discret' });
  const revenir = h('button', { class: 'lien petit', type: 'button', hidden: true }, 'Revenir à la surface du contour');
  const majSurface = (s, plusieurs, depuis) => {
    if (depuis !== (mode === 'coords' ? 'coord' : 'simple')) return;
    surfaceContour = s;
    champSurface.disabled = s === null;
    if (s === null) { champSurface.value = ''; modifiee = false; infoContour.textContent = plusieurs ? 'Plusieurs contours : la surface de chacun est conservée.' : 'Définissez d\'abord le contour.'; revenir.hidden = true; return; }
    const arrondie = Math.round(s * 1000) / 1000 || 0.001;
    infoContour.textContent = `Surface du contour : ${fr(s, 3)} km²`;
    if (!modifiee) champSurface.value = String(arrondie);
    revenir.hidden = !modifiee;
  };
  const simple = construirePanneau({ avecSurface: true, onglet: 'lieu', sansOnglets: true, seulement: ['lieu', 'fichier', 'surface'], surSurface: (s, p) => majSurface(s, p, 'simple') });
  const coord = construirePanneau({ onglet: 'rect', seulement: ['rect', 'cercle', 'sommets'], surSurface: (s, p) => majSurface(s, p, 'coord') });
  champSurface.addEventListener('input', () => {
    const v = Number(champSurface.value);
    modifiee = surfaceContour !== null && !(Math.abs(v - Math.round(surfaceContour * 1000) / 1000) < 1e-9);
    revenir.hidden = !modifiee;
  });
  revenir.addEventListener('click', () => {
    modifiee = false; revenir.hidden = true;
    if (surfaceContour !== null) champSurface.value = String(Math.round(surfaceContour * 1000) / 1000 || 0.001);
  });

  const option = (id, titre, aide) => {
    const radio = h('input', { type: 'radio', name: 'np-mode', value: id, checked: id === mode });
    const el = h('label', { class: 'mode-option' + (id === mode ? ' choisi' : '') }, radio,
      h('span', null, h('span', { class: 'mode-titre' }, titre), h('span', { class: 'mode-aide' }, aide)));
    radio.addEventListener('change', () => {
      mode = id; modifiee = false;
      (id === 'coords' ? coord : simple).onglets.choisir(MODES_ZONE.find((m) => m[0] === id)[1]);
      options.forEach((o) => o.el.classList.toggle('choisi', o.id === id));
      if (AUTRES.includes(id)) details.open = true;
    });
    return { id, el };
  };
  const options = MODES_ZONE.map(([id, , titre, aide]) => option(id, titre, aide));
  const principales = options.filter((o) => !AUTRES.includes(o.id));
  const details = h('details', { class: 'modes-autres' }, h('summary', null, 'Autres méthodes'), ...options.filter((o) => AUTRES.includes(o.id)).map((o) => o.el));

  const blocZone = h('div', null,
    h('h4', null, 'Première zone d\'étude'),
    h('div', { class: 'formulaire' }, ligne('Nom de la zone', znom), ligne('Morphologie', morph), ligne('Abonnés', abonnes)),
    h('p', { class: 'discret' }, 'À renseigner par l\'ingénieur. Ce nombre est appliqué à chaque zone créée ; il se modifie ensuite zone par zone.'),
    h('h4', null, 'Comment définir la zone ?'),
    h('div', { class: 'modes-liste', role: 'radiogroup' }, ...principales.map((o) => o.el), details));
  const aideDessin = h('p', { class: 'discret' }, 'Vous pourrez aussi dessiner la zone sur la carte, avec les outils polygone et rectangle.');
  sansZone.addEventListener('change', () => {
    blocZone.hidden = sansZone.checked;
    const ok = fenetre1 && $('[data-role=ok]', fenetre1.element);
    if (ok) ok.textContent = sansZone.checked ? 'Créer le projet' : 'Suivant';
  });
  const formZone = () => ({ nom: znom.value.trim(), morphologie: morph.value, n_abonnes: Number(abonnes.value) });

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
            if (abonnes.value.trim() === '') throw new Error('Saisissez le nombre d\'abonnés de la zone.');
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
    const bloc = mode === 'surface' ? null : h('div', { class: 'surface-dim' },
      h('h4', null, 'Surface à dimensionner'),
      h('div', { class: 'formulaire' }, ligne('Surface (km²)', champSurface)),
      h('p', { class: 'discret' }, infoContour, ' ', revenir),
      h('p', { class: 'discret' }, 'Réduisez-la pour exclure la mer ou les zones non bâties : le nombre de sites vient de cette surface, leur position sur la carte reste indicative.'));
    let resultat = null;
    modale({
      titre: 'Nouveau projet : définir la zone', large: true,
      contenu: h('div', { class: 'assistant' }, h('h4', null, titreMode), panneau.noeud, bloc, erreur),
      boutons: [{ label: 'Annuler', valeur: false }, { label: 'Retour', valeur: 'retour' }, { label: 'Créer le projet', primaire: true, valeur: 'creer', action: () => {
        try {
          const definition = panneau.lire();
          if (bloc && definition.zones && definition.zones.length === 1 && modifiee) {
            const v = Number(champSurface.value);
            if (!(v > 0)) throw new Error('La surface à dimensionner doit être strictement positive.');
            definition.surface_perso_km2 = v;
          }
          resultat = { nom: nom.value.trim(), zone: formZone(), definition };
        } catch (e) { erreur.textContent = e.message; return false; }
      } }],
      surFermeture: (v) => resolve(v === 'creer' ? resultat : (v === 'retour' ? 'retour' : null)),
    });
    panneau.onglets.choisir(panneau.onglets.actif);   // recalcule l'aperçu et la surface du contour
  });

  return (async () => {
    for (;;) {
      if (!(await etape1())) return null;
      if (sansZone.checked) return { nom: nom.value.trim(), zone: formZone(), definition: { aucune: true } };
      const r = await etape2();
      if (r === 'retour') continue;
      return r;
    }
  })();
}
