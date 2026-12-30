/*
 * Polices arabes au choix (réglages). Les fichiers sont déclarés dans fonts.css.
 * Elles gardent des points bien séparés (ت ث ي ش) : une police « manuscrite » les remplace par des traits.
 * « dotless » : police qui la remplace dans « Remets les points » (Ronde n'a pas les lettres sans points ٮ ڡ ٯ ;
 * Classique superpose des lettres, et on ne voit plus laquelle est demandée).
 * « oneColor » : pas de voyelles en couleur. Classique place les lettres autrement quand il n'y a pas de voyelles :
 * les deux couches de setAr() (app.js) ne se recouvrent plus.
 * Pour en ajouter une : ses deux graisses dans fonts/, fonts.css, une ligne ici, et son nom « font_… » dans i18n.js.
 */
(function () {
  "use strict";
  var LIST = [
    { id: "livre", family: "Noto Naskh Arabic" },
    { id: "classique", family: "Amiri", dotless: "livre", oneColor: true },
    { id: "simple", family: "Noto Sans Arabic" },
    { id: "ronde", family: "Baloo Bhaijaan 2", dotless: "simple" }
  ];

  // Police choisie, ou la première si le réglage est absent ou inconnu
  function get(id) { return LIST.filter(function (f) { return f.id === id; })[0] || LIST[0]; }
  function stack(id) { return '"' + get(id).family + '", "Noto Naskh Arabic", "Geeza Pro", "Arial", serif'; }

  function dotlessStack(id) { return stack(get(id).dotless || id); }

  window.ArFonts = { list: LIST, get: get, stack: stack, dotlessStack: dotlessStack };
})();
