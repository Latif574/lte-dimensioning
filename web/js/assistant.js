/* Assistant « Nouveau projet » : nom du projet, première zone d'étude et façon de la définir. */
import { h } from './util.js';
import { modale } from './ui.js';
import { construirePanneau } from './geometrie.js';

export function dialogueNouveauProjet(config) {
  return new Promise((resolve) => {
    const nom = h('input', { type: 'text', id: 'np-nom', value: 'Nouveau projet', maxlength: '80' });
    const znom = h('input', { type: 'text', id: 'np-znom', value: 'Zone 1', maxlength: '80' });
    const morph = h('select', { id: 'np-morph' }, ...Object.entries(config.morphologies).map(([k, m]) => h('option', { value: k }, m.libelle)));
    morph.value = config.zone.morphologie;
    const abonnes = h('input', { type: 'number', id: 'np-abo', value: config.zone.n_abonnes, min: '1', step: '1' });
    const panneau = construirePanneau({ avecDessin: true, avecSurface: true, avecPlusTard: true, onglet: 'lieu' });
    const erreur = h('div', { class: 'erreur-form', role: 'alert' });
    const ligne = (lib, ctrl) => h('label', { class: 'form-ligne' }, h('span', { class: 'form-lib' }, lib), h('span', { class: 'form-ctrl' }, ctrl));
    let resultat = null;
    modale({
      titre: 'Nouveau projet', large: true,
      contenu: h('div', { class: 'assistant' },
        h('div', { class: 'formulaire' }, ligne('Nom du projet', nom)),
        h('h4', null, 'Première zone d\'étude'),
        h('div', { class: 'formulaire' }, ligne('Nom de la zone', znom), ligne('Morphologie', morph), ligne('Abonnés', abonnes)),
        h('h4', null, 'Comment définir la zone ?'),
        panneau.noeud, erreur),
      boutons: [{ label: 'Annuler', valeur: false }, { label: 'Créer le projet', primaire: true, action: () => {
        const n = nom.value.trim(), zn = znom.value.trim(), a = Number(abonnes.value);
        try {
          if (!n) throw new Error('Le nom du projet est obligatoire.');
          if (!(Number.isInteger(a) && a >= 1)) throw new Error('Le nombre d\'abonnés doit être un entier positif.');
          const def = panneau.lire();
          if (!def.aucune && !zn) throw new Error('Le nom de la zone est obligatoire.');
          resultat = { nom: n, zone: { nom: zn, morphologie: morph.value, n_abonnes: a }, definition: def };
        } catch (e) { erreur.textContent = e.message; return false; }
      } }],
      surFermeture: () => resolve(resultat),
    });
  });
}
