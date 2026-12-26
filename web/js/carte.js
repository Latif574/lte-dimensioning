/* Carte (Leaflet) : zones d'étude, sites générés, dessin de zones. Initialisée à la demande. */
import { h, icone, $ } from './util.js';

const FONDS = {
  plan: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }],
  sat: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' }],
};
const STYLE_APERCU = { color: '#c0392b', weight: 2, dashArray: '5 4', fillOpacity: 0.05, interactive: false };

export class Carte {
  constructor(conteneur, { couleur, surZoneDessinee, surZoneChoisie, surCoordonnees, surMessage }) {
    this.conteneur = conteneur;
    this.couleur = couleur;           // (zone) -> couleur de morphologie
    this.surZoneDessinee = surZoneDessinee;
    this.surZoneChoisie = surZoneChoisie;
    this.surCoordonnees = surCoordonnees;
    this.surMessage = surMessage;
    this.map = null; this.mode = null; this.pts = []; this.apercu = null;
    this.fond = 'plan'; this.fondLayer = null;
    this.couchesZones = new Map(); this.couchesSites = new Map();
    this.polygonesZones = new Map(); this.marqueurs = new Map();
  }

  get prete() { return !!this.map; }

  init() {
    if (this.map) { this.invalider(); return; }
    if (typeof L === 'undefined') {
      if (!this.indisponible) {
        this.indisponible = true;
        this.conteneur.append(h('div', { class: 'tableau-vide' }, icone('alerte', 22), h('p', null, 'La carte est indisponible : la bibliothèque Leaflet n\'a pas pu être chargée (connexion internet requise).')));
        this.dire('Carte indisponible : connexion internet requise.', true);
      }
      return;
    }
    this.zone = h('div', { class: 'carte-leaflet' });
    this.conteneur.append(this.zone, this.construireOutils(), this.construireLegende(),
      this.indice = h('div', { class: 'carte-indice', hidden: true }));
    this.map = L.map(this.zone, { preferCanvas: true, zoomControl: false, doubleClickZoom: true }).setView([14.6937, -17.4441], 11);
    L.control.zoom({ position: 'topright' }).addTo(this.map);
    this.fondLayer = L.tileLayer(...FONDS.plan).addTo(this.map);
    this.groupeZones = L.layerGroup().addTo(this.map);
    this.groupeSites = L.layerGroup().addTo(this.map);
    this.map.on('click', (e) => this.clic(e));
    this.map.on('dblclick', () => { if (this.mode === 'poly') this.terminerPolygone(); });
    this.map.on('mousemove', (e) => {
      if (this.surCoordonnees) this.surCoordonnees(e.latlng.lat, e.latlng.lng, this.map.getZoom());
      if (this.mode) this.majApercu([e.latlng.lat, e.latlng.lng]);
    });
    this.map.on('zoomend', () => { if (this.surCoordonnees) this.surCoordonnees(null, null, this.map.getZoom()); });
    if (window.ResizeObserver) new ResizeObserver(() => this.invalider()).observe(this.conteneur);
  }

  invalider() { if (this.map) this.map.invalidateSize(); }

