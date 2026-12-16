/* Interface : carte, paramètres, résultats. Le calcul est fait par le serveur Python. */
(function () {
  'use strict';

  var MAX_SITES = 2500;
  var $ = function (sel) { return document.querySelector(sel); };
  function fr(x, n) {
    n = (n === undefined) ? 2 : n;
    return Number(x).toLocaleString('fr-FR', { minimumFractionDigits: n, maximumFractionDigits: n });
  }

  // ---------- Paramètres affichés dans l'explorateur ----------
  var GROUPES = [
    { titre: 'Zone et trafic', ouvert: true, champs: [
      { k: 'zone_km2', l: 'Surface de la zone', u: 'km²', v: 50, min: 0.1, step: 1 },
      { k: 'n_abonnes', l: "Nombre d'abonnés", u: '', v: 50000, min: 1, step: 1000 },
      { k: 'trafic_abonne_mbps', l: 'Trafic par abonné', u: 'Mbit/s', v: 0.1, min: 0.01, step: 0.01 },
      { k: 'volume_go_mois', l: 'Volume mensuel (0 = non utilisé)', u: 'Go', v: 0, min: 0, step: 0.5 },
      { k: 'part_heure_chargee', l: 'Part en heure chargée', u: '', v: 0.07, min: 0.01, max: 1, step: 0.01 },
      { k: 'debit_dl_user_mbps', l: 'Débit cible DL par utilisateur', u: 'Mbit/s', v: 2, min: 0.1, step: 0.1 },
      { k: 'debit_ul_user_mbps', l: 'Débit cible UL par utilisateur', u: 'Mbit/s', v: 0.5, min: 0.05, step: 0.05 },
      { k: 'overbooking', l: 'Overbooking (0 = auto)', u: '', v: 0, min: 0, step: 1 }
    ]},
    { titre: 'Radio', ouvert: true, champs: [
      { k: 'f_mhz', l: 'Fréquence', u: 'MHz', v: 1800, min: 1500, max: 2000, step: 50 },
      { k: 'bande_mhz', l: 'Bande passante', u: 'MHz', options: [1.4, 3, 5, 10, 15, 20], v: 10 },
      { k: 'efficacite_auto', l: 'Efficacité spectrale', u: '', options: [{ v: 0, t: 'Manuelle' }, { v: 1, t: 'Table MCS' }], v: 0 },
      { k: 'efficacite', l: 'Efficacité (manuelle)', u: 'bit/s/Hz', v: 1.7, min: 0.1, step: 0.1 },
      { k: 'sinr_moyen_db', l: 'SINR moyen (table MCS)', u: 'dB', v: 10, step: 1 },
      { k: 'n_secteurs', l: 'Secteurs par site', u: '', options: [1, 2, 3], v: 3 },
      { k: 'type_zone', l: 'Environnement', u: '', options: [{ v: 0, t: 'Urbain' }, { v: 1, t: 'Suburbain' }, { v: 2, t: 'Rural' }], v: 0 },
      { k: 'cm_db', l: 'Ville (urbain : CM)', u: '', options: [{ v: 3, t: 'Centre métropolitain' }, { v: 0, t: 'Zone moyenne' }], v: 3 }
    ]},
    { titre: 'Antennes', champs: [
      { k: 'hb_m', l: 'Hauteur eNodeB', u: 'm', v: 30, min: 10, max: 200, step: 1 },
      { k: 'hm_m', l: 'Hauteur mobile', u: 'm', v: 1.5, min: 1, max: 3, step: 0.1 }
    ]},
    { titre: 'Marges', champs: [
      { k: 'm_shadowing', l: 'Shadowing', u: 'dB', v: 8, min: 0, step: 1 },
      { k: 'm_penetration', l: 'Pénétration', u: 'dB', v: 15, min: 0, step: 1 },
      { k: 'm_interference', l: 'Interférence', u: 'dB', v: 3, min: 0, step: 1 }
    ]},
    { titre: 'Bilan de liaison - descendant', champs: [
      { k: 'bord_auto', l: 'SINR requis (DL et UL)', u: '', options: [{ v: 0, t: 'Saisi' }, { v: 1, t: 'Débit cible' }], v: 0 },
      { k: 'prb_bord_dl', l: 'PRB du bord de cellule', u: 'PRB', v: 10, min: 1, max: 100, step: 1 },
      { k: 'dl_ptx_dbm', l: "Puissance d'émission", u: 'dBm', min: 0, step: 1 },
      { k: 'dl_gain_db', l: "Gain d'antenne", u: 'dBi', min: 0, step: 1 },
      { k: 'dl_pertes_db', l: 'Pertes de câbles', u: 'dB', min: 0, step: 0.5 },
      { k: 'dl_div_db', l: 'Gain de diversité', u: 'dB', min: 0, step: 1 },
      { k: 'dl_nf_db', l: 'Figure de bruit', u: 'dB', min: 0, step: 0.5 },
      { k: 'dl_sinr_db', l: 'SINR requis', u: 'dB', step: 0.5 }
    ]},
    { titre: 'Bilan de liaison - montant', champs: [
      { k: 'ul_ptx_dbm', l: "Puissance d'émission", u: 'dBm', min: 0, step: 1 },
      { k: 'ul_gain_db', l: "Gain d'antenne", u: 'dBi', min: 0, step: 1 },
      { k: 'ul_pertes_db', l: 'Pertes de câbles', u: 'dB', min: 0, step: 0.5 },
      { k: 'ul_div_db', l: 'Gain de diversité', u: 'dB', min: 0, step: 1 },
      { k: 'ul_prb', l: 'PRB alloués', u: 'PRB', min: 1, max: 100, step: 1 },
      { k: 'ul_nf_db', l: 'Figure de bruit', u: 'dB', min: 0, step: 0.5 },
      { k: 'ul_sinr_db', l: 'SINR requis', u: 'dB', step: 0.5 }
    ]},
    { titre: 'Capacité - montant', champs: [
      { k: 'efficacite_ul', l: 'Efficacité spectrale UL', u: 'bit/s/Hz', v: 1, min: 0.1, step: 0.1 },
      { k: 'ul_part_trafic', l: 'Trafic UL / trafic DL', u: '', v: 0.25, min: 0, step: 0.05 }
    ]}
  ];

  // ---------- État ----------
  var etat = { zone: null, res: null, params: null };
  var map, couchesSites, zoneLayer = null, fondActif = null, fonds = {};
  var mode = null, pts = [], apercu = null;
  var minuteur = null, compteur = 0;
  var STYLE_APERCU = { color: '#c0392b', weight: 2, dashArray: '5 4', fillOpacity: 0.05, interactive: false };

  function message(texte, erreur) {
    $('#st_msg').textContent = texte || '';
    $('#statut').className = erreur ? 'erreur' : '';
  }

  // ---------- Explorateur ----------
  function construireExplorateur(defauts) {
    var racine = $('#explorer');
    GROUPES.forEach(function (g) {
      var det = document.createElement('details');
      if (g.ouvert) det.open = true;
      var sum = document.createElement('summary');
      sum.textContent = g.titre;
      det.appendChild(sum);
      var grille = document.createElement('div');
      grille.className = 'grille';
      g.champs.forEach(function (c) {
        var id = 'p_' + c.k;
        var val = (defauts[c.k] !== undefined) ? defauts[c.k] : c.v;
        var lab = document.createElement('label');
        lab.htmlFor = id; lab.textContent = c.l;
        var el;
        if (c.options) {
          el = document.createElement('select');
          c.options.forEach(function (o) {
            var op = document.createElement('option');
            var v = (typeof o === 'object') ? o.v : o;
            op.value = v;
            op.textContent = (typeof o === 'object') ? o.t : String(v).replace('.', ',');
            el.appendChild(op);
          });
          el.value = String(val);
        } else {
          el = document.createElement('input');
          el.type = 'number'; el.value = val;
          if (c.min !== undefined) el.min = c.min;
          if (c.max !== undefined) el.max = c.max;
          if (c.step !== undefined) el.step = c.step;
        }
        el.id = id;
        el.addEventListener('input', planifier);
        el.addEventListener('change', planifier);
        var u = document.createElement('span');
        u.className = 'u'; u.textContent = c.u || '';
        grille.appendChild(lab); grille.appendChild(el); grille.appendChild(u);
      });
      det.appendChild(grille);
      racine.appendChild(det);
    });
  }

  function lireParametres() {
    var p = {};
    GROUPES.forEach(function (g) {
      g.champs.forEach(function (c) {
        var v = parseFloat($('#p_' + c.k).value);
        if (!isFinite(v)) throw new Error('Valeur invalide : ' + c.l);
        p[c.k] = v;
      });
    });
    p.marges_db = p.m_shadowing + p.m_penetration + p.m_interference;
    delete p.m_shadowing; delete p.m_penetration; delete p.m_interference;
    return p;
  }

  // ---------- Calcul ----------
  function planifier() {
    clearTimeout(minuteur);
    minuteur = setTimeout(calculer, 300);
  }

  function calculer() {
    clearTimeout(minuteur);
    var champZone = $('#p_zone_km2');
    if (etat.zone) {
      champZone.value = Geo.aireKm2(etat.zone).toFixed(3);
      champZone.readOnly = true;
      champZone.title = 'Surface calculée à partir de la zone dessinée sur la carte';
    } else {
      champZone.readOnly = false;
      champZone.title = '';
    }
    var p;
    try { p = lireParametres(); } catch (e) { message(e.message, true); return Promise.resolve(); }
    var id = ++compteur;
    return fetch('/api/dimensionner', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p)
    }).then(function (r) {
      return r.json().then(function (data) { return { ok: r.ok, data: data }; });
    }).then(function (rep) {
      if (id !== compteur) return;
      if (!rep.ok) throw new Error(rep.data.erreur || 'Erreur de calcul');
      etat.res = rep.data; etat.params = p;
      afficherResultats();
      dessinerSites();
      afficherAvertissements();
      $('#st_zone').textContent = 'Zone : ' + fr(p.zone_km2, 2) + ' km²' + (etat.zone ? ' (carte)' : ' (saisie)');
    }).catch(function (e) {
      message(e.message, true);
    });
  }

  // ---------- Résultats ----------
  function tableau(entetes, lignes) {
    var h = '<table><thead><tr>' + entetes.map(function (e, i) {
      return '<th' + (i > 0 && entetes.length === 3 && entetes[0] === '' ? ' style="text-align:right"' : '') + '>' + e + '</th>';
    }).join('') + '</tr></thead><tbody>';
    lignes.forEach(function (l) {
      var total = l.total ? ' class="total"' : '';
      h += '<tr' + total + '>' + l.cells.map(function (c, i) {
        var o = (typeof c === 'object') ? c : { t: c };
        var cls = [];
        if (o.num) cls.push('num');
        if (o.limit) cls.push('limit');
        return '<td' + (cls.length ? ' class="' + cls.join(' ') + '"' : '') + '>' + o.t + '</td>';
      }).join('') + '</tr>';
    });
    return h + '</tbody></table>';
  }
  function num(t, limit) { return { t: t, num: true, limit: !!limit }; }

  function afficherResultats() {
    var r = etat.res, p = etat.params;
    var ulLimite = r.mapl_ul <= r.mapl_dl;

    $('#kpi').innerHTML =
      '<div class="kpi"><div class="kpi-l">Sites - couverture</div><div class="kpi-v">' + r.n_couv + '</div></div>' +
      '<div class="kpi"><div class="kpi-l">Sites - capacité</div><div class="kpi-v">' + r.n_cap + '</div></div>' +
      '<div class="kpi final"><div class="kpi-l">Nombre de sites (N = max)</div><div class="kpi-v">' + r.n_final + '</div></div>' +
      '<div class="limite">Limité par la ' + r.limitant + (r.limitant === 'capacité' ? ' (' + r.limitant_capacite + ')' : '') + '</div>';

    $('#t_bilan').innerHTML = tableau(['', 'Descendant (DL)', 'Montant (UL)'], [
      { cells: ["Puissance d'émission (dBm)", num(fr(p.dl_ptx_dbm, 1)), num(fr(p.ul_ptx_dbm, 1))] },
      { cells: ["Gain d'antenne eNodeB (dBi)", num(fr(p.dl_gain_db, 1)), num(fr(p.ul_gain_db, 1))] },
      { cells: ['Pertes de câbles (dB)', num(fr(p.dl_pertes_db, 1)), num(fr(p.ul_pertes_db, 1))] },
      { cells: ['Gain de diversité (dB)', num(fr(p.dl_div_db, 1)), num(fr(p.ul_div_db, 1))] },
      { cells: ['Bande occupée (MHz)', num(fr(p.bande_mhz, 1)), num(fr(r.bande_ul_mhz, 2))] },
      { cells: ['Figure de bruit (dB)', num(fr(p.dl_nf_db, 1)), num(fr(p.ul_nf_db, 1))] },
      { cells: [p.bord_auto ? 'SINR requis (débit cible) (dB)' : 'SINR requis (dB)', num(fr(r.sinr_dl_utilise, 1)), num(fr(r.sinr_ul_utilise, 1))] },
      { cells: ['Sensibilité (dBm)', num(fr(r.sensibilite_dl)), num(fr(r.sensibilite_ul))] },
      { cells: ['Marges totales (dB)', num(fr(p.marges_db, 1)), num(fr(p.marges_db, 1))] },
      { total: true, cells: ['MAPL (dB)', num(fr(r.mapl_dl), !ulLimite), num(fr(r.mapl_ul), ulLimite)] }
    ]);

    var N = function (t) { return { t: t, num: true }; };
    $('#t_couv').innerHTML = tableau(['Grandeur', 'Formule', 'Application', 'Résultat'], [
      { cells: ['MAPL retenu', 'min(MAPL DL ; MAPL UL)', ulLimite ? 'UL' : 'DL', N(fr(r.mapl) + ' dB')] },
      { cells: ['a(hm)', '(1,1 log f - 0,7) hm - (1,56 log f - 0,8)', 'f = ' + p.f_mhz + ' MHz ; hm = ' + fr(p.hm_m, 1) + ' m', N(fr(r.a_hm, 3) + ' dB')] },
      { cells: ['K', '46,3 + 33,9 log f - 13,82 log hb - a(hm) + CM' + (p.type_zone ? ' - corr.' : ''), 'hb = ' + fr(p.hb_m, 0) + ' m ; CM = ' + r.cm_utilise + ' dB' + (p.type_zone ? ' ; corr. = ' + fr(r.correction_zone_db) + ' dB (' + (p.type_zone === 1 ? 'suburbain' : 'rural') + ')' : ''), N(fr(r.k) + ' dB')] },
      { cells: ['B', '44,9 - 6,55 log hb', 'hb = ' + fr(p.hb_m, 0) + ' m', N(fr(r.b))] },
      { cells: ['Rayon R', '10^((MAPL - K) / B)', '10^((' + fr(r.mapl) + ' - ' + fr(r.k) + ') / ' + fr(r.b) + ')', N(fr(r.rayon_km, 3) + ' km')] },
      { cells: ["Surface d'un site", fr(r.coeff_surface) + ' x R²', fr(r.coeff_surface) + ' x ' + fr(r.rayon_km, 3) + '²', N(fr(r.surface_site_km2, 3) + ' km²')] },
      { total: true, cells: ['Sites - couverture', '⌈ zone / surface ⌉', '⌈ ' + fr(p.zone_km2, 2) + ' / ' + fr(r.surface_site_km2, 3) + ' ⌉', N(String(r.n_couv))] }
    ]);

    $('#t_cap').innerHTML = tableau(['Grandeur', 'Formule', 'Application', 'Résultat'], [
      { cells: ['Efficacité spectrale', p.efficacite_auto ? 'table SINR → MCS' : 'saisie', p.efficacite_auto ? 'SINR ' + fr(p.sinr_moyen_db, 1) + ' dB → ' + r.mcs : 'valeur saisie', N(fr(r.efficacite_utilisee) + ' bit/s/Hz')] },
      { cells: ['Débit par cellule', 'bande x efficacité', fr(p.bande_mhz, 1) + ' x ' + fr(r.efficacite_utilisee), N(fr(r.debit_cellule_mbps, 1) + ' Mbit/s')] },
      { cells: ['Débit par site', 'secteurs x débit cellule', p.n_secteurs + ' x ' + fr(r.debit_cellule_mbps, 1), N(fr(r.debit_site_mbps, 1) + ' Mbit/s')] },
      { cells: ['Trafic demandé (DL)', 'abonnés x trafic par abonné', fr(p.n_abonnes, 0) + ' x ' + fr(r.trafic_abonne_utilise_mbps, 4), N(fr(r.trafic_mbps, 0) + ' Mbit/s')] },
      { cells: ['Sites - capacité DL', '⌈ trafic / débit site ⌉', '⌈ ' + fr(r.trafic_mbps, 0) + ' / ' + fr(r.debit_site_mbps, 1) + ' ⌉', N(String(r.n_cap_dl))] },
      { cells: ['Utilisateurs actifs / cellule', 'débit cellule / débit cible', fr(r.debit_cellule_mbps, 1) + ' / ' + fr(p.debit_dl_user_mbps, 1), N(fr(r.users_simultanes_cellule, 1))] },
      { cells: ['Abonnés / cellule', 'utilisateurs x overbooking', fr(r.users_simultanes_cellule, 1) + ' x ' + fr(r.overbooking_utilise, 1), N(fr(r.abonnes_par_cellule, 0))] },
      { cells: ['Sites - méthode utilisateurs', '⌈ abonnés / (abonnés par cellule x secteurs) ⌉', '⌈ ' + fr(p.n_abonnes, 0) + ' / (' + fr(r.abonnes_par_cellule, 0) + ' x ' + p.n_secteurs + ') ⌉', N(String(r.n_cap_utilisateurs))] },
      { cells: ['Débit par site (UL)', 'secteurs x bande x efficacité UL', p.n_secteurs + ' x ' + fr(p.bande_mhz, 1) + ' x ' + fr(p.efficacite_ul), N(fr(r.debit_site_ul_mbps, 1) + ' Mbit/s')] },
      { cells: ['Trafic demandé (UL)', 'trafic DL x part UL', fr(r.trafic_mbps, 0) + ' x ' + fr(p.ul_part_trafic), N(fr(r.trafic_ul_mbps, 0) + ' Mbit/s')] },
      { cells: ['Sites - capacité UL', '⌈ trafic UL / débit site UL ⌉', '⌈ ' + fr(r.trafic_ul_mbps, 0) + ' / ' + fr(r.debit_site_ul_mbps, 1) + ' ⌉', N(String(r.n_cap_ul))] },
      { total: true, cells: ['Sites - capacité', 'max(DL ; UL)', 'max(' + r.n_cap_dl + ' ; ' + r.n_cap_ul + ')', N(String(r.n_cap))] },
      { cells: ['Bande', (r.prb ? r.prb + ' PRB' : ''), '1 PRB = 180 kHz', ''] }
    ]);
  }

  // ---------- Sites sur la carte ----------
  function dessinerSites() {
    couchesSites.clearLayers();
    $('#leg_n').textContent = etat.res ? String(etat.res.n_final) : '-';
    if (!etat.zone || !etat.res) { message(''); return; }
    if (!$('#chk_sites').checked) return;
    var n = etat.res.n_final;
    if (n > MAX_SITES) {
      message('Trop de sites (' + n + ') pour l\'affichage sur la carte : réduisez la zone.', true);
      return;
    }
    message(n + ' sites placés sur la zone (disposition indicative, réseau hexagonal).');
    var aire = Geo.aireKm2(etat.zone);
    var pl = Geo.placerSites(etat.zone, n, aire / n);
    pl.hexagones.forEach(function (hex) {
      L.polygon(hex, { color: '#1F4E79', weight: 1, fillColor: '#4FA3E0', fillOpacity: 0.28, interactive: false }).addTo(couchesSites);
    });
    pl.sites.forEach(function (s, i) {
      L.circleMarker(s, { radius: 3, color: '#0b2a4a', weight: 1.5, fillColor: '#ffffff', fillOpacity: 1 })
        .bindTooltip('Site ' + (i + 1) + '<br>' + s[0].toFixed(5) + ', ' + s[1].toFixed(5))
        .addTo(couchesSites);
    });
  }

  // ---------- Dessin de la zone ----------
  function boutons() {
    $('#b_poly').classList.toggle('actif', mode === 'poly');
    $('#b_rect').classList.toggle('actif', mode === 'rect');
  }
  function majApercu(curseur) {
    if (apercu) { map.removeLayer(apercu); apercu = null; }
    if (!mode || pts.length === 0) return;
    if (mode === 'rect') apercu = L.rectangle([pts[0], curseur || pts[0]], STYLE_APERCU).addTo(map);
    else apercu = L.polyline(curseur ? pts.concat([curseur]) : pts, STYLE_APERCU).addTo(map);
  }
  function annuler() {
    if (apercu) { map.removeLayer(apercu); apercu = null; }
    mode = null; pts = [];
    map.getContainer().style.cursor = '';
    map.doubleClickZoom.enable();
    boutons();
  }
  function demarrer(m) {
    annuler();
    mode = m;
    map.getContainer().style.cursor = 'crosshair';
    map.doubleClickZoom.disable();
    boutons();
    message(m === 'poly'
      ? 'Cliquez pour poser les sommets ; double-clic ou Entrée pour terminer ; Échap pour annuler.'
      : 'Cliquez sur deux coins opposés du rectangle ; Échap pour annuler.');
  }
  function definirZone(latlngs) {
    if (zoneLayer) map.removeLayer(zoneLayer);
    zoneLayer = L.polygon(latlngs, { color: '#c0392b', weight: 2, dashArray: '6 4', fillColor: '#c0392b', fillOpacity: 0.05, interactive: false }).addTo(map);
    etat.zone = latlngs;
    map.fitBounds(zoneLayer.getBounds(), { padding: [30, 30] });
    calculer();
  }
  function effacerZone() {
    annuler();
    if (zoneLayer) { map.removeLayer(zoneLayer); zoneLayer = null; }
    etat.zone = null;
    couchesSites.clearLayers();
    calculer();
  }
  function terminerPolygone() {
    var propre = [];
    pts.forEach(function (p) {
      var d = propre[propre.length - 1];
      if (!d || Math.abs(d[0] - p[0]) > 1e-7 || Math.abs(d[1] - p[1]) > 1e-7) propre.push(p);
    });
    if (propre.length < 3) { message('Il faut au moins 3 sommets.', true); return; }
    annuler();
    definirZone(propre);
  }

  // ---------- Avertissements ----------
  function afficherAvertissements() {
    var a = etat.res && etat.res.avertissements;
    if (!a || !a.length) return;
    var base = $('#st_msg').textContent;
    message((base ? base + '  |  ' : '') + a.join(' '), true);
  }

  // ---------- Graphiques d'analyse ----------
  function autresMarges() {
    return parseFloat($('#p_m_shadowing').value) + parseFloat($('#p_m_interference').value);
  }
  function corpsRequete() {
    var corps = lireParametres();
    corps.autres_marges_db = autresMarges();
    return corps;
  }
  function postJson(url, corps) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  }
  function ouvrirGraphiques() {
    var corps;
    try { corps = corpsRequete(); } catch (e) { message(e.message, true); return; }
    message('Calcul des graphiques...');
    postJson('/api/graphiques', corps).then(function (r) {
      return r.json().then(function (d) { if (!r.ok) throw new Error(d.erreur || 'Erreur'); return d; });
    }).then(function (g) {
      message('');
      var dlg = $('#dlg_graph');
      if (!dlg.open) dlg.showModal();
      requestAnimationFrame(function () { tracerGraphiques(g); });
    }).catch(function (e) { message(e.message, true); });
  }
  function tracerGraphiques(g) {
    Charts.draw($('#cv_rayon'), {
      titre: 'Rayon de cellule selon le MAPL', xlabel: 'MAPL (dB)', ylabel: 'Rayon (km)', kind: 'line',
      series: [{ color: '#1F4E79', x: g.rayon_mapl.x, y: g.rayon_mapl.y }],
      vline: { x: g.rayon_mapl.mapl, label: 'MAPL = ' + fr(g.rayon_mapl.mapl) + ' dB' }
    });
    var iPen = g.penetration.x.indexOf(g.penetration.actuelle);
    Charts.draw($('#cv_pen'), {
      titre: 'Sites (couverture) selon la marge de pénétration', xlabel: 'Marge de pénétration (dB)',
      ylabel: 'Sites', kind: 'bar', cats: g.penetration.x, values: g.penetration.y,
      surligne: iPen
    });
    Charts.draw($('#cv_abo'), {
      titre: "Sites selon le nombre d'abonnés", xlabel: "Nombre d'abonnés", ylabel: 'Sites', kind: 'line',
      series: [
        { label: 'Couverture', color: '#1f77b4', x: g.abonnes.x, y: g.abonnes.couverture },
        { label: 'Capacité', color: '#ff7f0e', x: g.abonnes.x, y: g.abonnes.capacite },
        { label: 'Résultat = max', color: '#111', dash: true, x: g.abonnes.x, y: g.abonnes.final }
      ],
      vline: { x: g.abonnes.seuil, label: 'Bascule : ' + fr(g.abonnes.seuil, 0) + ' abonnés', color: '#555' }
    });
  }

  // ---------- Export CSV ----------
  function exporterCsv() {
    if (!etat.res) { message('Aucun résultat à exporter.', true); return; }
    var r = etat.res, lignes = [['Section', 'Grandeur', 'Valeur', 'Unité']];
    var nombre = function (x) { return (typeof x === 'number') ? String(Math.round(x * 1e6) / 1e6).replace('.', ',') : String(x); };
    GROUPES.forEach(function (g) {
      g.champs.forEach(function (c) {
        var el = $('#p_' + c.k), v = el.value;
        if (el.tagName === 'SELECT') v = el.options[el.selectedIndex].text;
        lignes.push(['Paramètres - ' + g.titre, c.l, String(v).replace('.', ','), c.u || '']);
      });
    });
    [
      ['Bilan de liaison', 'MAPL descendant', r.mapl_dl, 'dB'], ['Bilan de liaison', 'MAPL montant', r.mapl_ul, 'dB'],
      ['Bilan de liaison', 'MAPL retenu', r.mapl, 'dB'], ['Bilan de liaison', 'Sensibilité DL', r.sensibilite_dl, 'dBm'],
      ['Bilan de liaison', 'Sensibilité UL', r.sensibilite_ul, 'dBm'],
      ['Couverture', 'K', r.k, 'dB'], ['Couverture', 'B', r.b, ''], ['Couverture', 'Rayon de cellule', r.rayon_km, 'km'],
      ['Couverture', "Surface d'un site", r.surface_site_km2, 'km²'], ['Couverture', 'Sites - couverture', r.n_couv, ''],
      ['Capacité', 'Efficacité spectrale utilisée', r.efficacite_utilisee, 'bit/s/Hz'],
      ['Capacité', 'Débit par cellule (DL)', r.debit_cellule_mbps, 'Mbit/s'], ['Capacité', 'Débit par site (DL)', r.debit_site_mbps, 'Mbit/s'],
      ['Capacité', 'Trafic demandé (DL)', r.trafic_mbps, 'Mbit/s'], ['Capacité', 'Utilisateurs actifs par cellule', r.users_simultanes_cellule, ''],
      ['Capacité', 'Abonnés par cellule', r.abonnes_par_cellule, ''], ['Capacité', 'Sites - capacité DL', r.n_cap_dl, ''],
      ['Capacité', 'Sites - méthode utilisateurs', r.n_cap_utilisateurs, ''], ['Capacité', 'Sites - capacité UL', r.n_cap_ul, ''],
      ['Capacité', 'Sites - capacité', r.n_cap, ''],
      ['Résultat', 'Nombre de sites (N = max)', r.n_final, ''], ['Résultat', 'Facteur limitant', r.limitant, '']
    ].forEach(function (l) { lignes.push([l[0], l[1], nombre(l[2]), l[3]]); });
    var texte = '\uFEFF' + lignes.map(function (l) {
      return l.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(';');
    }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texte], { type: 'text/csv;charset=utf-8' }));
    a.download = 'dimensionnement_LTE.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    message('Export CSV effectué.');
  }

  // ---------- Rapport PDF ----------
  function exporterPdf() {
    var corps;
    try { corps = { params: lireParametres(), autres_marges_db: autresMarges() }; } catch (e) { message(e.message, true); return; }
    var z = etat.zone;
    corps.zone = { source: z ? 'carte' : 'saisie', surface_km2: corps.params.zone_km2 };
    if (z) {
      corps.zone.centre = [
        z.reduce(function (s, p) { return s + p[0]; }, 0) / z.length,
        z.reduce(function (s, p) { return s + p[1]; }, 0) / z.length
      ];
    }
    message('Génération du rapport PDF...');
    postJson('/api/rapport', corps).then(function (r) {
      if (!r.ok) return r.json().then(function (d) { throw new Error(d.erreur || 'Erreur de génération'); });
      return r.blob();
    }).then(function (blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'rapport_dimensionnement_LTE.pdf';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
      message('Rapport PDF généré.');
    }).catch(function (e) { message(e.message, true); });
  }

  // ---------- Initialisation ----------
  function initialiserCarte() {
    map = L.map('map', { preferCanvas: true }).setView([14.6937, -17.4441], 12);
    fonds.plan = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' });
    fonds.sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' });
    fondActif = fonds.plan.addTo(map);
    couchesSites = L.layerGroup().addTo(map);

    map.on('click', function (e) {
      if (!mode) return;
      var ll = [e.latlng.lat, e.latlng.lng];
      if (mode === 'rect') {
        if (pts.length === 0) { pts.push(ll); majApercu(ll); return; }
        var a = pts[0];
        if (Math.abs(a[0] - ll[0]) < 1e-6 || Math.abs(a[1] - ll[1]) < 1e-6) { message('Rectangle trop petit.', true); return; }
        annuler();
        definirZone([[a[0], a[1]], [a[0], ll[1]], [ll[0], ll[1]], [ll[0], a[1]]]);
      } else {
        pts.push(ll); majApercu(ll);
      }
    });
    map.on('dblclick', function () { if (mode === 'poly') terminerPolygone(); });
    map.on('mousemove', function (e) {
      $('#st_coords').textContent = 'Lat ' + e.latlng.lat.toFixed(5) + '   Lon ' + e.latlng.lng.toFixed(5);
      if (mode) majApercu([e.latlng.lat, e.latlng.lng]);
    });
    map.on('zoomend', function () { $('#st_zoom').textContent = 'Zoom ' + map.getZoom(); });
    $('#st_zoom').textContent = 'Zoom ' + map.getZoom();
  }

  function rechercher() {
    var q = $('#q').value.trim();
    if (!q) return;
    message('Recherche de « ' + q + ' »...');
    fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q))
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res.length) { message('Lieu introuvable : ' + q, true); return; }
        map.flyTo([parseFloat(res[0].lat), parseFloat(res[0].lon)], 13);
        message(res[0].display_name);
      })
      .catch(function () { message('Recherche impossible (connexion internet requise).', true); });
  }

  function brancherCommandes() {
    $('#b_poly').addEventListener('click', function () { mode === 'poly' ? annuler() : demarrer('poly'); });
    $('#b_rect').addEventListener('click', function () { mode === 'rect' ? annuler() : demarrer('rect'); });
    $('#b_clear').addEventListener('click', effacerZone);
    $('#b_calc').addEventListener('click', calculer);
    $('#chk_sites').addEventListener('change', dessinerSites);
    $('#b_go').addEventListener('click', rechercher);
    $('#b_graph').addEventListener('click', ouvrirGraphiques);
    $('#b_graph_close').addEventListener('click', function () { $('#dlg_graph').close(); });
    $('#b_pdf').addEventListener('click', exporterPdf);
    $('#b_csv').addEventListener('click', exporterCsv);
    $('#q').addEventListener('keydown', function (e) { if (e.key === 'Enter') rechercher(); });
    $('#fond').addEventListener('change', function (e) {
      map.removeLayer(fondActif);
      fondActif = fonds[e.target.value].addTo(map);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && mode) { annuler(); message('Dessin annulé.'); }
      if (e.key === 'Enter' && mode === 'poly' && document.activeElement.tagName !== 'INPUT') terminerPolygone();
    });
  }

  initialiserCarte();
  brancherCommandes();
  fetch('/api/defaults').then(function (r) { return r.json(); }).then(function (defauts) {
    // le total des marges par défaut est la somme shadowing + pénétration + interférence : on garde 8 / 15 / 3
    construireExplorateur(defauts);
    return calculer();
  }).catch(function (e) { message('Initialisation impossible : ' + e.message + ' (le serveur est-il lancé avec « py server.py » ?)', true); });
})();
