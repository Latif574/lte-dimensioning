/* Définition précise d'une zone : coordonnées, cercle, sommets, fichier GeoJSON / KML, limites administratives (OpenStreetMap). */
import { h, fr, vider } from './util.js';
import { modale, Onglets } from './ui.js';

export const MAX_SOMMETS = 400;
export const MAX_ZONES_IMPORT = 50;
const KM_LAT = 110.574, KM_LON = 111.320;
const EPS = 1e-9;

/* ============ Fonctions pures (testées avec Node) ============ */
function projeter(pts) {
  const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const kx = KM_LON * Math.cos(lat0 * Math.PI / 180);
  const lon0 = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.map((p) => [(p[1] - lon0) * kx, (p[0] - lat0) * KM_LAT]);
}

export function aireKm2(pts) {
  if (!pts || pts.length < 3) return 0;
  const xy = projeter(pts);
  let s = 0;
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i], b = xy[(i + 1) % xy.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

export function nettoyer(pts) {
  const sortie = [];
  for (const p of pts) {
    const d = sortie[sortie.length - 1];
    if (!d || Math.abs(d[0] - p[0]) > EPS || Math.abs(d[1] - p[1]) > EPS) sortie.push([p[0], p[1]]);
  }
  if (sortie.length > 1) {
    const a = sortie[0], b = sortie[sortie.length - 1];
    if (Math.abs(a[0] - b[0]) <= EPS && Math.abs(a[1] - b[1]) <= EPS) sortie.pop();
  }
  return sortie;
}

function segmentsSeCoupent(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
  return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
}

/* Renvoie [i, j] (numéros de côtés, à partir de 1) si le polygone se recoupe, sinon null. */
export function autoIntersection(pts) {
  const xy = projeter(pts), n = xy.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsSeCoupent(xy[i], xy[(i + 1) % n], xy[j], xy[(j + 1) % n])) return [i + 1, j + 1];
    }
  }
  return null;
}

/* Valide et nettoie un contour ; lève une Error avec un message lisible. */
export function validerPolygone(brut, { maxSommets = MAX_SOMMETS } = {}) {
  const pts = nettoyer(brut);
  if (pts.length < 3) throw new Error('Il faut au moins 3 sommets distincts.');
  pts.forEach((p, i) => {
    if (!(Math.abs(p[0]) <= 90)) throw new Error(`Latitude hors limites (−90 à 90) au sommet ${i + 1}.`);
    if (!(Math.abs(p[1]) <= 180)) throw new Error(`Longitude hors limites (−180 à 180) au sommet ${i + 1}.`);
  });
  if (pts.length > maxSommets) throw new Error(`Trop de sommets (maximum ${maxSommets}).`);
  const croise = autoIntersection(pts);
  if (croise) throw new Error(`Le polygone se recoupe lui-même (côtés ${croise[0]} et ${croise[1]}).`);
  if (aireKm2(pts) < 1e-6) throw new Error('La surface est nulle : les sommets sont alignés.');
  return pts;
}

function dp(pts, tol) {
  if (pts.length < 3) return pts.map((_, i) => i);
  const garde = new Array(pts.length).fill(false);
  garde[0] = garde[pts.length - 1] = true;
  const pile = [[0, pts.length - 1]];
  while (pile.length) {
    const [a, b] = pile.pop();
    let dmax = -1, idx = -1;
    const ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l2));
      const d = Math.hypot(pts[i][0] - (ax + t * dx), pts[i][1] - (ay + t * dy));
      if (d > dmax) { dmax = d; idx = i; }
    }
    if (dmax > tol && idx > 0) { garde[idx] = true; pile.push([a, idx], [idx, b]); }
  }
  return garde.map((g, i) => (g ? i : -1)).filter((i) => i >= 0);
}

/* Réduit un contour à `max` sommets au plus (Douglas-Peucker, tolérance croissante). */
export function simplifier(pts, max = MAX_SOMMETS) {
  let courant = nettoyer(pts);
  if (courant.length <= max) return courant;
  const xy = projeter(courant);
  const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
  let tol = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1e-5;
  let indices = courant.map((_, i) => i);
  for (let essai = 0; essai < 60 && indices.length > max; essai++) {
    const ouvert = xy.concat([xy[0]]);
    indices = dp(ouvert, tol).filter((i) => i < xy.length);
    tol *= 1.5;
  }
  return indices.map((i) => courant[i]);
}

