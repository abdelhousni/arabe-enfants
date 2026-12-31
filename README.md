# Mes mots en arabe – quiz et dictée

Petite application web pour aider les enfants à apprendre une liste de mots arabes
(dictée, écriture répétée et quiz). Elle tient en quelques fichiers statiques, sans serveur ni installation.

## Les jeux

| Jeu | Ce que fait l'enfant |
| --- | --- |
| 🎧✍️ **J'écris 3 fois** | Il entend le mot sans le voir et l'écrit 3 fois, comme sur la fiche. Le mot n'apparaît qu'à la vérification (ou avec le bouton d'aide « Voir le mot », compté comme une erreur). |
| 🎧✍️ **Dictée** | Il entend le mot (voix arabe du navigateur) et l'écrit. 2 essais, un indice possible. |
| 🎧👆 **Écoute et choisis** | Il entend le mot et choisit parmi 4 mots arabes. |
| 🖼️👆 **Quel est le mot ?** | Il voit l'image et la traduction, et choisit le mot arabe. |
| 📖👆 **Que veut dire… ?** | Il lit le mot arabe et choisit sa traduction. |
| 🎧🔵👆 **Remets les points** | Il entend le mot, écrit sans ses points (ٮدرٮٮ), et remet les points lettre par lettre (تدريب). |

### Écrire à la main ✍️ ou au clavier ⌨️

Pour « J'écris 3 fois » et la dictée, l'enfant écrit par défaut **à la main sur une ardoise** (doigt, stylet ou souris).
L'ardoise prend toute la place libre de l'écran, avec une ligne de base bien visible ; sur une tablette tournée en largeur,
les boutons passent à côté. Si l'écran tourne pendant l'écriture, le dessin est gardé.
La main posée sur l'écran ne coupe pas le trait. Elle peut laisser une marque (bouton « Annuler ») ; avec un stylet, elle
est presque toujours ignorée.
Quand il a fini, l'app affiche le modèle à côté de son écriture et il indique lui-même (ou avec un parent)
si c'est pareil, lettres et voyelles comprises. Pour « J'écris 3 fois », le bouton **👻 Pointillés** (une aide) affiche le mot
en pointillés pour repasser dessus. Le bouton **⌨️ Clavier** passe au clavier arabe à l'écran, avec correction automatique.

Dans les trois quiz à choix, les mauvaises réponses sont les mots de la liste qui **ressemblent le plus** au bon mot
(même forme, mêmes voyelles, lettres voisines comme ت / ث) : l'enfant doit vraiment lire, pas deviner.
Les mots arabes y sont écrits en grand, pour bien voir les points et les voyelles.

Dans **Remets les points**, l'app demande une lettre à la fois, de droite à gauche : sans point, 1, 2 ou 3 points au-dessus,
1 ou 2 points en dessous. Seules les réponses de la même famille de lettres sont proposées. Les lettres sans point qui ont une
jumelle à points (ح, د, ر, س…) sont demandées aussi. Quand l'enfant se trompe trop, l'app montre la bonne case, il la touche
et continue le mot. Un mot avec deux erreurs ou plus revient à la fin de la partie. Le jeu prend les mots qui ont au moins une
lettre à points, et demande 6 lettres au plus par question. Avec les polices Classique et Ronde, ce jeu utilise les polices
Livre et Simple, où l'on voit mieux chaque lettre sans ses points.

Chaque bonne réponse lance une petite animation tirée au hasard (étoiles, fruits, animaux… qui tombent, s'envolent ou
éclatent). Elle s'arrête dès la question suivante, et ne se lance pas si l'appareil demande de réduire les animations.

À la fin : étoiles, nombre de mots trouvés et liste des mots à revoir (bouton « Revoir mes erreurs »).

## 📈 Suivi des progrès et révision des mots ratés

Chaque mot est une petite plante qui grandit : 🌱 → 🌿 → 🪴 → 🌳 (acquis). C'est la méthode des boîtes de Leitner
(répétition espacée) :

- Écrit juste **du premier coup** en dictée ou dans « J'écris 3 fois », un mot monte d'un niveau, au plus une fois
  par jour, et revient après 1, 2, 4 puis 7 jours. Après 4 jours réussis, il est **acquis** 🌳.
- Un mot **raté** redescend au premier niveau, revient une fois à la fin de la partie, puis dès la partie suivante.
- Réussi **avec de l'aide** (2e essai, « Voir le mot »), il descend d'un niveau.
- Les quiz à choix sont plus faciles : ils ne rendent pas un mot acquis, mais un échec le fait redescendre.
  Un quiz réussi ne change pas la date de révision : on peut faire un quiz avant la dictée.
  Dans « Remets les points », où l'on répond lettre par lettre, une erreur ne fait pas redescendre le mot.

Chaque partie d'écriture commence par les mots à revoir, puis les nouveaux. Un quiz mélange des mots ratés au
dernier quiz (la moitié au plus) et ceux qui n'ont pas été vus depuis le plus longtemps : toute la liste passe, même en
petites parties. L'accueil affiche **« 🔁 N mots à revoir aujourd'hui »**
avec un bouton **Réviser**, et l'écran **📈 Mes progrès** montre chaque mot, son niveau, sa prochaine révision et
son taux de réussite. Les progrès restent dans le navigateur de l'appareil (`localStorage`), comme la liste de mots.

## Langue et thème

En haut de l'écran : **FR / NL** change la langue de l'interface (français ou néerlandais), et le bouton
**🌙 / ☀️** passe en mode nuit ou en mode jour. Au premier lancement, l'app suit la langue et le thème de l'appareil.
Les choix sont retenus dans le navigateur.

## La liste de mots (espace parents)

Bouton **✏️ Mes mots (parents)** sur l'accueil. Un mot par ligne :

```
مَدَارِسُ ; écoles ; scholen ; 🏫
تِلْمِيذٌ ; élève ; leerling ; 🧑‍🎓
```

Format : `mot arabe ; français ; néerlandais ; emoji`. Seul le mot arabe est obligatoire, mais les jeux « image »
et « sens » ont besoin d'une traduction ou d'un emoji. L'app affiche la traduction dans la langue choisie,
ou l'autre si elle manque. L'ancien format `mot arabe ; français ; emoji` reste accepté.

Tous les mots servent à la lecture (quiz). Une ligne qui commence par `*` marque un mot **de dictée** :
seuls ces mots vont dans la dictée, « J'écris 3 fois », la révision et sont cochés d'avance sur la fiche à
imprimer. On peut aussi toucher les pastilles 📖 / ✍️ sous la liste. Si aucun mot n'est marqué, tous vont
en dictée (comme avant).
La liste est enregistrée dans le navigateur. Le bouton **🔗 Copier un lien de partage** crée un lien
qui ouvre l'application avec cette liste (pratique pour l'envoyer à un autre appareil).

