/* Annuler / rétablir : pile d'instantanés. Le module ne connaît pas le projet ; l'application fournit les instantanés. */
export class Historique {
  constructor(max = 50) { this.max = max; this.passe = []; this.futur = []; }

  /* À appeler AVANT une modification, avec l'instantané de l'état courant. Toute nouvelle modification efface la pile « rétablir ». */
  prendre(instantane, libelle) {
    this.passe.push({ instantane, libelle });
    if (this.passe.length > this.max) this.passe.shift();
    this.futur = [];
  }

  peutAnnuler() { return this.passe.length > 0; }
  peutRetablir() { return this.futur.length > 0; }
  prochainAnnuler() { return this.passe.length ? this.passe[this.passe.length - 1].libelle : null; }
  prochainRetablir() { return this.futur.length ? this.futur[this.futur.length - 1].libelle : null; }

  /* courant : instantané de l'état actuel (il alimente « rétablir »). Renvoie { instantane, libelle } à restaurer, ou null. */
  annuler(courant) {
    const e = this.passe.pop();
    if (!e) return null;
    this.futur.push({ instantane: courant, libelle: e.libelle });
    return e;
  }

  retablir(courant) {
    const e = this.futur.pop();
    if (!e) return null;
    this.passe.push({ instantane: courant, libelle: e.libelle });
    return e;
  }

  vider() { this.passe = []; this.futur = []; }
}
