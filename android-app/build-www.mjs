// Copie les fichiers du site dans www/ pour l'application Android.
// Le site lui-même (index.html, app.js, ...) n'est pas modifié : seule la copie
// dans www/ reçoit deux scripts en plus (Capacitor + voix arabe native).
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(root, "www");

rmSync(out, { recursive: true, force: true });
mkdirSync(out);

// Tous les fichiers web à la racine du dépôt (html, js, css, images, sons)
const webExt = /\.(html|js|css|png|jpe?g|svg|webp|gif|ico|mp3|ogg|wav|json|woff2?)$/i;
const skip = new Set(["package.json", "package-lock.json", "capacitor.config.json"]);
for (const name of readdirSync(root, { withFileTypes: true })) {
  if (!name.isFile() || skip.has(name.name) || !webExt.test(name.name)) continue;
  cpSync(join(root, name.name), join(out, name.name));
}

cpSync(join(root, "fonts"), join(out, "fonts"), { recursive: true }); // polices arabes, pour marcher sans internet

// Capacitor (registerPlugin) et la voix arabe native d'Android
cpSync(join(root, "node_modules/@capacitor/core/dist/capacitor.js"), join(out, "capacitor.js"));
cpSync(join(here, "tts-shim.js"), join(out, "tts-shim.js"));

// Ces deux scripts doivent passer avant ceux de l'app (app.js lit speechSynthesis au chargement)
const indexPath = join(out, "index.html");
let html = readFileSync(indexPath, "utf8");
const firstScript = html.search(/<script\s+src=/i);
if (firstScript < 0) throw new Error("index.html : aucun <script src=...> trouvé");
const inject = '<script src="capacitor.js"></script>\n  <script src="tts-shim.js"></script>\n  ';
html = html.slice(0, firstScript) + inject + html.slice(firstScript);
writeFileSync(indexPath, html);

// Numéro de version affiché dans l'app : le même que celui de la release (calculé par release-version.mjs)
const run = process.env.GITHUB_RUN_NUMBER;
const now = new Date();
const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
writeFileSync(join(out, "version.json"), JSON.stringify({
  platform: "android",
  version: process.env.APP_VERSION || (run ? "1.0." + run : "dev"),
  commit: process.env.GITHUB_SHA || "",
  date: today
}));

console.log("www/ prêt :", readdirSync(out).join(", "));
