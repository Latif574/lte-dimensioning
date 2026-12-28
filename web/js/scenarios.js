/* Comparaison de scénarios : chaque scénario change quelques paramètres du projet ; on compare sites, coûts et spectre au projet actuel. */
import { h, fr, entier, vider, ligneForm } from './util.js';
import { modale } from './ui.js';
import { GROUPES_HYPOTHESES } from './dialogues.js';

export const MAX_SCENARIOS = 6;
const CLES = ['f_mhz', 'bande_mhz', 'n_secteurs', 'hb_m', 'efficacite', 'trafic_abonne_mbps', 'm_shadowing', 'm_interference', 'blocage_max_pct'];
const DEFINITIONS = Object.fromEntries(GROUPES_HYPOTHESES.flatMap((g) => g.champs).filter((c) => CLES.includes(c.k)).map((c) => [c.k, c]));

const libelleModifs = (m) => {
  const e = Object.entries(m || {});
  if (!e.length) return '-';
  return e.map(([k, v]) => (k === 'croissance_abonnes_pct' ? `abonnés ${v >= 0 ? '+' : ''}${fr(v, 0)} %` : `${(DEFINITIONS[k] || { l: k }).l.toLowerCase()} = ${fr(v, Number.isInteger(v) ? 0 : 2)}`)).join(' ; ');
};

function tableComparaison(sc) {
  const base = sc[0];
  const ecart = (v, ref) => (!ref || v === ref ? '' : ` (${v > ref ? '+' : ''}${fr(100 * (v - ref) / ref, 0)} %)`);
  const ok = (s, f, vide = '-') => (s.ok ? f(s) : vide);
  const euros = (k) => (Math.abs(k) >= 1000 ? `${fr(k / 1000, 2)} Md FCFA` : `${fr(k, 1)} M FCFA`);
  const valides = sc.filter((s) => s.ok && s.couts);
  const meilleur = valides.length ? valides.reduce((a, b) => (b.couts.total_horizon_k < a.couts.total_horizon_k ? b : a)) : null;
  const max = Math.max(1, ...sc.filter((s) => s.ok).map((s) => s.total.n_final));
  const ligne = (lib, f, { total = false } = {}) => h('tr', { class: total ? 'total' : '' }, h('td', null, lib), ...sc.map((s) => f(s)));
  const cel = (txt, classe = '') => h('td', { class: 'num ' + classe }, txt);
  const lignes = [
    ligne('Modifications', (s) => h('td', { class: 'discret' }, libelleModifs(s.modifs))),
    ligne('Sites (couverture)', (s) => cel(ok(s, (x) => entier(x.total.n_couv)))),
    ligne('Sites (capacité)', (s) => cel(ok(s, (x) => entier(x.total.n_cap)))),
    ligne('Sites retenus', (s) => (s.ok ? h('td', { class: 'num' }, h('strong', null, entier(s.total.n_final)), ecart(s.total.n_final, base.ok ? base.total.n_final : 0),
      h('div', { class: 'barre-sc' }, h('span', { style: { width: `${Math.round(100 * s.total.n_final / max)}%` } }))) : cel('-')), { total: true }),
    ligne('Limité par', (s) => cel(ok(s, (x) => x.limitants.join(', ')))),
    ligne('CAPEX', (s) => cel(ok(s, (x) => (x.couts ? euros(x.couts.capex_k) : '-')))),
    ligne('OPEX annuel', (s) => cel(ok(s, (x) => (x.couts ? euros(x.couts.opex_an_k) : '-')))),
    ligne('Coût total', (s) => cel(ok(s, (x) => (x.couts ? euros(x.couts.total_horizon_k) + ecart(x.couts.total_horizon_k, base.couts ? base.couts.total_horizon_k : 0) : '-')), s === meilleur ? 'meilleur' : ''), { total: true }),
    ligne('Coût par abonné', (s) => cel(ok(s, (x) => (x.couts ? `${entier(x.couts.cout_par_abonne_fcfa)} FCFA` : '-')))),
    ligne('Spectre requis', (s) => cel(ok(s, (x) => (x.spectre ? `${fr(x.spectre.bande_requise_mhz, 1)} MHz${x.spectre.faisable ? '' : ' (insuffisant)'}` : '-')))),
  ];
  const erreurs = sc.filter((s) => !s.ok).map((s) => h('p', { class: 'erreur-form' }, `${s.nom} : ${s.erreur || 'aucune zone calculable'}`));
  return h('div', null,
    h('table', { class: 'grille comparaison' }, h('thead', null, h('tr', null, h('th', null, 'Indicateur'), ...sc.map((s) => h('th', { class: 'num' }, s.nom)))), h('tbody', null, ...lignes)),
    ...erreurs, meilleur && valides.length > 1 ? h('p', { class: 'discret' }, `Le scénario le moins coûteux sur ${meilleur.couts.horizon_ans} an(s) est « ${meilleur.nom} ». Vérifier aussi le spectre disponible et la capacité avant de conclure.`) : null);
}