La liste par défaut est dans [`words.js`](words.js).

### Réglages

Bouton **⚙️ Réglages** sur l'accueil (ou en bas de « Mes mots »). Ils sont gardés sur l'appareil.

- **Police arabe** : Livre (Noto Naskh Arabic), Classique (Amiri), Simple (Noto Sans Arabic) ou
  Ronde (Baloo Bhaijaan 2). Elle sert partout, aussi pour le modèle de l'ardoise et la fiche à imprimer. Les polices
  sont dans [`fonts/`](fonts), sous licence libre SIL OFL 1.1, et marchent sans internet.
- **Taille de l'arabe dans les quiz** : petite, normale ou grande.
- **Voyelles en couleur** : les voyelles (harakat) dans une autre couleur que les lettres et leurs points, partout où un mot
  est affiché (pas sur les pointillés de l'ardoise, au clavier, ni sur la fiche à imprimer). Désactivé au départ, et pas
  possible avec la police Classique. Le mot الله reste d'une seule couleur.
- **Animation** quand la réponse est juste : oui ou non.
- **Exiger les voyelles (harakat)** pour la dictée (activé par défaut) ; « J'écris 3 fois » les exige toujours.
- Accepter ا pour أ / إ / آ et ه pour ة (pour les plus jeunes).
- Afficher ou non les voyelles dans les quiz, nombre de questions (10 au départ).
- **Vitesse de la voix** : en la changeant, on entend tout de suite le résultat.
- **Voix** : les voix arabes de l'appareil, avec un nom lisible, le pays, « voix de femme » ou « voix d'homme » quand on le
  sait, et si elles ont besoin d'internet ([`voices.js`](voices.js)). ▶️ fait écouter une voix (trois mots de la liste)
  sans la choisir.

## Fiche à imprimer 🖨️

Lien **🖨️ Fiche à imprimer** sur l'accueil (page [`fiche.html`](fiche.html)). Elle fabrique une feuille A4, sur le modèle
de la fiche faite à la main, à partir de la liste de mots : pour chaque mot, le modèle en noir, puis le mot à repasser
(pointillés, gris clair ou contour), puis des cases vides pour l'écrire, sur fond quadrillé. On peut choisir les mots,
le nombre de mots par ligne (2 à 4), le nombre de lignes vides et afficher ou non l'image et la traduction.
Le bouton **🖨️ Imprimer** ouvre la fenêtre d'impression du navigateur (choisir A4, ou « Enregistrer en PDF »).

Dans l'application Android, la WebView ne sait pas imprimer : le bouton devient
**🌐 Ouvrir dans le navigateur pour imprimer**, qui ouvre la même fiche, avec les mots choisis, sur le site
(il faut donc internet), d'où on peut imprimer ou enregistrer en PDF.

## Voix arabe

La dictée utilise la synthèse vocale de l'appareil (langue `ar`). Sans voix arabe ni enregistrement, un message le dit
dans le jeu, et la dictée montre l'image et la traduction à la place du son. Si l'application signale qu'aucune voix arabe
n'est trouvée :

- **Windows** : ouvrir l'app dans **Microsoft Edge**, qui fournit des voix arabes « naturelles » (connexion
  internet nécessaire). Chrome sur Windows n'a pas de voix arabe. Autre possibilité : Paramètres Windows ›
  Heure et langue › Voix › Ajouter des voix › Arabe.
