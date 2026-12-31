// Noms lisibles des voix arabes. Les appareils donnent des noms techniques, par exemple
// « Microsoft Hamed Online (Natural) - Arabic (Saudi Arabia) » ou « ar-xa-x-arz-local ».
// Ici on en tire un prénom (ou rien), femme / homme, le pays, la qualité et le besoin d'internet.
// Qui est une femme ou un homme : données du projet Readium Speech (licence BSD-3-Clause).
(function () {
  "use strict";

  var FEMALE = ("Amina Laila Salma Rana Sana Noura Layla Iman Mouna Aysha Amal Zariyah Amany Reem Fatima Maryam " + // Microsoft Edge
    "Hoda " +           // Windows
    "Mariam").split(" "); // Apple
  var MALE = ("Ismael Ali Shakir Bassel Taim Fahed Rami Omar Jamal Abdullah Moaz Hamed Laith Hedi Hamdan Saleh " +
    "Naayf " +
    "Majed Maged Tarik").split(" ");
  // Voix Google d'Android et de ChromeOS : ar-xa-x-arc-local, ar-xa-x-arc-network…
  var GOOGLE = { arc: "f", arz: "f", ard: "m", are: "m" };

  function gender(name) {
    if (FEMALE.indexOf(name) >= 0) return "f";
    if (MALE.indexOf(name) >= 0) return "m";
    return "";
  }

  // « ar-SA », « ar_EG » → pays ; « ar », « ar-001 » (arabe standard) et « ar-XA » (Google) n'en ont pas
  function region(lang) {
    var m = /^ar[-_](?:[a-z]{4}[-_])?([a-z]{2})\b/i.exec(lang || "");
    var r = m ? m[1].toUpperCase() : "";
    return r === "XA" ? "" : r;
  }

  // name vide : l'appareil ne donne pas de prénom
  function describe(v) {
    var raw = v.name || "", ids = raw + " " + (v.voiceURI || "");
    var d = { name: "", gender: "", region: region(v.lang), brand: "", good: false, online: v.localService === false, offline: false };
    var m;
    if ((m = /\bar-xa-x-([a-z]{3})-(local|network)\b/i.exec(ids))) {
      d.brand = "Google";
      d.gender = GOOGLE[m[1].toLowerCase()] || "";
      d.online = m[2].toLowerCase() === "network";
      d.offline = !d.online;
    } else if ((m = /^Microsoft\s+(\S+)/i.exec(raw))) {
      d.brand = "Microsoft";
      d.name = m[1];
      d.good = /natural|neural/i.test(raw);
    } else if (/google|\bar-language\b/i.test(ids)) { // « ar-language » : la voix Google de base
      d.brand = "Google";
    } else if (/com\.apple\./i.test(ids) || gender(raw.split(" ")[0])) {
      d.brand = "Apple";
      d.name = raw.replace(/\s*\(.*$/, "").trim();
      d.good = /enhanced|premium|am[ée]lior|verbeterd/i.test(ids); // « Majed (amélioré) »
    } else if (v.voiceURI && raw.slice(-v.voiceURI.length - 3) === " – " + v.voiceURI) {
      // app Android, autre moteur (Samsung…) : langue et pays dans la langue de l'appareil, puis nom interne (tts-shim.js)
    } else if (!/^(arab|العربية|ar\b)/i.test(raw)) {
      d.name = raw; // nom inconnu : tel quel
    }
    if (d.name) d.gender = gender(d.name);
    return d;
  }

  function regionName(code, lang) {
    if (!code) return "";
    try { return new Intl.DisplayNames([lang], { type: "region" }).of(code) || code; } catch (e) { return code; }
  }

  // [{ voice, title, detail }] dans le même ordre. t : traductions de l'interface, lang : « fr » ou « nl »
  function labels(voices, t, lang) {
    var all = voices.map(describe);
    var allGood = all.every(function (d) { return d.good; }); // vrai pour toutes (Edge) : inutile de le dire
    var list = voices.map(function (v, i) {
      var d = all[i];
      var who = d.gender === "f" ? t("voiceF") : d.gender === "m" ? t("voiceM") : "";
      return {
        voice: v,
        title: d.name || who || t("voicePlain"),
        group: d.name ? "" : who + "|" + d.region, // les voix sans prénom qu'il faut numéroter entre elles
        id: (v.voiceURI || v.name || "").replace(/-(local|network)$/i, ""), // la même voix, avec et sans internet
        detail: [d.name && d.gender ? t(d.gender === "f" ? "voiceFemale" : "voiceMale") : "", regionName(d.region, lang), d.name ? "" : d.brand, d.good && !allGood ? t("voiceGood") : "",
          d.online ? t("voiceOnline") : d.offline ? t("voiceOffline") : ""].filter(Boolean).join(" · ")
      };
    });
    // Sans prénom, plusieurs voix auraient le même nom : « Voix de femme 1 », « Voix de femme 2 »
    var ids = {};
    list.forEach(function (x) {
      if (!x.group) return;
      var g = ids[x.group] = ids[x.group] || [];
      if (g.indexOf(x.id) < 0) g.push(x.id);
    });
    Object.keys(ids).forEach(function (k) { ids[k].sort(); }); // numéro stable, quel que soit l'ordre de la liste
    list.forEach(function (x) {
      var g = x.group && ids[x.group];
      if (g && g.length > 1) x.title += " " + (g.indexOf(x.id) + 1);
    });
    return list;
  }

  window.ArVoices = { describe: describe, labels: labels };
})();
