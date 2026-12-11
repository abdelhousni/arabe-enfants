(function () {
  "use strict";

  // ---------- Stockage ----------
  var KEY_WORDS = "arabe-enfants:mots";   // les mots de la liste ouverte (lus aussi par la fiche à imprimer)
  var KEY_LISTS = "arabe-enfants:listes"; // toutes les listes : { active: numéro, lists: [{ name, words }] }
  var KEY_SETTINGS = "arabe-enfants:reglages";

  var DEFAULT_SETTINGS = {
    requireHarakat: true,
    hamzaTolerant: false,
    showHarakat: true,
    count: 0,
    rate: 0.8,
    voiceURI: "",
    inputMode: "main",
    colorMadd: true,
    lang: /^nl/i.test(navigator.language || "") ? "nl" : "fr",
    theme: "auto"
  };

  function load(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* mode privé */ }
  }

  var settings = Object.assign({}, DEFAULT_SETTINGS, load(KEY_SETTINGS, {}));
  var listState = null; // toutes les listes (voir « Listes de mots » plus bas)
  var words = [];       // les mots de la liste ouverte
  var family = "";      // voyelle longue choisie sur l'accueil : "" (tout), "ا", "و" ou "ي"

  // ---------- Langue de l'interface ----------
  function t(key) {
    var dict = window.I18N[settings.lang] || window.I18N.fr;
    var v = dict[key] != null ? dict[key] : window.I18N.fr[key];
    if (typeof v === "function") return v.apply(null, Array.prototype.slice.call(arguments, 1));
    return v;
  }

  // Traduction d'un mot dans la langue choisie (avec repli sur l'autre langue)
  function tr(w) {
    return settings.lang === "nl" ? (w.nl || w.fr || "") : (w.fr || w.nl || "");
  }

  function applyLang() {
    document.documentElement.lang = settings.lang;
    document.title = t("docTitle");
    document.querySelectorAll("[data-i18n]").forEach(function (e) { e.textContent = t(e.getAttribute("data-i18n")); });
    document.querySelectorAll("[data-i18n-html]").forEach(function (e) { e.innerHTML = t(e.getAttribute("data-i18n-html")); });
    document.querySelectorAll("[data-i18n-title]").forEach(function (e) {
      e.title = t(e.getAttribute("data-i18n-title"));
      e.setAttribute("aria-label", e.title);
    });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (e) { e.setAttribute("aria-label", t(e.getAttribute("data-i18n-aria"))); });
    document.querySelectorAll(".lang").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-lang") === settings.lang);
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === settings.lang);
    });
    applyTheme();
  }

  function setLang(lang) {
    settings.lang = lang;
    save(KEY_SETTINGS, settings);
    applyLang();
    rebuildKeyboard();
    refreshVoices();
    if ($("screen-home").classList.contains("active")) renderHome();
    if ($("screen-edit").classList.contains("active")) renderRecList();
    if ($("screen-progress").classList.contains("active")) renderProgress();
    renderVersion();
  }

  // ---------- Thème jour / nuit ----------
  var darkQuery = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  function isDark() {
    if (settings.theme === "dark") return true;
    if (settings.theme === "light") return false;
    var forced = document.documentElement.dataset.theme;
    if (forced === "dark" || forced === "light") return forced === "dark";
    return !!(darkQuery && darkQuery.matches);
  }
  function applyTheme() {
    if (settings.theme === "dark" || settings.theme === "light") document.documentElement.dataset.theme = settings.theme;
    var dark = isDark();
    var b = $("btn-theme");
    b.textContent = dark ? "☀️" : "🌙";
    b.title = dark ? t("themeToLight") : t("themeToDark");
    b.setAttribute("aria-label", b.title);
    if (typeof slateDraw === "function" && slate) slateDraw();
  }
  function toggleTheme() {
    settings.theme = isDark() ? "light" : "dark";
    save(KEY_SETTINGS, settings);
    applyTheme();
  }
  if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener("change", function () { if (settings.theme === "auto") applyTheme(); });

  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

  // ---------- Outils arabe ----------
  var HARAKAT_RE = /[ً-ْٰ]/g; // fatha, damma, kasra, tanwin, shadda, soukoun, alif suscrit
  var TATWEEL_RE = /ـ/g;

  function stripHarakat(s) { return s.replace(HARAKAT_RE, ""); }

  function normalize(s, opts) {
    s = (s || "").normalize("NFC").replace(TATWEEL_RE, "").replace(/\s+/g, " ").trim();
    if (!opts.requireHarakat) s = stripHarakat(s);
    if (opts.hamzaTolerant) {
      s = s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
    }
    return s;
  }

  function display(ar) { return settings.showHarakat ? ar : stripHarakat(ar); }

  // ----- Voyelles longues (madd) -----
  // ا après une fatha, و après une damma, ي après une kasra, sans voyelle sur la lettre elle-même.
  var MADD_VOWEL = { "ا": "َ", "و": "ُ", "ي": "ِ" };
  var MADD_LABEL = { "ا": "ـَا", "و": "ـُو", "ي": "ـِي" };
  var IS_HARAKA = /[\u064B-\u0652\u0670]/;

  // Positions des lettres longues dans Array.from(ar)
  function maddPositions(ar) {
    var chars = Array.from(ar || ""), out = [], marks = "";
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (IS_HARAKA.test(ch)) { marks += ch; continue; }
      var bare = i + 1 >= chars.length || !IS_HARAKA.test(chars[i + 1]);
      if (MADD_VOWEL[ch] && bare && marks.indexOf(MADD_VOWEL[ch]) >= 0) out.push(i);
      marks = "";
    }
    return out;
  }

  // La famille d'un mot : sa première lettre longue ("ا", "و", "ي"), ou "" s'il n'en a pas
  function maddFamily(ar) {
    var pos = maddPositions(ar);
    return pos.length ? Array.from(ar)[pos[0]] : "";
  }

  // Les consonnes d'un mot, sans voyelles ni lettre longue : دَارٌ, دُورٌ et دِيرٌ donnent tous « در »
  function maddBones(ar) {
    var pos = maddPositions(ar);
    return Array.from(ar || "").filter(function (ch, i) { return pos.indexOf(i) < 0 && !IS_HARAKA.test(ch); }).join("");
  }

  // ---------- Listes de mots ----------
  function copyWords(list) { return list.map(function (w) { return Object.assign({}, w); }); }
  function defaultLists() {
    return window.DEFAULT_LISTS.map(function (l) { return { name: l.name, words: copyWords(l.words) }; });
  }

  // Avant, il n'y avait qu'une liste. Si elle ne contient que des mots de l'ancienne liste de base,
  // les fiches la remplacent ; si le parent y avait mis ses propres mots, on la garde.
  function isOldDefault(old) {
    var known = { "تشديد": true };
    window.DEFAULT_WORDS.forEach(function (w) { known[stripHarakat(w.ar)] = true; });
    return old.every(function (w) { return w && known[stripHarakat(String(w.ar || ""))]; });
  }

  function loadLists() {
    var st = load(KEY_LISTS, null);
    if (st && Array.isArray(st.lists)) {
      st.lists = st.lists.filter(function (l) { return l && Array.isArray(l.words); });
      if (st.lists.length) {
        if (!(st.active >= 0 && st.active < st.lists.length)) st.active = 0;
        return st;
      }
    }
    st = { active: window.DEFAULT_LIST_INDEX, lists: defaultLists() };
    var old = load(KEY_WORDS, null);
    if (Array.isArray(old) && old.length && !isOldDefault(old)) {
      st.lists.unshift({ name: t("myList"), words: old });
      st.active = 0;
    }
    return st;
  }

  function persistLists() {
    listState.lists[listState.active].words = words;
    save(KEY_LISTS, listState);
    save(KEY_WORDS, words);
  }

  function setActiveList(i) {
    listState.active = i;
    words = listState.lists[i].words;
    family = "";
    persistLists();
  }

  // Les mots de la partie : toute la liste, ou seulement une voyelle longue
  function playWords() {
    return family ? words.filter(function (w) { return maddFamily(w.ar) === family; }) : words;
  }

  listState = loadLists();
  words = listState.lists[listState.active].words;
  persistLists();

  // ----- Mots qui se ressemblent (mauvaises réponses des quiz) -----
  // Les mauvaises réponses sont les mots de la liste les plus proches du bon mot :
  // même « moule » (voyelles et lettres longues au même endroit) et lettres voisines.
  // Lettres que les enfants confondent : même forme, seuls les points changent.
  var LOOKALIKES = ["بتثني", "جحخ", "دذ", "رز", "سش", "صض", "طظ", "عغ", "فق", "هة", "اأإآ", "ىي", "وؤ"];
  var LOOKALIKE_GROUP = {};
  LOOKALIKES.forEach(function (g, i) { Array.from(g).forEach(function (ch) { LOOKALIKE_GROUP[ch] = i; }); });

  // Distance d'édition entre deux suites de caractères ; sub(a, b) donne le coût d'un remplacement
  function editDistance(a, b, sub) {
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + sub(a[i - 1], b[j - 1]));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  // Ressemblance de 0 (rien à voir) à 1 (identique)
  function closeness(a, b, sub) {
    var n = Math.max(a.length, b.length);
    return n ? 1 - editDistance(a, b, sub) / n : 1;
  }

  // Le « moule » d'un mot : on garde les voyelles et les lettres longues, les autres lettres deviennent ●
  function wordShape(ar) {
    return Array.from((ar || "").normalize("NFC").replace(TATWEEL_RE, "").replace(/\s+/g, "")).map(function (ch) {
      return /[ً-ْٰاوىيةآ]/.test(ch) ? ch : "●";
    });
  }

  // Ressemblance de deux mots, de 0 à 2 : même moule + lettres proches
  function wordCloseness(a, b) {
    var shape = closeness(wordShape(a), wordShape(b), function (x, y) { return x === y ? 0 : 1; });
    var letters = closeness(Array.from(stripHarakat(a)), Array.from(stripHarakat(b)), function (x, y) {
      if (x === y) return 0;
      return LOOKALIKE_GROUP[x] !== undefined && LOOKALIKE_GROUP[x] === LOOKALIKE_GROUP[y] ? 0.5 : 1;
    });
    return shape + letters;
  }

  // Les n mots de la liste les plus proches de w, avec un peu de hasard
  // pour que ce ne soient pas toujours exactement les mêmes.
  function nearestWords(w, pool, n) {
    // Même mot à la voyelle longue près (دَارٌ / دُورٌ / دِيرٌ) : le meilleur piège pour apprendre à les distinguer
    var bones = maddBones(w.ar);
    return pool.map(function (x) {
      var twin = maddFamily(w.ar) && maddFamily(x.ar) && maddBones(x.ar) === bones ? 1 : 0;
      return { word: x, score: wordCloseness(w.ar, x.ar) + twin + Math.random() * 0.25 };
    }).sort(function (x, y) { return y.score - x.score; }).slice(0, n).map(function (x) { return x.word; });
  }

  // ---------- Synthèse vocale ----------
  var synth = window.speechSynthesis;
  var arVoices = [];

  function refreshVoices() {
    if (!synth) return;
    arVoices = synth.getVoices().filter(function (v) { return /^ar(\b|[-_])/i.test(v.lang); });
    // Les voix « naturelles » (Edge) ou Google sonnent mieux : on les met en premier
    arVoices.sort(function (a, b) {
      var q = function (v) { return /natural|online|neural|google/i.test(v.name) ? 0 : 1; };
      return q(a) - q(b);
    });
    var sel = $("opt-voice");
    sel.innerHTML = "";
    var auto = document.createElement("option");
    auto.value = "";
    auto.textContent = arVoices.length ? t("voiceAuto") : t("noVoice");
    sel.appendChild(auto);
    arVoices.forEach(function (v) {
      var o = document.createElement("option");
      o.value = v.voiceURI;
      o.textContent = v.name + " (" + v.lang + ")";
      sel.appendChild(o);
    });
    sel.value = settings.voiceURI;
    if (sel.value !== settings.voiceURI) sel.value = "";
    updateTtsWarn();
  }

  var voicesLoaded = false;
  if (synth) {
    synth.onvoiceschanged = function () { voicesLoaded = true; refreshVoices(); };
    // Certains navigateurs ne déclenchent jamais onvoiceschanged
    setTimeout(function () { voicesLoaded = true; refreshVoices(); }, 1500);
  }

  function updateTtsWarn() {
    var allRecorded = words.length && words.every(function (w) { return !!recUrls[recKey(w.ar)]; });
    $("tts-warn").hidden = !!arVoices.length || !voicesLoaded || allRecorded;
  }

  var currentAudio = null;
  function speak(text) {
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    // Un enregistrement fait par le parent passe avant la voix de synthèse
    var url = recUrls[recKey(text)];
    if (url) {
      if (synth) synth.cancel();
      currentAudio = new Audio(url);
      var p = currentAudio.play();
      if (p && p.catch) p.catch(function () {});
      return;
    }
    if (!synth) return;
    synth.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "ar-SA";
    var v = arVoices.filter(function (x) { return x.voiceURI === settings.voiceURI; })[0] || arVoices[0];
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = settings.rate;
    synth.speak(u);
  }

  // ---------- Utilitaires ----------
  function $(id) { return document.getElementById(id); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // Un mot arabe ; la lettre longue (ا و ي) est mise en couleur si le réglage est activé
  function arSpan(text, cls) {
    var s = el("span", "ar " + (cls || ""));
    s.lang = "ar"; s.dir = "rtl";
    var pos = settings.colorMadd ? maddPositions(text) : [];
    if (!pos.length) { s.textContent = text; return s; }
    var buf = "";
    Array.from(text).forEach(function (ch, i) {
      if (pos.indexOf(i) < 0) { buf += ch; return; }
      if (buf) { s.appendChild(document.createTextNode(buf)); buf = ""; }
      s.appendChild(el("span", "madd", ch));
    });
    if (buf) s.appendChild(document.createTextNode(buf));
    return s;
  }

  function show(screen) {
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.remove("active"); });
    $("screen-" + screen).classList.add("active");
    $("score-pill").hidden = screen !== "game";
    window.scrollTo(0, 0);
  }

  // ---------- Accueil ----------
  // Sur l'accueil : le choix de la liste, puis le choix de la voyelle longue
  function chip(node, on, onclick) {
    var b = el("button", "chip" + (on ? " on" : ""));
    b.type = "button";
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.appendChild(node);
    b.onclick = onclick;
    return b;
  }

  function renderListBars() {
    var bar = $("list-bar");
    bar.innerHTML = "";
    bar.hidden = listState.lists.length < 2;
    listState.lists.forEach(function (l, i) {
      bar.appendChild(chip(document.createTextNode(l.name), i === listState.active, function () {
        setActiveList(i);
        renderHome();
      }));
    });
    var fams = ["ا", "و", "ي"].filter(function (f) {
      return words.some(function (w) { return maddFamily(w.ar) === f; });
    });
    if (fams.indexOf(family) < 0) family = "";
    var fb = $("family-bar");
    fb.innerHTML = "";
    fb.hidden = fams.length < 2;
    [""].concat(fams).forEach(function (f) {
      var label = f ? el("span", "ar chip-ar", MADD_LABEL[f]) : document.createTextNode(t("famAll"));
      fb.appendChild(chip(label, f === family, function () { family = f; renderHome(); }));
    });
  }

  function renderHome() {
    renderListBars();
    $("word-count").textContent = t("wordCount", playWords().length);
    var due = Progress.dueWords(playWords()).length;
    $("review-banner").hidden = !due;
    $("review-banner-text").textContent = t("reviewBanner", due);
    show("home");
  }

  // ---------- Jeu ----------
  var MODES = {
    recopie: { needs: function (w) { return true; }, min: 1 },
    dictee: { needs: function (w) { return true; }, min: 1 },
    ecoute: { needs: function (w) { return true; }, min: 2 },
    image:  { needs: function (w) { return w.img || tr(w); }, min: 2 },
    sens:   { needs: function (w) { return tr(w) || w.img; }, min: 2 }
  };

  var game = null;

  function startGame(mode, pool) {
    var eligible = (pool || playWords()).filter(MODES[mode].needs);
    if (eligible.length < MODES[mode].min) {
      alertBox(MODES[mode].min === 1 ? t("needOneWord") : t("needTwoWords"));
      return;
    }
    // Les mots à revoir passent en premier (révision espacée), puis les nouveaux, puis les autres
    var list = pool ? shuffle(eligible) : Progress.order(eligible);
    var n = settings.count && !pool ? Math.min(settings.count, list.length) : list.length;
    game = {
      mode: mode,
      items: list.slice(0, n),
      choicesPool: words.filter(MODES[mode].needs),
      index: 0,
      score: 0,
      firstTry: 0,
      errors: [],
      requeued: {},
      grown: [],
      attempt: 0,
      answered: false
    };
    $("score").textContent = "0";
    show("game");
    nextQuestion();
  }

  function current() { return game.items[game.index]; }

  function nextQuestion() {
    game.attempt = 0;
    game.answered = false;
    var w = current();
    var total = game.items.length;
    $("q-count").textContent = t("qCount", game.index + 1, total);
    $("progress-bar").style.width = (game.index / total * 100) + "%";
    $("feedback").hidden = true;
    $("feedback").className = "feedback";
    $("next-zone").hidden = true;

    var prompt = $("prompt");
    prompt.innerHTML = "";
    var isDictee = game.mode === "dictee" || game.mode === "recopie";
    game.copies = 0;
    $("dictee-zone").hidden = !isDictee;
    $("choices").hidden = isDictee;

    if (game.mode === "recopie") {
      game.peeked = false;
      var mb = el("button", "speak-btn", "🔊");
      mb.setAttribute("aria-label", t("listenAria"));
      mb.onclick = function () { speak(w.ar); };
      prompt.appendChild(mb);
      if (tr(w) || w.img) prompt.appendChild(el("p", "prompt-fr small", (w.img ? w.img + " " : "") + tr(w)));
      prompt.appendChild(el("p", "prompt-help", t("help_recopie", COPIES)));
      var model = arSpan(w.ar, "prompt-ar model");
      model.id = "model-word";
      model.hidden = true;
      prompt.appendChild(model);
      var pk = el("button", "link-btn", t("peek"));
      pk.id = "btn-peek";
      pk.onclick = peek;
      prompt.appendChild(pk);
      var slots = el("div", "slots");
      slots.id = "slots";
      for (var i = 0; i < COPIES; i++) slots.appendChild(el("span", "slot", "✏️"));
      prompt.appendChild(slots);
      setTimeout(function () { speak(w.ar); }, 300);
    } else if (game.mode === "dictee" || game.mode === "ecoute") {
      var b = el("button", "speak-btn", "🔊");
      b.setAttribute("aria-label", t("listenAria"));
      b.onclick = function () { speak(w.ar); };
      prompt.appendChild(b);
      prompt.appendChild(el("p", "prompt-help", isDictee ? t("help_dictee") : t("help_ecoute")));
      setTimeout(function () { speak(w.ar); }, 300);
    } else if (game.mode === "image") {
      if (w.img) prompt.appendChild(el("div", "prompt-img", w.img));
      if (tr(w)) prompt.appendChild(el("p", "prompt-fr", tr(w)));
      prompt.appendChild(el("p", "prompt-help", t("help_image")));
    } else if (game.mode === "sens") {
      var wrap = el("div", "prompt-ar-wrap");
      wrap.appendChild(arSpan(display(w.ar), "prompt-ar"));
      var sb = el("button", "speak-btn small", "🔊");
      sb.setAttribute("aria-label", t("listenAria"));
      sb.onclick = function () { speak(w.ar); };
      wrap.appendChild(sb);
      prompt.appendChild(wrap);
      prompt.appendChild(el("p", "prompt-help", t("help_sens")));
    }

    if (isDictee) {
      applyInputMode();
      slateReset();
      $("btn-ghost").hidden = game.mode !== "recopie";
      $("btn-hint2").hidden = game.mode === "recopie";
      $("btn-listen2").hidden = game.mode === "recopie";
      var input = $("answer");
      input.value = "";
      input.classList.remove("ok", "ko");
      $("btn-check").disabled = false;
      $("btn-hint").disabled = false;
      $("btn-hint").hidden = game.mode === "recopie";
      if (settings.inputMode === "clavier" && !matchMedia("(pointer: coarse)").matches) input.focus();
    } else {
      renderChoices(w);
    }
  }

  function renderChoices(w) {
    var box = $("choices");
    box.innerHTML = "";
    var others = nearestWords(w, game.choicesPool.filter(function (x) {
      return stripHarakat(x.ar) !== stripHarakat(w.ar) && (game.mode !== "sens" || tr(x) !== tr(w));
    }), 3);
    var options = shuffle([w].concat(others));
    options.forEach(function (opt) {
      var b = el("button", "choice");
      if (game.mode === "sens") {
        if (opt.img) b.appendChild(el("span", "choice-img", opt.img));
        if (tr(opt)) b.appendChild(el("span", "choice-fr", tr(opt)));
      } else {
        b.appendChild(arSpan(display(opt.ar), "choice-ar"));
      }
      if (opt === w) b.dataset.correct = "1";
      b.onclick = function () { onChoice(b, opt === w); };
      box.appendChild(b);
    });
  }

  function onChoice(btn, ok) {
    if (game.answered) return;
    if (ok) {
      btn.classList.add("ok");
      success();
    } else {
      btn.classList.add("ko");
      btn.disabled = true;
      game.attempt++;
      if (game.attempt >= 2) {
        // montrer la bonne réponse
        var w = current();
        $("choices").querySelectorAll(".choice").forEach(function (b, i) {
          b.disabled = true;
        });
        markCorrectChoice();
        failure(w);
      } else {
        feedback("ko", t("tryAgain"));
      }
    }
  }

  function markCorrectChoice() {
    var c = $("choices").querySelector('[data-correct="1"]');
    if (c) c.classList.add("ok");
  }

  function feedback(kind, text, extraNode) {
    var f = $("feedback");
    f.hidden = false;
    f.className = "feedback " + kind;
    f.innerHTML = "";
    f.appendChild(el("p", "fb-text", text));
    if (extraNode) f.appendChild(extraNode);
  }


  function answerCard(w) {
    var c = el("div", "answer-card");
    if (w.img) c.appendChild(el("span", "ac-img", w.img));
    c.appendChild(arSpan(w.ar, "ac-ar"));
    if (tr(w)) c.appendChild(el("span", "ac-fr", tr(w)));
    var b = el("button", "speak-btn small", "🔊");
    b.setAttribute("aria-label", t("listenAria"));
    b.onclick = function () { speak(w.ar); };
    c.appendChild(b);
    return c;
  }

  function isWriting(mode) { return mode === "dictee" || mode === "recopie"; }

  function track(w, outcome) {
    var r = Progress.record(w.ar, outcome, isWriting(game.mode));
    if (r.mastered && game.grown.indexOf(w) < 0) game.grown.push(w);
  }

  function success() {
    var w = current();
    game.answered = true;
    track(w, game.attempt === 0 ? "perfect" : "help");
    var pts = game.attempt === 0 ? 2 : 1;
    if (game.attempt === 0) game.firstTry++;
    game.score += pts;
    $("score").textContent = game.score;
    var bravo = t("bravo");
    feedback("ok", bravo[Math.floor(Math.random() * bravo.length)], answerCard(w));
    if (game.mode === "image" || game.mode === "sens") speak(w.ar);
    confetti(game.attempt === 0 ? 14 : 6);
    endQuestion();
  }

  function failure(w) {
    game.answered = true;
    if (game.errors.indexOf(w) < 0) game.errors.push(w);
    track(w, "fail");
    var box = el("div");
    box.appendChild(answerCard(w));
    // Un mot raté revient une fois à la fin de la partie
    var k = recKey(w.ar);
    if (!game.requeued[k]) {
      game.requeued[k] = true;
      game.items.push(w);
      box.appendChild(el("p", "again-later", t("againLater")));
    }
    feedback("ko", t("notBad"), box);
    speak(w.ar);
    endQuestion();
  }

  function endQuestion() {
    slate.locked = true;
    $("hand-tools").hidden = true;
    $("compare").hidden = true;
    $("btn-check").disabled = true;
    $("btn-hint").disabled = true;
    $("next-zone").hidden = false;
    $("btn-next").focus();
  }

  function goNext() {
    game.index++;
    if (game.index >= game.items.length) finish();
    else nextQuestion();
  }

  // ----- Dictée -----
  var COPIES = 3;

  // Écrire 3 fois : le mot est caché, l'enfant peut le voir en aide (compté comme une erreur)
  function peek() {
    if (!game || game.mode !== "recopie" || game.answered) return;
    if (!game.peeked) { game.peeked = true; game.attempt++; }
    $("model-word").hidden = false;
    $("btn-peek").hidden = true;
  }
  function hideModel() {
    if (!$("model-word")) return;
    $("model-word").hidden = true;
    $("btn-peek").hidden = false;
    if (slate.ghost) { slate.ghost = false; $("btn-ghost").classList.remove("on"); }
  }

  function checkCopy(input, w, given) {
    var strict = { requireHarakat: true, hamzaTolerant: false };
    if (normalize(given, strict) === normalize(w.ar, strict)) {
      var slot = $("slots").children[game.copies];
      slot.textContent = "✅";
      slot.classList.add("done");
      game.copies++;
      hideModel();
      input.value = "";
      input.classList.remove("ko");
      if (game.copies >= COPIES) {
        if (game.attempt > 0 && game.errors.indexOf(w) < 0) game.errors.push(w);
        success();
      } else {
        feedback("ok", t("goodMore", COPIES - game.copies));
        confetti(4);
      }
    } else {
      game.attempt++;
      input.classList.add("ko");
      var msg = t("listenFix");
      if (stripHarakat(normalize(given, strict)) === stripHarakat(normalize(w.ar, strict))) {
        msg = t("vowels");
      }
      feedback("ko", msg);
    }
  }

  function checkDictee() {
    if (game.answered) return;
    var input = $("answer");
    var w = current();
    var given = input.value;
    if (!given.trim()) {
      feedback("info", t("writeWithKb"));
      return;
    }
    if (game.mode === "recopie") { checkCopy(input, w, given); return; }
    var ok = normalize(given, settings) === normalize(w.ar, settings);
    if (ok) {
      input.classList.remove("ko");
      input.classList.add("ok");
      success();
    } else {
      game.attempt++;
      input.classList.add("ko");
      if (game.attempt >= 2) {
        failure(w);
      } else {
        var msg = t("almost");
        // Indice utile : bonnes lettres mais voyelles fausses
        if (settings.requireHarakat && stripHarakat(normalize(given, settings)) === stripHarakat(normalize(w.ar, settings))) {
          msg = t("vowels");
        }
        feedback("ko", msg);
        speak(w.ar);
      }
    }
  }

  function showHint() {
    var w = current();
    var bits = [];
    var base = stripHarakat(w.ar).replace(/\s/g, "");
    var nb = Array.from(base).length;
    var hint = el("div", "hint");
    if (w.img) hint.appendChild(el("span", "hint-img", w.img));
    var txt = (tr(w) ? "« " + tr(w) + " » · " : "") + t("hintLetters", nb);
    hint.appendChild(el("span", null, txt));
    hint.appendChild(arSpan(Array.from(base)[0], "hint-ar"));
    feedback("info", t("hintTitle"), hint);
  }

  // ----- Clavier arabe -----
  var KEY_ROWS = [
    ["ا", "ب", "ت", "ث", "ج", "ح", "خ"],
    ["د", "ذ", "ر", "ز", "س", "ش", "ص"],
    ["ض", "ط", "ظ", "ع", "غ", "ف", "ق"],
    ["ك", "ل", "م", "ن", "ه", "و", "ي"],
    ["ء", "أ", "إ", "آ", "ؤ", "ئ", "ة", "ى"],
    ["َ", "ُ", "ِ", "ْ", "ّ", "ً", "ٌ", "ٍ"]
  ];
  var HARAKA_NAMES = {
    "َ": "fatha", "ُ": "damma", "ِ": "kasra", "ْ": "soukoun",
    "ّ": "chadda", "ً": "tanwin fatha", "ٌ": "tanwin damma", "ٍ": "tanwin kasra"
  };

  function buildKeyboard() {
    var kb = $("keyboard");
    KEY_ROWS.forEach(function (row, ri) {
      var r = el("div", "kb-row" + (ri === KEY_ROWS.length - 1 ? " harakat" : ""));
      row.forEach(function (ch) {
        var isHaraka = !!HARAKA_NAMES[ch];
        var k = el("button", "key" + (isHaraka ? " haraka" : ""), isHaraka ? "◌" + ch : ch);
        k.type = "button";
        k.lang = "ar";
        if (isHaraka) k.title = HARAKA_NAMES[ch];
        k.onclick = function () { typeChar(ch); };
        r.appendChild(k);
      });
      kb.appendChild(r);
    });
    var last = el("div", "kb-row");
    var del = el("button", "key wide del", t("kbDel"));
    del.type = "button";
    del.onclick = backspace;
    var sp = el("button", "key wide space", t("kbSpace"));
    sp.type = "button";
    sp.onclick = function () { typeChar(" "); };
    var listen = el("button", "key wide listen", t("kbListen"));
    listen.type = "button";
    listen.onclick = function () { speak(current().ar); };
    last.appendChild(listen);
    last.appendChild(sp);
    last.appendChild(del);
    kb.appendChild(last);
  }

  function rebuildKeyboard() {
    $("keyboard").innerHTML = "";
    buildKeyboard();
  }

  function typeChar(ch) {
    if (!game || game.answered) return;
    var input = $("answer");
    var s = input.selectionStart, e = input.selectionEnd;
    if (s == null || document.activeElement !== input) { s = e = input.value.length; }
    input.value = input.value.slice(0, s) + ch + input.value.slice(e);
    input.classList.remove("ko");
    var pos = s + ch.length;
    try { input.setSelectionRange(pos, pos); } catch (x) {}
  }

  function backspace() {
    if (!game || game.answered) return;
    var input = $("answer");
    var s = input.selectionStart, e = input.selectionEnd;
    if (s == null || document.activeElement !== input) { s = e = input.value.length; }
    if (s === e && s > 0) s--;
    input.value = input.value.slice(0, s) + input.value.slice(e);
    input.classList.remove("ko");
    try { input.setSelectionRange(s, s); } catch (x) {}
  }

  // ----- Ardoise (écriture à la main) -----
  var slate = { strokes: [], cur: null, locked: false, ghost: false, w: 0, h: 0, eraser: false, cursor: null, layer: null };

  // Gomme : un appui sur le bouton l'active pour un seul trait,
  // puis la main repasse au crayon dès que le doigt (ou le stylet) se lève.
  function setEraser(on) {
    slate.eraser = on;
    $("btn-eraser").classList.toggle("on", on);
    $("btn-eraser").setAttribute("aria-pressed", on ? "true" : "false");
    $("slate").classList.toggle("erasing", on);
    if (!on) slate.cursor = null;
    slateDraw();
  }

  function eraserWidth() { return Math.max(22, Math.min(48, slate.h / 7)); }

  function applyInputMode() {
    var main = settings.inputMode !== "clavier";
    $("hand-zone").hidden = !main;
    $("kb-zone").hidden = main;
    $("tog-main").classList.toggle("on", main);
    $("tog-clavier").classList.toggle("on", !main);
    if (main) slateResize();
  }

  function setInputMode(mode) {
    settings.inputMode = mode;
    save(KEY_SETTINGS, settings);
    applyInputMode();
  }

  function slateReset() {
    slate.strokes = [];
    slate.cur = null;
    slate.locked = false;
    $("hand-tools").hidden = false;
    $("compare").hidden = true;
    $("btn-ghost").classList.toggle("on", slate.ghost);
    setEraser(false);
  }

  function slateResize() {
    var c = $("slate");
    var r = c.getBoundingClientRect();
    if (!r.width) return;
    var dpr = window.devicePixelRatio || 1;
    slate.w = r.width; slate.h = r.height;
    c.width = Math.round(r.width * dpr);
    c.height = Math.round(r.height * dpr);
    c.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!slate.layer) slate.layer = document.createElement("canvas");
    slate.layer.width = c.width;
    slate.layer.height = c.height;
    slate.layer.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
    slateDraw();
  }

  function slateDraw() {
    var c = $("slate");
    var ctx = c.getContext("2d");
    var W = slate.w, H = slate.h;
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    // lignes de cahier
    ctx.strokeStyle = cssVar("--slate-line") || "#cfe3f7";
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    [0.3, 0.62].forEach(function (y) {
      ctx.beginPath(); ctx.moveTo(10, H * y); ctx.lineTo(W - 10, H * y); ctx.stroke();
    });
    // modèle en pointillés (recopie)
    if (slate.ghost && game && game.mode === "recopie") {
      var size = Math.min(H * 0.42, W / Math.max(2.5, Array.from(stripHarakat(current().ar)).length * 0.62));
      ctx.font = "700 " + size + "px 'Noto Naskh Arabic', 'Amiri', serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.direction = "rtl";
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = cssVar("--slate-ghost") || "#b9b2a8";
      ctx.fillStyle = cssVar("--slate-ghost-fill") || "rgba(0,0,0,0.05)";
      ctx.fillText(current().ar, W / 2, H * 0.62);
      ctx.strokeText(current().ar, W / 2, H * 0.62);
      ctx.setLineDash([]);
    }
    // traits de l'enfant, sur un calque à part pour que la gomme
    // n'efface ni les lignes du cahier ni le modèle en pointillés
    var L = slate.layer;
    if (!L) return;
    var lc = L.getContext("2d");
    lc.clearRect(0, 0, W, H);
    lc.strokeStyle = cssVar("--ink") || "#2d2a32";
    lc.lineCap = "round";
    lc.lineJoin = "round";
    slate.strokes.concat(slate.cur ? [slate.cur] : []).forEach(function (st) {
      if (!st.length) return;
      lc.globalCompositeOperation = st.erase ? "destination-out" : "source-over";
      lc.lineWidth = st.width;
      lc.beginPath();
      lc.moveTo(st[0][0], st[0][1]);
      if (st.length === 1) lc.lineTo(st[0][0] + 0.1, st[0][1] + 0.1);
      for (var i = 1; i < st.length; i++) lc.lineTo(st[i][0], st[i][1]);
      lc.stroke();
    });
    lc.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(L, 0, 0);
    ctx.restore();
    // curseur de la gomme
    if (slate.cursor) {
      ctx.beginPath();
      ctx.arc(slate.cursor[0], slate.cursor[1], eraserWidth() / 2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(127,127,127,0.15)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = cssVar("--muted") || "#6b6570";
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function slatePoint(e) {
    var r = $("slate").getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function initSlate() {
    var c = $("slate");
    c.addEventListener("pointerdown", function (e) {
      if (slate.locked || !game || game.answered) return;
      e.preventDefault();
      try { c.setPointerCapture(e.pointerId); } catch (x) {}
      // bout « gomme » d'un stylet (bouton 5) : gomme pour ce trait seulement
      var erase = slate.eraser || e.button === 5 || (e.buttons & 32) === 32;
      slate.cur = [slatePoint(e)];
      slate.cur.erase = erase;
      slate.cur.width = erase ? eraserWidth() : Math.max(4, Math.min(8, slate.h / 32));
      slate.cursor = erase ? slatePoint(e) : null;
      slateDraw();
    });
    c.addEventListener("pointermove", function (e) {
      if (!slate.cur) {
        // survol à la souris ou au stylet : montre où la gomme va passer
        if (slate.eraser && e.pointerType !== "touch") { slate.cursor = slatePoint(e); slateDraw(); }
        return;
      }
      e.preventDefault();
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach(function (ev) { slate.cur.push(slatePoint(ev)); });
      if (slate.cur.erase) slate.cursor = slatePoint(e);
      slateDraw();
    });
    function end() {
      if (!slate.cur) return;
      slate.strokes.push(slate.cur);
      slate.cur = null;
      slate.cursor = null;
      if (slate.eraser) setEraser(false); else slateDraw();
    }
    c.addEventListener("pointerup", end);
    c.addEventListener("pointercancel", end);
    c.addEventListener("pointerleave", function () {
      if (!slate.cur && slate.cursor) { slate.cursor = null; slateDraw(); }
    });
    if (window.ResizeObserver) new ResizeObserver(slateResize).observe(c);
    window.addEventListener("resize", slateResize);
  }

  function handDone() {
    if (!game || game.answered || slate.locked) return;
    if (!slate.strokes.some(function (st) { return !st.erase; })) {
      feedback("info", t("writeOnSlate"));
      return;
    }
    slate.locked = true;
    $("feedback").hidden = true;
    $("hand-tools").hidden = true;
    var m = $("compare-model");
    m.innerHTML = "";
    m.appendChild(arSpan(current().ar, "compare-ar"));
    $("compare").hidden = false;
    if (game.mode === "dictee") speak(current().ar);
    $("compare").scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function selfCheck(ok) {
    var w = current();
    $("compare").hidden = true;
    if (game.mode === "recopie") {
      if (ok) {
        var slot = $("slots").children[game.copies];
        slot.textContent = "✅";
        slot.classList.add("done");
        game.copies++;
        hideModel();
        if (game.copies >= COPIES) {
          if (game.attempt > 0 && game.errors.indexOf(w) < 0) game.errors.push(w);
          success();
          return;
        }
        feedback("ok", t("goodMore", COPIES - game.copies));
        confetti(4);
      } else {
        game.attempt++;
        feedback("ko", t("handRetry"));
      }
      slateReset();
    } else {
      if (ok) success(); else { game.attempt = 2; failure(w); }
    }
  }

  // ----- Résultats -----
  function finish() {
    $("progress-bar").style.width = "100%";
    var total = game.items.length;
    var max = total * 2;
    var distinct = game.items.filter(function (w, i) { return game.items.indexOf(w) === i; }).length;
    var ratio = game.score / max;
    var stars = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.3 ? 1 : 0;
    $("stars").textContent = "⭐".repeat(stars) + "☆".repeat(3 - stars);
    $("result-title").textContent = t("res" + stars);
    var found = distinct - game.errors.length;
    $("result-detail").textContent = t("resultDetail", found, distinct, game.firstTry, game.score);
    var rev = $("review");
    rev.innerHTML = "";
    if (game.errors.length) {
      rev.appendChild(el("p", "review-title", t("reviewTitle")));
      game.errors.forEach(function (w) { rev.appendChild(answerCard(w)); });
    }
    $("btn-retry-errors").hidden = !game.errors.length;
    var rp = $("results-progress");
    rp.innerHTML = "";
    if (game.grown.length) {
      rp.appendChild(el("p", "review-title", t("grownTitle")));
      game.grown.forEach(function (w) { rp.appendChild(answerCard(w)); });
    }
    var sm = Progress.summary(words);
    rp.appendChild(el("p", "results-sum", t("resultsProgress", sm.mastered, words.length, sm.due)));
    show("results");
    if (stars >= 2) confetti(40);
  }

  // ---------- Confettis ----------
  function confetti(n) {
    var box = $("confetti");
    var bits = ["🎉", "⭐", "✨", "🎈", "🌟"];
    for (var i = 0; i < n; i++) {
      var s = el("span", null, bits[i % bits.length]);
      s.style.left = Math.random() * 100 + "vw";
      s.style.animationDelay = Math.random() * 0.5 + "s";
      s.style.fontSize = (16 + Math.random() * 18) + "px";
      box.appendChild(s);
      setTimeout(function (x) { return function () { x.remove(); }; }(s), 2600);
    }
  }

  // ---------- Mes progrès ----------
  var resetArmed = false;

  function renderProgress() {
    var sm = Progress.summary(words);
    var box = $("prog-summary");
    box.innerHTML = "";
    [["🌳", sm.mastered, "st_mastered"], ["🌿", sm.learning, "st_learning"], ["🔁", sm.due, "st_due"], ["·", sm.new, "st_new"]].forEach(function (c) {
      var d = el("div", "prog-chip");
      d.appendChild(el("span", "prog-num", c[0] + " " + c[1]));
      d.appendChild(el("span", "prog-lbl", t(c[2])));
      box.appendChild(d);
    });
    $("prog-fill").style.width = (words.length ? sm.mastered / words.length * 100 : 0) + "%";
    var rb = $("btn-review2");
    rb.textContent = sm.due ? t("reviewNow", sm.due) : t("nothingDue");
    rb.disabled = !sm.due;

    var list = $("prog-list");
    list.innerHTML = "";
    var rank = { due: 0, learning: 1, new: 2, mastered: 3 };
    words.slice().sort(function (a, b) {
      var d = rank[Progress.status(a.ar)] - rank[Progress.status(b.ar)];
      return d || (((Progress.get(a.ar) || {}).box || 0) - ((Progress.get(b.ar) || {}).box || 0));
    }).forEach(function (w) {
      var p = Progress.get(w.ar);
      var st = Progress.status(w.ar);
      var row = el("div", "prog-row " + st);
      row.appendChild(el("span", "prog-plant", Progress.plant(w.ar)));
      var word = el("div", "prog-word");
      word.appendChild(arSpan(w.ar, "prog-ar"));
      if (tr(w)) word.appendChild(el("span", "prog-tr", tr(w)));
      row.appendChild(word);
      var info = el("div", "prog-info");
      var level = Math.min(p ? p.box : 0, Progress.MASTERED);
      info.appendChild(el("span", "prog-dots", "●".repeat(level) + "○".repeat(Progress.MASTERED - level)));
      var when = !p || !p.seen ? t("rowNew")
        : st === "due" ? t("rowDue")
        : t("rowIn", Progress.daysUntilDue(w.ar));
      info.appendChild(el("span", "prog-when", when));
      if (p && p.seen) info.appendChild(el("span", "prog-stats", t("rowStats", p.ok, p.seen)));
      row.appendChild(info);
      var sb = el("button", "speak-btn small", "🔊");
      sb.type = "button";
      sb.setAttribute("aria-label", t("listenAria"));
      sb.onclick = function () { speak(w.ar); };
      row.appendChild(sb);
      list.appendChild(row);
    });
  }

  function openProgress() {
    resetArmed = false;
    $("btn-prog-reset").textContent = t("resetProgress");
    $("prog-msg").textContent = "";
    renderProgress();
    show("progress");
  }

  function startReview() {
    var due = Progress.order(Progress.dueWords(playWords()));
    if (!due.length) { renderHome(); return; }
    startGame("dictee", due);
  }

  // ---------- Version ----------
  // version.json est rempli par GitHub Pages (site) ou par le build de l'APK.
  var versionInfo = null;

  function loadVersion() {
    if (!window.fetch) return;
    fetch("version.json", { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (txt) {
      var v = JSON.parse(txt);
      if (v && typeof v === "object") { versionInfo = v; renderVersion(); }
    }).catch(function () { renderVersion(); });
  }

  function renderVersion() {
    var v = versionInfo || {};
    var commit = /^[0-9a-f]{7,40}$/i.test(v.commit || "") ? v.commit.slice(0, 7) : "";
    var parts = [];
    if (v.platform === "android" && v.version && v.version !== "dev") parts.push(t("versionAndroid", v.version));
    else if (v.platform === "web" && commit) parts.push(t("versionWeb"));
    else parts.push(t("versionUnknown"));
    if (/^\d{4}-\d{2}-\d{2}$/.test(v.date || "")) {
      var d = new Date(v.date + "T12:00:00");
      parts.push(t("versionOf", d.toLocaleDateString(settings.lang === "nl" ? "nl-BE" : "fr-BE", { day: "numeric", month: "long", year: "numeric" })));
    }
    var text = parts.join(" ") + (commit ? " · " + commit : "");
    ["version-home", "version-edit"].forEach(function (id) { $(id).textContent = text; });
  }

  // ---------- Petit message ----------
  function alertBox(text) {
    var f = $("tts-warn");
    var m = document.getElementById("home-msg");
    if (!m) {
      m = el("p", "warn");
      m.id = "home-msg";
      f.parentNode.insertBefore(m, f);
    }
    m.textContent = text;
    m.hidden = false;
  }

  // ---------- Enregistrements de la voix du parent ----------
  // Stockés dans le navigateur (IndexedDB), sur cet appareil seulement.
  var recUrls = {};
  var recDb = null;
  var recState = null; // { ar, recorder, stream, chunks, timer }

  function recKey(ar) { return String(ar || "").normalize("NFC").trim(); }

  function recOpen() {
    if (recDb) return Promise.resolve(recDb);
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error("no idb")); return; }
      var r = indexedDB.open("arabe-enfants", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("voix"); };
      r.onsuccess = function () { recDb = r.result; resolve(recDb); };
      r.onerror = function () { reject(r.error); };
    });
  }

  function recStore(mode, fn) {
    return recOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("voix", mode);
        var out = fn(tx.objectStore("voix"));
        tx.oncomplete = function () { resolve(out); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function recLoadAll() {
    return recStore("readonly", function (st) {
      var req = st.openCursor();
      req.onsuccess = function () {
        var c = req.result;
        if (!c) return;
        if (recUrls[c.key]) URL.revokeObjectURL(recUrls[c.key]);
        recUrls[c.key] = URL.createObjectURL(c.value);
        c.continue();
      };
    }).catch(function () {}).then(function () { updateTtsWarn(); });
  }

  function recSave(ar, blob) {
    var k = recKey(ar);
    if (recUrls[k]) URL.revokeObjectURL(recUrls[k]);
    recUrls[k] = URL.createObjectURL(blob);
    return recStore("readwrite", function (st) { st.put(blob, k); }).catch(function () {
      $("rec-msg").textContent = t("recNotSaved");
    });
  }

  function recDelete(ar) {
    var k = recKey(ar);
    if (recUrls[k]) { URL.revokeObjectURL(recUrls[k]); delete recUrls[k]; }
    return recStore("readwrite", function (st) { st.delete(k); }).catch(function () {});
  }

  function recStart(ar) {
    if (recState) { recStop(); return; }
    $("rec-msg").textContent = "";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      $("rec-msg").textContent = t("micUnsupported");
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var rec = new MediaRecorder(stream);
      recState = { ar: ar, recorder: rec, stream: stream, chunks: [] };
      rec.ondataavailable = function (e) { if (e.data && e.data.size) recState.chunks.push(e.data); };
      rec.onstop = function () {
        var st = recState;
        recState = null;
        clearTimeout(st.timer);
        st.stream.getTracks().forEach(function (tr) { tr.stop(); });
        if (st.chunks.length) {
          var blob = new Blob(st.chunks, { type: rec.mimeType || "audio/webm" });
          recSave(st.ar, blob).then(function () { renderRecList(); updateTtsWarn(); speak(st.ar); });
        }
        renderRecList();
      };
      rec.start();
      recState.timer = setTimeout(recStop, 6000);
      renderRecList();
    }).catch(function () {
      $("rec-msg").textContent = t("micDenied");
    });
  }

  function recStop() {
    if (recState && recState.recorder.state !== "inactive") recState.recorder.stop();
  }

  function renderRecList() {
    var box = $("rec-list");
    box.innerHTML = "";
    var done = 0;
    words.forEach(function (w) {
      var has = !!recUrls[recKey(w.ar)];
      if (has) done++;
      var row = el("div", "rec-row" + (has ? " has" : ""));
      var label = el("div", "rec-word");
      label.appendChild(arSpan(w.ar, "rec-ar"));
      if (tr(w)) label.appendChild(el("span", "rec-tr", tr(w)));
      row.appendChild(label);
      var isRec = recState && recState.ar === w.ar;
      var rb = el("button", "btn small " + (isRec ? "recording" : "ghost"), isRec ? t("recStop") : (has ? t("recAgain") : t("recDo")));
      rb.type = "button";
      rb.onclick = function () { if (isRec) recStop(); else recStart(w.ar); };
      row.appendChild(rb);
      if (has) {
        var pb = el("button", "btn ghost small", "▶️");
        pb.type = "button";
        pb.title = t("recPlay");
        pb.setAttribute("aria-label", t("recPlay"));
        pb.onclick = function () { speak(w.ar); };
        var db = el("button", "btn ghost small", "🗑️");
        db.type = "button";
        db.title = t("recDelete");
        db.setAttribute("aria-label", t("recDelete"));
        db.onclick = function () { recDelete(w.ar).then(function () { renderRecList(); updateTtsWarn(); }); };
        row.appendChild(pb);
        row.appendChild(db);
      }
      box.appendChild(row);
    });
    $("rec-count").textContent = t("recCount", done, words.length);
  }

  // ---------- Espace parents ----------
  function wordsToText(list) {
    return list.map(function (w) {
      var parts = [w.ar, w.fr || "", w.nl || "", w.img || ""];
      while (parts.length > 1 && !parts[parts.length - 1]) parts.pop();
      return parts.join(" ; ");
    }).join("\n");
  }

  function textToWords(text) {
    var out = [];
    var seen = {};
    text.split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var parts = line.split(/\s*[;|\t]\s*/);
      var ar = (parts[0] || "").trim();
      if (!/[؀-ۿ]/.test(ar)) return;
      var key = stripHarakat(ar);
      if (seen[key]) return;
      seen[key] = true;
      var w = { ar: ar };
      // Champs : français ; néerlandais ; emoji. Un champ sans lettre (emoji) est l'image,
      // ce qui garde compatible l'ancien format « arabe ; français ; emoji ».
      var texts = [];
      parts.slice(1).forEach(function (f) {
        f = (f || "").trim();
        if (f && !/\p{L}/u.test(f)) { if (!w.img) w.img = f; }
        else texts.push(f);
      });
      if (texts[0]) w.fr = texts[0];
      if (texts[1]) w.nl = texts[1];
      out.push(w);
    });
    return out;
  }

  var delArmed = false, resetListsArmed = false;

  // Remplit le choix de la liste, son nom et ses mots
  function refreshEditor(msg) {
    var sel = $("list-select");
    sel.innerHTML = "";
    listState.lists.forEach(function (l, i) {
      var o = el("option", null, l.name + " (" + l.words.length + ")");
      o.value = String(i);
      sel.appendChild(o);
    });
    sel.value = String(listState.active);
    $("list-name").value = listState.lists[listState.active].name;
    $("words-text").value = wordsToText(words);
    $("edit-msg").textContent = msg || "";
    delArmed = false; resetListsArmed = false;
    $("btn-list-del").textContent = t("listDel");
    $("btn-list-del").disabled = listState.lists.length < 2;
    $("btn-reset").textContent = t("reset");
    renderRecList();
  }

  function openEditor() {
    refreshEditor();
    $("opt-madd").checked = settings.colorMadd;
    $("opt-harakat").checked = settings.requireHarakat;
    $("opt-hamza").checked = settings.hamzaTolerant;
    $("opt-show-harakat").checked = settings.showHarakat;
    $("opt-count").value = String(settings.count);
    $("opt-rate").value = String(settings.rate);
    $("opt-input").value = settings.inputMode === "clavier" ? "clavier" : "main";
    refreshVoices();
    show("edit");
  }

  function saveWords() {
    var list = textToWords($("words-text").value);
    if (!list.length) {
      $("edit-msg").textContent = t("noArabic");
      return false;
    }
    words = list;
    var name = $("list-name").value.trim();
    if (name) listState.lists[listState.active].name = name;
    persistLists();
    refreshEditor(t("saved", words.length));
    return true;
  }

  function saveSettings() {
    settings.requireHarakat = $("opt-harakat").checked;
    settings.hamzaTolerant = $("opt-hamza").checked;
    settings.showHarakat = $("opt-show-harakat").checked;
    settings.colorMadd = $("opt-madd").checked;
    settings.count = parseInt($("opt-count").value, 10) || 0;
    settings.rate = parseFloat($("opt-rate").value) || 0.8;
    settings.voiceURI = $("opt-voice").value;
    settings.inputMode = $("opt-input").value;
    save(KEY_SETTINGS, settings);
  }

  // Lien de partage : la liste est encodée dans l'adresse (#liste=...)
  function encodeList(list) {
    var json = JSON.stringify(list);
    var bytes = new TextEncoder().encode(json);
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
    return Array.isArray(list) ? list.filter(function (w) { return w && typeof w.ar === "string"; }).map(function (w) {
      var o = { ar: String(w.ar) };
      if (w.fr) o.fr = String(w.fr);
      if (w.nl) o.nl = String(w.nl);
      if (w.img) o.img = String(w.img);
      return o;
    }) : [];
  }

  function shareLink() {
    if (!saveWords()) return;
    var url = location.href.split("#")[0] + "#liste=" + encodeList(words);
    var done = function () { $("edit-msg").textContent = t("linkCopied"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { prompt(t("copyThisLink"), url); });
    } else {
      prompt(t("copyThisLink"), url);
    }
  }

  function importFromHash() {
    var m = location.hash.match(/liste=([A-Za-z0-9_-]+)/);
    if (!m) return;
    try {
      var list = decodeList(m[1]);
      if (list.length && confirm(t("importConfirm", list.length))) {
        // La liste reçue s'ajoute aux autres, elle ne remplace rien
        listState.lists.push({ name: t("sharedList"), words: list });
        setActiveList(listState.lists.length - 1);
      }
    } catch (e) { /* lien invalide */ }
    history.replaceState(null, "", location.pathname + location.search);
  }

  // ---------- Branchements ----------
  document.querySelectorAll("[data-mode]").forEach(function (b) {
    b.onclick = function () {
      var m = $("home-msg"); if (m) m.hidden = true;
      // Débloque la synthèse vocale sur iOS (doit partir d'un geste)
      if (synth) synth.cancel();
      startGame(b.getAttribute("data-mode"));
    };
  });
  $("btn-home").onclick = function () { if (synth) synth.cancel(); renderHome(); };
  $("btn-menu").onclick = renderHome;
  $("btn-replay").onclick = function () { startGame(game.mode); };
  $("btn-progress").onclick = openProgress;
  $("btn-results-progress").onclick = openProgress;
  $("btn-prog-back").onclick = renderHome;
  $("btn-review").onclick = startReview;
  $("btn-review2").onclick = startReview;
  $("btn-prog-reset").onclick = function () {
    if (!resetArmed) {
      resetArmed = true;
      $("btn-prog-reset").textContent = t("resetConfirm");
      return;
    }
    Progress.reset();
    resetArmed = false;
    $("btn-prog-reset").textContent = t("resetProgress");
    renderProgress();
    $("prog-msg").textContent = t("resetDone");
  };
  $("btn-retry-errors").onclick = function () { startGame(game.mode, game.errors.slice()); };
  $("btn-next").onclick = goNext;
  $("btn-check").onclick = checkDictee;
  $("btn-hint").onclick = showHint;
  $("answer").addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (game && game.answered) goNext(); else checkDictee();
    }
  });
  $("answer").addEventListener("input", function () { $("answer").classList.remove("ko"); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && game && game.answered && document.activeElement !== $("answer") &&
        $("screen-game").classList.contains("active") && document.activeElement.tagName !== "BUTTON") {
      goNext();
    }
  });

  $("btn-edit").onclick = openEditor;
  $("btn-back").onclick = function () { recStop(); saveSettings(); renderHome(); };
  $("btn-save").onclick = function () { saveWords(); saveSettings(); };
  // Remet les fiches d'origine (deux appuis) ; les autres listes ne sont pas touchées
  $("btn-reset").onclick = function () {
    if (!resetListsArmed) {
      resetListsArmed = true;
      $("btn-reset").textContent = t("resetConfirmLists");
      return;
    }
    defaultLists().forEach(function (d) {
      var same = listState.lists.filter(function (l) { return l.name === d.name; })[0];
      if (same) same.words = d.words; else listState.lists.push(d);
    });
    setActiveList(listState.active);
    refreshEditor(t("resetMsg"));
  };
  $("list-select").onchange = function () {
    // On garde ce qui a été tapé dans la liste qu'on quitte, si c'est une liste valide
    var typed = textToWords($("words-text").value);
    if (typed.length) { words = typed; persistLists(); }
    setActiveList(parseInt($("list-select").value, 10) || 0);
    refreshEditor();
  };
  $("btn-list-new").onclick = function () {
    listState.lists.push({ name: t("listNewName"), words: [] });
    setActiveList(listState.lists.length - 1);
    refreshEditor(t("listNewMsg"));
    $("list-name").focus();
    $("list-name").select();
  };
  $("btn-list-del").onclick = function () {
    if (listState.lists.length < 2) return;
    if (!delArmed) {
      delArmed = true;
      $("btn-list-del").textContent = t("listDelConfirm");
      return;
    }
    listState.lists.splice(listState.active, 1);
    setActiveList(Math.max(0, listState.active - 1));
    refreshEditor(t("listDelDone"));
  };
  $("btn-share").onclick = shareLink;
  $("btn-test-voice").onclick = function () {
    saveSettings();
    var list = textToWords($("words-text").value);
    speak(list.length ? list[0].ar : "مَرْحَبًا");
  };
  ["opt-input", "opt-harakat", "opt-hamza", "opt-show-harakat", "opt-madd", "opt-count", "opt-rate", "opt-voice"].forEach(function (id) {
    $(id).addEventListener("change", saveSettings);
  });

  $("tog-main").onclick = function () { setInputMode("main"); };
  $("tog-clavier").onclick = function () { setInputMode("clavier"); };
  $("btn-undo").onclick = function () { if (!slate.locked) { slate.strokes.pop(); slateDraw(); } };
  $("btn-eraser").onclick = function () { if (!slate.locked) setEraser(!slate.eraser); };
  $("btn-clear").onclick = function () { if (!slate.locked) { slate.strokes = []; slateDraw(); } };
  $("btn-ghost").onclick = function () { if (!slate.ghost) peek(); slate.ghost = !slate.ghost; $("btn-ghost").classList.toggle("on", slate.ghost); slateDraw(); };
  $("btn-hint2").onclick = showHint;
  $("btn-listen2").onclick = function () { speak(current().ar); };
  $("btn-done").onclick = handDone;
  $("btn-self-ok").onclick = function () { selfCheck(true); };
  $("btn-self-ko").onclick = function () { selfCheck(false); };

  document.querySelectorAll(".lang").forEach(function (b) {
    b.onclick = function () { setLang(b.getAttribute("data-lang")); };
  });
  $("btn-theme").onclick = toggleTheme;

  applyLang();
  loadVersion();
  recLoadAll();
  initSlate();
  buildKeyboard();
  importFromHash();
  refreshVoices();
  renderHome();
})();