- **Android** : Paramètres › Accessibilité › Synthèse vocale (Text-to-speech) › choisir le moteur **Google**
  › Installer les données vocales › **Arabe**. Sur les Samsung, remplacer le moteur Samsung par celui de Google.
- **iPhone / iPad** : la voix arabe est incluse.

### 🎙️ Ma voix (enregistrements)

Dans **Mes mots**, la section **Ma voix** permet au parent de s'enregistrer en lisant chaque mot.
L'enregistrement est joué à la place de la synthèse vocale : il marche sans voix arabe installée et donne
la bonne prononciation avec toutes les voyelles (la synthèse lit souvent mal les terminaisons comme ـٌ).
Les enregistrements restent dans le navigateur de l'appareil (IndexedDB) : il faut les faire sur l'appareil
de l'enfant. Le micro doit être autorisé, ce qui demande une adresse en `https` (GitHub Pages convient).

## Numéro de version

La version s'affiche en bas de l'accueil et de l'espace parents :

- **Application Android** : « Version 1.1.0 (Android) du 11 décembre 2026 · a1b2c3d ». C'est le même numéro que
  la release `v1.1.0` dans « Releases ».
- **Site web** : « Version web du 11 décembre 2026 · a1b2c3d », avec la date de publication.

Les 7 caractères à la fin identifient le commit publié, ce qui permet de comparer le site et l'APK. Le fichier
`version.json` est rempli automatiquement : par GitHub Pages (Jekyll) pour le site, et par
`android-app/build-www.mjs` pour l'APK. Il ne faut pas le modifier à la main.

### Releases : numéro semver et notes de version automatiques

