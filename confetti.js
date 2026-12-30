/*
 * Animation de réussite : des icônes qui tombent, s'envolent, éclatent…
 * À chaque fois, la famille d'icônes et le mouvement sont tirés au hasard,
 * jamais deux fois de suite les mêmes. Aucune animation si l'appareil demande
 * de réduire les mouvements.
 *
 *   Confetti.play(14)                 une animation au hasard
 *   Confetti.play(14, { from: el })   « el » : d'où part le bouquet, quand ce mouvement est tiré
 *   Confetti.play(14, { theme: "mer", move: "envol" })   choisir soi-même (pour un essai)
 *   Confetti.small(el)                quelques éclats tout près de « el »
 *   Confetti.enabled = false          plus d'animation (réglage des parents)
 *   Confetti.stop()                   tout enlever tout de suite
 */
(function () {
  "use strict";

  // Seulement des emojis anciens, présents aussi sur les vieilles tablettes (avant Android 7)
  var THEMES = {
    fete: ["🎉", "🎊", "🎈", "🎁", "✨"],
    etoiles: ["⭐", "🌟", "✨", "💫", "🌙"],
    jardin: ["🌸", "🌼", "🌻", "🍀", "🐞"],
    mer: ["🐠", "🐟", "🐙", "🐬", "🐚"],
    ciel: ["🚀", "🌈", "🌍", "⭐", "🌙"],
    fruits: ["🍓", "🍊", "🍋", "🍇", "🍉"],
    animaux: ["🐥", "🐰", "🐱", "🐼", "🐢"],
    sport: ["⚽", "🏀", "🎾", "🏅", "🏆"]
  };

  function rand(min, max) { return min + Math.random() * (max - min); }
  function wave(t, turns, phase) { return Math.sin((t * turns + phase) * 2 * Math.PI); }

  // Chaque mouvement prépare une icône et renvoie sa position pour t de 0 (début) à 1 (fin) :
  // x, y en pixels, r en degrés, s = taille (1 par défaut), o = opacité (1 par défaut).
  // « z » : la zone { w, h, x, y }, x et y étant le point de départ du bouquet.
  var MOVES = {
    // elles tombent en se balançant
    pluie: function (z) {
      var x0 = rand(0, z.w), sway = rand(10, 45), turns = rand(0.6, 1.6), ph = Math.random(), spin = rand(-360, 360);
      return function (t) {
        return { x: x0 + sway * wave(t, turns, ph), y: -50 + (z.h + 100) * Math.pow(t, 1.3), r: spin * t };
      };
    },
    // elles montent comme des ballons
    envol: function (z) {
      var x0 = rand(0, z.w), sway = rand(10, 35), turns = rand(0.6, 1.4), ph = Math.random();
      return function (t) {
        var w = wave(t, turns, ph);
        return { x: x0 + sway * w, y: z.h + 50 - (z.h + 100) * Math.pow(t, 1.15), r: 14 * w };
      };
    },
    // elles éclatent autour de la bonne réponse, puis retombent
    bouquet: function (z) {
      var a = rand(0, 2 * Math.PI), d = rand(0.25, 0.6) * Math.min(z.w, z.h), spin = rand(-270, 270);
      return function (t) {
        var out = 1 - Math.pow(1 - t, 3);
        return {
          x: z.x + Math.cos(a) * d * out, y: z.y + Math.sin(a) * d * out + z.h * 0.35 * t * t, r: spin * t,
          s: Math.min(1, 0.3 + t * 5), o: Math.min(1, (1 - t) * 4)
        };
      };
    },
    // deux jets partent des coins du bas
    fontaine: function (z, i) {
      var left = i % 2 === 0, reach = rand(0.15, 0.95) * z.w, top = rand(0.5, 0.9) * z.h, spin = rand(-300, 300);
      return function (t) {
        return { x: left ? reach * t : z.w - reach * t, y: z.h + 50 - (top + 50) * 4 * t * (1 - t), r: spin * t };
      };
    },
    // elles défilent de droite à gauche, comme on lit l'arabe
    defile: function (z) {
      var y0 = rand(0.08, 0.9) * z.h, sway = rand(15, 50), turns = rand(0.8, 1.8), ph = Math.random();
      return function (t) {
        var w = wave(t, turns, ph);
        return { x: z.w + 50 - (z.w + 100) * t, y: y0 + sway * w, r: 12 * w };
      };
    },
    // elles s'allument puis s'éteignent un peu partout
    etincelles: function (z) {
      var x0 = rand(0.05, 0.95) * z.w, y0 = rand(0.08, 0.92) * z.h, r0 = rand(-25, 25), top = rand(1, 1.6);
      return function (t) {
        return { x: x0, y: y0 - 25 * t, r: r0 * (1 - t), s: top * Math.sin(Math.PI * t) };
      };
    }
  };

  function box() { return document.getElementById("confetti"); }
  function off() { return !window.Confetti.enabled || !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }

  // Tire un nom au hasard, jamais le même que la fois d'avant
  var last = {};
  function pick(kind, names) {
    var left = names.filter(function (n) { return n !== last[kind]; });
    return (last[kind] = left[Math.floor(Math.random() * left.length)]);
  }

  // Lance une icône : son trajet est découpé en petites étapes
  var STEPS = 16;
  function launch(icon, path, size, ms, delay) {
    var s = document.createElement("span");
    if (!s.animate) return;
    s.textContent = icon;
    s.style.fontSize = size + "px";
    var frames = [];
    for (var k = 0; k <= STEPS; k++) {
      var p = path(k / STEPS);
      frames.push({
        transform: "translate(" + p.x.toFixed(1) + "px," + p.y.toFixed(1) + "px) translate(-50%,-50%) rotate(" +
          p.r.toFixed(1) + "deg) scale(" + (p.s == null ? 1 : p.s).toFixed(2) + ")",
        opacity: p.o == null ? 1 : p.o
      });
    }
    box().appendChild(s);
    s.animate(frames, { duration: ms, delay: delay, fill: "both" }).onfinish = function () { s.remove(); };
  }

  function center(node) {
    var r = node && node.getBoundingClientRect();
    return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }

  function play(n, opts) {
    if (off()) return;
    opts = opts || {};
    var theme = opts.theme || pick("theme", Object.keys(THEMES));
    var move = opts.move || pick("move", Object.keys(MOVES));
    var c = center(opts.from) || { x: innerWidth / 2, y: innerHeight * 0.4 };
    var zone = { w: innerWidth, h: innerHeight, x: c.x, y: c.y };
    var big = Math.min(zone.w, zone.h) >= 600 ? 1.4 : 1; // icônes plus grandes sur tablette
    for (var i = 0; i < n; i++) {
      launch(THEMES[theme][i % THEMES[theme].length], MOVES[move](zone, i),
        Math.round(rand(18, 36) * big), rand(1500, 2100), move === "bouquet" ? rand(0, 120) : rand(0, 500));
    }
  }

  function small(node) {
    var c = center(node);
    if (!c || off()) return;
    var icons = THEMES[pick("theme", Object.keys(THEMES))];
    for (var i = 0; i < 5; i++) {
      (function (a) {
        launch(icons[i], function (t) {
          var d = 46 * (1 - Math.pow(1 - t, 2));
          return { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, r: 0, s: 1 - 0.4 * t, o: Math.min(1, (1 - t) * 2) };
        }, 16, 700, 0);
      })(-Math.PI * (0.1 + 0.2 * i)); // vers le haut, pour ne pas couvrir l'ardoise
    }
  }

  function stop() { box().textContent = ""; }

  window.Confetti = { play: play, small: small, stop: stop, enabled: true };
})();
