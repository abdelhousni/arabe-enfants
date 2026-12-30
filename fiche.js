// Fiche d'écriture imprimable : chaque mot de la liste est écrit en modèle, puis en pointillés à repasser,
// suivi de cases vides pour le recopier (comme la fiche faite à la main).
// Page indépendante de app.js : elle lit seulement la liste de mots et les réglages enregistrés par l'app.
(function () {
  "use strict";

  var KEY_WORDS = "arabe-enfants:mots";
  var KEY_SETTINGS = "arabe-enfants:reglages";
  var KEY_FICHE = "arabe-enfants:fiche";
  // Adresse du site, utilisée depuis l'application Android pour imprimer avec le navigateur
  var SITE_URL = "https://abdelhousni.github.io/arabe-enfants/fiche.html";

  var TXT = {
    fr: {
      doc: "Fiche d'écriture – Mes mots en arabe",
      title: "🖨️ Fiche à imprimer",
      home: "Accueil",
      intro: "Une feuille A4 avec chaque mot en modèle, en pointillés à repasser, puis des cases pour l'écrire. Choisissez les mots et la mise en page, puis imprimez.",
      words: "Mots sur la fiche :",
      all: "Tout cocher",
      none: "Tout décocher",
      dictee: "✍️ Mots de dictée",
      style: "Mots à repasser",
      dots: "Pointillés",
      grey: "Gris clair",
      outline: "Contour",
      per: "Mots par ligne",
      lines: "Lignes vides pour écrire (par mot)",
      model: "Premier mot en noir (modèle)",
      meaning: "Afficher l'image et la traduction",
      grid: "Fond quadrillé",
      print: "🖨️ Imprimer",
      open: "🌐 Ouvrir dans le navigateur pour imprimer",
      note: "Astuce : dans la fenêtre d'impression, choisissez le format A4 et, pour le quadrillage, cochez « Graphiques d'arrière-plan » si besoin. « Enregistrer en PDF » permet de garder la fiche.",
      appNote: "L'application ne peut pas imprimer elle-même. Le bouton ouvre la même fiche (avec ces mots) dans le navigateur de la tablette : touchez ensuite « 🖨️ Imprimer », puis choisissez une imprimante ou « Enregistrer au format PDF ».",
      noPrint: "L'impression n'est pas disponible ici. Ouvrez cette page dans Chrome ou Edge.",
      sheetTitle: "Mes mots en arabe ✍️",
      name: "Prénom :",
      date: "Date :",
      consigne: function (lines) {
        return lines ? "Repasse sur les mots en pointillés, puis écris chaque mot dans les cases vides. N'oublie pas les voyelles !"
                     : "Repasse sur les mots en pointillés. N'oublie pas les voyelles !";
      },
      empty: "Aucun mot choisi."
    },
    nl: {
      doc: "Schrijfblad – Mijn Arabische woordjes",
      title: "🖨️ Werkblad afdrukken",
      home: "Start",
      intro: "Een A4-blad met elk woord als voorbeeld, in stippellijn om over te trekken, en vakjes om het te schrijven. Kies de woorden en de opmaak, en druk af.",
      words: "Woorden op het blad:",
      all: "Alles aanvinken",
      none: "Alles uitvinken",
      dictee: "✍️ Dicteewoorden",
      style: "Woorden om over te trekken",
      dots: "Stippellijn",
      grey: "Lichtgrijs",
      outline: "Omtrek",
      per: "Woorden per regel",
      lines: "Lege regels om te schrijven (per woord)",
      model: "Eerste woord in het zwart (voorbeeld)",
      meaning: "Afbeelding en vertaling tonen",
      grid: "Ruitjespapier",
      print: "🖨️ Afdrukken",
      open: "🌐 Openen in de browser om af te drukken",
      note: "Tip: kies in het afdrukvenster A4 en vink zo nodig „Achtergrondafbeeldingen” aan voor de ruitjes. Met „Opslaan als pdf” bewaar je het blad.",
      appNote: "De app kan zelf niet afdrukken. De knop opent hetzelfde blad (met deze woorden) in de browser van de tablet: tik daar op „🖨️ Afdrukken” en kies een printer of „Opslaan als pdf”.",
      noPrint: "Afdrukken is hier niet beschikbaar. Open deze pagina in Chrome of Edge.",
      sheetTitle: "Mijn Arabische woordjes ✍️",
      name: "Naam:",
      date: "Datum:",
      consigne: function (lines) {
        return lines ? "Trek de woorden in stippellijn over en schrijf elk woord daarna in de lege vakjes. Vergeet de klinkers niet!"
                     : "Trek de woorden in stippellijn over. Vergeet de klinkers niet!";
      },
      empty: "Geen woord gekozen."
    }
  };

  function load(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* mode privé */ }
  }
  function $(id) { return document.getElementById(id); }

  var appSettings = load(KEY_SETTINGS, {});
  var lang = appSettings.lang === "nl" || appSettings.lang === "fr" ? appSettings.lang
           : (/^nl/i.test(navigator.language || "") ? "nl" : "fr");
  var T = TXT[lang];

  var opts = Object.assign({ style: "dots", per: 3, lines: 1, model: true, meaning: true, grid: true }, load(KEY_FICHE, {}));

  // ---------- Liste de mots (même encodage que le lien de partage de l'app : #liste=...) ----------
  function encodeList(list) {
    var bytes = new TextEncoder().encode(JSON.stringify(list));
    var bin = "";
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decodeList(str) {
    str = str.replace(/-/g, "+").replace(/_/g, "/");
    while (str.length % 4) str += "=";
    var bin = atob(str);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var list = JSON.parse(new TextDecoder().decode(bytes));
    return Array.isArray(list) ? list.filter(function (w) { return w && typeof w.ar === "string"; }) : [];
  }

  var words = null;
  var m = location.hash.match(/liste=([A-Za-z0-9_-]+)/);
  if (m) { try { words = decodeList(m[1]); } catch (e) { words = null; } }
  if (!words || !words.length) words = load(KEY_WORDS, null) || window.DEFAULT_WORDS || [];
  words = words.map(function (w) { return { ar: String(w.ar), fr: w.fr || "", nl: w.nl || "", img: w.img || "", dictee: !!w.dictee }; });
  // Une fiche d'écriture prépare la dictée : on coche d'abord les mots marqués ✍️
  // (tous les mots si aucun n'est marqué).
  var hasFlags = words.some(function (w) { return w.dictee; });
  function dicteeSelection() { return words.map(function (w) { return !hasFlags || w.dictee; }); }
  var selected = dicteeSelection();

  function tr(w) { return lang === "nl" ? (w.nl || w.fr) : (w.fr || w.nl); }

  // ---------- Application Android (WebView) : pas d'impression possible ----------
  var ua = navigator.userAgent || "";
  var inAndroidApp = /Android/.test(ua) && (/; wv\)/.test(ua) || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()));
  var canPrint = typeof window.print === "function" && !inAndroidApp;

  // ---------- Feuille ----------
  var SVGNS = "http://www.w3.org/2000/svg";
  // police choisie dans les réglages de l'app ; l'application Android l'envoie dans l'adresse (&police=...)
  var fontId = (location.hash.match(/police=(\w+)/) || [])[1] || appSettings.arFont;
  var FONT = ArFonts.stack(fontId);
  document.documentElement.style.setProperty("--ar-font", FONT);
  var BASE_SIZE = { 2: 56, 3: 46, 4: 38 };

  function cellSvg(text, kind) {
    var svg = document.createElementNS(SVGNS, "svg");
    var line = document.createElementNS(SVGNS, "line");
    line.setAttribute("x1", "4%"); line.setAttribute("x2", "96%");
    line.setAttribute("y1", "68%"); line.setAttribute("y2", "68%");
    line.setAttribute("stroke", "#8f8f8f"); line.setAttribute("stroke-width", "1");
    svg.appendChild(line);
    if (text) {
      var t = document.createElementNS(SVGNS, "text");
      t.textContent = text;
      t.setAttribute("x", "50%"); t.setAttribute("y", "68%");
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("direction", "rtl");
      t.setAttribute("font-family", FONT);
      t.setAttribute("font-weight", "500");
      t.setAttribute("font-size", BASE_SIZE[opts.per] || 46);
      if (kind === "model") {
        t.setAttribute("fill", "#111");
      } else if (kind === "grey") {
        t.setAttribute("fill", "#c4c4c4");
      } else {
        // contour dessiné d'abord, puis l'intérieur en blanc : pas de traits croisés là où les lettres se rejoignent
        t.setAttribute("fill", "#fff");
        t.setAttribute("paint-order", "stroke");
        t.setAttribute("stroke", kind === "outline" ? "#9a9a9a" : "#555");
        t.setAttribute("stroke-width", kind === "outline" ? "1.8" : "2.6");
        t.setAttribute("stroke-linecap", "round");
        t.setAttribute("stroke-linejoin", "round");
        if (kind === "dots") t.setAttribute("stroke-dasharray", "0.1 3.2");
      }
      svg.insertBefore(t, kind === "model" || kind === "grey" ? null : line); // la ligne reste visible dans les lettres
    }
    return svg;
  }

  // Taille commune : les voyelles du haut et les lettres qui descendent doivent tenir dans la case, dans chaque police
  function sheetSize(texts) {
    var size = BASE_SIZE[opts.per] || 46;
    var ctx = document.createElement("canvas").getContext("2d");
    ctx.font = "500 100px " + FONT;
    texts.forEach(function (t) {
      var m = ctx.measureText(t.textContent), h = t.parentNode.parentNode.clientHeight;
      // la ligne est à 68 % de la hauteur ; on garde un peu de marge
      if (m.actualBoundingBoxAscent > 0) size = Math.min(size, 100 * h * 0.66 / m.actualBoundingBoxAscent);
      if (m.actualBoundingBoxDescent > 0) size = Math.min(size, 100 * h * 0.3 / m.actualBoundingBoxDescent);
    });
    return Math.floor(size);
  }

  // Réduit la taille des mots trop longs pour qu'ils tiennent dans leur case
  function fitTexts() {
    var texts = document.querySelectorAll(".wb-cell text"), base = sheetSize(texts);
    texts.forEach(function (t) {
      var w = t.parentNode.parentNode.clientWidth;
      t.setAttribute("font-size", base);
      var len = 0;
      try { len = t.getComputedTextLength(); } catch (e) { return; }
      var max = w * 0.86;
      if (len > max && len > 0) t.setAttribute("font-size", Math.floor(base * max / len));
    });
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function renderSheet() {
    var sheet = $("sheet");
    sheet.innerHTML = "";
    sheet.classList.toggle("grid", !!opts.grid);
    sheet.lang = lang;

    var head = el("div", "sh-head");
    head.appendChild(el("h2", "sh-title", T.sheetTitle));
    var fields = el("div", "sh-fields");
    var f1 = el("div", null, T.name); f1.appendChild(el("span"));
    var f2 = el("div", null, T.date); f2.appendChild(el("span"));
    fields.appendChild(f1); fields.appendChild(f2);
    head.appendChild(fields);
    sheet.appendChild(head);
    sheet.appendChild(el("p", "sh-consigne", T.consigne(opts.lines > 0)));

    var list = words.filter(function (w, i) { return selected[i]; });
    if (!list.length) sheet.appendChild(el("p", "sh-empty", T.empty));

    list.forEach(function (w) {
      var block = el("div", "wb");
      var cells = el("div", "wb-cells");
      cells.style.gridTemplateColumns = "repeat(" + opts.per + ", 1fr)";
      // 1re ligne : le modèle puis les mots à repasser ; ensuite les lignes vides
      for (var c = 0; c < opts.per; c++) {
        var cell = el("div", "wb-cell");
        cell.appendChild(cellSvg(w.ar, c === 0 && opts.model ? "model" : opts.style));
        cells.appendChild(cell);
      }
      for (var r = 0; r < opts.lines * opts.per; r++) {
        var empty = el("div", "wb-cell");
        empty.appendChild(cellSvg("", ""));
        cells.appendChild(empty);
      }
      block.appendChild(cells);
      if (opts.meaning && (w.img || tr(w))) {
        var meta = el("div", "wb-meta");
        if (w.img) meta.appendChild(el("span", "em", w.img));
        if (tr(w)) meta.appendChild(el("span", null, tr(w)));
        block.appendChild(meta);
      }
      sheet.appendChild(block);
    });

    fitTexts();
    scalePreview();
    updateOpenLink();
  }

  // Sur un petit écran, l'aperçu A4 est réduit pour tenir en largeur
  function scalePreview() {
    var box = $("sheet-scale");
    var zone = box.parentNode;
    box.style.transform = "";
    box.style.height = "";
    var avail = zone.clientWidth - 32;
    var w = box.offsetWidth;
    if (w > avail && avail > 0) {
      var s = avail / w;
      box.style.transform = "scale(" + s + ")";
      box.style.marginLeft = "0";
      box.style.height = (box.scrollHeight * s) + "px";
    } else {
      box.style.marginLeft = "";
    }
  }

  // ---------- Réglages de la fiche ----------
  function renderControls() {
    document.documentElement.lang = lang;
    document.title = T.doc;
    $("f-title").textContent = T.title;
    $("f-back").title = T.home; $("f-back").setAttribute("aria-label", T.home);
    $("f-intro").textContent = T.intro;
    $("f-l-words").textContent = T.words;
    $("f-all").textContent = T.all;
    $("f-none").textContent = T.none;
    $("f-dictee").textContent = T.dictee;
    $("f-dictee").hidden = !hasFlags;
    $("f-l-style").textContent = T.style;
    var so = $("f-style").options;
    so[0].textContent = T.dots; so[1].textContent = T.grey; so[2].textContent = T.outline;
    $("f-l-per").textContent = T.per;
    $("f-l-lines").textContent = T.lines;
    $("f-l-model").textContent = T.model;
    $("f-l-meaning").textContent = T.meaning;
    $("f-l-grid").textContent = T.grid;
    $("f-print").textContent = T.print;
    $("f-open").textContent = T.open;

    $("f-style").value = opts.style;
    $("f-per").value = String(opts.per);
    $("f-lines").value = String(opts.lines);
    $("f-model").checked = !!opts.model;
    $("f-meaning").checked = !!opts.meaning;
    $("f-grid").checked = !!opts.grid;

    var box = $("f-words");
    box.innerHTML = "";
    words.forEach(function (w, i) {
      var lab = el("label");
      var cb = el("input");
      cb.type = "checkbox";
      cb.checked = selected[i];
      cb.onchange = function () { selected[i] = cb.checked; renderSheet(); };
      var ar = el("span", "ar", w.ar);
      ar.lang = "ar"; ar.dir = "rtl";
      lab.appendChild(cb); lab.appendChild(ar);
      if (hasFlags) lab.appendChild(el("span", "f-flag", w.dictee ? "✍️" : "📖"));
      box.appendChild(lab);
    });

    if (inAndroidApp) {
      $("f-print").hidden = true;
      $("f-open").hidden = false;
      $("f-note").textContent = T.appNote;
      $("f-note").className = "help f-note-warn";
    } else {
      $("f-note").textContent = T.note;
    }
  }

  function updateOpenLink() {
    var list = words.filter(function (w, i) { return selected[i]; });
    $("f-open").href = SITE_URL + "#liste=" + encodeList(list.length ? list : words) + "&police=" + ArFonts.get(fontId).id;
  }

  function readOpts() {
    opts.style = $("f-style").value;
    opts.per = parseInt($("f-per").value, 10) || 3;
    opts.lines = parseInt($("f-lines").value, 10) || 0;
    opts.model = $("f-model").checked;
    opts.meaning = $("f-meaning").checked;
    opts.grid = $("f-grid").checked;
    save(KEY_FICHE, opts);
    renderSheet();
  }

  ["f-style", "f-per", "f-lines", "f-model", "f-meaning", "f-grid"].forEach(function (id) {
    $(id).addEventListener("change", readOpts);
  });
  $("f-all").onclick = function () { selected = words.map(function () { return true; }); renderControls(); renderSheet(); };
  $("f-dictee").onclick = function () { selected = dicteeSelection(); renderControls(); renderSheet(); };
  $("f-none").onclick = function () { selected = words.map(function () { return false; }); renderControls(); renderSheet(); };
  $("f-print").onclick = function () {
    if (!canPrint) { alert(T.noPrint); return; }
    fitTexts();
    window.print();
  };

  // Avant l'impression, la feuille n'est plus réduite : on recalcule la taille des mots
  window.addEventListener("beforeprint", function () {
    var box = $("sheet-scale");
    box.style.transform = ""; box.style.height = "";
    fitTexts();
  });
  window.addEventListener("afterprint", scalePreview);
  window.addEventListener("resize", scalePreview);

  renderControls();
  renderSheet();
  // La police arabe arrive parfois après le premier affichage : on remesure
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTexts);
})();