function lignesNombres(ligne, n) {
  let morceaux;
  if (/[;\t]/.test(ligne)) morceaux = ligne.split(/[;\t]+/).map((s) => s.trim().replace(',', '.'));
  else morceaux = ligne.split(/[,\s]+/);
  morceaux = morceaux.filter(Boolean);
  if (morceaux.length !== n) return null;
  const v = morceaux.map(Number);
  return v.every((x) => isFinite(x)) ? v : null;
}

/* Une ligne par sommet : « latitude, longitude » (point décimal) ou « latitude ; longitude » (virgule décimale). */
export function parserSommets(texte) {
  const pts = [];
  String(texte).split(/\r?\n/).forEach((brute, i) => {
    const l = brute.trim();
    if (!l || l.startsWith('#')) return;
    const v = lignesNombres(l, 2);
    if (!v) throw new Error(`Ligne ${i + 1} : deux nombres attendus (latitude, longitude). Utilisez le point comme séparateur décimal, ou le point-virgule entre les deux valeurs.`);
    if (Math.abs(v[0]) > 90) throw new Error(`Ligne ${i + 1} : la latitude doit être comprise entre −90 et 90 (écrivez d'abord la latitude, puis la longitude).`);
    if (Math.abs(v[1]) > 180) throw new Error(`Ligne ${i + 1} : la longitude doit être comprise entre −180 et 180.`);
    pts.push([v[0], v[1]]);
  });
  return pts;
}

export function rectangleDepuisBornes(latSud, lonOuest, latNord, lonEst) {
  const v = [latSud, lonOuest, latNord, lonEst];
  if (!v.every((x) => typeof x === 'number' && isFinite(x))) throw new Error('Renseignez les quatre coordonnées du rectangle.');
  if (Math.abs(latSud) > 90 || Math.abs(latNord) > 90) throw new Error('Les latitudes doivent être comprises entre −90 et 90.');
  if (Math.abs(lonOuest) > 180 || Math.abs(lonEst) > 180) throw new Error('Les longitudes doivent être comprises entre −180 et 180.');
  if (!(latSud < latNord)) throw new Error('La latitude sud doit être inférieure à la latitude nord.');
  if (!(lonOuest < lonEst)) throw new Error('La longitude ouest doit être inférieure à la longitude est.');
  return [[latSud, lonOuest], [latSud, lonEst], [latNord, lonEst], [latNord, lonOuest]];
}

export function cercle(lat, lon, rayonKm, n = 48) {
  if (![lat, lon, rayonKm].every((x) => typeof x === 'number' && isFinite(x))) throw new Error('Renseignez la latitude, la longitude et le rayon.');
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('Coordonnées du centre hors limites.');
  if (!(rayonKm > 0)) throw new Error('Le rayon doit être strictement positif.');
  if (rayonKm > 300) throw new Error('Rayon trop grand (maximum 300 km).');
  const kx = KM_LON * Math.cos(lat * Math.PI / 180);
  const pts = [];
  for (let k = 0; k < n; k++) {
    const a = 2 * Math.PI * k / n;
    pts.push([lat + rayonKm * Math.sin(a) / KM_LAT, lon + rayonKm * Math.cos(a) / kx]);
  }
  return pts;
}

/* ----- GeoJSON ----- */
function anneauVersZone(anneau, nom, bilan) {
  try {
    const brut = anneau.map((c) => [Number(c[1]), Number(c[0])]);
    const pts = validerPolygone(simplifier(brut, MAX_SOMMETS));
    return { nom: nom || null, polygone: pts, aire: aireKm2(pts) };
  } catch (e) { bilan.invalides.push(e.message); return null; }
}

function collecter(geom, nom, sortie, bilan) {
  if (!geom || typeof geom !== 'object') return;
  switch (geom.type) {
    case 'Polygon': {
      const z = Array.isArray(geom.coordinates) && geom.coordinates[0] ? anneauVersZone(geom.coordinates[0], nom, bilan) : null;
      if (z) { sortie.push(z); bilan.trous += Math.max(0, geom.coordinates.length - 1); }
      break;
    }
    case 'MultiPolygon':
      (geom.coordinates || []).forEach((poly, i) => {
        const z = poly && poly[0] ? anneauVersZone(poly[0], nom, bilan) : null;
        if (z) { z.partie = i + 1; sortie.push(z); bilan.trous += Math.max(0, poly.length - 1); }
      });
      break;
    case 'GeometryCollection': (geom.geometries || []).forEach((g) => collecter(g, nom, sortie, bilan)); break;
    case 'Feature': collecter(geom.geometry, nom || (geom.properties && (geom.properties.name || geom.properties.nom || geom.properties.NAME)) || null, sortie, bilan); break;
    case 'FeatureCollection': (geom.features || []).forEach((f) => collecter(f, null, sortie, bilan)); break;
    default: bilan.ignores += 1;
  }
}

