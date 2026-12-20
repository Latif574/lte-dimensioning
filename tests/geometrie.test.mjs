import assert from 'node:assert/strict';
import * as G from '../web/js/geometrie.js';

const proche = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} : ${a} différent de ${b} (tolérance ${tol})`);
const rejette = (f, motif) => assert.throws(f, (e) => motif.test(e.message), `message attendu ${motif}`);

// surface : 0,1° x 0,1° près de Dakar = environ 119 km2
const carre = [[14.65, -17.5], [14.65, -17.4], [14.75, -17.4], [14.75, -17.5]];
proche(G.aireKm2(carre), 119, 1.5, 'aire du carré');

// sommets
assert.deepEqual(G.parserSommets('14.7, -17.4\n# commentaire\n\n14.8 -17.3\n14,9;-17,2'), [[14.7, -17.4], [14.8, -17.3], [14.9, -17.2]]);
rejette(() => G.parserSommets('14.7, -17.4\nabc'), /Ligne 2/);
rejette(() => G.parserSommets('14,7 -17,4'), /Ligne 1/);
rejette(() => G.parserSommets('95, 14'), /Ligne 1.*latitude/);
rejette(() => G.parserSommets('14, 195'), /Ligne 1.*longitude/);

// rectangle
const r = G.rectangleDepuisBornes(14.65, -17.5, 14.75, -17.4);
assert.equal(r.length, 4);
proche(G.aireKm2(r), 119, 1.5, 'rectangle');
rejette(() => G.rectangleDepuisBornes(14.75, -17.5, 14.65, -17.4), /sud/);
rejette(() => G.rectangleDepuisBornes(14.65, -17.4, 14.75, -17.5), /ouest/);
rejette(() => G.rectangleDepuisBornes(NaN, -17.5, 14.75, -17.4), /quatre/);

// cercle
const c = G.cercle(14.69, -17.44, 5);
proche(G.aireKm2(c), Math.PI * 25, 0.8, 'aire du cercle (48 côtés)');
rejette(() => G.cercle(14.69, -17.44, 0), /rayon/);
rejette(() => G.cercle(14.69, -17.44, 500), /grand/);

// validation
assert.equal(G.validerPolygone([...carre, carre[0]]).length, 4, 'le sommet de fermeture est retiré');
rejette(() => G.validerPolygone([[14, -17], [14.1, -17.1]]), /au moins 3/);
rejette(() => G.validerPolygone([[14, -17], [14.1, -17.1], [14.2, -17.2]]), /alignés/);
rejette(() => G.validerPolygone([[14, -17], [14.1, -17.1], [14.1, -17], [14, -17.1]]), /recoupe/);
rejette(() => G.validerPolygone([[91, -17], [14.1, -17.1], [14.1, -17]]), /Latitude/);

// simplification d'un contour très détaillé
const detaille = [];
for (let k = 0; k < 3000; k++) { const a = 2 * Math.PI * k / 3000; detaille.push([14.7 + 0.05 * Math.sin(a), -17.4 + 0.05 * Math.cos(a)]); }
const simple = G.simplifier(detaille, 400);
assert.ok(simple.length <= 400 && simple.length >= 50, `sommets : ${simple.length}`);
proche(G.aireKm2(simple), G.aireKm2(detaille), G.aireKm2(detaille) * 0.01, 'aire conservée à 1 %');

// GeoJSON : [longitude, latitude]
const anneau = carre.map(([la, lo]) => [lo, la]);
const poly = { type: 'Polygon', coordinates: [anneau.concat([anneau[0]])] };
let z = G.zonesDepuisGeoJSON(poly);
assert.equal(z.zones.length, 1);
assert.deepEqual(z.zones[0].polygone[0], [14.65, -17.5], 'latitude puis longitude');

const grand = anneau.map(([lo, la]) => [lo * 1, la * 1]);
const petit = [[-17.0, 14.0], [-16.99, 14.0], [-16.99, 14.01], [-17.0, 14.01]];
const multi = { type: 'Feature', properties: { name: 'Archipel' }, geometry: { type: 'MultiPolygon', coordinates: [[petit], [grand.concat([grand[0]])]] } };
z = G.zonesDepuisGeoJSON(multi, { multi: 'toutes' });
assert.equal(z.zones.length, 2); assert.equal(z.zones[0].nom, 'Archipel');
z = G.zonesDepuisGeoJSON(multi, { multi: 'plus-grand' });
assert.equal(z.zones.length, 1); proche(G.aireKm2(z.zones[0].polygone), 119, 1.5, 'plus grand polygone'); assert.equal(z.bilan.parties, 1);

const collection = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { name: 'Nord' }, geometry: poly },
  { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [-17.4, 14.7] } },
  { type: 'Feature', properties: { nom: 'Trouée' }, geometry: { type: 'Polygon', coordinates: [anneau, [[-17.45, 14.7], [-17.44, 14.7], [-17.44, 14.71]]] } },
] };
z = G.zonesDepuisGeoJSON(collection);
assert.deepEqual(z.zones.map((q) => q.nom), ['Nord', 'Trouée']);
assert.equal(z.bilan.ignores, 1); assert.equal(z.bilan.trous, 1);
assert.match(G.resume(z.bilan), /1 trou/);

// KML
const kml = `<?xml version="1.0"?><kml><Document>
  <Placemark><name><![CDATA[Plateau]]></name><Polygon><outerBoundaryIs><LinearRing><coordinates>
    -17.5,14.65,0 -17.4,14.65,0 -17.4,14.75,0 -17.5,14.75,0 -17.5,14.65,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
  <Placemark><name>Point</name><Point><coordinates>-17.4,14.7</coordinates></Point></Placemark></Document></kml>`;
z = G.zonesDepuisKML(kml);
assert.equal(z.zones.length, 1); assert.equal(z.zones[0].nom, 'Plateau'); proche(G.aireKm2(z.zones[0].polygone), 119, 1.5, 'kml'); assert.equal(z.bilan.ignores, 1);

// détection du format
assert.equal(G.zonesDepuisTexte(JSON.stringify(poly)).zones.length, 1);
assert.equal(G.zonesDepuisTexte('\uFEFF' + kml).zones.length, 1);
rejette(() => G.zonesDepuisTexte('bonjour'), /Format non reconnu/);
rejette(() => G.zonesDepuisTexte('  \n'), /vide/);
assert.equal(G.zonesDepuisTexte('{"type":"FeatureCollection","features":[]}').zones.length, 0);   // fichier valide mais sans contour
rejette(() => G.zonesDepuisTexte('{pas du json'), /JSON invalide/);

console.log('geometrie.js : tests OK');
