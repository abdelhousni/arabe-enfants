// Ajuste le projet Android généré par « npx cap add android » :
// permission micro (pour « Ma voix »), icône de l'app et numéro de version.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, "..", "android", "app");

// 1. Permissions : micro pour enregistrer les mots
const manifestPath = join(app, "src/main/AndroidManifest.xml");
let manifest = readFileSync(manifestPath, "utf8");
const perms = [
  "android.permission.RECORD_AUDIO",
  "android.permission.MODIFY_AUDIO_SETTINGS",
];
for (const p of perms) {
  if (!manifest.includes(`"${p}"`)) {
    manifest = manifest.replace("</manifest>", `    <uses-permission android:name="${p}" />\n</manifest>`);
  }
}
writeFileSync(manifestPath, manifest);

// 2. Icône : nos PNG remplacent le logo Capacitor (on retire les icônes adaptatives par défaut)
const res = join(app, "src/main/res");
rmSync(join(res, "mipmap-anydpi-v26"), { recursive: true, force: true });
cpSync(join(here, "res"), res, { recursive: true });

// 3. Écran de démarrage : fond crème de l'app au lieu du logo Capacitor
const stylesPath = join(res, "values/styles.xml");
let styles = readFileSync(stylesPath, "utf8");
styles = styles.replace(
  '<item name="android:background">@drawable/splash</item>',
  '<item name="android:background">#fff8ec</item>\n        <item name="windowSplashScreenBackground">#fff8ec</item>'
);
writeFileSync(stylesPath, styles);

// 4. Version : chaque build GitHub a un numéro plus grand, pour pouvoir mettre à jour l'app
const build = parseInt(process.env.GITHUB_RUN_NUMBER || "1", 10);
const gradlePath = join(app, "build.gradle");
let gradle = readFileSync(gradlePath, "utf8");
gradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${build}`)
  .replace(/versionName\s+"[^"]*"/, `versionName "1.0.${build}"`);
writeFileSync(gradlePath, gradle);

if (!existsSync(join(res, "mipmap-xxxhdpi/ic_launcher.png"))) throw new Error("icône manquante");
console.log(`Projet Android ajusté (version 1.0.${build}).`);