/* multi : 'toutes' (une zone par polygone) ou 'plus-grand' (le plus grand polygone de chaque objet). */
export function zonesDepuisGeoJSON(obj, { multi = 'toutes' } = {}) {
  const bilan = { invalides: [], ignores: 0, trous: 0 };
  const brutes = [];
  collecter(obj, null, brutes, bilan);
  let zones = brutes;
  if (multi === 'plus-grand') {
    const groupes = new Map();
    brutes.forEach((z) => {
      const cle = z.nom || '';
      if (!groupes.has(cle) || groupes.get(cle).aire < z.aire) groupes.set(cle, z);
    });
    bilan.parties = brutes.length - groupes.size;
    zones = Array.from(groupes.values());
  }
  if (zones.length > MAX_ZONES_IMPORT) { bilan.tronque = zones.length - MAX_ZONES_IMPORT; zones = zones.slice(0, MAX_ZONES_IMPORT); }
  return { zones: zones.map(({ nom, polygone }) => ({ nom, polygone })), bilan };
}

/* ----- KML (analyse sans DOM : fonctionne aussi sous Node) ----- */
const decoder = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

export function zonesDepuisKML(texte) {
  const bilan = { invalides: [], ignores: 0, trous: 0 };
  const zones = [];
  const blocs = texte.match(/<Placemark[\s\S]*?<\/Placemark>/gi) || [texte];
  blocs.forEach((bloc) => {
    const nomM = bloc.match(/<name>([\s\S]*?)<\/name>/i);
    const nom = nomM ? decoder(nomM[1]) : null;
    const contours = bloc.match(/<outerBoundaryIs>[\s\S]*?<\/outerBoundaryIs>/gi) || [];
    const trous = (bloc.match(/<innerBoundaryIs>/gi) || []).length;
    if (!contours.length) bilan.ignores += 1;
    contours.forEach((c, i) => {
      const m = c.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
      if (!m) return;
      const coords = m[1].trim().split(/\s+/).map((t) => t.split(',').map(Number)).filter((a) => a.length >= 2 && a.every((x, k) => k > 1 || isFinite(x)));
      const z = anneauVersZone(coords, nom && contours.length > 1 ? `${nom} ${i + 1}` : nom, bilan);
      if (z) zones.push(z);
    });
    bilan.trous += trous;
  });
  const gardes = zones.slice(0, MAX_ZONES_IMPORT);
  if (zones.length > MAX_ZONES_IMPORT) bilan.tronque = zones.length - MAX_ZONES_IMPORT;
  return { zones: gardes.map(({ nom, polygone }) => ({ nom, polygone })), bilan };
}

export function zonesDepuisTexte(texte) {
  const t = String(texte).replace(/^\uFEFF/, '').trim();
  if (!t) throw new Error('Le fichier est vide.');
  if (t.startsWith('{') || t.startsWith('[')) {
    let obj;
    try { obj = JSON.parse(t); } catch { throw new Error('Fichier illisible : JSON invalide.'); }
    return zonesDepuisGeoJSON(obj, { multi: 'toutes' });
  }
  if (/<kml[\s>]|<Placemark/i.test(t)) return zonesDepuisKML(t);
  throw new Error('Format non reconnu : utilisez un fichier GeoJSON (.geojson, .json) ou KML (.kml).');
}

export function resume(bilan) {
  const m = [];
  if (bilan.trous) m.push(`${bilan.trous} trou(s) ignoré(s)`);
  if (bilan.parties) m.push(`${bilan.parties} partie(s) secondaire(s) ignorée(s)`);
  if (bilan.ignores) m.push(`${bilan.ignores} objet(s) sans contour ignoré(s)`);
  if (bilan.invalides.length) m.push(`${bilan.invalides.length} contour(s) invalide(s) ignoré(s)`);
  if (bilan.tronque) m.push(`${bilan.tronque} zone(s) au-delà de ${MAX_ZONES_IMPORT} ignorée(s)`);
  return m.join(' · ');
}