Chaque modification de `main` publie une release **vX.Y.Z** ([semver](https://semver.org/lang/fr/)) avec des notes
de version en français, calculées à partir des messages de commit par `android-app/release-version.mjs`.
Les messages suivent la convention [Conventional Commits](https://www.conventionalcommits.org/fr/) :

| Début du message | Sens | Effet sur la version | Rubrique des notes |
|---|---|---|---|
| `feat: …` | nouvelle fonctionnalité | 1.2.3 → **1.3.0** | ✨ Nouveautés |
| `fix: …` (ou `perf: …`) | correction | 1.2.3 → **1.2.4** | 🐛 Corrections |
| `feat!: …`, ou `BREAKING CHANGE: …` dans le texte | changement qui casse l'existant | 1.2.3 → **2.0.0** | ⚠️ Changements importants |
| `docs:`, `style:`, `refactor:`, `test:`, `build:`, `ci:`, `chore:` | le reste | 1.2.3 → **1.2.4** | 🔧 Autres changements |

On peut préciser la partie concernée entre parenthèses, elle apparaît en gras dans les notes. Exemples :

```
feat(dictée): rejouer le mot avec la touche Espace
fix(ardoise): le trait ne se décale plus sur tablette
docs: expliquer l'installation de la voix arabe
```

Bon à savoir :

- **C'est le titre de la pull request qui compte** : une PR = une ligne dans les notes, qu'elle soit fusionnée
  (« Merge pull request ») ou « squashée ». Les commits à l'intérieur de la PR n'apparaissent pas.
  Le build d'une PR affiche, dans l'onglet Actions (résumé du build), la version et les notes qu'elle donnerait.
- Un message qui ne suit pas la convention n'est pas bloquant : il compte comme correction et va dans
  « Autres changements ».
- Si plusieurs PR sont fusionnées avant la fin d'un build, la release suivante les regroupe toutes.
- Relancer le build d'un commit déjà publié ne crée pas de nouvelle release.
- La numérotation reprend après la dernière release `apk-1.0.N` : la prochaine nouveauté donnera **v1.1.0**.
- Le site web garde « Version web du … · commit » : GitHub Pages publie le site avant que la release existe.

## Lancer l'application

- En local : ouvrir `index.html` dans le navigateur.
- En ligne : activer GitHub Pages (Settings → Pages → branche `main`, dossier `/`).
  Pour un dépôt privé, GitHub Pages demande un compte payant ; sinon Netlify ou Cloudflare Pages
  hébergent ces fichiers gratuitement.

## Application Android (APK, sans Play Store)

Le site reste en ligne comme avant. En plus, GitHub construit automatiquement une application Android
à chaque modification de `main` (workflow [`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml)).
L'app contient tous les fichiers : elle marche **sans internet** (sauf les polices des
textes en français et en néerlandais, Roboto et Fredoka, remplacées hors ligne par celle de la tablette).

### Installer sur la tablette

1. Sur la tablette, ouvrir ce lien dans Chrome :
   **https://github.com/abdelhousni/arabe-enfants/releases/latest/download/mes-mots-en-arabe.apk**
2. Une fois téléchargé, toucher le fichier (notification ou dossier « Téléchargements »).
3. Android demande d'**autoriser l'installation d'applications inconnues** pour Chrome (ou « Fichiers ») :
   ouvrir les réglages proposés, activer « Autoriser cette source », puis revenir et toucher **Installer**.
4. Si Google Play Protect affiche un avertissement (« application inconnue »), choisir
   **Plus de détails → Installer quand même**. C'est normal pour une app qui ne vient pas du Play Store.

L'icône orange « عَ » **Mes mots en arabe** apparaît dans les applications.

**Mettre à jour** : refaire la même chose avec le même lien. L'app se met à jour sans perdre la liste de mots,
les réglages ni les enregistrements « Ma voix ».

### Voix et micro dans l'app

- La voix arabe utilise le moteur de synthèse vocale d'Android. S'il n'y a pas de voix arabe : Réglages Android →
  Accessibilité (ou Système → Langues) → Synthèse vocale → moteur Google → Installer les données vocales → Arabe.
- « Ma voix » demande l'accès au micro la première fois : toucher **Autoriser**.

### Pour les curieux

L'app est faite avec [Capacitor](https://capacitorjs.com/) : `android-app/build-www.mjs` copie le site dans `www/`
en ajoutant `android-app/tts-shim.js` (qui branche la voix d'Android), puis `android-app/patch-android.mjs`
ajoute la permission micro, l'icône et le numéro de version. Les fichiers du site ne sont pas modifiés.
La clé de signature `android-app/debug.keystore` est commune à tous les builds, pour que les mises à jour s'installent
par-dessus l'ancienne version.

### À faire plus tard : sortir la clé de signature du dépôt 🔐

Aujourd'hui `android-app/debug.keystore` est dans le dépôt, qui est public : n'importe qui pourrait signer une app
qui se ferait passer pour celle-ci et s'installerait par-dessus. Pour la mettre dans un **secret GitHub** :

1. **Choisir la clé.**
   - *Garder la clé actuelle* (le plus simple, aucune réinstallation) : elle reste lisible dans l'historique Git,
     donc la protection est partielle.
   - *Créer une nouvelle clé* (vraiment sûr) : il faudra **désinstaller puis réinstaller l'app une seule fois**
     sur la tablette (la liste de mots et les enregistrements « Ma voix » seront perdus : copier d'abord la liste
     avec 🔗 « Copier un lien de partage »). Commande (Java installé), mêmes nom et mots de passe que la clé de debug :
     ```
     keytool -genkeypair -v -keystore nouvelle.keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
     ```
2. **Encoder la clé en texte** (base64) :
   - Linux : `base64 -w0 android-app/debug.keystore > cle.txt`
   - macOS : `base64 -i android-app/debug.keystore -o cle.txt`
   - Windows (PowerShell) : `[Convert]::ToBase64String([IO.File]::ReadAllBytes("android-app\debug.keystore")) > cle.txt`
3. **Créer le secret** : sur GitHub, *Settings → Secrets and variables → Actions → New repository secret*,
   nom `ANDROID_KEYSTORE_BASE64`, valeur : le contenu de `cle.txt`. Puis supprimer `cle.txt`.
4. **Changer le workflow** [`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml), étape
   « Construire l'APK » : remplacer la ligne `cp android-app/debug.keystore ~/.android/debug.keystore` par
   ```yaml
          echo "$ANDROID_KEYSTORE_BASE64" | base64 -d > ~/.android/debug.keystore
   ```
   et ajouter à cette étape :
   ```yaml
        env:
          ANDROID_KEYSTORE_BASE64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
   ```
5. **Retirer la clé du dépôt** : `git rm android-app/debug.keystore`, puis commit.

Remarque : les secrets ne sont pas transmis aux builds des pull requests venant d'un fork ; pour les pull requests
du dépôt lui-même, tout continue de marcher.
