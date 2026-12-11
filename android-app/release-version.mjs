// Calcule le numéro de version (semver) et les notes de version à partir des commits,
// selon la convention « Conventional Commits » :
//   feat: …            → nouvelle fonctionnalité  → version mineure  (1.2.0 → 1.3.0)
//   fix: … / perf: …   → correction               → version corrective (1.2.0 → 1.2.1)
//   feat!: … ou « BREAKING CHANGE: » dans le message → version majeure (1.2.0 → 2.0.0)
//   docs:, ci:, chore:, refactor:, style:, test:, build: … → version corrective, rangés dans « Autres changements »
// Les commits qui ne suivent pas la convention comptent comme « Autres changements ».
//
// Point de départ : la plus grande version déjà publiée parmi les tags joignables depuis HEAD
// (v1.2.3, ou les anciens apk-1.0.N). Sans tag : 1.0.0.
//
// Sortie :
// - APP_VERSION (et RELEASE_TAG) dans $GITHUB_ENV pour les étapes suivantes du workflow ;
// - les notes de version dans release-notes.md (et dans le résumé du build) ;
// - un résumé lisible sur la console.
// En dehors d'un push sur main (pull request, lancement manuel), la version reçoit un suffixe
// « -test.<numéro du build> » : ce n'est pas une version publiée.
//
// Essai en local : node android-app/release-version.mjs
import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

// 1. Dernière version publiée
const TAG_RE = /^(?:v|apk-)(\d+)\.(\d+)\.(\d+)$/;
let base = null;
for (const tag of git("tag", "--merged", "HEAD").split("\n").filter(Boolean)) {
  const m = tag.match(TAG_RE);
  if (!m) continue;
  const v = m.slice(1).map(Number);
  if (!base || cmp(v, base.v) > 0) base = { tag, v };
}
function cmp(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

// 2. Changements depuis cette version : on suit seulement la ligne principale (--first-parent),
//    ce qui donne une ligne par pull request (fusion ou « squash ») ou par commit direct sur main.
//    Pour une fusion « Merge pull request #N », c'est le titre de la PR (2e ligne du message) qui compte.
const range = base ? [`${base.tag}..HEAD`] : ["HEAD"];
const raw = git("log", ...range, "--first-parent", "--format=%H%x1f%s%x1f%b%x1e");
const commits = raw.split("\x1e").map((s) => s.trim()).filter(Boolean).map((entry) => {
  let [hash, subject = "", body = ""] = entry.split("\x1f");
  let pr = null;
  const merge = subject.match(/^Merge pull request #(\d+) from /);
  if (merge) {
    pr = merge[1];
    const lines = body.split("\n");
    subject = (lines.shift() || subject).trim();
    body = lines.join("\n");
  } else if (/^Merge [0-9a-f]{40} into [0-9a-f]{40}$/.test(subject) && process.env.PR_TITLE) {
    subject = process.env.PR_TITLE; // build d'une pull request : aperçu avec le titre de la PR
  }
  const squash = subject.match(/^(.*?)\s*\(#(\d+)\)$/);
  if (squash) [, subject, pr] = squash;
  const m = subject.match(/^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/);
  const type = m ? m[1].toLowerCase() : null;
  const breaking = !!(m && m[3]) || /^BREAKING[ -]CHANGE:/m.test(body);
  return { ref: pr ? `#${pr}` : hash.slice(0, 7), type, scope: m ? m[2] : null, text: m ? m[4] : subject, breaking };
});

// 3. Nouvelle version
const [M, m, p] = base ? base.v : [1, 0, 0];
// Ce commit a déjà sa release (build relancé) : on garde le même numéro et on ne republie pas.
const exists = !!base && git("tag", "--points-at", "HEAD").split("\n").includes(base.tag);
let next;
if (!base) next = [1, 0, 0];
else if (exists) next = base.v;
else if (commits.some((c) => c.breaking)) next = [M + 1, 0, 0];
else if (commits.some((c) => c.type === "feat")) next = [M, m + 1, 0];
else next = [M, m, p + 1];
let version = next.join(".");
const published = process.env.GITHUB_EVENT_NAME === "push" && process.env.GITHUB_REF === "refs/heads/main";
if (process.env.GITHUB_ACTIONS && !published) version += `-test.${process.env.GITHUB_RUN_NUMBER || "0"}`;
const tag = `v${version}`;

// 4. Notes de version
const groups = [
  ["⚠️ Changements importants", (c) => c.breaking],
  ["✨ Nouveautés", (c) => !c.breaking && c.type === "feat"],
  ["🐛 Corrections", (c) => !c.breaking && (c.type === "fix" || c.type === "perf")],
  ["🔧 Autres changements", (c) => !c.breaking && !["feat", "fix", "perf"].includes(c.type)],
];
let notes = "";
for (const [title, keep] of groups) {
  const items = commits.filter(keep);
  if (!items.length) continue;
  notes += `## ${title}\n\n`;
  for (const c of items) notes += `- ${c.scope ? `**${c.scope}** : ` : ""}${c.text} (${c.ref})\n`;
  notes += "\n";
}
if (!commits.length) notes += "Aucun changement depuis la version précédente (nouvelle construction).\n\n";
notes += "## 📱 Installer\n\nTélécharger **mes-mots-en-arabe.apk** ci-dessous sur la tablette, puis l'ouvrir pour l'installer. Voir le README (section Android).\n";
const repo = process.env.GITHUB_REPOSITORY;
if (repo && base) {
  notes += `\n**Tous les changements** : ${process.env.GITHUB_SERVER_URL || "https://github.com"}/${repo}/compare/${base.tag}...${tag}\n`;
}

// 5. Sorties
writeFileSync("release-notes.md", notes);
if (process.env.GITHUB_ENV) {
  appendFileSync(process.env.GITHUB_ENV, `APP_VERSION=${version}\nRELEASE_TAG=${tag}\nRELEASE_EXISTS=${exists}\n`);
}
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# Version ${version}\n\n${notes}`);
console.log(`Version précédente : ${base ? base.tag : "(aucune)"} · ${commits.length} changement(s) · ` +
  (exists ? `déjà publiée : ${base.tag}` : `nouvelle version : ${version}`));
console.log(notes);
