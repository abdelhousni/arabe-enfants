(function () {
  "use strict";

  // ---------- Stockage ----------
  var KEY_WORDS = "arabe-enfants:mots";
  var KEY_SETTINGS = "arabe-enfants:reglages";

  var DEFAULT_SETTINGS = {
    requireHarakat: true,
    hamzaTolerant: false,
    showHarakat: true,
    count: 10,
    rate: 0.8,
    voiceURI: "",
    inputMode: "main",
    arFont: "livre",     // fonts.js
    arSize: "normale",   // AR_SIZES
    vowelColor: false,   // voyelles dans une autre couleur que les lettres et leurs points
    confetti: true,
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

  var words = load(KEY_WORDS, null) || window.DEFAULT_WORDS.slice();

  // Tous les mots servent à la lecture (quiz). Les mots marqués « dictee » sont les seuls
  // utilisés pour l'écriture (dictée, « J'écris 3 fois », révision). Si aucun mot n'est
  // marqué (anciennes listes), tous les mots vont en dictée, comme avant.
  function hasDicteeFlags(list) { return list.some(function (w) { return !!w.dictee; }); }
  function inDictee(w, list) { return !!w.dictee || !hasDicteeFlags(list || words); }
  function dicteeWords(list) {
    list = list || words;
    return list.filter(function (w) { return inDictee(w, list); });
  }
  var savedSettings = load(KEY_SETTINGS, {});
  // « Toute la liste » était le réglage de départ quand la liste était courte. Il a pu être enregistré
  // sans être choisi : on passe une seule fois à 10 questions. Un choix fait ensuite est respecté.
  if (!savedSettings.countV2 && !savedSettings.count) delete savedSettings.count;
  var settings = Object.assign({}, DEFAULT_SETTINGS, savedSettings, { countV2: true });

  // L'ancienne liste d'exemple contenait تَشْدِيدٌ au lieu de تَسْدِيدٌ (le mot de la fiche). On corrige une seule
  // fois les listes déjà enregistrées, et seulement si la ligne est restée exactement celle de l'exemple.
  if (!settings.fixTasdid) {
    settings.fixTasdid = true;
    var good = window.DEFAULT_WORDS.filter(function (w) { return w.ar === "تَسْدِيدٌ"; })[0];
    var fixed = false;
    if (good && !words.some(function (w) { return w.ar === good.ar; })) {
      words = words.map(function (w) {
        if (w.ar !== "تَشْدِيدٌ" || w.fr !== "renforcement" || (w.nl && w.nl !== "versterking")) return w;
        fixed = true;
        var n = Object.assign({}, good);
        if (w.dictee) n.dictee = true; else delete n.dictee;
        return n;
      });
    }
    if (fixed) save(KEY_WORDS, words);
    save(KEY_SETTINGS, settings);
  }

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
    if ($("screen-edit").classList.contains("active")) { renderRecList(); renderFontChoices(); showRate(); }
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
  function stripMarks(s) { return s.replace(/\p{M}/gu, ""); } // tous les signes, aussi ceux des textes coraniques (ۡ ۖ…)

  function normalize(s, opts) {
    s = (s || "").normalize("NFC").replace(TATWEEL_RE, "").replace(/\s+/g, " ").trim();
    if (!opts.requireHarakat) s = stripHarakat(s);
    if (opts.hamzaTolerant) {
      s = s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
    }
    return s;
  }

  function display(ar) { return settings.showHarakat ? ar : stripHarakat(ar); }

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
    return pool.map(function (x) {
      return { word: x, score: wordCloseness(w.ar, x.ar) + Math.random() * 0.25 };
    }).sort(function (x, y) { return y.score - x.score; }).slice(0, n).map(function (x) { return x.word; });
  }

  // ---------- Synthèse vocale ----------
  var synth = window.speechSynthesis;
  var arVoices = [];

  function refreshVoices() {
    if (!synth) { renderVoices(); return; }
    arVoices = synth.getVoices().filter(function (v) { return /^ar(\b|[-_])/i.test(v.lang); });
    // Les voix « naturelles » (Edge) ou Google sonnent mieux : on les met en premier
    arVoices.sort(function (a, b) {
      var q = function (v) { return /natural|online|neural|google/i.test(v.name) ? 0 : 1; };
      return q(a) - q(b);
    });
    renderVoices();
    updateTtsWarn();
  }

  var voicesLoaded = !synth;
  if (synth) {
    synth.onvoiceschanged = function () { voicesLoaded = true; refreshVoices(); };
    // Certains navigateurs ne déclenchent jamais onvoiceschanged
    setTimeout(function () { voicesLoaded = true; refreshVoices(); }, 1500);
  }

  function updateTtsWarn() {
    var allRecorded = words.length && words.every(function (w) { return !!recUrls[recKey(w.ar)]; });
    $("tts-warn").hidden = !!arVoices.length || !voicesLoaded || allRecorded;
    updateSilentNote();
  }

  // Vrai si on est sûr que ce mot ne peut pas être entendu (ni voix arabe, ni enregistrement)
  function isSilent(w) { return voicesLoaded && !arVoices.length && !recUrls[recKey(w.ar)]; }

  // Dans un jeu où il faut écouter : dit pourquoi on n'entend rien. En dictée, l'image et la
  // traduction remplacent le son, pour que le jeu reste possible.
  function updateSilentNote() {
    var box = $("silent-note");
    if (!box || !game) return;
    var w = current();
    var silent = !!w && isSilent(w);
    box.hidden = !silent;
    box.innerHTML = "";
    if (!silent) return;
    if (game.mode === "dictee" && (tr(w) || w.img)) {
      box.appendChild(el("p", "prompt-fr small", (w.img ? w.img + " " : "") + tr(w)));
    }
    box.appendChild(el("p", "silent-text", t(game.mode === "ecoute" ? "silentChoose" : "silentWrite")));
    if (isWriting(game.mode)) showDoneButton();
  }

  function addSilentNote(prompt) {
    var box = el("div", "silent-note");
    box.id = "silent-note";
    prompt.appendChild(box);
    updateSilentNote();
  }

  // La voix choisie dans les réglages ; sinon (« Automatique », ou voix absente de l'appareil) la première
  function savedVoice() { return arVoices.filter(function (x) { return x.voiceURI === settings.voiceURI; })[0]; }

  var currentAudio = null;
  function speak(text) {
    stopPreview();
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
    synth.speak(utterance(text, savedVoice() || arVoices[0]));
  }
  function utterance(text, v) {
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "ar-SA";
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = settings.rate;
    return u;
  }

  // ---------- Réglages : choix et préécoute des voix ----------
  var voicesShown = "";  // ce que la liste affiche, pour ne pas la refaire (et perdre la place) sans raison
  function renderVoices() {
    var box = $("opt-voice");
    var saved = savedVoice();
    var state = JSON.stringify([settings.lang, arVoices.length ? "" : voicesLoaded,
      arVoices.map(function (v) { return [v.voiceURI, v.name, v.lang]; })]);
    if (state === voicesShown) { checkSaved(); return; }
    var wasEmpty = !box.querySelector(".voice-row");
    voicesShown = state;
    stopPreview();
    var top = box.scrollTop, focus = box.contains(document.activeElement) ? document.activeElement : null;
    var focusURI = focus && focus.closest(".voice-row").getAttribute("data-uri");
    var focusSel = focus && focus.tagName === "INPUT" ? "input" : "button";
    box.innerHTML = "";
    $("voice-help").hidden = !arVoices.length;
    if (!arVoices.length) {
      box.appendChild(el("p", "help", t(voicesLoaded ? "noVoice" : "voiceSearch")));
      return;
    }
    var list = window.ArVoices.labels(arVoices, t, settings.lang);
    var auto = { title: t("voiceAuto"), detail: list[0].title + (list[0].detail ? " · " + list[0].detail : ""), voice: null };
    [auto].concat(list).forEach(function (x, i) { box.appendChild(voiceRow(x, i, x.voice ? x.voice === saved : !saved)); });
    if ($("edit-msg").textContent === t("voiceSearch")) $("edit-msg").textContent = "";
    if (wasEmpty) showChosenVoice(); else box.scrollTop = top;
    if (focus) box.querySelectorAll(".voice-row").forEach(function (row) {
      if (row.getAttribute("data-uri") === focusURI) row.querySelector(focusSel).focus({ preventScroll: true });
    });
  }

  function checkSaved() {
    var saved = savedVoice(), uri = saved ? saved.voiceURI : "";
    $("opt-voice").querySelectorAll(".voice-row").forEach(function (row) {
      if (row.getAttribute("data-uri") === uri) row.querySelector("input").checked = true;
    });
  }

  function voiceRow(x, i, checked) {
    var row = el("div", "voice-row");
    row.setAttribute("data-uri", x.voice ? x.voice.voiceURI : "");
    var label = x.title + (x.detail ? ", " + x.detail : "");
    var l = el("label", "voice-pick");
    var r = el("input");
    r.type = "radio"; r.name = "opt-voice"; r.id = "voice-" + i; r.checked = checked;
    r.onchange = function () {
      settings.voiceURI = x.voice ? x.voice.voiceURI : "";
      save(KEY_SETTINGS, settings);
      // On entend tout de suite ce qu'on vient de choisir. Avec les flèches du clavier, on attend que le
      // parent s'arrête sur une voix, pour ne pas les faire toutes démarrer au passage.
      clearTimeout(pickTimer);
      if (Date.now() - voiceKeyAt > 200) previewVoice(x.voice, b);
      else { stopPreview(); pickTimer = setTimeout(function () { previewVoice(x.voice, b); }, 600); }
    };
    var txt = el("span", "voice-text");
    txt.appendChild(el("span", "voice-name", x.title));
    if (x.detail) txt.appendChild(el("small", "voice-detail", x.detail));
    l.appendChild(r);
    l.appendChild(txt);
    var b = el("button", "btn ghost small voice-play", "▶️");
    b.type = "button"; b.id = "voice-play-" + i;
    b.setAttribute("data-label", label);
    b.setAttribute("aria-label", t("voicePlay", label));
    b.onclick = function () {
      if (preview && preview.btn === b) stopPreview(); else previewVoice(x.voice, b);
    };
    row.appendChild(l);
    row.appendChild(b);
    return row;
  }

  // La voix choisie peut être loin dans une longue liste (Edge en propose 32)
  function showChosenVoice() {
    var box = $("opt-voice"), r = box.querySelector("input:checked");
    if (r) box.scrollTop = r.closest(".voice-row").offsetTop - box.clientHeight / 3;
  }

  // Trois mots de la liste, pour juger la voix sur ce que l'enfant entendra
  function previewText(list) {
    list = dicteeWords(list);
    return (list.length ? list : window.DEFAULT_WORDS).slice(0, 3).map(function (w) { return w.ar; }).join("، ");
  }

  // Fait entendre une voix de l'appareil (jamais un enregistrement), sans la choisir. voice vide : « Automatique »
  var preview = null, pickTimer = 0, voiceKeyAt = 0;
  function previewVoice(voice, btn, list, msg) {
    stopPreview();
    if (recState) return; // le micro est ouvert : la voix de synthèse serait enregistrée
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if (!synth) return;
    synth.cancel();
    var u = utterance(previewText(list), voice || arVoices[0]);
    var p = preview = { btn: btn, u: u }; // garder u : sinon Chrome peut l'oublier et ne jamais dire que c'est fini
    var failed = function () {
      if (preview !== p) return;
      stopPreview();
      $(msg || "voice-msg").textContent = t("voiceFailed");
    };
    u.onstart = function () { if (preview === p) { clearTimeout(p.timer); p.timer = setTimeout(stopPreview, 30000); } };
    u.onend = function () { if (preview === p) endPreview(); };
    u.onerror = failed;
    // Rien ne vient (voix en ligne sans internet, par exemple). L'app Android ne dit pas quand le son commence :
    // le délai doit laisser le temps de lire trois mots lentement.
    p.timer = setTimeout(failed, 15000);
    setPlaying(btn, true);
    synth.speak(u);
  }
  function endPreview() {
    var p = preview;
    preview = null;
    $("voice-msg").textContent = "";
    if (!p) return;
    clearTimeout(p.timer);
    setPlaying(p.btn, false);
  }
  function setPlaying(btn, on) {
    if (!btn) return;
    btn.textContent = on ? "⏹️" : "▶️";
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-label", t(on ? "voiceStop" : "voicePlay", btn.getAttribute("data-label")));
  }
  function stopPreview() {
    clearTimeout(pickTimer);
    var playing = !!preview;
    endPreview();
    if (playing && synth) synth.cancel();
  }
  function previewChosen(list, msg) {
    var r = document.querySelector("#opt-voice input:checked");
    previewVoice(savedVoice(), r && r.closest(".voice-row").querySelector(".voice-play"), list, msg);
  }
  function showRate() {
    $("rate-value").textContent = Number($("opt-rate").value).toLocaleString(settings.lang) + "\u00a0×";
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
  function arSpan(text, cls) {
    var s = el("span", "ar " + (cls || ""));
    s.lang = "ar"; s.dir = "rtl";
    setAr(s, text);
    return s;
  }
  // Voyelles en couleur : le mot entier est écrit dans la couleur des voyelles, puis le même mot sans voyelles
  // par-dessus, dans la couleur du texte. Les lettres restent liées et rien ne bouge. La deuxième couche
  // ne s'affiche que si le réglage est actif (classe « vowels » sur la page, voir style.css).
  function setAr(s, text) {
    s.textContent = "";
    s.appendChild(el("span", "ar-all", text));
    // الله : sans voyelles, les polices lui ajoutent elles-mêmes une chadda. Ce mot reste d'une seule couleur.
    var bare = text.split(" ").map(function (m) {
      var b = stripMarks(m.normalize("NFC"));
      return b.indexOf("لله") < 0 ? b : m;
    }).join(" ");
    var two = bare !== text;
    s.classList.toggle("two", two);
    if (!two) return;
    var letters = el("span", "ar-letters", bare);
    letters.setAttribute("aria-hidden", "true");
    s.appendChild(letters);
  }

  function show(screen) {
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.remove("active"); });
    $("screen-" + screen).classList.add("active");
    $("score-pill").hidden = screen !== "game";
    Confetti.stop();
    stopPreview();
    window.scrollTo(0, 0);
  }

  // ---------- Accueil ----------
  function renderHome() {
    $("word-count").textContent = t("wordCount", words.length) +
      (hasDicteeFlags(words) ? " · " + t("dicteeCount", dicteeWords().length) : "");
    var due = Progress.dueWords(dicteeWords()).length;
    $("review-banner").hidden = !due;
    $("review-banner-text").textContent = t("reviewBanner", due);
    show("home");
  }

  // ---------- Jeu ----------
  var MODES = {
    recopie: { needs: function (w) { return inDictee(w); }, min: 1 },
    dictee: { needs: function (w) { return inDictee(w); }, min: 1 },
    ecoute: { needs: function (w) { return true; }, min: 2 },
    image:  { needs: function (w) { return w.img || tr(w); }, min: 2 },
    sens:   { needs: function (w) { return tr(w) || w.img; }, min: 2 },
    // il faut des points à remettre, et un indice pour savoir de quel mot il s'agit
    points: { needs: function (w) { return hasDots(w) && (tr(w) || w.img || !isSilent(w)); }, min: 1, none: "needDots" }
  };

  var game = null;

  function startGame(mode, pool) {
    var eligible = (pool || words).filter(MODES[mode].needs);
    var choices = words.filter(MODES[mode].needs);
    // « Revoir mes erreurs » peut ne porter que sur un mot : les autres réponses viennent de toute la liste
    if (!eligible.length || choices.length < MODES[mode].min) {
      alertBox(t(MODES[mode].none || (MODES[mode].min === 1 ? "needOneWord" : "needTwoWords")));
      return;
    }
    // Écriture : les mots à revoir passent en premier (révision espacée), puis les nouveaux, puis les autres.
    // Quiz : des mots ratés au dernier quiz et ceux qu'on n'a pas vus depuis le plus longtemps, mélangés.
    var n = settings.count && !pool ? Math.min(settings.count, eligible.length) : eligible.length;
    var list = pool ? shuffle(eligible) : isWriting(mode) ? Progress.order(eligible) : Progress.quizPick(eligible, n);
    game = {
      mode: mode,
      items: list.slice(0, n),
      planned: n, // au-delà : mots ratés qui reviennent en fin de partie
      choicesPool: choices,
      index: 0,
      score: 0,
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
    Confetti.stop(); // rien ne doit tomber sur la question suivante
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
    prompt.classList.remove("peeked");
    var isDictee = game.mode === "dictee" || game.mode === "recopie";
    $("screen-game").classList.toggle("writing", isDictee);
    $("screen-game").classList.toggle("known", game.index > 0); // la consigne a déjà été lue
    game.copies = 0;
    $("screen-game").classList.toggle("points", game.mode === "points");
    $("dictee-zone").hidden = !isDictee;
    $("choices").hidden = isDictee || game.mode === "points";
    $("points-zone").hidden = game.mode !== "points";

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
      addSilentNote(prompt);
      setTimeout(function () { speak(w.ar); }, 300);
    } else if (game.mode === "dictee" || game.mode === "ecoute") {
      var b = el("button", "speak-btn", "🔊");
      b.setAttribute("aria-label", t("listenAria"));
      b.onclick = function () { speak(w.ar); };
      prompt.appendChild(b);
      prompt.appendChild(el("p", "prompt-help", isDictee ? t("help_dictee") : t("help_ecoute")));
      addSilentNote(prompt);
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
    } else if (game.mode === "points") {
      startPoints(w, prompt);
    }

    if (isDictee) {
      applyInputMode();
      slateReset();
      $("btn-ghost").hidden = game.mode !== "recopie";
      $("btn-hint2").hidden = game.mode === "recopie";
      var input = $("answer");
      input.value = "";
      kbCaret = null;
      input.classList.remove("ok", "ko");
      $("btn-check").disabled = false;
      $("btn-hint").disabled = false;
      $("btn-hint").hidden = game.mode === "recopie";
      if (settings.inputMode === "clavier" && !matchMedia("(pointer: coarse)").matches) input.focus();
    } else if (game.mode !== "points") {
      renderChoices(w);
    }
    window.scrollTo(0, 0);
    if (isDictee) {
      showDoneButton();
      setTimeout(showDoneButton, 300); // après l'animation d'arrivée de l'écran
    }
  }

  // Écran trop bas (téléphone couché…) : on descend jusqu'à l'ardoise et au bouton « J'ai fini »,
  // car le doigt posé sur l'ardoise écrit et ne fait pas défiler la page.
  function showDoneButton() {
    if (!game || game.answered || slate.locked || settings.inputMode === "clavier") return;
    if (!$("screen-game").classList.contains("active") || slate.strokes.length || activeStrokes().length) return;
    var r = $("hand-tools").getBoundingClientRect();
    if (r.bottom > window.innerHeight) $("hand-tools").scrollIntoView({ block: "end" });
  }

  // Écriture à la main : le message arrive sous les outils, parfois hors de l'écran. On descend jusqu'à lui,
  // mais sans cacher le haut de l'ardoise (sauf si elle est à côté des outils : elle reste alors visible).
  function showFeedback() {
    showDoneButton();
    if (settings.inputMode === "clavier" || $("feedback").hidden) return;
    var down = $("feedback").getBoundingClientRect().bottom + 14 - window.innerHeight;
    var sl = $("slate").getBoundingClientRect();
    if (sl.bottom <= $("hand-tools").getBoundingClientRect().top) {
      down = Math.min(down, sl.top - document.querySelector(".topbar").getBoundingClientRect().bottom - 6);
    }
    if (down > 0) window.scrollBy(0, down);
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
    fitChoices();
  }

  // Mots arabes trop longs pour leur case : on les réduit tous pareil (la taille ne doit pas donner d'indice)
  function fitWords(words, padding) {
    var all = Array.prototype.slice.call(words), k = 1;
    all.forEach(function (s) { s.style.fontSize = ""; });
    all.forEach(function (s) {
      var room = s.parentNode.clientWidth - padding;
      if (s.offsetWidth && room > 0) k = Math.min(k, room / s.offsetWidth);
    });
    if (k < 1) all.forEach(function (s) { s.style.fontSize = Math.floor(parseFloat(getComputedStyle(s).fontSize) * k) + "px"; });
  }
  function fitChoices() {
    fitWords(document.querySelectorAll("#choices .choice-ar"), 16);
    if (game && game.mode === "points") drawPoints();
    else fitWords(document.querySelectorAll(".prompt-ar-wrap .prompt-ar"), 0);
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
    fitWords(f.querySelectorAll(".ac-ar"), 0);
  }


  function answerCard(w) {
    var c = el("div", "answer-card");
    if (w.img) c.appendChild(el("span", "ac-img", w.img));
    // le mot et sa traduction : sur une ligne, ou l'un sous l'autre si la place manque
    var txt = el("span", "ac-text");
    txt.appendChild(arSpan(w.ar, "ac-ar"));
    if (tr(w)) txt.appendChild(el("span", "ac-fr", tr(w)));
    c.appendChild(txt);
    var b = el("button", "speak-btn small", "🔊");
    b.setAttribute("aria-label", t("listenAria"));
    b.onclick = function () { speak(w.ar); };
    c.appendChild(b);
    return c;
  }

  function isWriting(mode) { return mode === "dictee" || mode === "recopie"; }

  function track(w, outcome) {
    var r = Progress.record(w.ar, outcome, isWriting(game.mode), game.index >= game.planned, game.mode === "points");
    if (r.mastered && game.grown.indexOf(w) < 0) game.grown.push(w);
  }

  function success() {
    var w = current();
    game.answered = true;
    track(w, game.attempt === 0 ? "perfect" : "help");
    var pts = game.attempt === 0 ? 2 : 1;
    game.score += pts;
    $("score").textContent = game.score;
    var bravo = t("bravo");
    feedback("ok", bravo[Math.floor(Math.random() * bravo.length)], answerCard(w));
    if (game.mode === "image" || game.mode === "sens" || game.mode === "points") speak(w.ar);
    endQuestion();
    Confetti.play(game.attempt === 0 ? 16 : 7, { from: $("feedback") });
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
    $("points-zone").hidden = true;
    $("next-zone").hidden = false;
    $("btn-next").focus();
    game.endedAt = Date.now();
  }

  function goNext() {
    if (Date.now() - game.endedAt < 350) return; // double appui : « Suivant » arrive parfois sous le doigt
    game.index++;
    if (game.index >= game.items.length) finish();
    else nextQuestion();
  }

  // ----- Remets les points -----
  // Les lettres d'une même famille ont la même forme : seuls les points changent. Pour chaque lettre :
  // sa forme sans points au début ou au milieu d'un mot, sa forme sans points à la fin, ses points
  // (h = au-dessus, b = en dessous, 0 = aucun).
  var DOT_LETTERS = {
    "ب": ["ٮ", "ٮ", "b1"], "ت": ["ٮ", "ٮ", "h2"], "ث": ["ٮ", "ٮ", "h3"], "ن": ["ٮ", "ں", "h1"], "ي": ["ٮ", "ى", "b2"],
    "ى": ["ى", "ى", "0"],
    "ج": ["ح", "ح", "b1"], "ح": ["ح", "ح", "0"], "خ": ["ح", "ح", "h1"],
    "د": ["د", "د", "0"], "ذ": ["د", "د", "h1"], "ر": ["ر", "ر", "0"], "ز": ["ر", "ر", "h1"],
    "س": ["س", "س", "0"], "ش": ["س", "س", "h3"], "ص": ["ص", "ص", "0"], "ض": ["ص", "ص", "h1"],
    "ط": ["ط", "ط", "0"], "ظ": ["ط", "ط", "h1"], "ع": ["ع", "ع", "0"], "غ": ["ع", "ع", "h1"],
    "ف": ["ڡ", "ڡ", "h1"], "ق": ["ڡ", "ٯ", "h2"], "ة": ["ه", "ه", "h2"], "ه": ["ه", "ه", "0"]
  };
  // Réponses proposées pour chaque forme : les points des lettres de cette famille
  var DOT_CHOICES = {
    "ٮ": ["h1", "h2", "h3", "b1", "b2"], "ں": ["0", "h1"], "ى": ["0", "b2"], "ح": ["0", "h1", "b1"],
    "د": ["0", "h1"], "ر": ["0", "h1"], "س": ["0", "h3"], "ص": ["0", "h1"], "ط": ["0", "h1"], "ع": ["0", "h1"],
    "ڡ": ["h1", "h2"], "ٯ": ["h1", "h2"], "ه": ["0", "h2"]
  };
  var DOTS_MAX = 6; // lettres demandées par question, pour les phrases et les longs mots

  // Les lettres à demander dans un mot : { at: place dans le texte, base: forme sans points, dots: réponse, choices: cases }
  function dotLetters(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var d = DOT_LETTERS[text[i]];
      if (!d) continue;
      var next = stripMarks(text.slice(i + 1))[0];
      var last = !next || next === "ء" || !/\p{L}/u.test(next); // le ء ne se lie pas : la lettre d'avant a sa forme de fin
      if (text[i] === "ه" && !last) continue; // au milieu d'un mot, aucune autre lettre n'a cette forme
      var base = d[last ? 1 : 0];
      out.push({
        at: i, base: base, dots: d[2],
        choices: base === "ٮ" && last ? ["h2", "h3", "b1"] : DOT_CHOICES[base] // à la fin, ن et ي ont une autre forme
      });
    }
    return out;
  }
  function isDotted(l) { return l.dots !== "0"; }
  function hasDots(w) { return dotLetters(w.ar.normalize("NFC")).some(isDotted); }

  // Au plus DOTS_MAX lettres, d'abord celles qui ont des points. Les autres sont affichées avec leurs points.
  function pickLetters(text) {
    var all = dotLetters(text);
    if (all.length <= DOTS_MAX) return all;
    var keep = shuffle(all.filter(isDotted)).concat(shuffle(all.filter(function (l) { return !isDotted(l); }))).slice(0, DOTS_MAX);
    return all.filter(function (l) { return keep.indexOf(l) >= 0; });
  }

  function startPoints(w, prompt) {
    var text = display(w.ar.normalize("NFC"));
    game.points = { text: text, letters: pickLetters(text), step: 0, wrong: 0, lastOk: 0 };
    var head = el("div", "points-head");
    var sb = el("button", "speak-btn small", "🔊");
    sb.setAttribute("aria-label", t("listenAria"));
    sb.onclick = function () { speak(w.ar); };
    head.appendChild(sb);
    if (tr(w) || w.img) head.appendChild(el("p", "prompt-fr small", (w.img ? w.img + " " : "") + tr(w)));
    prompt.appendChild(head);
    var wrap = el("div", "prompt-ar-wrap points-wrap");
    wrap.appendChild(el("span", "points-mark"));
    var word = arSpan(text, "prompt-ar");
    word.style.fontFamily = ArFonts.dotlessStack(settings.arFont);
    wrap.appendChild(word);
    prompt.appendChild(wrap);
    var help = el("p", "prompt-help");
    help.id = "points-help";
    help.setAttribute("aria-live", "polite");
    prompt.appendChild(help);
    addSilentNote(prompt);
    showLetter();
    setTimeout(function () { speak(w.ar); }, 300);
  }

  // Écrit le mot : les lettres déjà trouvées avec leurs points, les autres sans. La lettre demandée est sur fond coloré.
  function drawPoints() {
    var p = game.points, word = document.querySelector(".points-wrap .prompt-ar");
    if (!p || !word) return;
    // taille calculée sur le mot complet (le plus large) : elle ne change pas quand les points arrivent
    setAr(word, p.text);
    fitWords([word], 0);
    var chars = p.text.split("");
    p.letters.slice(p.step).forEach(function (l) { chars[l.at] = l.base; });
    setAr(word, chars.join(""));

    var mark = document.querySelector(".points-mark"), l = p.letters[p.step];
    mark.hidden = !l;
    if (!l) return;
    var end = l.at + 1;
    while (end < chars.length && !stripMarks(chars[end])) end++;
    var r = document.createRange(), node = word.querySelector(".ar-all").firstChild;
    r.setStart(node, l.at);
    r.setEnd(node, end);
    var wrap = word.parentNode, box = r.getBoundingClientRect(), from = wrap.getBoundingClientRect();
    var k = from.width / wrap.offsetWidth || 1; // l'écran arrive avec un léger zoom
    mark.style.left = (box.left - from.left) / k - 5 + "px";
    mark.style.width = box.width / k + 10 + "px";
  }

  // La consigne et le message d'erreur sont à la même place, sous le mot : rien ne bouge et rien ne sort de l'écran
  function pointsHelp(text, wrong) {
    $("points-help").textContent = text;
    $("points-help").classList.toggle("ko", !!wrong);
  }

  function showLetter() {
    var p = game.points, l = p.letters[p.step];
    p.wrong = 0;
    drawPoints();
    $("points-help").hidden = !l;
    if (!l) return;
    pointsHelp(t(l.choices.indexOf("0") < 0 ? "help_points" : "help_points0", p.step + 1, p.letters.length));
    openDots(l.choices, true);
  }

  // Les cases que l'enfant peut toucher. Au clavier, le curseur ne reste pas sur une case fermée.
  function openDots(choices, fresh) {
    var focused = document.activeElement, first = null;
    document.querySelectorAll(".dot-btn").forEach(function (b) {
      if (fresh) b.classList.remove("ko", "ok");
      b.disabled = choices.indexOf(b.getAttribute("data-dots")) < 0;
      if (!b.disabled && !first) first = b;
    });
    if (focused && focused.disabled && first) first.focus();
  }

  function onDots(btn) {
    if (!game || game.mode !== "points" || game.answered) return;
    var p = game.points, l = p.letters[p.step], dots = btn.getAttribute("data-dots");
    if (Date.now() - p.lastOk < 350) return; // double appui : il ne doit pas répondre pour la lettre suivante
    if (dots !== l.dots) {
      game.attempt++;
      p.wrong++;
      btn.classList.add("ko");
      l.choices = l.choices.filter(function (c) { return c !== dots; });
      // deux erreurs sur la même lettre, ou une seule case restante : l'app montre la réponse, l'enfant la touche et continue
      var show = p.wrong > 1 || l.choices.length < 2;
      if (show) document.querySelector('.dot-btn[data-dots="' + l.dots + '"]').classList.add("ok");
      openDots(show ? [l.dots] : l.choices);
      pointsHelp(t(show ? "dotsShow" : "tryAgain"), true);
      return;
    }
    p.lastOk = Date.now();
    p.step++;
    showLetter();
    if (p.step < p.letters.length) return;
    if (game.attempt > 1) failure(current()); else success(); // comme les autres quiz : raté à la deuxième erreur
  }

  // ----- Dictée -----
  var COPIES = 3;

  // Écrire 3 fois : le mot est caché, l'enfant peut le voir en aide (compté comme une erreur)
  function peek() {
    if (!game || game.mode !== "recopie" || game.answered) return;
    if (!game.peeked) { game.peeked = true; game.attempt++; }
    $("model-word").hidden = false;
    $("btn-peek").hidden = true;
    $("prompt").classList.add("peeked");
    showDoneButton();
  }
  function hideModel() {
    if (!$("model-word")) return;
    $("model-word").hidden = true;
    $("btn-peek").hidden = false;
    $("prompt").classList.remove("peeked");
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
      kbCaret = null;
      input.classList.remove("ko");
      if (game.copies >= COPIES) {
        if (game.attempt > 0 && game.errors.indexOf(w) < 0) game.errors.push(w);
        success();
      } else {
        feedback("ok", t("goodMore", COPIES - game.copies));
        Confetti.small(slot);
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
    showFeedback();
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

  // Place du curseur dans la réponse. Toucher une touche peut enlever le focus du champ :
  // on retient donc le dernier endroit choisi (null = à la fin du mot).
  var kbCaret = null;
  function rememberCaret() {
    var input = $("answer");
    if (document.activeElement === input) kbCaret = [input.selectionStart, input.selectionEnd];
  }
  function caretRange() {
    rememberCaret();
    var n = $("answer").value.length;
    return kbCaret ? [Math.min(kbCaret[0], n), Math.min(kbCaret[1], n)] : [n, n];
  }

  function showCaret(input, pos) {
    try {
      if (matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
      input.setSelectionRange(pos, pos);
    } catch (x) {}
  }

  function typeChar(ch) {
    if (!game || game.answered) return;
    var input = $("answer");
    var r = caretRange(), s = r[0], e = r[1];
    input.value = input.value.slice(0, s) + ch + input.value.slice(e);
    input.classList.remove("ko");
    var pos = s + ch.length;
    kbCaret = [pos, pos];
    showCaret(input, pos);
  }

  function backspace() {
    if (!game || game.answered) return;
    var input = $("answer");
    var r = caretRange(), s = r[0], e = r[1];
    if (s === e && s > 0) s--;
    kbCaret = [s, s];
    input.value = input.value.slice(0, s) + input.value.slice(e);
    input.classList.remove("ko");
    showCaret(input, s);
  }

  // ----- Ardoise (écriture à la main) -----
  var slate = { strokes: [], active: {}, penAt: 0, locked: false, ghost: false, w: 0, h: 0, fw: 0, fh: 0, box: null, eraser: false, cursor: null, layer: null };

  // L'ardoise change de taille pendant l'écriture (tablette tournée, message affiché…). Les traits gardent
  // les coordonnées de la feuille de départ (fw × fh) ; on dessine cette feuille agrandie ou réduite, avec
  // ses lignes et son modèle, pour que rien ne soit coupé ni décalé. « box » est la partie à montrer : la
  // feuille, plus ce que l'enfant a écrit à côté d'elle quand l'ardoise était plus large ou plus haute.
  function slateView() {
    var b = slate.box, s = Math.min(slate.w / b.w, slate.h / b.h);
    return { s: s, x: (slate.w - b.w * s) / 2 - b.x * s, y: (slate.h - b.h * s) / 2 - b.y * s };
  }

  // À appeler juste avant un changement de taille : on ajoute à « box » les traits visibles jusque-là
  function slateGrowBox() {
    var b = slate.box;
    if (!b) return;
    var v = slateView(), x1 = b.x, y1 = b.y, x2 = b.x + b.w, y2 = b.y + b.h;
    slate.strokes.concat(activeStrokes()).forEach(function (st) {
      if (st.erase) return;
      var m = st.width / 2 + 2;
      st.forEach(function (p) {
        // un doigt qui sort de l'ardoise continue son trait dehors : on s'arrête au bord
        x1 = Math.min(x1, Math.max(p[0] - m, -v.x / v.s)); x2 = Math.max(x2, Math.min(p[0] + m, (slate.w - v.x) / v.s));
        y1 = Math.min(y1, Math.max(p[1] - m, -v.y / v.s)); y2 = Math.max(y2, Math.min(p[1] + m, (slate.h - v.y) / v.s));
      });
    });
    slate.box = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }

  // Lignes du cahier : la ligne de base, où les lettres se posent, et la ligne du haut.
  // L'écart est limité pour qu'une grande ardoise ne fasse pas écrire des lettres géantes.
  function slateLines() {
    var gap = Math.min(slate.fh * 0.32, slate.fw * 0.3, 170);
    return { base: slate.fh * 0.62, top: slate.fh * 0.62 - gap, gap: gap };
  }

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

  function eraserWidth() { return Math.max(22, Math.min(48, slate.fh / 7)); }
  function penWidth() { return Math.max(4, Math.min(12, slateLines().gap / 11)); }

  function applyInputMode() {
    var main = settings.inputMode !== "clavier";
    $("hand-zone").hidden = !main;
    $("kb-zone").hidden = main;
    $("tog-main").classList.toggle("on", main);
    $("tog-clavier").classList.toggle("on", !main);
    $("screen-game").classList.toggle("by-hand", main); // l'ardoise prend toute la place libre (style.css)
    if (main) slateResize();
  }

  function setInputMode(mode) {
    settings.inputMode = mode;
    save(KEY_SETTINGS, settings);
    applyInputMode();
  }

  function slateReset() {
    slate.strokes = [];
    slate.active = {};
    slate.locked = false;
    $("hand-tools").hidden = false;
    $("compare").hidden = true;
    $("btn-ghost").classList.toggle("on", slate.ghost);
    setEraser(false);
  }

  function slateResize() {
    var c = $("slate");
    var r = c.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var dpr = window.devicePixelRatio || 1;
    slateGrowBox();
    slate.w = r.width; slate.h = r.height;
    c.width = Math.round(r.width * dpr);
    c.height = Math.round(r.height * dpr);
    if (!slate.layer) slate.layer = document.createElement("canvas");
    slate.layer.width = c.width;
    slate.layer.height = c.height;
    slateDraw();
  }

  function slateDraw() {
    var c = $("slate");
    var ctx = c.getContext("2d");
    if (!slate.w) return;
    if (!slate.strokes.length && !activeStrokes().length) { // feuille neuve
      slate.fw = slate.w; slate.fh = slate.h;
      slate.box = { x: 0, y: 0, w: slate.w, h: slate.h };
    }
    var W = slate.fw, v = slateView(), lines = slateLines();
    var k = c.width / slate.w; // pixels de l'écran
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.setTransform(k * v.s, 0, 0, k * v.s, k * v.x, k * v.y);
    // modèle en pointillés (recopie)
    if (slate.ghost && game && game.mode === "recopie") {
      // la hauteur de l'alif règle la taille : dans toutes les polices, il arrive presque à la ligne du haut
      var family = ArFonts.stack(settings.arFont);
      ctx.font = "700 100px " + family;
      var alif = ctx.measureText("ا").actualBoundingBoxAscent || 60, wide = ctx.measureText(current().ar).width || 1;
      ctx.font = "700 " + 100 * Math.min(lines.gap * 0.8 / alif, W * 0.8 / wide) + "px " + family;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.direction = "rtl";
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = cssVar("--slate-ghost") || "#b9b2a8";
      ctx.fillStyle = cssVar("--slate-ghost-fill") || "rgba(0,0,0,0.05)";
      ctx.strokeText(current().ar, W / 2, lines.base);
      // on vide l'intérieur des lettres : il ne reste que leur contour, sans traits croisés là où elles se rejoignent
      ctx.globalCompositeOperation = "destination-out";
      var pale = ctx.fillStyle;
      ctx.fillStyle = "#000";
      ctx.fillText(current().ar, W / 2, lines.base);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = pale;
      ctx.fillText(current().ar, W / 2, lines.base);
      ctx.setLineDash([]);
    }
    // lignes de cahier, d'un bord à l'autre de l'ardoise
    var x1 = (10 - v.x) / v.s, x2 = (slate.w - 10 - v.x) / v.s;
    [[lines.top, "--slate-line", 1.5, [7, 6]], [lines.base, "--slate-base", 3, []]].forEach(function (l) {
      ctx.strokeStyle = cssVar(l[1]);
      ctx.lineWidth = l[2];
      ctx.setLineDash(l[3]);
      ctx.beginPath(); ctx.moveTo(x1, l[0]); ctx.lineTo(x2, l[0]); ctx.stroke();
    });
    ctx.setLineDash([]);
    // traits de l'enfant, sur un calque à part pour que la gomme
    // n'efface ni les lignes du cahier ni le modèle en pointillés
    var L = slate.layer;
    if (!L) return;
    var lc = L.getContext("2d");
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(0, 0, L.width, L.height);
    lc.setTransform(k * v.s, 0, 0, k * v.s, k * v.x, k * v.y);
    lc.strokeStyle = cssVar("--ink") || "#2d2a32";
    lc.lineCap = "round";
    lc.lineJoin = "round";
    slate.strokes.concat(activeStrokes()).forEach(function (st) {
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
    var r = $("slate").getBoundingClientRect(), v = slateView();
    return [(e.clientX - r.left - v.x) / v.s, (e.clientY - r.top - v.y) / v.s];
  }

  // Traits en cours, un par doigt ou stylet : la main posée sur l'ardoise
  // ne coupe donc pas le trait que l'enfant est en train de faire.
  function activeStrokes() {
    return Object.keys(slate.active).map(function (id) { return slate.active[id]; });
  }

  function initSlate() {
    var c = $("slate");
    var PEN_MS = 700; // après le stylet, on ignore les touchers (la main) pendant ce temps
    function penSeen(e) { if (e.pointerType === "pen") slate.penAt = Date.now(); }
    c.addEventListener("pointerdown", function (e) {
      if (slate.locked || !game || game.answered) return;
      e.preventDefault();
      penSeen(e);
      if (e.pointerType === "touch") {
        if (Date.now() - slate.penAt < PEN_MS || activeStrokes().some(function (st) { return st.pen; })) return;
      } else if (e.pointerType === "pen") {
        // le stylet arrive : ce que la main posée avant lui a commencé est oublié
        slate.active = {};
      }
      try { c.setPointerCapture(e.pointerId); } catch (x) {}
      // bout « gomme » d'un stylet (bouton 5) : gomme pour ce trait seulement
      var erase = slate.eraser || e.button === 5 || (e.buttons & 32) === 32;
      var st = slate.active[e.pointerId] = [slatePoint(e)];
      st.pen = e.pointerType === "pen";
      st.contact = Math.max(e.width || 0, e.height || 0);
      // un autre doigt (ou la main) touche l'ardoise en même temps
      if (activeStrokes().length > 1) activeStrokes().forEach(function (o) { o.shared = true; });
      st.erase = erase;
      st.width = erase ? eraserWidth() : penWidth();
      slate.cursor = erase ? slatePoint(e) : null;
      slateDraw();
    });
    c.addEventListener("pointermove", function (e) {
      penSeen(e);
      var st = slate.active[e.pointerId];
      if (!st) {
        // survol à la souris ou au stylet : montre où la gomme va passer
        if (slate.eraser && e.pointerType !== "touch") { slate.cursor = slatePoint(e); slateDraw(); }
        return;
      }
      e.preventDefault();
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach(function (ev) { st.push(slatePoint(ev)); });
      st.contact = Math.max(st.contact, e.width || 0, e.height || 0);
      if (st.erase) slate.cursor = slatePoint(e);
      slateDraw();
    });
    // La paume : un contact bien plus large qu'un doigt, ou une trace presque sans mouvement
    var PALM_PX = 60, STILL_PX = 12;
    function isWide(st) { return !st.pen && st.contact >= PALM_PX; }
    function isStill(st) {
      return st.every(function (p) { return Math.abs(p[0] - st[0][0]) < STILL_PX && Math.abs(p[1] - st[0][1]) < STILL_PX; });
    }

    function end(e) {
      penSeen(e);
      var st = slate.active[e.pointerId];
      if (!st) return;
      delete slate.active[e.pointerId];
      // pointercancel : l'appareil interrompt les contacts, souvent à cause de la paume. Il peut aussi
      // interrompre le doigt qui écrit : on ne retire donc que ce qui ressemble à une paume.
      var cancelled = e.type === "pointercancel";
      var palm = cancelled ? isWide(st) || isStill(st) : st.shared && isWide(st);
      if (!palm) slate.strokes.push(st);
      if (st.erase) slate.cursor = null;
      if (st.erase && slate.eraser && !palm) setEraser(false); else slateDraw();
    }
    c.addEventListener("pointerup", end);
    c.addEventListener("pointercancel", end);
    c.addEventListener("pointerleave", function () {
      if (!activeStrokes().length && slate.cursor) { slate.cursor = null; slateDraw(); }
    });
    if (window.ResizeObserver) new ResizeObserver(slateResize).observe(c);
    window.addEventListener("resize", slateResize);
  }

  function handDone() {
    if (!game || game.answered || slate.locked) return;
    if (!slate.strokes.some(function (st) { return !st.erase; })) {
      feedback("info", t("writeOnSlate"));
      showFeedback();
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
    var w = current(), slot;
    $("compare").hidden = true;
    if (game.mode === "recopie") {
      if (ok) {
        slot = $("slots").children[game.copies];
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
      } else {
        game.attempt++;
        feedback("ko", t("handRetry"));
      }
      slateReset();
      showFeedback();
      if (ok) Confetti.small(slot); // une fois la page à sa place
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
    $("result-detail").textContent = t("resultDetail", found, distinct);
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
    var dw = dicteeWords();
    var sm = Progress.summary(dw);
    rp.appendChild(el("p", "results-sum", t("resultsProgress", sm.mastered, dw.length, sm.due)));
    show("results");
    fitWords(document.querySelectorAll("#screen-results .ac-ar"), 0);
    if (stars >= 2) Confetti.play(24, { from: $("stars") });
    if (stars === 3) Confetti.play(24, { from: $("stars") }); // champion : deux animations à la fois
  }

  // ---------- Mes progrès ----------
  var resetArmed = false;

  function renderProgress() {
    var dw = dicteeWords();
    var sm = Progress.summary(dw);
    var box = $("prog-summary");
    box.innerHTML = "";
    [["🌳", sm.mastered, "st_mastered"], ["🌿", sm.learning, "st_learning"], ["🔁", sm.due, "st_due"], ["·", sm.new, "st_new"]].forEach(function (c) {
      var d = el("div", "prog-chip");
      d.appendChild(el("span", "prog-num", c[0] + " " + c[1]));
      d.appendChild(el("span", "prog-lbl", t(c[2])));
      box.appendChild(d);
    });
    $("prog-fill").style.width = (dw.length ? sm.mastered / dw.length * 100 : 0) + "%";
    var rb = $("btn-review2");
    rb.textContent = sm.due ? t("reviewNow", sm.due) : t("nothingDue");
    rb.disabled = !sm.due;

    var list = $("prog-list");
    list.innerHTML = "";
    var rank = { due: 0, learning: 1, new: 2, mastered: 3 };
    words.slice().sort(function (a, b) {
      // Les mots de lecture seule passent après les mots de dictée
      var r = (inDictee(a) ? 0 : 1) - (inDictee(b) ? 0 : 1);
      if (r) return r;
      var d = rank[Progress.status(a.ar)] - rank[Progress.status(b.ar)];
      return d || (((Progress.get(a.ar) || {}).box || 0) - ((Progress.get(b.ar) || {}).box || 0));
    }).forEach(function (w) {
      var p = Progress.get(w.ar);
      var st = Progress.status(w.ar);
      var dict = inDictee(w);
      var row = el("div", "prog-row " + (dict ? st : "lecture"));
      row.appendChild(el("span", "prog-plant", dict ? Progress.plant(w.ar) : "📖"));
      var word = el("div", "prog-word");
      word.appendChild(arSpan(w.ar, "prog-ar"));
      if (tr(w)) word.appendChild(el("span", "prog-tr", tr(w)));
      row.appendChild(word);
      var info = el("div", "prog-info");
      if (!dict) {
        info.appendChild(el("span", "word-tag lecture", t("tagLecture")));
        row.appendChild(info);
        list.appendChild(row);
        return;
      }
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
    var due = Progress.order(Progress.dueWords(dicteeWords()));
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
    stopPreview();
    if (synth) synth.cancel(); // sinon le micro enregistre aussi la voix de synthèse
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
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
    $("voice-rec-note").hidden = !done;
    $("rec-count").textContent = t("recCount", done, words.length);
  }

  // ---------- Espace parents ----------
  var DICTEE_MARK = /^(\*|✍️?)\s*/;
  function wordsToText(list) {
    return list.map(function (w) {
      var parts = [w.ar, w.fr || "", w.nl || "", w.img || ""];
      while (parts.length > 1 && !parts[parts.length - 1]) parts.pop();
      return (w.dictee ? "* " : "") + parts.join(" ; ");
    }).join("\n");
  }

  function textToWords(text) {
    var out = [];
    var seen = {};
    text.split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      // « * » (ou ✍️) en début de ligne : le mot va aussi en dictée
      var dictee = DICTEE_MARK.test(line);
      line = line.replace(DICTEE_MARK, "").trim();
      if (!line) return;
      var parts = line.split(/\s*[;|\t]\s*/);
      var ar = (parts[0] || "").trim();
      if (!/[؀-ۿ]/.test(ar)) return;
      var key = stripHarakat(ar);
      if (seen[key]) return;
      seen[key] = true;
      var w = { ar: ar };
      if (dictee) w.dictee = true;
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

  // Pastilles sous la liste : 📖 lecture seule / ✍️ lecture + dictée. Un appui ajoute ou
  // enlève le « * » au début de la ligne correspondante dans la zone de texte.
  function renderFlags() {
    var box = $("words-flags");
    box.innerHTML = "";
    var ta = $("words-text");
    var lines = ta.value.split(/\r?\n/);
    var any = lines.some(function (l) { return DICTEE_MARK.test(l.trim()); });
    lines.forEach(function (line, i) {
      var clean = line.trim().replace(DICTEE_MARK, "");
      var ar = (clean.split(/\s*[;|\t]\s*/)[0] || "").trim();
      if (!/[؀-ۿ]/.test(ar)) return;
      var on = DICTEE_MARK.test(line.trim());
      var b = el("button", "word-flag " + (on ? "dictee" : "lecture") + (any ? "" : " implicit"));
      b.type = "button";
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.title = on ? t("tagDictee") : t("tagLecture");
      b.appendChild(el("span", "word-flag-icon", on ? "✍️" : "📖"));
      b.appendChild(arSpan(ar, "word-flag-ar"));
      b.onclick = function () {
        var ls = ta.value.split(/\r?\n/);
        var l = ls[i].trim();
        ls[i] = DICTEE_MARK.test(l) ? l.replace(DICTEE_MARK, "") : "* " + l;
        ta.value = ls.join("\n");
        $("edit-msg").textContent = t("flagsUnsaved");
        renderFlags();
      };
      box.appendChild(b);
    });
    $("words-flags-note").textContent = any ? t("flagsNote") : t("flagsNoneNote");
  }

  // ----- Affichage : police et taille de l'arabe, animation -----
  var AR_SIZES = { petite: 0.75, normale: 1, grande: 1.25 };

  function applyDisplay() {
    var root = document.documentElement.style;
    root.setProperty("--ar-font", ArFonts.stack(settings.arFont));
    root.setProperty("--ar-scale", AR_SIZES[settings.arSize] || 1);
    document.documentElement.classList.toggle("vowels", !!settings.vowelColor && !ArFonts.get(settings.arFont).oneColor);
    Confetti.enabled = settings.confetti !== false;
    // on charge d'avance la police des mots et la graisse du modèle de l'ardoise
    if (document.fonts && document.fonts.load) ["400", "700"].forEach(function (w) {
      document.fonts.load(w + ' 40px "' + ArFonts.get(settings.arFont).family + '"', "ا").catch(function () {});
    });
  }
  function fitSamples() {
    $("vowels-note").hidden = !ArFonts.get(settings.arFont).oneColor;
    fitWords(document.querySelectorAll("#opt-font .font-sample"), 16);
    fitWords(document.querySelectorAll("#size-sample .choice-ar"), 16);
  }

  // Une case par police, avec un mot de la liste écrit dans cette police ; et ce mot à la taille des quiz
  function renderFontChoices() {
    var box = $("opt-font");
    box.innerHTML = "";
    var sample = (dicteeWords()[0] || words[0] || window.DEFAULT_WORDS[0]).ar;
    ArFonts.list.forEach(function (f) {
      var l = el("label", "font-choice");
      var r = el("input");
      r.type = "radio"; r.name = "opt-font"; r.value = f.id;
      r.checked = f === ArFonts.get(settings.arFont);
      r.onchange = saveSettings;
      var s = arSpan(sample, "font-sample");
      s.style.fontFamily = ArFonts.stack(f.id);
      var name = el("span", "font-name");
      name.appendChild(r);
      name.appendChild(document.createTextNode(t("font_" + f.id)));
      l.appendChild(s);
      l.appendChild(name);
      box.appendChild(l);
    });
    $("size-sample").innerHTML = "";
    $("size-sample").appendChild(arSpan(sample, "choice-ar"));
    fitSamples();
  }

  function openSettings() {
    openEditor();
    $("settings-title").scrollIntoView();
    // les polices qui arrivent changent la hauteur de la liste au-dessus : on se replace, sauf si le parent a déjà bougé
    var y = window.scrollY;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () {
      if ($("screen-edit").classList.contains("active") && window.scrollY === y) $("settings-title").scrollIntoView();
    });
  }

  function openEditor() {
    $("words-text").value = wordsToText(words);
    renderFlags();
    $("edit-msg").textContent = "";
    $("opt-harakat").checked = settings.requireHarakat;
    $("opt-hamza").checked = settings.hamzaTolerant;
    $("opt-show-harakat").checked = settings.showHarakat;
    $("opt-count").value = String(settings.count);
    $("opt-rate").value = String(settings.rate);
    $("opt-input").value = settings.inputMode === "clavier" ? "clavier" : "main";
    $("opt-size").value = AR_SIZES[settings.arSize] ? settings.arSize : "normale";
    $("opt-vowels").checked = !!settings.vowelColor;
    $("opt-confetti").checked = settings.confetti !== false;
    refreshVoices();
    renderRecList();
    showRate();
    show("edit");
    showChosenVoice();
    renderFontChoices();
  }

  function saveWords() {
    var list = textToWords($("words-text").value);
    if (!list.length) {
      $("edit-msg").textContent = t("noArabic");
      return false;
    }
    words = list;
    save(KEY_WORDS, words);
    $("words-text").value = wordsToText(words);
    renderFlags();
    $("edit-msg").textContent = t("saved", words.length);
    renderRecList();
    renderFontChoices(); // l'aperçu montre un mot de la liste
    return true;
  }

  function saveSettings() {
    settings.requireHarakat = $("opt-harakat").checked;
    settings.hamzaTolerant = $("opt-hamza").checked;
    settings.showHarakat = $("opt-show-harakat").checked;
    settings.count = parseInt($("opt-count").value, 10) || 0;
    settings.rate = parseFloat($("opt-rate").value) || 0.8;
    settings.inputMode = $("opt-input").value;
    var font = document.querySelector("#opt-font input:checked");
    if (font) settings.arFont = font.value;
    settings.arSize = $("opt-size").value;
    settings.vowelColor = $("opt-vowels").checked;
    settings.confetti = $("opt-confetti").checked;
    save(KEY_SETTINGS, settings);
    applyDisplay();
    fitSamples(); // l'aperçu suit la taille choisie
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
      if (w.dictee) o.dictee = true;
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
        words = list;
        save(KEY_WORDS, words);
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
  document.querySelectorAll(".dot-btn").forEach(function (b) { b.onclick = function () { onDots(b); }; });
  $("btn-check").onclick = checkDictee;
  $("btn-hint").onclick = showHint;
  $("answer").addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (game && game.answered) goNext(); else checkDictee();
    }
  });
  // Une touche du clavier à l'écran ne doit pas enlever le curseur du champ
  $("keyboard").addEventListener("mousedown", function (e) { e.preventDefault(); });
  document.addEventListener("selectionchange", rememberCaret);
  ["select", "keyup", "click", "input"].forEach(function (n) { $("answer").addEventListener(n, rememberCaret); });
  $("answer").addEventListener("input", function () { $("answer").classList.remove("ko"); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && game && game.answered && document.activeElement !== $("answer") &&
        $("screen-game").classList.contains("active") && document.activeElement.tagName !== "BUTTON") {
      goNext();
    }
  });

  $("btn-edit").onclick = openEditor;
  $("btn-settings").onclick = openSettings;
  $("btn-back").onclick = function () { recStop(); saveSettings(); renderHome(); };
  $("btn-save").onclick = function () { saveWords(); saveSettings(); };
  $("btn-reset").onclick = function () {
    $("words-text").value = wordsToText(window.DEFAULT_WORDS);
    renderFlags();
    $("edit-msg").textContent = t("resetMsg");
  };
  $("btn-share").onclick = shareLink;
  $("words-text").addEventListener("input", renderFlags);
  $("btn-test-voice").onclick = function () {
    saveSettings();
    // Sans voix arabe connue, on essaie quand même : certains navigateurs parlent sans donner leur liste
    $("edit-msg").textContent = arVoices.length ? "" : t(voicesLoaded ? "noVoice" : "voiceSearch");
    previewChosen(textToWords($("words-text").value), "edit-msg");
  };
  ["opt-input", "opt-harakat", "opt-hamza", "opt-show-harakat", "opt-count", "opt-rate", "opt-size", "opt-vowels", "opt-confetti"].forEach(function (id) {
    $(id).addEventListener("change", saveSettings);
  });

  $("opt-voice").addEventListener("keydown", function () { voiceKeyAt = Date.now(); });
  $("opt-rate").addEventListener("input", showRate);
  $("opt-rate").addEventListener("change", function () { previewChosen(); }); // après saveSettings : on entend la nouvelle vitesse

  // la place change (tablette tournée), ou une police arrive après l'affichage : on recalcule ce qui en dépend
  function refit() { fitChoices(); fitSamples(); }
  window.addEventListener("resize", refit);
  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener("loadingdone", function () { refit(); slateDraw(); });
  }

  $("tog-main").onclick = function () { setInputMode("main"); };
  $("tog-clavier").onclick = function () { setInputMode("clavier"); };
  $("btn-undo").onclick = function () { if (!slate.locked) { slate.strokes.pop(); slateDraw(); } };
  $("btn-eraser").onclick = function () { if (!slate.locked) setEraser(!slate.eraser); };
  $("btn-clear").onclick = function () { if (!slate.locked) { slate.strokes = []; slate.active = {}; setEraser(false); } };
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
  applyDisplay();
  buildKeyboard();
  importFromHash();
  refreshVoices();
  renderHome();
})();
