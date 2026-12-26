/* Page « Graphiques » : un graphique à la fois, grand, avec infobulle au survol (bibliothèque Chart.js). */
import { h, fr, entier, vider, telecharger } from './util.js';
import { tr } from './i18n.js';

export const PALETTE = { bleu: '#2563eb', orange: '#f59e0b', vert: '#10b981', rouge: '#ef4444', violet: '#8b5cf6', gris: '#64748b' };

export function couleursTheme() {
  const s = getComputedStyle(document.documentElement);
  const v = (nom, defaut) => (s.getPropertyValue(nom) || '').trim() || defaut;
  return { texte: v('--texte', '#1f2937'), discret: v('--discret', '#6b7280'), bordure: v('--bordure', '#d1d5db'), fond: v('--panneau', '#ffffff') };
}

const alpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

/* Trait vertical en pointillés (seuil, valeur actuelle) et fond opaque pour l'export PNG */
const pluginLignes = {
  id: 'lignes',
  beforeDraw(chart, _args, opts) {
    if (!opts || !opts.fond) return;
    const { ctx } = chart;
    ctx.save(); ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = opts.fond; ctx.fillRect(0, 0, chart.width, chart.height); ctx.restore();
  },
  afterDatasetsDraw(chart, _args, opts) {
    if (!opts || !chart.scales.x) return;
    const { ctx, chartArea, scales } = chart;
    (opts.horizontales || []).forEach((l) => {
      const py = scales.y.getPixelForValue(l.y);
      if (!(py >= chartArea.top && py <= chartArea.bottom)) return;
      ctx.save(); ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = l.couleur;
      ctx.beginPath(); ctx.moveTo(chartArea.left, py); ctx.lineTo(chartArea.right, py); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = l.couleur; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(l.label, chartArea.left + 8, py - 6); ctx.restore();
    });
    (opts.pointsEtiquetes || []).forEach((p) => {
      const px = scales.x.getPixelForValue(p.x), py = scales.y.getPixelForValue(p.y);
      if (!(px >= chartArea.left && px <= chartArea.right && py >= chartArea.top && py <= chartArea.bottom)) return;
      ctx.save(); ctx.fillStyle = p.couleur; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(px, py, 7, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      if (p.texte) { ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(p.texte, px - 12, py - 10); }
      ctx.restore();
    });
    if (!opts.verticales) return;
    opts.verticales.forEach((l, i) => {
      const px = scales.x.getPixelForValue(l.x);
      if (!(px >= chartArea.left && px <= chartArea.right)) return;
      ctx.save();
      ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = l.couleur;
      ctx.beginPath(); ctx.moveTo(px, chartArea.top); ctx.lineTo(px, chartArea.bottom); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = l.couleur; ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = px > (chartArea.left + chartArea.right) / 2 ? 'right' : 'left';
      ctx.fillText(l.label, px + (ctx.textAlign === 'left' ? 6 : -6), chartArea.top + 14 + i * 16);
      ctx.restore();
    });
  },
};

function base(c, { xTitre, yTitre, legende = true, lineaire = true, verticales = null } = {}) {
  const axe = (titre) => ({ title: { display: !!titre, text: titre, color: c.discret, font: { weight: '600' } }, grid: { color: alpha(c.bordure.startsWith('#') ? c.bordure : '#d1d5db', 0.6) }, ticks: { color: c.discret }, border: { display: false } });
  return {
    responsive: true, maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    animation: { duration: 450 },
    layout: { padding: { top: 6, right: 12 } },
    plugins: {
      legend: { display: legende, position: 'bottom', labels: { color: c.texte, usePointStyle: true, boxWidth: 8, padding: 16 } },
      tooltip: { backgroundColor: 'rgba(17, 24, 39, 0.94)', titleColor: '#fff', bodyColor: '#e5e7eb', padding: 12, cornerRadius: 8, boxPadding: 5, usePointStyle: true },
      lignes: { fond: c.fond, verticales },
    },
    scales: { x: { ...axe(xTitre), ...(lineaire ? { type: 'linear' } : {}) }, y: { ...axe(yTitre), beginAtZero: true } },
  };
}

/* Chaque graphique : { id, titre, aide, config } ou { id, titre, aide, vide } quand les données manquent. */
export function fabriquerGraphiques({ g, zone, projet }, c = { texte: '#1f2937', discret: '#6b7280', bordure: '#d1d5db', fond: '#ffffff' }) {
  const liste = [];
  const pts = (x, y) => x.map((v, i) => ({ x: v, y: y[i] }));
  const nomZone = zone ? zone.nom : '';

  if (g) {
    const o1 = base(c, { xTitre: tr('MAPL (dB)'), yTitre: tr('Rayon de cellule (km)'), verticales: [{ x: g.rayon_mapl.mapl, couleur: PALETTE.gris, label: `MAPL = ${fr(g.rayon_mapl.mapl, 1)} dB` }] });
    o1.scales.x.min = Math.max(g.rayon_mapl.x[0], g.rayon_mapl.mapl - 12);
    o1.scales.x.max = Math.min(g.rayon_mapl.x[g.rayon_mapl.x.length - 1], g.rayon_mapl.mapl + 12);
    o1.scales.y.ticks.callback = (v) => fr(v, 2);
    o1.plugins.tooltip.callbacks = { title: (it) => `MAPL ${fr(it[0].parsed.x, 1)} dB`, label: (it) => ` ${it.dataset.label} : ${fr(it.parsed.y, 3)} km` };
    const rayonActuel = zone && zone.resultat ? zone.resultat.rayon_km : null;
    if (rayonActuel) {
      o1.plugins.lignes.horizontales = [{ y: rayonActuel, couleur: PALETTE.orange, label: `R = ${fr(rayonActuel, 3)} km` }];
      o1.plugins.lignes.pointsEtiquetes = [{ x: g.rayon_mapl.mapl, y: rayonActuel, couleur: PALETTE.orange }];
    }
    liste.push({
      id: 'rayon', titre: tr('Rayon de cellule selon le MAPL'), aide: tr('Plus le bilan de liaison admet d\'affaiblissement, plus la cellule est grande (modèle de Hata). Le trait marque le MAPL de la zone.'),
      config: { type: 'line', plugins: [pluginLignes], options: o1, data: { datasets: [
        { label: tr('Rayon'), data: pts(g.rayon_mapl.x, g.rayon_mapl.y), borderColor: PALETTE.bleu, backgroundColor: alpha(PALETTE.bleu, 0.08), fill: true, tension: 0.35, pointRadius: 0, pointHoverRadius: 6, borderWidth: 3.5 },
        ...(rayonActuel ? [{ label: tr('Zone') + ' ' + nomZone, data: [{ x: g.rayon_mapl.mapl, y: rayonActuel }], showLine: false, pointRadius: 10, pointHoverRadius: 12, backgroundColor: PALETTE.orange, borderColor: '#fff', borderWidth: 2 }] : []),
      ] } },
    });

    const o2 = base(c, { xTitre: tr('Marge de pénétration (dB)'), yTitre: tr('Sites (couverture)'), lineaire: false });
    o2.interaction = { mode: 'index', intersect: false };
    o2.plugins.tooltip.callbacks = { title: (it) => `${tr('Pénétration')} ${it[0].label} dB`, label: (it) => ` ${entier(it.parsed.y)} ${tr('sites')}` };
    const iAct = g.penetration.x.indexOf(g.penetration.actuelle);
    liste.push({
      id: 'penetration', titre: tr('Sites selon la marge de pénétration'), aide: tr('Chaque dB de marge supplémentaire réduit le rayon et augmente le nombre de sites. La barre foncée est la valeur de la zone.'),
      config: { type: 'bar', plugins: [pluginLignes], options: { ...o2, plugins: { ...o2.plugins, legend: { display: false } } }, data: { labels: g.penetration.x.map(String), datasets: [
        { label: tr('Sites'), data: g.penetration.y, borderRadius: 8, maxBarThickness: 64, backgroundColor: g.penetration.x.map((_, i) => (i === iAct ? PALETTE.bleu : alpha(PALETTE.bleu, 0.35))) }] } },
    });

    const verticales = [{ x: g.abonnes.seuil, couleur: PALETTE.gris, label: `${tr('Bascule')} : ${entier(g.abonnes.seuil)} ${tr('abonnés')}` }];
    if (g.abonnes.actuel) verticales.push({ x: g.abonnes.actuel, couleur: PALETTE.orange, label: `${tr('Zone')} : ${entier(g.abonnes.actuel)} ${tr('abonnés')}` });
    const o3 = base(c, { xTitre: tr('Nombre d\'abonnés'), yTitre: tr('Sites'), verticales });
    o3.plugins.tooltip.callbacks = { title: (it) => `${entier(it[0].parsed.x)} ${tr('abonnés')}`, label: (it) => ` ${it.dataset.label} : ${entier(it.parsed.y)} ${tr('sites')}` };
    o3.scales.x.ticks.callback = (v) => entier(v);
    const ligne = (label, couleur, y, extra = {}) => ({ label, data: pts(g.abonnes.x, y), borderColor: couleur, backgroundColor: couleur, tension: 0.2, pointRadius: 0, pointHoverRadius: 5, borderWidth: 2.5, ...extra });
    const nActuel = zone && zone.resultat ? zone.resultat.n_final : null;
    if (g.abonnes.actuel && nActuel) o3.plugins.lignes.pointsEtiquetes = [{ x: g.abonnes.actuel, y: nActuel, couleur: PALETTE.orange, texte: `${entier(nActuel)} ${tr('sites')}` }];
    liste.push({
      id: 'abonnes', titre: tr('Sites selon le nombre d\'abonnés'), aide: tr('Au début la couverture impose le nombre de sites ; au-delà de la bascule, c\'est la capacité. Le résultat est le maximum des deux.'),
      config: { type: 'line', plugins: [pluginLignes], options: o3, data: { datasets: [
        ligne(tr('Résultat = max'), c.texte, g.abonnes.final, { borderWidth: 7, borderColor: alpha(c.texte, 0.22), backgroundColor: alpha(c.texte, 0.22), order: 3 }),
        ligne(tr('Couverture'), PALETTE.bleu, g.abonnes.couverture, { borderWidth: 3, order: 2 }), ligne(tr('Capacité'), PALETTE.orange, g.abonnes.capacite, { borderWidth: 3, borderDash: [8, 5], order: 1 })] } },
    });
  }

  if (g && g.qos) {
    const q = g.qos;
    const verticales = [{ x: q.actuel, couleur: PALETTE.orange, label: `${tr('Zone')} : ${entier(q.actuel)} ${tr('sites')}` }];
    const o8 = base(c, { xTitre: tr('Nombre de sites'), yTitre: tr('Blocage (%)'), verticales });
    o8.plugins.tooltip.callbacks = { title: (it) => `${entier(it[0].parsed.x)} ${tr('sites')}`, label: (it) => ` ${it.dataset.label} : ${fr(it.parsed.y, 2)} %` };
    o8.scales.x.ticks.callback = (v) => entier(v);
    const jeux = [{ label: tr('Blocage (Erlang B)'), data: pts(q.x, q.y), borderColor: PALETTE.violet, backgroundColor: alpha(PALETTE.violet, 0.14), fill: true, tension: 0.25, pointRadius: 0, pointHoverRadius: 5, borderWidth: 2.5 }];
    if (q.cible > 0) jeux.push({ label: tr('Blocage visé'), data: pts(q.x, q.x.map(() => q.cible)), borderColor: PALETTE.rouge, borderDash: [7, 5], borderWidth: 2, pointRadius: 0, fill: false });
    liste.push({
      id: 'qos', titre: tr('Blocage selon le nombre de sites'), aide: tr('Plus il y a de sites, moins chaque cellule est chargée et moins un utilisateur risque de ne pas trouver de ressource (loi d\'Erlang B). Le trait orange est le nombre de sites de la zone.'),
      config: { type: 'line', plugins: [pluginLignes], options: o8, data: { datasets: jeux } },
    });
  }

  if (g && g.bandes) {
    const bd = g.bandes.bandes, act = g.bandes.actuelle;
    const o7 = base(c, { xTitre: tr('Bande de fréquence (MHz)'), yTitre: tr('Sites'), lineaire: false });
    o7.plugins.tooltip.callbacks = {
      title: (it) => `${bd[it[0].dataIndex].f_mhz} MHz${bd[it[0].dataIndex].bande ? ' · ' + tr('bande') + ' ' + bd[it[0].dataIndex].bande : ''}`,
      label: (it) => ` ${it.dataset.label} : ${entier(it.parsed.y)} ${tr('sites')}`,
      afterBody: (items) => { const b = bd[items[0].dataIndex]; return `${tr('Rayon')} : ${fr(b.rayon_km, 2)} km · ${b.modele}`; },
    };
    liste.push({
      id: 'bandes', titre: tr('Sites selon la bande de fréquence'), aide: tr('Pour la même zone et les mêmes paramètres, seule la fréquence change : une bande basse porte plus loin et demande moins de sites de couverture. La barre foncée est la bande de la zone.'),
      config: { type: 'bar', plugins: [pluginLignes], options: o7, data: { labels: bd.map((b) => String(b.f_mhz)), datasets: [
        { label: tr('Couverture'), data: bd.map((b) => b.n_couv), borderRadius: 8, maxBarThickness: 64, backgroundColor: bd.map((b) => (b.f_mhz === act ? PALETTE.bleu : alpha(PALETTE.bleu, 0.35))) },
        { type: 'line', label: tr('Capacité'), data: bd.map((b) => b.n_cap), borderColor: PALETTE.orange, backgroundColor: PALETTE.orange, borderDash: [7, 5], borderWidth: 2.5, pointRadius: 4, fill: false }] } },
    });
  }

  const zonesOk = projet ? projet.zones.filter((z) => z.resultat) : [];
  const o4 = base(c, { xTitre: tr('Zone d\'étude'), yTitre: tr('Sites'), lineaire: false });
  o4.plugins.tooltip.callbacks = {
    label: (it) => ` ${it.dataset.label} : ${entier(it.parsed.y)} ${tr('sites')}`,
    afterBody: (items) => { const z = zonesOk[items[0].dataIndex]; return z ? `${tr('Sites retenus')} : ${entier(z.resultat.n_final)}` : ''; },
  };
  liste.push(zonesOk.length ? {
    id: 'zones', titre: tr('Sites par zone'), aide: tr('Pour chaque zone, les sites exigés par la couverture et par la capacité : le plus grand des deux est retenu.'),
    config: { type: 'bar', plugins: [pluginLignes], options: o4, data: { labels: zonesOk.map((z) => z.nom), datasets: [
      { label: tr('Couverture'), data: zonesOk.map((z) => z.resultat.n_couv), backgroundColor: PALETTE.bleu, borderRadius: 6, maxBarThickness: 56 },
      { label: tr('Capacité'), data: zonesOk.map((z) => z.resultat.n_cap), backgroundColor: PALETTE.orange, borderRadius: 6, maxBarThickness: 56 }] } },
  } : { id: 'zones', titre: tr('Sites par zone'), aide: '', vide: tr('Calculez le projet pour afficher ce graphique.') });

  const co = projet && projet.couts && projet.couts.lignes ? projet.couts : null;
  const capex = co ? co.lignes.filter((l) => l.poste.startsWith('CAPEX') && l.total_k > 0) : [];
  const o5 = base(c, { legende: true });
  delete o5.scales; o5.interaction = { mode: 'nearest', intersect: true }; o5.cutout = '58%';
  o5.plugins.tooltip.callbacks = { label: (it) => { const tot = it.dataset.data.reduce((a, b) => a + b, 0); return ` ${it.label} : ${fr(it.parsed, 0)} M FCFA (${fr(100 * it.parsed / tot, 1)} %)`; } };
  liste.push(capex.length ? {
    id: 'capex', titre: tr('Répartition du CAPEX'), aide: tr('Part de chaque poste dans l\'investissement initial du projet.'),
    config: { type: 'doughnut', plugins: [pluginLignes], options: o5, data: { labels: capex.map((l) => tr(l.poste.replace('CAPEX : ', ''))), datasets: [
      { data: capex.map((l) => l.total_k), backgroundColor: [PALETTE.bleu, PALETTE.orange, PALETTE.vert, PALETTE.violet, PALETTE.rouge], borderColor: c.fond, borderWidth: 3, hoverOffset: 10 }] } },
  } : { id: 'capex', titre: tr('Répartition du CAPEX'), aide: '', vide: tr('Calculez le projet pour afficher ce graphique.') });

  const fq = projet && projet.frequences && projet.frequences.options ? projet.frequences : null;
  const o6 = base(c, { xTitre: tr('Motif de réutilisation K'), yTitre: tr('Spectre (MHz)'), lineaire: false });
  if (fq) o6.plugins.tooltip.callbacks = {
    label: (it) => ` ${it.dataset.label} : ${fr(it.parsed.y, 1)} MHz`,
    afterBody: (items) => { const o = fq.options[items[0].dataIndex]; return o ? `C/I ${tr('indicatif')} : ${fr(o.ci_db, 1)} dB · D/R = ${fr(o.d_sur_r, 2)}` : ''; },
  };
  liste.push(fq ? {
    id: 'frequences', titre: tr('Spectre requis selon le motif'), aide: tr('La ligne marque le spectre disponible : les barres rouges dépassent ce que l\'opérateur possède.'),
    config: { type: 'bar', plugins: [pluginLignes], options: o6, data: { labels: fq.options.map((o) => 'K = ' + o.motif), datasets: [
      { label: tr('Spectre requis'), data: fq.options.map((o) => o.bande_requise_mhz), borderRadius: 8, maxBarThickness: 64, backgroundColor: fq.options.map((o) => alpha(o.faisable ? PALETTE.vert : PALETTE.rouge, o.choisi ? 1 : 0.45)) },
      { type: 'line', label: tr('Spectre disponible'), data: fq.options.map(() => fq.bande_totale_mhz), borderColor: c.texte, borderDash: [7, 5], borderWidth: 2, pointRadius: 0, pointHoverRadius: 0, fill: false }] } },
  } : { id: 'frequences', titre: tr('Spectre requis selon le motif'), aide: '', vide: tr('Calculez le projet pour afficher ce graphique.') });
  return liste;
}

/* ---------- Page ---------- */
export class PageGraphiques {
  constructor(conteneur, { donneesZone, projet }) {
    this.conteneur = conteneur; this.donneesZone = donneesZone; this.projet = projet;
    this.chart = null; this.courant = 'rayon'; this.zoneId = null; this.cache = new Map();
    new MutationObserver(() => this.tracer()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  async afficher(zoneId) {
    const p = this.projet();
    const zones = p ? p.zones.filter((z) => z.resultat) : [];
    this.zoneId = zones.find((z) => z.id === zoneId) ? zoneId : (zones[0] && zones[0].id) || null;
    this.donnees = null; this.erreur = null;
    if (this.zoneId) {
      const z = zones.find((x) => x.id === this.zoneId);
      const cle = this.zoneId + JSON.stringify(z.resultat.params);
      try {
        if (!this.cache.has(cle)) this.cache.set(cle, await this.donneesZone(z));
        this.donnees = this.cache.get(cle);
      } catch (e) { this.erreur = e.message; }
    }
    this.construire(zones);
  }

  liste() {
    const p = this.projet();
    const z = p && p.zones.find((x) => x.id === this.zoneId);
    return fabriquerGraphiques({ g: this.donnees, zone: z || null, projet: p }, couleursTheme());
  }

  construire(zones) {
    vider(this.conteneur);
    this.canvas = h('canvas', { class: 'graphe-canvas' });
    this.vue = h('div', { class: 'graphes-vue' });
    this.menu = h('div', { class: 'graphes-liste' });
    const choix = h('select', { id: 'graphes-zone', 'aria-label': 'Zone' }, ...zones.map((z) => h('option', { value: z.id }, z.nom)));
    choix.value = this.zoneId || '';
    choix.addEventListener('change', () => this.afficher(choix.value));
    this.racine = h('div', { class: 'graphes' },
      h('div', { class: 'graphes-menu' }, h('h3', null, 'Graphiques'),
        zones.length ? h('label', { class: 'graphes-zone' }, h('span', { class: 'discret' }, 'Zone d\'étude'), choix) : null, this.menu),
      this.vue);
    this.conteneur.append(this.racine);
    this.remplirMenu();
    this.tracer();
  }

  remplirMenu() {
    vider(this.menu);
    this.liste().forEach((gr) => this.menu.append(h('button', { class: 'graphe-item' + (gr.id === this.courant ? ' actif' : '') + (gr.vide ? ' vide' : ''), type: 'button',
      onclick: () => { this.courant = gr.id; this.remplirMenu(); this.tracer(); } }, gr.titre)));
  }

  tracer() {
    if (!this.vue || !this.vue.isConnected) return;
    if (this.chart) { this.chart.destroy(); this.chart = null; }
    vider(this.vue);
    const liste = this.liste();
    const gr = liste.find((x) => x.id === this.courant) || liste[0];
    if (this.erreur) { this.vue.append(h('p', { class: 'graphes-vide' }, 'Graphiques indisponibles : ' + this.erreur)); return; }
    if (!gr) return;
    const exporter = h('button', { class: 'btn petit', type: 'button', disabled: !!gr.vide, onclick: () => this.exporter(gr) }, 'Exporter en PNG');
    const pleinEcran = h('button', { class: 'btn petit', type: 'button', disabled: !!gr.vide, title: 'Plein écran : le menu des graphiques reste visible (Échap pour quitter)', onclick: () => this.basculerPleinEcran() }, document.fullscreenElement ? 'Quitter le plein écran' : 'Plein écran');
    this.vue.append(h('div', { class: 'graphes-entete' }, h('div', null, h('h3', null, gr.titre), gr.aide ? h('p', { class: 'discret' }, gr.aide) : null), h('div', { class: 'graphes-actions' }, pleinEcran, exporter)));
    if (gr.vide) { this.vue.append(h('p', { class: 'graphes-vide' }, gr.vide)); return; }
    if (typeof window.Chart === 'undefined') { this.vue.append(h('p', { class: 'graphes-vide' }, 'La bibliothèque de graphiques n\'a pas pu être chargée (connexion internet requise).')); return; }
    this.canvas = h('canvas', { class: 'graphe-canvas' });
    const zoomable = gr.config.type !== 'doughnut';
    const outils = zoomable ? h('div', { class: 'graphes-zoom' },
      h('button', { type: 'button', title: 'Zoom avant (ou molette)', onclick: () => this.zoomer(0.7) }, '+'),
      h('button', { type: 'button', title: 'Zoom arrière', onclick: () => this.zoomer(1 / 0.7) }, '−'),
      h('button', { type: 'button', title: 'Réinitialiser (ou double-clic)', onclick: () => this.reinitialiserZoom() }, '⟲')) : null;
    this.vue.append(h('div', { class: 'graphes-toile' }, this.canvas, outils,
      zoomable ? h('div', { class: 'graphes-astuce discret' }, 'Molette : zoom · Glisser : déplacer · Double-clic : réinitialiser') : null));
    this.chart = new window.Chart(this.canvas, gr.config);
    if (zoomable) this.activerZoom();
    if (!this.ecouteFs) {
      this.ecouteFs = () => setTimeout(() => this.tracer(), 80);
      document.addEventListener('fullscreenchange', this.ecouteFs);
    }
  }

  basculerPleinEcran() {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    const racine = this.racine || this.vue;
    if (racine && racine.requestFullscreen) racine.requestFullscreen().catch(() => {});
  }

  /* ----- Zoom : molette, glisser pour déplacer, boutons, double-clic pour revenir ----- */
  zoomer(facteur, px = null, py = null) {
    const ch = this.chart; if (!ch || !ch.scales.x) return;
    const aire = ch.chartArea;
    const cx = px === null ? (aire.left + aire.right) / 2 : px, cy = py === null ? (aire.top + aire.bottom) / 2 : py;
    ['x', 'y'].forEach((axe) => {
      const sc = ch.scales[axe], opt = ch.options.scales[axe];
      if (!this.zoomBase) this.zoomBase = {};
      if (!this.zoomBase[axe]) this.zoomBase[axe] = { min: sc.min, max: sc.max, optMin: opt.min, optMax: opt.max };
      const centre = sc.getValueForPixel(axe === 'x' ? cx : cy);
      opt.min = centre - (centre - sc.min) * facteur; opt.max = centre + (sc.max - centre) * facteur;
      if (axe === 'y' && sc.min >= 0 && opt.min < 0) opt.min = 0;
    });
    ch.update('none');
  }

  deplacer(dxPx, dyPx) {
    const ch = this.chart; if (!ch || !ch.scales.x) return;
    ['x', 'y'].forEach((axe) => {
      const sc = ch.scales[axe], opt = ch.options.scales[axe];
      if (!this.zoomBase) this.zoomBase = {};
      if (!this.zoomBase[axe]) this.zoomBase[axe] = { min: sc.min, max: sc.max, optMin: opt.min, optMax: opt.max };
      const d = axe === 'x' ? sc.getValueForPixel(sc.left) - sc.getValueForPixel(sc.left + dxPx) : sc.getValueForPixel(sc.top) - sc.getValueForPixel(sc.top + dyPx);
      opt.min = sc.min + d; opt.max = sc.max + d;
    });
    ch.update('none');
  }

  reinitialiserZoom() {
    const ch = this.chart; if (!ch || !this.zoomBase) return;
    ['x', 'y'].forEach((axe) => {
      const b = this.zoomBase[axe]; if (!b) return;
      ch.options.scales[axe].min = b.optMin; ch.options.scales[axe].max = b.optMax;
    });
    this.zoomBase = null; ch.update();
  }

  activerZoom() {
    const cv = this.canvas; this.zoomBase = null;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = pos(e); this.zoomer(e.deltaY < 0 ? 0.8 : 1.25, x, y); }, { passive: false });
    let prec = null;
    cv.addEventListener('pointerdown', (e) => { prec = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); cv.classList.add('deplace'); });
    cv.addEventListener('pointermove', (e) => { if (!prec) return; this.deplacer(e.clientX - prec[0], e.clientY - prec[1]); prec = [e.clientX, e.clientY]; });
    const fin = () => { prec = null; cv.classList.remove('deplace'); };
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    cv.addEventListener('dblclick', () => this.reinitialiserZoom());
  }

  detruire() {
    if (this.chart) { this.chart.destroy(); this.chart = null; }
    if (this.ecouteFs) { document.removeEventListener('fullscreenchange', this.ecouteFs); this.ecouteFs = null; }
  }

  async exporter(gr) {
    if (!this.chart) return;
    const blob = await (await fetch(this.chart.toBase64Image('image/png', 1))).blob();
    telecharger(`graphique_${gr.id}.png`, blob, 'image/png');
  }
}