/* scenarios : liste du projet ; hypotheses : valeurs du projet (pour l'indication « valeur du projet ») ; comparer(liste) -> Promise({ scenarios }) */
export function dialogueScenarios({ scenarios, hypotheses, comparer }) {
  return new Promise((resolve) => {
    const liste = JSON.parse(JSON.stringify(scenarios || []));
    let courant = liste.length ? 0 : -1;
    const barre = h('div', { class: 'sc-barre' }), edition = h('div', { class: 'sc-edition' }), resultats = h('div', { class: 'sc-resultats' });
    const nouveau = () => ({ nom: `Scénario ${liste.length + 1}`, hypotheses: {}, croissance_abonnes_pct: 0 });

    function dessinerBarre() {
      vider(barre);
      liste.forEach((s, i) => barre.append(h('button', { class: 'btn petit' + (i === courant ? ' primaire' : ''), type: 'button', onclick: () => { courant = i; dessiner(); } }, s.nom)));
      barre.append(h('button', { class: 'btn petit', type: 'button', disabled: liste.length >= MAX_SCENARIOS, onclick: () => { liste.push(nouveau()); courant = liste.length - 1; dessiner(); } }, '+ Ajouter'),
        h('button', { class: 'btn petit', type: 'button', disabled: courant < 0 || liste.length >= MAX_SCENARIOS, onclick: () => { liste.push({ ...JSON.parse(JSON.stringify(liste[courant])), nom: liste[courant].nom + ' (copie)' }); courant = liste.length - 1; dessiner(); } }, 'Dupliquer'),
        h('button', { class: 'btn petit', type: 'button', disabled: courant < 0, onclick: () => { liste.splice(courant, 1); courant = liste.length ? Math.min(courant, liste.length - 1) : -1; dessiner(); } }, 'Supprimer'));
    }

    function dessinerEdition() {
      vider(edition);
      if (courant < 0) { edition.append(h('p', { class: 'discret' }, 'Aucun scénario. Ajoutez-en un : il modifie quelques paramètres du projet actuel, qui sert de référence.')); return; }
      const s = liste[courant];
      const nom = h('input', { type: 'text', value: s.nom, maxlength: '40', oninput: (e) => { s.nom = e.target.value.trim() || 'Scénario'; dessinerBarre(); } });
      const croiss = h('input', { type: 'number', value: s.croissance_abonnes_pct || '', placeholder: '0', step: '1', min: '-90', oninput: (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) s.croissance_abonnes_pct = v; else delete s.croissance_abonnes_pct; } });
      const lignes = CLES.filter((k) => DEFINITIONS[k]).map((k) => {
        const c = DEFINITIONS[k], ref = hypotheses[k];
        const maj = (v) => { if (v === '' || !Number.isFinite(Number(v))) delete s.hypotheses[k]; else s.hypotheses[k] = Number(v); };
        let ctrl;
        if (c.options) {
          ctrl = h('select', { onchange: (e) => maj(e.target.value) }, h('option', { value: '' }, `(valeur du projet : ${String(ref).replace('.', ',')})`),
            ...c.options.map((o) => h('option', { value: String(typeof o === 'object' ? o.v : o) }, typeof o === 'object' ? o.t : String(o).replace('.', ','))));
          ctrl.value = k in s.hypotheses ? String(s.hypotheses[k]) : '';
        } else {
          ctrl = h('input', { type: 'number', value: k in s.hypotheses ? s.hypotheses[k] : '', placeholder: `valeur du projet : ${String(ref).replace('.', ',')}`, min: c.min ?? null, max: c.max ?? null, step: c.step ?? 'any', oninput: (e) => maj(e.target.value) });
        }
        return ligneForm({ title: c.aide || null }, c.l, ctrl, h('span', { class: 'unite' }, c.u || ''));
      });
      edition.append(h('div', { class: 'formulaire dense' }, ligneForm({}, 'Nom du scénario', nom), ligneForm({}, 'Croissance des abonnés', croiss, h('span', { class: 'unite' }, '%')), ...lignes),
        h('p', { class: 'discret' }, 'Un champ laissé vide garde la valeur du projet. Une valeur imposée s\'applique à toutes les zones, même à celles qui ont leur propre valeur.'));
    }

    async function lancer() {
      vider(resultats);
      if (!liste.length) { resultats.append(h('p', { class: 'discret' }, 'Ajoutez au moins un scénario à comparer.')); return; }
      resultats.append(h('p', { class: 'discret' }, 'Calcul en cours…'));
      try {
        const r = await comparer(liste);
        vider(resultats).append(tableComparaison(r.scenarios));
      } catch (e) { vider(resultats).append(h('p', { class: 'erreur-form' }, 'Comparaison impossible : ' + e.message)); }
    }

    function dessiner() { dessinerBarre(); dessinerEdition(); }
    dessiner();
    modale({
      titre: 'Comparer des scénarios', large: true,
      contenu: h('div', { class: 'scenarios' }, h('p', { class: 'discret' }, 'Le projet actuel sert de référence. Chaque scénario modifie quelques paramètres ; la comparaison porte sur les sites, les coûts et le spectre.'),
        barre, edition, h('div', { class: 'sc-actions' }, h('button', { class: 'btn primaire', type: 'button', onclick: lancer }, 'Comparer avec le projet actuel')), resultats),
      boutons: [{ label: 'Fermer', primaire: true, valeur: 'fermer' }],
      surFermeture: () => resolve(liste),
    });
  });
}