/* ----- Recherche d'un lieu avec son contour (service Nominatim d'OpenStreetMap) ----- */
export async function chercherLieux(q, { limite = 6 } = {}) {
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&polygon_geojson=1&polygon_threshold=0.0005&limit=' + limite + '&q=' + encodeURIComponent(q);
  const r = await fetch(url, { headers: { 'Accept-Language': 'fr' } });
  if (!r.ok) throw new Error('Le service de recherche est indisponible.');
  const res = await r.json();
  return res.map((x) => ({ nom: x.display_name, type: [x.category || x.class, x.type].filter(Boolean).join(' · '), geojson: x.geojson || null }));
}

/* ============ Interface ============ */
const pane = (...enfants) => h('div', { class: 'geo-pane' }, ...enfants);
const champNombre = (id, lib, valeur, extra = {}) => h('label', { class: 'form-ligne' }, h('span', { class: 'form-lib' }, lib),
  h('span', { class: 'form-ctrl' }, h('input', { type: 'number', id, step: 'any', value: valeur ?? '', ...extra })));
const lire = (id) => { const v = document.getElementById(id).value; return v === '' ? NaN : Number(v); };

function paneRectangle(majApercu) {
  const noeud = pane(
    h('p', { class: 'discret' }, 'Coin sud-ouest et coin nord-est, en degrés décimaux (latitude positive au nord, longitude négative à l\'ouest).'),
    champNombre('geo-sud', 'Latitude sud', '', { placeholder: '14.65' }), champNombre('geo-ouest', 'Longitude ouest', '', { placeholder: '-17.50' }),
    champNombre('geo-nord', 'Latitude nord', '', { placeholder: '14.75' }), champNombre('geo-est', 'Longitude est', '', { placeholder: '-17.40' }));
  noeud.addEventListener('input', majApercu);
  return { noeud, lire: () => ({ polygone: validerPolygone(rectangleDepuisBornes(lire('geo-sud'), lire('geo-ouest'), lire('geo-nord'), lire('geo-est'))) }) };
}

function paneCercle(majApercu) {
  const noeud = pane(
    h('p', { class: 'discret' }, 'Zone circulaire autour d\'un point (approchée par un polygone de 48 côtés).'),
    champNombre('geo-clat', 'Latitude du centre', '', { placeholder: '14.6937' }), champNombre('geo-clon', 'Longitude du centre', '', { placeholder: '-17.4441' }),
    champNombre('geo-crayon', 'Rayon (km)', '', { placeholder: '5', min: '0' }));
  noeud.addEventListener('input', majApercu);
  return { noeud, lire: () => ({ polygone: validerPolygone(cercle(lire('geo-clat'), lire('geo-clon'), lire('geo-crayon'))) }) };
}

function paneSommets(majApercu) {
  const zone = h('textarea', { id: 'geo-sommets', class: 'geo-sommets', rows: '8', spellcheck: 'false', placeholder: '14.7050, -17.4650\n14.7050, -17.4250\n14.6650, -17.4250\n14.6650, -17.4650' });
  const noeud = pane(h('p', { class: 'discret' }, 'Un sommet par ligne : latitude, longitude (point décimal). Vous pouvez coller des lignes depuis un tableur (séparateur tabulation ou point-virgule).'), zone);
  zone.addEventListener('input', majApercu);
  return { noeud, lire: () => ({ polygone: validerPolygone(parserSommets(zone.value)) }) };
}

