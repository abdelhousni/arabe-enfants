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

### Écrire à la main ✍️ ou au clavier ⌨️

Pour « J'écris 3 fois » et la dictée, l'enfant écrit par défaut **à la main sur une ardoise** (doigt, stylet ou souris).
Quand il a fini, l'app affiche le modèle à côté de son écriture et il indique lui-même (ou avec un parent)
si c'est pareil, lettres et voyelles comprises. Pour « J'écris 3 fois », le bouton **👻 Pointillés** (une aide) affiche le mot
en pointillés pour repasser dessus. Le bouton **⌨️ Clavier** passe au clavier arabe à l'écran, avec correction automatique.

À la fin : étoiles, score et liste des mots à revoir (bouton « Revoir mes erreurs »).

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
La liste est enregistrée dans le navigateur. Le bouton **🔗 Copier un lien de partage** crée un lien
qui ouvre l'application avec cette liste (pratique pour l'envoyer à un autre appareil).

La liste par défaut est dans [`words.js`](words.js).

### Réglages

- **Exiger les voyelles (harakat)** pour la dictée (activé par défaut) ; « J'écris 3 fois » les exige toujours.
- Accepter ا pour أ / إ / آ et ه pour ة (pour les plus jeunes).
- Afficher ou non les voyelles dans les quiz, nombre de questions, vitesse et choix de la voix.

## Voix arabe

La dictée utilise la synthèse vocale du navigateur (langue `ar`). Elle marche directement dans Chrome / Edge
et sur Android, iPhone et iPad. Si l'application signale qu'aucune voix arabe n'est trouvée, installez une voix
arabe dans les réglages de synthèse vocale de l'appareil.

## Lancer l'application

- En local : ouvrir `index.html` dans le navigateur.
- En ligne : activer GitHub Pages (Settings → Pages → branche `main`, dossier `/`).
  Pour un dépôt privé, GitHub Pages demande un compte payant ; sinon Netlify ou Cloudflare Pages
  hébergent ces fichiers gratuitement.

## Application Android (APK, sans Play Store)

Le site reste en ligne comme avant. En plus, GitHub construit automatiquement une application Android
à chaque modification de `main` (workflow [`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml)).
L'app contient tous les fichiers : elle marche **sans internet** (sauf la police Google, remplacée hors ligne par
la police arabe de la tablette).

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

### À faire plus tard : mettre la clé de signature dans un secret GitHub

Aujourd'hui, la clé qui signe l'APK (`android-app/debug.keystore`) est dans le dépôt, qui est public.
Quelqu'un pourrait donc signer une fausse app « Mes mots en arabe » (il faudrait encore vous la faire installer).
Pour l'éviter, on range la clé dans un **secret GitHub**, que seul le workflow peut lire.

**1. Créer une nouvelle clé** (l'ancienne est déjà visible dans l'historique Git, la cacher ne suffit pas).
Sur un ordinateur avec Java (ou Android Studio) :

```sh
keytool -genkeypair -keystore nouvelle.keystore -storepass android -alias androiddebugkey -keypass android \
  -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Mes mots en arabe"
base64 -w0 nouvelle.keystore > nouvelle.keystore.txt    # sur Mac : base64 -i nouvelle.keystore -o nouvelle.keystore.txt
```

Gardez `nouvelle.keystore` en lieu sûr (sans elle, impossible de publier des mises à jour installables par-dessus).
Le mot de passe reste `android` : c'est le fichier, gardé secret, qui protège la signature.

**2. Ajouter le secret sur GitHub** : dépôt → **Settings → Secrets and variables → Actions → New repository secret**.
Nom : `ANDROID_KEYSTORE_B64`, valeur : tout le contenu de `nouvelle.keystore.txt`.

**3. Changer le workflow** `.github/workflows/android-apk.yml`, étape « Construire l'APK » :

```yaml
      - name: Construire l'APK
        env:
          ANDROID_KEYSTORE_B64: ${{ secrets.ANDROID_KEYSTORE_B64 }}
        run: |
          mkdir -p ~/.android
          echo "$ANDROID_KEYSTORE_B64" | base64 -d > ~/.android/debug.keystore
          cd android
          ...
```

(remplace la ligne `cp android-app/debug.keystore ~/.android/debug.keystore`).

**4. Supprimer** `android-app/debug.keystore` du dépôt, et retirer la phrase sur cette clé dans « Pour les curieux ».

**5. Sur la tablette** : comme la signature change, Android refuse la mise à jour par-dessus.
Il faut **désinstaller l'app une fois**, puis installer la nouvelle version.
Attention, la désinstallation efface ce qui est rangé dans l'app : liste de mots personnalisée, réglages
et enregistrements « Ma voix ». Pensez à recopier la liste (bouton « 🔗 Copier un lien de partage ») avant.
Ensuite, les mises à jour s'installent de nouveau par-dessus, comme avant.
