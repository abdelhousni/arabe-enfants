(function () {
  "use strict";

  // ---------- Stockage ----------
  var KEY_WORDS = "arabe-enfants:mots";
  var KEY_SETTINGS = "arabe-enfants:reglages";

  var DEFAULT_SETTINGS = {
    requireHarakat: true,
    hamzaTolerant: false,
    showHarakat: true,
    count: 0,
    rate: 0.8,
    voiceURI: ""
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
  var settings = Object.assign({}, DEFAULT_SETTINGS, load(KEY_SETTINGS, {}));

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

  // ---------- Synthèse vocale ----------
  var synth = window.speechSynthesis;
  var arVoices = [];

  function refreshVoices() {
    if (!synth) return;
    arVoices = synth.getVoices().filter(function (v) { return /^ar(\b|[-_])/i.test(v.lang); });
    var sel = $("opt-voice");
    sel.innerHTML = "";
    var auto = document.createElement("option");
    auto.value = "";
    auto.textContent = arVoices.length ? "Automatique" : "Aucune voix arabe trouvée";
    sel.appendChild(auto);
    arVoices.forEach(function (v) {
      var o = document.createElement("option");
      o.value = v.voiceURI;
      o.textContent = v.name + " (" + v.lang + ")";
      sel.appendChild(o);
    });
    sel.value = settings.voiceURI;
    if (sel.value !== settings.voiceURI) sel.value = "";
    $("tts-warn").hidden = !!arVoices.length || !voicesLoaded;
  }

  var voicesLoaded = false;
  if (synth) {
    synth.onvoiceschanged = function () { voicesLoaded = true; refreshVoices(); };
    // Certains navigateurs ne déclenchent jamais onvoiceschanged
    setTimeout(function () { voicesLoaded = true; refreshVoices(); }, 1500);
  }

  function speak(text) {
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
  function arSpan(text, cls) {
    var s = el("span", "ar " + (cls || ""), text);
    s.lang = "ar"; s.dir = "rtl";
    return s;
  }

  function show(screen) {
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.remove("active"); });
    $("screen-" + screen).classList.add("active");
    $("score-pill").hidden = screen !== "game";
    window.scrollTo(0, 0);
  }

  // ---------- Accueil ----------
  function renderHome() {
    $("word-count").textContent = words.length + " mot" + (words.length > 1 ? "s" : "") + " dans la liste";
    show("home");
  }

  // ---------- Jeu ----------
  var MODES = {
    recopie: { needs: function (w) { return true; }, min: 1 },
    dictee: { needs: function (w) { return true; }, min: 1 },
    ecoute: { needs: function (w) { return true; }, min: 2 },
    image:  { needs: function (w) { return w.img || w.fr; }, min: 2 },
    sens:   { needs: function (w) { return w.fr || w.img; }, min: 2 }
  };

  var game = null;

  function startGame(mode, pool) {
    var eligible = (pool || words).filter(MODES[mode].needs);
    if (eligible.length < MODES[mode].min) {
      alertBox(mode === "dictee"
        ? "Il faut au moins un mot dans la liste."
        : "Il faut au moins 2 mots (avec une traduction ou un emoji pour ce jeu). Ajoutez-en dans « Mes mots ».");
      return;
    }
    var list = shuffle(eligible);
    var n = settings.count && !pool ? Math.min(settings.count, list.length) : list.length;
    game = {
      mode: mode,
      items: list.slice(0, n),
      choicesPool: words.filter(MODES[mode].needs),
      index: 0,
      score: 0,
      firstTry: 0,
      errors: [],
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
    $("q-count").textContent = "Question " + (game.index + 1) + " / " + total;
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
      var mw = el("div", "prompt-ar-wrap");
      mw.appendChild(arSpan(w.ar, "prompt-ar model"));
      var mb = el("button", "speak-btn small", "🔊");
      mb.setAttribute("aria-label", "Écouter le mot");
      mb.onclick = function () { speak(w.ar); };
      mw.appendChild(mb);
      prompt.appendChild(mw);
      if (w.fr || w.img) prompt.appendChild(el("p", "prompt-fr small", (w.img ? w.img + " " : "") + (w.fr || "")));
      prompt.appendChild(el("p", "prompt-help", "Recopie le mot " + COPIES + " fois, avec les voyelles"));
      var slots = el("div", "slots");
      slots.id = "slots";
      for (var i = 0; i < COPIES; i++) slots.appendChild(el("span", "slot", "✏️"));
      prompt.appendChild(slots);
      setTimeout(function () { speak(w.ar); }, 300);
    } else if (game.mode === "dictee" || game.mode === "ecoute") {
      var b = el("button", "speak-btn", "🔊");
      b.setAttribute("aria-label", "Écouter le mot");
      b.onclick = function () { speak(w.ar); };
      prompt.appendChild(b);
      prompt.appendChild(el("p", "prompt-help", isDictee ? "Écoute et écris le mot" : "Écoute et choisis le bon mot"));
      setTimeout(function () { speak(w.ar); }, 300);
    } else if (game.mode === "image") {
      if (w.img) prompt.appendChild(el("div", "prompt-img", w.img));
      if (w.fr) prompt.appendChild(el("p", "prompt-fr", w.fr));
      prompt.appendChild(el("p", "prompt-help", "Quel est ce mot en arabe ?"));
    } else if (game.mode === "sens") {
      var wrap = el("div", "prompt-ar-wrap");
      wrap.appendChild(arSpan(display(w.ar), "prompt-ar"));
      var sb = el("button", "speak-btn small", "🔊");
      sb.setAttribute("aria-label", "Écouter le mot");
      sb.onclick = function () { speak(w.ar); };
      wrap.appendChild(sb);
      prompt.appendChild(wrap);
      prompt.appendChild(el("p", "prompt-help", "Que veut dire ce mot ?"));
    }

    if (isDictee) {
      var input = $("answer");
      input.value = "";
      input.classList.remove("ok", "ko");
      $("btn-check").disabled = false;
      $("btn-hint").disabled = false;
      $("btn-hint").hidden = game.mode === "recopie";
      if (!matchMedia("(pointer: coarse)").matches) input.focus();
    } else {
      renderChoices(w);
    }
  }

  function renderChoices(w) {
    var box = $("choices");
    box.innerHTML = "";
    var others = shuffle(game.choicesPool.filter(function (x) {
      return stripHarakat(x.ar) !== stripHarakat(w.ar) && (game.mode !== "sens" || x.fr !== w.fr);
    })).slice(0, 3);
    var options = shuffle([w].concat(others));
    options.forEach(function (opt) {
      var b = el("button", "choice");
      if (game.mode === "sens") {
        if (opt.img) b.appendChild(el("span", "choice-img", opt.img));
        if (opt.fr) b.appendChild(el("span", "choice-fr", opt.fr));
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
        feedback("ko", "Oups ! Essaie encore 💪");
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

  var BRAVO = ["Bravo ! 🎉", "Super ! 🌟", "Génial ! 🚀", "Excellent ! 🏆", "Bien joué ! 👏", "Parfait ! 💯"];

  function answerCard(w) {
    var c = el("div", "answer-card");
    if (w.img) c.appendChild(el("span", "ac-img", w.img));
    c.appendChild(arSpan(w.ar, "ac-ar"));
    if (w.fr) c.appendChild(el("span", "ac-fr", w.fr));
    var b = el("button", "speak-btn small", "🔊");
    b.setAttribute("aria-label", "Écouter le mot");
    b.onclick = function () { speak(w.ar); };
    c.appendChild(b);
    return c;
  }

  function success() {
    var w = current();
    game.answered = true;
    var pts = game.attempt === 0 ? 2 : 1;
    if (game.attempt === 0) game.firstTry++;
    game.score += pts;
    $("score").textContent = game.score;
    feedback("ok", BRAVO[Math.floor(Math.random() * BRAVO.length)], answerCard(w));
    if (game.mode === "image" || game.mode === "sens") speak(w.ar);
    confetti(game.attempt === 0 ? 14 : 6);
    endQuestion();
  }

  function failure(w) {
    game.answered = true;
    game.errors.push(w);
    feedback("ko", "Ce n'est pas grave ! La bonne réponse était :", answerCard(w));
    speak(w.ar);
    endQuestion();
  }

  function endQuestion() {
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

  function checkCopy(input, w, given) {
    var strict = { requireHarakat: true, hamzaTolerant: false };
    if (normalize(given, strict) === normalize(w.ar, strict)) {
      var slot = $("slots").children[game.copies];
      slot.textContent = "✅";
      slot.classList.add("done");
      game.copies++;
      input.value = "";
      input.classList.remove("ko");
      if (game.copies >= COPIES) {
        if (game.attempt > 0) game.errors.push(w);
        success();
      } else {
        feedback("ok", "Bien ! Encore " + (COPIES - game.copies) + " fois ✍️");
        confetti(4);
      }
    } else {
      game.attempt++;
      input.classList.add("ko");
      var msg = "Regarde bien le modèle et corrige 👀";
      if (stripHarakat(normalize(given, strict)) === stripHarakat(normalize(w.ar, strict))) {
        msg = "Les lettres sont bonnes ! Vérifie les voyelles (harakat) 👀";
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
      feedback("info", "Écris le mot avec le clavier 😉");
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
        var msg = "Presque ! Écoute bien et essaie encore 💪";
        // Indice utile : bonnes lettres mais voyelles fausses
        if (settings.requireHarakat && stripHarakat(normalize(given, settings)) === stripHarakat(normalize(w.ar, settings))) {
          msg = "Les lettres sont bonnes ! Vérifie les voyelles (harakat) 👀";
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
    var t = (w.fr ? "« " + w.fr + " » · " : "") + nb + " lettre" + (nb > 1 ? "s" : "") + " · commence par ";
    hint.appendChild(el("span", null, t));
    hint.appendChild(arSpan(Array.from(base)[0], "hint-ar"));
    feedback("info", "Indice 💡", hint);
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
    var del = el("button", "key wide del", "⌫ Effacer");
    del.type = "button";
    del.onclick = backspace;
    var sp = el("button", "key wide space", "espace");
    sp.type = "button";
    sp.onclick = function () { typeChar(" "); };
    var listen = el("button", "key wide listen", "🔊 Réécouter");
    listen.type = "button";
    listen.onclick = function () { speak(current().ar); };
    last.appendChild(listen);
    last.appendChild(sp);
    last.appendChild(del);
    kb.appendChild(last);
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

  // ----- Résultats -----
  function finish() {
    $("progress-bar").style.width = "100%";
    var total = game.items.length;
    var max = total * 2;
    var ratio = game.score / max;
    var stars = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.3 ? 1 : 0;
    $("stars").textContent = "⭐".repeat(stars) + "☆".repeat(3 - stars);
    $("result-title").textContent = stars === 3 ? "Champion ! 🏆" : stars === 2 ? "Très bien ! 👏" : stars === 1 ? "Bon effort ! 💪" : "On continue à s'entraîner ! 🌱";
    var found = total - game.errors.length;
    $("result-detail").textContent = found + " mot" + (found > 1 ? "s" : "") + " trouvé" + (found > 1 ? "s" : "") + " sur " + total +
      " · " + game.firstTry + " du premier coup · " + game.score + " point" + (game.score > 1 ? "s" : "");
    var rev = $("review");
    rev.innerHTML = "";
    if (game.errors.length) {
      rev.appendChild(el("p", "review-title", "Les mots à revoir :"));
      game.errors.forEach(function (w) { rev.appendChild(answerCard(w)); });
    }
    $("btn-retry-errors").hidden = !game.errors.length;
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

  // ---------- Espace parents ----------
  function wordsToText(list) {
    return list.map(function (w) {
      var parts = [w.ar];
      if (w.fr || w.img) parts.push(w.fr || "");
      if (w.img) parts.push(w.img);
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
      if (parts[1] && parts[1].trim()) w.fr = parts[1].trim();
      if (parts[2] && parts[2].trim()) w.img = parts[2].trim();
      out.push(w);
    });
    return out;
  }

  function openEditor() {
    $("words-text").value = wordsToText(words);
    $("edit-msg").textContent = "";
    $("opt-harakat").checked = settings.requireHarakat;
    $("opt-hamza").checked = settings.hamzaTolerant;
    $("opt-show-harakat").checked = settings.showHarakat;
    $("opt-count").value = String(settings.count);
    $("opt-rate").value = String(settings.rate);
    refreshVoices();
    show("edit");
  }

  function saveWords() {
    var list = textToWords($("words-text").value);
    if (!list.length) {
      $("edit-msg").textContent = "⚠️ Aucun mot arabe trouvé. Vérifiez la liste.";
      return false;
    }
    words = list;
    save(KEY_WORDS, words);
    $("words-text").value = wordsToText(words);
    $("edit-msg").textContent = "✅ " + words.length + " mot" + (words.length > 1 ? "s" : "") + " enregistré" + (words.length > 1 ? "s" : "") + ".";
    return true;
  }

  function saveSettings() {
    settings.requireHarakat = $("opt-harakat").checked;
    settings.hamzaTolerant = $("opt-hamza").checked;
    settings.showHarakat = $("opt-show-harakat").checked;
    settings.count = parseInt($("opt-count").value, 10) || 0;
    settings.rate = parseFloat($("opt-rate").value) || 0.8;
    settings.voiceURI = $("opt-voice").value;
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
      if (w.img) o.img = String(w.img);
      return o;
    }) : [];
  }

  function shareLink() {
    if (!saveWords()) return;
    var url = location.href.split("#")[0] + "#liste=" + encodeList(words);
    var done = function () { $("edit-msg").textContent = "🔗 Lien copié ! Envoyez-le : il ouvrira l'app avec cette liste de mots."; };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { prompt("Copiez ce lien :", url); });
    } else {
      prompt("Copiez ce lien :", url);
    }
  }

  function importFromHash() {
    var m = location.hash.match(/liste=([A-Za-z0-9_-]+)/);
    if (!m) return;
    try {
      var list = decodeList(m[1]);
      if (list.length && confirm("Charger la liste partagée (" + list.length + " mots) ? Elle remplacera la liste actuelle.")) {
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
  $("btn-back").onclick = function () { saveSettings(); renderHome(); };
  $("btn-save").onclick = function () { saveWords(); saveSettings(); };
  $("btn-reset").onclick = function () {
    $("words-text").value = wordsToText(window.DEFAULT_WORDS);
    $("edit-msg").textContent = "Liste d'exemple chargée. Cliquez sur « Enregistrer » pour la garder.";
  };
  $("btn-share").onclick = shareLink;
  $("btn-test-voice").onclick = function () {
    saveSettings();
    var list = textToWords($("words-text").value);
    speak(list.length ? list[0].ar : "مَرْحَبًا");
  };
  ["opt-harakat", "opt-hamza", "opt-show-harakat", "opt-count", "opt-rate", "opt-voice"].forEach(function (id) {
    $(id).addEventListener("change", saveSettings);
  });

  buildKeyboard();
  importFromHash();
  refreshVoices();
  renderHome();
})();
