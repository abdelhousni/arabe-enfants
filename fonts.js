/*
 * Polices arabes au choix (réglages). Les fichiers sont déclarés dans fonts.css.
 * Elles gardent des points bien séparés (ت ث ي ش) : une police « manuscrite » les remplace par des traits.
 * Pour en ajouter une : ses deux graisses dans fonts/, fonts.css, une ligne ici, et son nom « font_… » dans i18n.js.
 */
(function () {
  "use strict";
  var LIST = [
    { id: "livre", family: "Noto Naskh Arabic" },
    { id: "classique", family: "Amiri" },
    { id: "simple", family: "Noto Sans Arabic" },
    { id: "ronde", family: "Baloo Bhaijaan 2" }
  ];

  // Police choisie, ou la première si le réglage est absent ou inconnu
  function get(id) { return LIST.filter(function (f) { return f.id === id; })[0] || LIST[0]; }
  function stack(id) { return '"' + get(id).family + '", "Noto Naskh Arabic", "Geeza Pro", "Arial", serif'; }

  window.ArFonts = { list: LIST, get: get, stack: stack };
})();