  construireOutils() {
    const bouton = (nom, titre, f, libelle) => h('button', { class: 'carte-btn', type: 'button', title: titre, onclick: f }, icone(nom), libelle ? h('span', null, libelle) : null);
    this.btnPoly = bouton('polygone', 'Dessiner une zone (polygone)', () => this.demarrer('poly'), 'Polygone');
    this.btnRect = bouton('rectangle', 'Dessiner une zone (rectangle)', () => this.demarrer('rect'), 'Rectangle');
    const recherche = h('input', { type: 'text', class: 'carte-recherche', placeholder: 'Rechercher un lieu (ex. Dakar)', 'aria-label': 'Rechercher un lieu' });
    recherche.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.chercher(recherche.value); });
    const fond = h('select', { class: 'carte-fond', title: 'Fond de carte', onchange: (e) => this.choisirFond(e.target.value) },
      h('option', { value: 'plan' }, 'Plan'), h('option', { value: 'sat' }, 'Satellite'));
    this.selectFond = fond;
    return h('div', { class: 'carte-outils' }, this.btnPoly, this.btnRect,
      bouton('etendue', 'Tout voir', () => this.toutVoir()), h('span', { class: 'carte-sep' }), recherche,
      bouton('loupe', 'Rechercher', () => this.chercher(recherche.value)), fond);
  }

  construireLegende() {
    this.legende = h('div', { class: 'carte-legende' });
    return this.legende;
  }

  majLegende(morphologies, utilisees) {
    if (!this.legende) return;
    this.legende.replaceChildren(
      ...Object.entries(morphologies).filter(([k]) => utilisees.has(k)).map(([, m]) =>
        h('div', { class: 'leg-ligne' }, h('span', { class: 'leg-pastille', style: { borderColor: m.couleur } }), m.libelle)),
      h('div', { class: 'leg-ligne' }, h('span', { class: 'leg-site' }), 'Site (indicatif)'));
    this.legende.hidden = utilisees.size === 0;
  }

  choisirFond(cle) {
    if (!this.map || !FONDS[cle]) return;
    this.map.removeLayer(this.fondLayer);
    this.fondLayer = L.tileLayer(...FONDS[cle]).addTo(this.map);
    this.fond = cle;
    if (this.selectFond) this.selectFond.value = cle;
  }

  async chercher(q) {
    q = (q || '').trim();
    if (!q || !this.map) return;
    this.dire('Recherche de « ' + q + ' »...');
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q));
      const res = await r.json();
      if (!res.length) { this.dire('Lieu introuvable : ' + q, true); return; }
      this.map.flyTo([parseFloat(res[0].lat), parseFloat(res[0].lon)], 13);
      this.dire(res[0].display_name);
    } catch { this.dire('Recherche impossible (connexion internet requise).', true); }
  }

  dire(texte, erreur = false) { if (this.surMessage) this.surMessage(texte, erreur); }

  /* ---------- Dessin ---------- */
  demarrer(mode) {
    if (!this.map) return;
    this.annuler();
    this.mode = mode; this.pts = [];
    this.zone.style.cursor = 'crosshair';
    this.map.doubleClickZoom.disable();
    this.btnPoly.classList.toggle('actif', mode === 'poly');
    this.btnRect.classList.toggle('actif', mode === 'rect');
    this.indice.hidden = false;
    this.indice.textContent = mode === 'poly'
      ? 'Cliquez pour poser les sommets · double-clic ou Entrée pour terminer · Échap pour annuler'
      : 'Cliquez sur deux coins opposés du rectangle · Échap pour annuler';
  }

  annuler() {
    if (!this.map) return;
    if (this.apercu) { this.map.removeLayer(this.apercu); this.apercu = null; }
    this.mode = null; this.pts = [];
    this.zone.style.cursor = '';
    this.map.doubleClickZoom.enable();
    this.btnPoly.classList.remove('actif'); this.btnRect.classList.remove('actif');
    this.indice.hidden = true;
  }

  get enDessin() { return !!this.mode; }

  clic(e) {
    if (!this.mode) return;
    const ll = [e.latlng.lat, e.latlng.lng];
    if (this.mode === 'rect') {
      if (this.pts.length === 0) { this.pts.push(ll); this.majApercu(ll); return; }
      const a = this.pts[0];
      if (Math.abs(a[0] - ll[0]) < 1e-6 || Math.abs(a[1] - ll[1]) < 1e-6) { this.dire('Rectangle trop petit.', true); return; }
      this.finir([[a[0], a[1]], [a[0], ll[1]], [ll[0], ll[1]], [ll[0], a[1]]]);
    } else { this.pts.push(ll); this.majApercu(ll); }
  }

  majApercu(curseur) {
    if (this.apercu) { this.map.removeLayer(this.apercu); this.apercu = null; }
    if (!this.mode || this.pts.length === 0) return;
    this.apercu = this.mode === 'rect'
      ? L.rectangle([this.pts[0], curseur || this.pts[0]], STYLE_APERCU).addTo(this.map)
      : L.polyline(curseur ? this.pts.concat([curseur]) : this.pts, STYLE_APERCU).addTo(this.map);
  }

  terminerPolygone() {
    const propre = [];
    this.pts.forEach((p) => {
      const d = propre[propre.length - 1];
      if (!d || Math.abs(d[0] - p[0]) > 1e-7 || Math.abs(d[1] - p[1]) > 1e-7) propre.push(p);
    });
    if (propre.length < 3) { this.dire('Il faut au moins 3 sommets.', true); return; }
    this.finir(propre);
  }

  finir(latlngs) { this.annuler(); if (this.surZoneDessinee) this.surZoneDessinee(latlngs); }

  /* ---------- Contenu ---------- */
  dessinerZones(zones, selectionId, indicatifs = {}) {
    if (!this.map) return;
    this.groupeZones.clearLayers(); this.polygonesZones.clear();
    zones.forEach((z) => {
      const pts = z.polygone || indicatifs[z.id];
      if (!pts) return;
      const c = this.couleur(z), sel = z.id === selectionId;
      const poly = L.polygon(pts, { color: c, weight: sel ? 3.5 : 2, dashArray: sel || !z.polygone ? null : '6 4', fillColor: c, fillOpacity: sel ? 0.16 : 0.07 })
        .bindTooltip(z.polygone ? z.nom : `${z.nom} (emplacement indicatif, contour non défini)`, { sticky: true });
      poly.on('click', () => { if (!this.mode && this.surZoneChoisie) this.surZoneChoisie(z.id); });
      poly.addTo(this.groupeZones);
      this.polygonesZones.set(z.id, poly);
    });
  }

  dessinerSites(sitesParZone, zones) {
    if (!this.map) return;
    this.groupeSites.clearLayers(); this.marqueurs.clear();
    zones.forEach((z) => {
      const sites = sitesParZone[z.id];
      if (!sites) return;
      const c = this.couleur(z);
      sites.forEach((s) => {
        L.polygon(s.hex, { color: c, weight: 1, fillColor: c, fillOpacity: 0.2, interactive: false }).addTo(this.groupeSites);
        const m = L.circleMarker([s.lat, s.lon], { radius: 3.5, color: '#0b2a4a', weight: 1.5, fillColor: '#ffffff', fillOpacity: 1 })
          .bindTooltip(`${s.id} · ${z.nom}<br>${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}<br>${s.secteurs} secteur(s)`);
        m.addTo(this.groupeSites);
        this.marqueurs.set(s.id, m);
      });
    });
  }

  zoomZone(id) {
    const p = this.polygonesZones.get(id);
    if (p && this.map) this.map.fitBounds(p.getBounds(), { padding: [30, 30] });
  }

  toutVoir() {
    if (!this.map || this.polygonesZones.size === 0) return;
    const bounds = L.latLngBounds([]);
    this.polygonesZones.forEach((p) => bounds.extend(p.getBounds()));
    this.map.fitBounds(bounds, { padding: [30, 30] });
  }

  zoomSite(id) {
    const m = this.marqueurs.get(id);
    if (!m || !this.map) return;
    this.map.flyTo(m.getLatLng(), Math.max(this.map.getZoom(), 15));
    m.openTooltip();
  }
}
