import assert from 'node:assert/strict';
import { Historique } from '../web/js/historique.js';

const h = new Historique(3);
assert.equal(h.peutAnnuler(), false);
assert.equal(h.annuler('x'), null);
assert.equal(h.retablir('x'), null);

// scénario : états A -> B -> C
h.prendre('A', 'ajout');       // on passe de A à B
h.prendre('B', 'renommage');   // on passe de B à C
assert.equal(h.prochainAnnuler(), 'renommage');
let e = h.annuler('C');        // état courant C : on revient à B
assert.deepEqual([e.instantane, e.libelle], ['B', 'renommage']);
assert.equal(h.prochainRetablir(), 'renommage');
e = h.annuler('B');            // retour à A
assert.deepEqual([e.instantane, e.libelle], ['A', 'ajout']);
assert.equal(h.peutAnnuler(), false);
e = h.retablir('A');           // on refait : A -> B
assert.deepEqual([e.instantane, e.libelle], ['B', 'ajout']);
e = h.retablir('B');           // B -> C
assert.deepEqual([e.instantane, e.libelle], ['C', 'renommage']);
assert.equal(h.peutRetablir(), false);

// une nouvelle modification efface « rétablir »
h.annuler('C');
assert.equal(h.peutRetablir(), true);
h.prendre('B', 'suppression');
assert.equal(h.peutRetablir(), false);

// taille maximale : les plus anciennes sont oubliées
const p = new Historique(3);
['1', '2', '3', '4', '5'].forEach((s) => p.prendre(s, 'a' + s));
assert.equal(p.passe.length, 3);
assert.equal(p.passe[0].instantane, '3');
p.vider();
assert.equal(p.peutAnnuler() || p.peutRetablir(), false);
console.log('historique.js : tests OK');
