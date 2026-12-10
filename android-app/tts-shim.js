/*
 * Voix arabe dans l'application Android.
 *
 * La WebView d'Android ne sait pas parler (speechSynthesis y est absent ou muet).
 * Ce petit script, ajouté seulement dans l'APK, remplace window.speechSynthesis
 * par le moteur de synthèse vocale d'Android (plugin @capacitor-community/text-to-speech),
 * pour que app.js fonctionne sans modification.
 */
(function () {
  "use strict";
  var cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
  var reg = (window.capacitorExports && window.capacitorExports.registerPlugin) || cap.registerPlugin;
  if (!reg) return;
  var TTS = reg("TextToSpeech");

  var voices = [];   // même forme que SpeechSynthesisVoice : name, lang, voiceURI, localService, default
  var synth = {
    onvoiceschanged: null,
    speaking: false,
    pending: false,
    paused: false,
    getVoices: function () { return voices.slice(); },
    cancel: function () {
      synth.speaking = false;
      TTS.stop().catch(function () {});
    },
    pause: function () {},
    resume: function () {},
    speak: function (u) {
      var opts = { text: String(u.text || ""), lang: u.lang || "ar-SA", rate: u.rate || 1, pitch: u.pitch || 1, volume: u.volume == null ? 1 : u.volume };
      if (u.voice) {
        var i = voices.indexOf(u.voice);
        if (i < 0) {
          for (var k = 0; k < voices.length; k++) if (voices[k].voiceURI === u.voice.voiceURI) { i = k; break; }
        }
        if (i >= 0) { opts.voice = voices[i]._index; opts.lang = voices[i].lang; }
      }
      synth.speaking = true;
      if (typeof u.onstart === "function") { try { u.onstart({ utterance: u }); } catch (e) {} }
      TTS.speak(opts).then(function () {
        synth.speaking = false;
        if (typeof u.onend === "function") u.onend({ utterance: u });
      }, function (err) {
        synth.speaking = false;
        if (typeof u.onerror === "function") u.onerror({ utterance: u, error: String(err && err.message || err) });
      });
    },
    addEventListener: function (type, fn) { if (type === "voiceschanged") synth.onvoiceschanged = fn; },
    removeEventListener: function () {}
  };

  function Utterance(text) {
    this.text = text == null ? "" : String(text);
    this.lang = "";
    this.voice = null;
    this.rate = 1;
    this.pitch = 1;
    this.volume = 1;
    this.onstart = this.onend = this.onerror = null;
  }

  try { Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true, writable: true }); }
  catch (e) { window.speechSynthesis = synth; }
  window.SpeechSynthesisUtterance = Utterance;

  function loadVoices() {
    return TTS.getSupportedVoices().then(function (r) {
      voices = (r.voices || []).map(function (v, i) {
        // Le plugin nomme les voix « Arabic Saudi Arabia » ; on ajoute le nom interne pour les distinguer
        return {
          name: v.name + (/network/i.test(v.voiceURI) ? " (en ligne)" : "") + " – " + v.voiceURI,
          lang: v.lang,
          voiceURI: v.voiceURI,
          localService: v.localService,
          "default": false,
          _index: i
        };
      });
      // Les voix hors ligne d'abord : elles marchent sans internet
      voices.sort(function (a, b) { return (b.localService ? 1 : 0) - (a.localService ? 1 : 0); });
      if (typeof synth.onvoiceschanged === "function") synth.onvoiceschanged({});
    }).catch(function () {});
  }

  // Le moteur Android met parfois un moment à démarrer : on réessaie quelques fois
  var tries = 0;
  function poll() {
    loadVoices().then(function () {
      var hasAr = voices.some(function (v) { return /^ar(\b|[-_])/i.test(v.lang); });
      if (!hasAr && ++tries < 5) setTimeout(poll, 1500);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", poll);
  else poll();
  document.addEventListener("resume", loadVoices); // retour dans l'app (ex. après installation d'une voix)
})();
