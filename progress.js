// Suivi des progrès et révision espacée (méthode des boîtes de Leitner).
//
// Chaque mot a un niveau (« boîte ») de 0 à 5, vu par l'enfant comme une plante qui grandit :
//   0 jamais vu · 1 🌱 · 2 🌿 · 3 🪴 · 4 et 5 🌳 acquis.
// - Écrit juste du premier coup (dictée ou « J'écris 3 fois ») et à revoir aujourd'hui :
//   le mot monte d'un niveau, au plus une fois par jour, et revient après 1, 2, 4, 7 ou 14 jours.
// - Raté : il redescend au niveau 1 et revient dès la prochaine partie.
// - Réussi avec de l'aide (2e essai, « voir le mot ») : il descend d'un niveau.
// - Les quiz à choix (plus faciles) ne font pas monter au-delà du niveau 1, mais un échec fait redescendre.
// Les données restent dans le navigateur de l'appareil (localStorage).
window.Progress = (function () {
  "use strict";

  var KEY = "arabe-enfants:progres";
  var INTERVAL_DAYS = [0, 1, 2, 4, 7, 14];
  var MAX_BOX = 5;
  var MASTERED = 4;
  var data = load();

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* mode privé */ }
  }

  function key(ar) { return String(ar || "").normalize("NFC").trim(); }

  // Numéro du jour local (les révisions se comptent en jours, pas en heures)
  function today(now) {
    var d = now ? new Date(now) : new Date();
    return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  }

  function get(ar) { return data[key(ar)] || null; }

  // outcome : "perfect" (du premier coup), "help" (réussi avec aide), "fail" (raté)
  // writing : true pour la dictée et « J'écris 3 fois » (seuls modes qui rendent un mot acquis)
  function record(ar, outcome, writing) {
    var k = key(ar);
    var p = data[k] || { box: 0, seen: 0, ok: 0, ko: 0, due: today(), promo: -1 };
    var d = today();
    var before = p.box;
    p.seen++;
    p.last = Date.now();
    if (outcome === "fail") {
      p.ko++;
      p.box = 1;
      p.due = d;
      p.promo = d; // pas de montée le jour même après un échec
    } else if (outcome === "help") {
      p.ok++;
      p.box = Math.max(1, p.box - 1);
      p.due = d + INTERVAL_DAYS[p.box];
      p.promo = d;
    } else {
      p.ok++;
      var isDue = p.due <= d;
      if (writing && isDue && p.promo !== d) {
        p.box = Math.min(MAX_BOX, p.box + 1);
        p.promo = d;
        p.due = d + INTERVAL_DAYS[p.box];
      } else if (p.box === 0) {
        p.box = 1;
        p.due = d + INTERVAL_DAYS[1];
      } else if (!writing && p.box > 1 && isDue) {
        // Un quiz réussi ne fait pas grandir, mais repousse un peu la révision
        p.due = d + 1;
      } else if (isDue && p.promo === d) {
        p.due = d + INTERVAL_DAYS[p.box];
      }
    }
    data[k] = p;
    persist();
    return { before: before, after: p.box, mastered: before < MASTERED && p.box >= MASTERED };
  }

  // Compte les erreurs de dictée par type (voyelles, lettre qui ressemble, lettre oubliée…)
  function recordError(ar, kind) {
    var p = data[key(ar)];
    if (!p) p = data[key(ar)] = { box: 0, seen: 0, ok: 0, ko: 0, due: today(), promo: -1 };
    p.err = p.err || {};
    p.err[kind] = (p.err[kind] || 0) + 1;
    persist();
  }

  // Le type d'erreur le plus fréquent pour un mot (ou null)
  function topError(ar) {
    var err = (get(ar) || {}).err || {};
    return Object.keys(err).sort(function (a, b) { return err[b] - err[a]; })[0] || null;
  }

  // Total des erreurs par type sur toute la liste
  function errorTotals(list) {
    var tot = {};
    list.forEach(function (w) {
      var err = (get(w.ar) || {}).err || {};
      Object.keys(err).forEach(function (k) { tot[k] = (tot[k] || 0) + err[k]; });
    });
    return tot;
  }

  function status(ar) {
    var p = get(ar);
    if (!p || !p.seen) return "new";
    if (p.due <= today()) return "due";
    return p.box >= MASTERED ? "mastered" : "learning";
  }

  function plant(ar) {
    var p = get(ar);
    if (!p || !p.seen) return "·";
    return ["·", "🌱", "🌿", "🪴", "🌳", "🌳"][p.box] || "🌱";
  }

  function daysUntilDue(ar) {
    var p = get(ar);
    return p ? Math.max(0, p.due - today()) : 0;
  }

  // Ordre d'une partie : d'abord les mots à revoir (les plus faibles en premier),
  // puis les nouveaux, puis les autres. Mélangé à l'intérieur de chaque groupe.
  function order(list) {
    var groups = { due: [], new: [], other: [] };
    list.forEach(function (w) {
      var s = status(w.ar);
      (s === "due" ? groups.due : s === "new" ? groups.new : groups.other).push(w);
    });
    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var x = a[i]; a[i] = a[j]; a[j] = x;
      }
      return a;
    }
    function byBox(a) {
      return shuffle(a).sort(function (x, y) { return ((get(x.ar) || {}).box || 0) - ((get(y.ar) || {}).box || 0); });
    }
    return byBox(groups.due).concat(shuffle(groups.new), byBox(groups.other));
  }

  function dueWords(list) {
    return list.filter(function (w) { return status(w.ar) === "due"; });
  }

  // mastered / learning / new se partagent les mots ; due les recoupe (mots à revoir aujourd'hui)
  function summary(list) {
    var s = { mastered: 0, learning: 0, due: 0, new: 0 };
    list.forEach(function (w) {
      var p = get(w.ar);
      if (!p || !p.seen) { s.new++; return; }
      if (p.box >= MASTERED) s.mastered++; else s.learning++;
      if (p.due <= today()) s.due++;
    });
    return s;
  }

  function reset() {
    data = {};
    persist();
  }

  return {
    MASTERED: MASTERED,
    record: record,
    recordError: recordError,
    topError: topError,
    errorTotals: errorTotals,
    get: get,
    status: status,
    plant: plant,
    daysUntilDue: daysUntilDue,
    order: order,
    dueWords: dueWords,
    summary: summary,
    reset: reset
  };
})();
