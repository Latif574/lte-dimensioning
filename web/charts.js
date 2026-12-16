/* Mini bibliothèque de graphiques (canvas, sans dépendance). window.Charts.draw(canvas, spec)
   spec = { titre, xlabel, ylabel, kind: 'line' | 'bar',
            series: [{ label, color, x: [], y: [], dash: bool }],      (line)
            cats: [], values: [], couleur, surligne: indice,            (bar)
            vline: { x, label, color } } */
(function (root) {
  'use strict';

  function ticks(lo, hi, n) {
    var span = hi - lo || 1, pas = Math.pow(10, Math.floor(Math.log10(span / n)));
    var err = (span / n) / pas;
    pas *= err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
    var t = [], v = Math.ceil(lo / pas - 1e-9) * pas;
    for (; v <= hi + pas * 1e-9; v += pas) t.push(Math.round(v / pas) * pas);
    return t;
  }

  function fmt(v) {
    if (Math.abs(v) >= 1000) return Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 0 });
    if (Math.abs(v) >= 10 || v === Math.round(v)) return String(Math.round(v * 100) / 100).replace('.', ',');
    return Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  }

  function draw(canvas, spec) {
    var dpr = window.devicePixelRatio || 1;
    var W = canvas.clientWidth || 600, H = canvas.clientHeight || 260;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    var c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);

    var L = 62, R = 16, T = 30, B = 46, w = W - L - R, h = H - T - B;
    c.font = 'bold 13px "Segoe UI", Arial, sans-serif';
    c.fillStyle = '#1d2733'; c.textAlign = 'center';
    c.fillText(spec.titre || '', W / 2, 18);

    var xs, ys = [], bar = spec.kind === 'bar';
    if (bar) { ys = spec.values.slice(); }
    else {
      xs = []; spec.series.forEach(function (s) { xs = xs.concat(s.x); ys = ys.concat(s.y); });
    }
    var ymax = Math.max.apply(null, ys), ymin = bar ? 0 : Math.min(0, Math.min.apply(null, ys));
    var yt = ticks(ymin, ymax * 1.08, 5); ymax = Math.max(ymax * 1.08, yt[yt.length - 1]);
    var Y = function (v) { return T + h - (v - ymin) / (ymax - ymin) * h; };

    var X, xt = [];
    if (bar) {
      var n = spec.cats.length, bw = w / n;
      X = function (i) { return L + bw * (i + 0.5); };
    } else {
      var xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs);
      xt = ticks(xmin, xmax, 6);
      X = function (v) { return L + (v - xmin) / ((xmax - xmin) || 1) * w; };
    }

    // grille + axes
    c.font = '11px "Segoe UI", Arial, sans-serif'; c.strokeStyle = '#e1e6ec'; c.lineWidth = 1;
    c.fillStyle = '#4a5b6e'; c.textAlign = 'right';
    yt.forEach(function (v) {
      var y = Math.round(Y(v)) + 0.5;
      c.beginPath(); c.moveTo(L, y); c.lineTo(L + w, y); c.stroke();
      c.fillText(fmt(v), L - 6, y + 4);
    });
    c.textAlign = 'center';
    if (bar) spec.cats.forEach(function (t, i) { c.fillText(String(t), X(i), T + h + 16); });
    else xt.forEach(function (v) {
      var x = Math.round(X(v)) + 0.5;
      c.beginPath(); c.moveTo(x, T); c.lineTo(x, T + h); c.stroke();
      c.fillText(fmt(v), x, T + h + 16);
    });
    c.strokeStyle = '#6b7b8c';
    c.beginPath(); c.moveTo(L + 0.5, T); c.lineTo(L + 0.5, T + h + 0.5); c.lineTo(L + w, T + h + 0.5); c.stroke();

    // données
    if (bar) {
      var largeur = Math.min(54, bw * 0.62);
      spec.values.forEach(function (v, i) {
        c.fillStyle = (i === spec.surligne) ? '#c0392b' : (spec.couleur || '#2B5C8A');
        c.fillRect(X(i) - largeur / 2, Y(v), largeur, Y(0) - Y(v));
        c.fillStyle = '#1d2733'; c.font = '11px "Segoe UI", Arial, sans-serif'; c.textAlign = 'center';
        c.fillText(fmt(v), X(i), Y(v) - 4);
      });
    } else {
      spec.series.forEach(function (s) {
        c.strokeStyle = s.color; c.lineWidth = 2; c.setLineDash(s.dash ? [6, 4] : []);
        c.beginPath();
        s.x.forEach(function (xv, i) { i ? c.lineTo(X(xv), Y(s.y[i])) : c.moveTo(X(xv), Y(s.y[i])); });
        c.stroke(); c.setLineDash([]);
      });
      if (spec.vline) {
        var vx = X(spec.vline.x);
        c.strokeStyle = spec.vline.color || '#c0392b'; c.lineWidth = 1.5; c.setLineDash([5, 4]);
        c.beginPath(); c.moveTo(vx, T); c.lineTo(vx, T + h); c.stroke(); c.setLineDash([]);
        if (spec.vline.label) {
          c.fillStyle = spec.vline.color || '#c0392b'; c.font = '11px "Segoe UI", Arial, sans-serif';
          c.textAlign = vx > L + w * 0.7 ? 'right' : 'left';
          c.fillText(spec.vline.label, vx + (vx > L + w * 0.7 ? -5 : 5), T + 12);
        }
      }
      // légende
      var lx = L + 10, ly = T + 8;
      c.font = '11px "Segoe UI", Arial, sans-serif'; c.textAlign = 'left';
      spec.series.forEach(function (s) {
        if (!s.label) return;
        c.strokeStyle = s.color; c.lineWidth = 2; c.setLineDash(s.dash ? [6, 4] : []);
        c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx + 18, ly); c.stroke(); c.setLineDash([]);
        c.fillStyle = '#1d2733'; c.fillText(s.label, lx + 23, ly + 4);
        ly += 15;
      });
    }

    // titres d'axes
    c.fillStyle = '#33465a'; c.font = '12px "Segoe UI", Arial, sans-serif'; c.textAlign = 'center';
    c.fillText(spec.xlabel || '', L + w / 2, H - 6);
    c.save(); c.translate(14, T + h / 2); c.rotate(-Math.PI / 2);
    c.fillText(spec.ylabel || '', 0, 0); c.restore();
  }

  root.Charts = { draw: draw, ticks: ticks };
})(typeof window !== 'undefined' ? window : this);
