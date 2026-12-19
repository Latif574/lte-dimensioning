const assert = require('assert');
const G = require('../web/geo.js');

// carré 0,1 x 0,1 degré près de Dakar : environ 119 km2
const carre = [[14.65, -17.5], [14.65, -17.4], [14.75, -17.4], [14.75, -17.5]];
const aire = G.aireKm2(carre);
assert(aire > 118.5 && aire < 120.5, 'aire du carré : ' + aire);

// 201 sites placés sur une zone de 50 km2
const lat0 = 14.7, lon0 = -17.45, kx = 111.32 * Math.cos(lat0 * Math.PI / 180), s = Math.sqrt(50);
const zone = [
  [lat0 - s / 2 / 110.574, lon0 - s / 2 / kx], [lat0 - s / 2 / 110.574, lon0 + s / 2 / kx],
  [lat0 + s / 2 / 110.574, lon0 + s / 2 / kx], [lat0 + s / 2 / 110.574, lon0 - s / 2 / kx]
];
const a = G.aireKm2(zone);
assert(Math.abs(a - 50) < 0.01, 'aire 50 km2 : ' + a);
const pl = G.placerSites(zone, 201, a / 201);
assert.strictEqual(pl.sites.length, 201);
assert.strictEqual(pl.hexagones.length, 201);
console.log('geo.js : tests OK');
