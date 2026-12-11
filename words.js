// Listes de mots par défaut : les trois fiches « قراءة المدود » (lecture des voyelles longues).
// Format d'un mot : { ar: "mot arabe", fr: "français", nl: "néerlandais", img: "emoji" } ; seul « ar » est obligatoire.
// Les parents peuvent modifier, ajouter ou supprimer des listes dans l'application (bouton « Mes mots »).
(function () {
  // Une ligne de mots séparés par des espaces → [{ ar: … }, …]
  function plain(line) {
    return line.trim().split(/\s+/).map(function (ar) { return { ar: ar }; });
  }

  window.DEFAULT_LISTS = [
    {
      name: "Fiche 1",
      words: plain(
        "دَارٌ نَارٌ سَارَ رَامَ بَابٌ فَازَ صَارَ نَامَ ضَارَ مَالَ طَارَ " +
        "نُورٌ سُورٌ دُورٌ بُورٌ زُورٌ صُومٌ عُودٌ فُوزٌ " +
        "فِيلٌ دِيرٌ سِيرٌ طِينٌ زِيرٌ دِينٌ نِيلٌ")
    },
    {
      name: "Fiche 2",
      words: [
        { ar: "مَدَارِسٌ", fr: "écoles", nl: "scholen", img: "🏫" },
        { ar: "فَاصِلٌ" },
        { ar: "مُزَارِعٌ", fr: "agriculteur", nl: "landbouwer", img: "🧑‍🌾" },
        { ar: "مَنَازِلٌ", fr: "maisons", nl: "huizen", img: "🏘️" },
        { ar: "صَبَّارٌ" },
        { ar: "ضَارِبٌ" },
        { ar: "طَارِدٌ" },
        { ar: "نَادِمٌ" },
        { ar: "تَمْرِيضٌ", fr: "soins (infirmiers)", nl: "verpleging", img: "🩺" },
        { ar: "تَدْرِيبٌ", fr: "entraînement", nl: "training", img: "🏋️" },
        { ar: "تِلْمِيذٌ", fr: "élève", nl: "leerling", img: "🧑‍🎓" },
        { ar: "تَرْمِيمٌ" },
        { ar: "تَسْدِيدٌ" },
        { ar: "تَنْظِيفٌ", fr: "nettoyage", nl: "schoonmaak", img: "🧹" },
        { ar: "تَبْرِيدٌ", fr: "refroidissement", nl: "koeling", img: "❄️" },
        { ar: "صَبُورٌ", fr: "patient", nl: "geduldig", img: "⏳" },
        { ar: "مَنْصُورٌ", fr: "victorieux", nl: "zegevierend", img: "🏆" },
        { ar: "مَسْرُورٌ", fr: "content", nl: "blij", img: "😊" },
        { ar: "عُصْفُورٌ", fr: "moineau", nl: "mus", img: "🐦" },
        { ar: "دُسْتُورٌ", fr: "constitution", nl: "grondwet", img: "📜" }
      ]
    },
    {
      name: "Fiche 3",
      words: plain(
        "فِصَالٌ ضَبَابٌ مِزْمَارٌ مِسْمَارٌ لِزَامٌ سَرَابٌ مَاطِرٌ " +
        "دُرُوسٌ بَلُوطٌ رُمُوزٌ مَصْرُوفٌ طُرُودٌ طُفُولٌ رُدُومٌ " +
        "طَبِيبٌ بَسِيطٌ زَفِيرٌ فِيلٌ لَطِيفٌ مَرِيضٌ دَسِيمٌ")
    }
  ];

  // La liste ouverte au premier lancement (la fiche 2, celle de l'ancienne liste de base)
  window.DEFAULT_LIST_INDEX = 1;
  window.DEFAULT_WORDS = window.DEFAULT_LISTS[window.DEFAULT_LIST_INDEX].words;
})();