function paneFichier(majApercu) {
  const entree = h('input', { type: 'file', id: 'geo-fichier', accept: '.geojson,.json,.kml,application/json,application/geo+json,application/vnd.google-earth.kml+xml' });
  const etat = h('p', { class: 'geo-etat' });
  let charge = null;
  entree.addEventListener('change', async () => {
    charge = null; etat.className = 'geo-etat'; etat.textContent = '';
    const f = entree.files[0];
    if (!f) { majApercu(); return; }
    try {
      if (f.size > 5 * 1024 * 1024) throw new Error('Fichier trop volumineux (maximum 5 Mo).');
      const r = zonesDepuisTexte(await f.text());
      if (!r.zones.length) throw new Error('Aucun contour exploitable dans ce fichier : il doit contenir au moins un polygone (GeoJSON : Polygon ou MultiPolygon ; KML : Polygon). Les points et les lignes sont ignorés.');
      charge = r;
      const noms = r.zones.slice(0, 4).map((z, i) => z.nom || `Zone ${i + 1}`).join(', ');
      const s = resume(r.bilan);
      etat.textContent = `${r.zones.length} polygone(s) trouvé(s) : ${noms}${r.zones.length > 4 ? ', …' : ''}${s ? ' · ' + s : ''}`;
    } catch (e) { etat.className = 'geo-etat erreur'; etat.textContent = e.message; }
    majApercu();
  });
  const noeud = pane(h('p', { class: 'discret' }, 'Fichier GeoJSON ou KML contenant les contours : chaque polygone devient une zone d\'étude (jusqu\'à 50). Le fichier ne donne que la forme et la surface ; le nombre d\'abonnés est celui saisi plus haut. Les trous éventuels sont ignorés.'), entree, etat);
  return { noeud, lire: () => { if (!charge) throw new Error('Choisissez un fichier GeoJSON ou KML valide.'); return { zones: charge.zones, info: resume(charge.bilan) }; } };
}

function paneLieu(majApercu) {
  const q = h('input', { type: 'text', id: 'geo-q', class: 'champ-large', placeholder: 'Ex. Pikine, Dakar, Rufisque…', 'data-pas-entree': '1' });
  const bouton = h('button', { class: 'btn', type: 'button' }, 'Rechercher');
  const etat = h('p', { class: 'geo-etat' });
  const liste = h('div', { class: 'geo-lieux', role: 'radiogroup' });
  let resultats = [], choisi = -1;
  async function chercher() {
    const texte = q.value.trim();
    if (!texte) return;
    etat.className = 'geo-etat'; etat.textContent = 'Recherche en cours…'; vider(liste); resultats = []; choisi = -1;
    try {
      resultats = await chercherLieux(texte);
      etat.textContent = resultats.length ? 'Choisissez le lieu dont vous voulez utiliser les limites :' : 'Aucun lieu trouvé.';
      resultats.forEach((r, i) => {
        const poly = r.geojson && /Polygon/.test(r.geojson.type);
        const radio = h('input', { type: 'radio', name: 'geo-lieu', value: String(i), disabled: !poly, onchange: () => { choisi = i; majApercu(); } });
        liste.append(h('label', { class: 'geo-lieu' + (poly ? '' : ' sans') }, radio,
          h('span', null, h('strong', null, r.nom.split(',').slice(0, 2).join(',')), h('span', { class: 'discret' }, ` · ${r.type || ''} · ${poly ? 'contour disponible' : 'pas de contour (point)'}`),
            h('span', { class: 'geo-lieu-plein discret' }, r.nom))));
      });
    } catch (e) { etat.className = 'geo-etat erreur'; etat.textContent = /Failed to fetch|NetworkError/i.test(e.message) ? 'Recherche impossible (connexion internet requise).' : e.message; }
  }
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); chercher(); } });
  bouton.addEventListener('click', chercher);
  const noeud = pane(h('p', { class: 'discret' }, 'Recherche d\'une commune, d\'un quartier ou d\'un département : l\'outil utilise ses limites administratives exactes (données OpenStreetMap).'),
    h('div', { class: 'geo-recherche' }, q, bouton), etat, liste);
  return { noeud, lire: () => {
    if (choisi < 0) throw new Error('Recherchez un lieu puis choisissez un résultat avec contour.');
    const r = zonesDepuisGeoJSON(resultats[choisi].geojson, { multi: 'plus-grand' });
    if (!r.zones.length) throw new Error('Ce lieu n\'a pas de contour exploitable.');
    r.zones[0].nom = r.zones[0].nom || resultats[choisi].nom.split(',')[0];
    return { zones: [r.zones[0]], info: resume(r.bilan) };
  } };
}

