/* Géométrie : aire d'une zone et placement des sites sur un réseau hexagonal.
   Fonctionne dans le navigateur (window.Geo) et dans Node (module.exports). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Geo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KM_LAT = 110.574;
  var KM_LON = 111.320;

  // Projection locale (km) centrée sur le centre de la zone. Points = [lat, lon].
  function projection(latlngs) {
    var lat0 = 0, lon0 = 0;
    latlngs.forEach(function (p) { lat0 += p[0]; lon0 += p[1]; });
    lat0 /= latlngs.length; lon0 /= latlngs.length;
    var kx = KM_LON * Math.cos(lat0 * Math.PI / 180);
    return {
      versXY: function (p) { return [(p[1] - lon0) * kx, (p[0] - lat0) * KM_LAT]; },
      versLL: function (x, y) { return [lat0 + y / KM_LAT, lon0 + x / kx]; }
    };
  }

  function aireKm2(latlngs) {
    var xy = latlngs.map(projection(latlngs).versXY), s = 0;
    for (var i = 0; i < xy.length; i++) {
      var a = xy[i], b = xy[(i + 1) % xy.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s) / 2;
  }

  function dansPolygone(x, y, poly) {
    var dedans = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) dedans = !dedans;
    }
    return dedans;
  }

  function distSegment(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    var t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  // > 0 à l'intérieur, < 0 à l'extérieur (distance au bord, en km)
  function distanceSignee(x, y, poly) {
    var d = Infinity;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      d = Math.min(d, distSegment(x, y, a[0], a[1], b[0], b[1]));
    }
    return dansPolygone(x, y, poly) ? d : -d;
  }

  /* Place n sites sur un réseau hexagonal dont chaque maille a la surface aireSite (km²).
     On garde les n mailles les plus "à l'intérieur" de la zone. */
  function placerSites(latlngs, n, aireSite) {
    var pr = projection(latlngs), poly = latlngs.map(pr.versXY);
    var d = Math.sqrt(2 * aireSite / Math.sqrt(3));   // distance entre sites voisins
    var rho = d / Math.sqrt(3);                        // rayon de l'hexagone
    var h = d * Math.sqrt(3) / 2;                      // distance entre rangées
    var minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    poly.forEach(function (p) {
      minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]);
      miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]);
    });
    var cand = [];
    for (var j = Math.floor(miny / h) - 1; j <= Math.ceil(maxy / h) + 1; j++) {
      var y = j * h, decal = (((j % 2) + 2) % 2) * d / 2;
      for (var i = Math.floor((minx - decal) / d) - 1; i <= Math.ceil((maxx - decal) / d) + 1; i++) {
        var x = i * d + decal, sd = distanceSignee(x, y, poly);
        if (sd >= -rho) cand.push({ x: x, y: y, sd: sd });
      }
    }
    cand.sort(function (a, b) { return b.sd - a.sd; });
    var choisis = cand.slice(0, n);
    return {
      sites: choisis.map(function (c) { return pr.versLL(c.x, c.y); }),
      hexagones: choisis.map(function (c) {
        var pts = [];
        for (var k = 0; k < 6; k++) {
          var ang = (30 + 60 * k) * Math.PI / 180;
          pts.push(pr.versLL(c.x + rho * Math.cos(ang), c.y + rho * Math.sin(ang)));
        }
        return pts;
      }),
      pas: d, rayonHex: rho
    };
  }

  return { projection: projection, aireKm2: aireKm2, dansPolygone: dansPolygone,
           distanceSignee: distanceSignee, placerSites: placerSites };
});