/* Panneau à onglets partagé par la boîte « zone précise » et l'assistant « nouveau projet ». */
export function construirePanneau({ avecDessin = false, avecSurface = false, avecPlusTard = false, onglet = 'lieu', sansOnglets = false, seulement = null, surSurface = null } = {}) {
  const racine = h('div', { class: 'geo-panneau' + (sansOnglets ? ' sans-onglets' : '') });
  const onglets = new Onglets(racine);
  const apercu = h('div', { class: 'geo-apercu' });
  const panes = {};
  const majApercu = (evt) => {
    apercu.className = 'geo-apercu';
    const id = onglets.actif, p = panes[id];
    if (!p || !p.apercu) { apercu.textContent = ''; if (surSurface) surSurface(null, false); return; }
    try {
      const r = p.lire();
      const pts = r.polygone || (r.zones && r.zones.length === 1 ? r.zones[0].polygone : null);
      apercu.textContent = pts ? `Surface estimée : ${fr(aireKm2(pts), 3)} km² · ${pts.length} sommet(s)` : (r.zones ? `${r.zones.length} zone(s)` : '');
      if (surSurface) surSurface(pts ? aireKm2(pts) : null, !!(r.zones && r.zones.length > 1));
    } catch (e) { if (evt) { apercu.classList.add('erreur'); apercu.textContent = e.message; } else apercu.textContent = ''; if (surSurface) surSurface(null, false); }
  };
  const ajouter = (id, libelle, p, avecApercu = true) => { if (seulement && !seulement.includes(id)) return; if (typeof p === 'function') p = p(); panes[id] = { ...p, apercu: avecApercu }; onglets.ajouter(id, libelle, p.noeud); };
  ajouter('lieu', 'Lieu', () => paneLieu(majApercu));
  ajouter('rect', 'Rectangle', () => paneRectangle(majApercu));
  ajouter('cercle', 'Cercle', () => paneCercle(majApercu));
  ajouter('sommets', 'Sommets', () => paneSommets(majApercu));
  ajouter('fichier', 'Fichier', () => paneFichier(majApercu));
  if (avecDessin) ajouter('dessin', 'Dessin sur la carte', { noeud: pane(h('p', null, 'La carte s\'ouvrira après la création : dessinez un polygone ou un rectangle, puis la zone sera ajoutée.')), lire: () => ({ dessin: true }) }, false);
  if (avecSurface) {
    const s = h('input', { type: 'number', id: 'geo-surface', min: '0.001', step: 'any', value: '10' });
    ajouter('surface', 'Surface seule', { noeud: pane(h('p', { class: 'discret' }, 'Sans géométrie : la zone n\'est pas placée sur la carte et ses sites ne sont pas positionnés.'),
      h('label', { class: 'form-ligne' }, h('span', { class: 'form-lib' }, 'Surface (km²)'), h('span', { class: 'form-ctrl' }, s))),
      lire: () => { const v = Number(s.value); if (!(v > 0)) throw new Error('La surface doit être strictement positive.'); return { surface_km2: v }; } }, false);
  }
  if (avecPlusTard) ajouter('plustard', 'Plus tard', { noeud: pane(h('p', null, 'Le projet est créé sans zone. Ajoutez-en ensuite avec Dimensionnement > Nouvelle zone d\'étude.')), lire: () => ({ aucune: true }) }, false);
  onglets.choisir(onglet);
  racine.append(apercu);
  const origine = onglets.choisir.bind(onglets);
  onglets.choisir = (id) => { origine(id); majApercu(); };
  majApercu();
  return {
    noeud: racine, onglets,
    /* { zones:[{nom,polygone}], info } | { dessin:true } | { surface_km2 } | { aucune:true } */
    lire: () => {
      const r = panes[onglets.actif].lire();
      if (r.polygone) return { zones: [{ nom: null, polygone: r.polygone }] };
      return r;
    },
  };
}

export function dialogueGeometrie({ titre = 'Définir une zone avec précision', onglet = 'lieu', unique = false } = {}) {
  return new Promise((resolve) => {
    const panneau = construirePanneau({ onglet });
    const erreur = h('div', { class: 'erreur-form', role: 'alert' });
    let resultat = null;
    modale({
      titre, large: true, contenu: h('div', null, panneau.noeud, erreur),
      boutons: [{ label: 'Annuler', valeur: false }, { label: 'OK', primaire: true, action: () => {
        try {
          const r = panneau.lire();
          if (!r.zones || !r.zones.length) throw new Error('Aucune zone définie.');
          if (unique && r.zones.length !== 1) throw new Error('Ce fichier contient plusieurs polygones : choisissez-en un seul ici, ou utilisez « Nouvelle zone d\'étude ».');
          resultat = r;
        } catch (e) { erreur.textContent = e.message; return false; }
      } }],
      surFermeture: () => resolve(resultat),
    });
  });
}
