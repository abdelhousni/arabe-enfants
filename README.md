# Mes mots en arabe – quiz et dictée

Petite application web pour aider les enfants à apprendre une liste de mots arabes
(dictée, recopie et quiz). Elle tient en quelques fichiers statiques, sans serveur ni installation.

## Les jeux

| Jeu | Ce que fait l'enfant |
| --- | --- |
| 👀✍️ **Je recopie** | Il voit le mot modèle (avec ses voyelles), l'entend, et le recopie 3 fois avec le clavier arabe, comme sur la fiche. |
| 🎧✍️ **Dictée** | Il entend le mot (voix arabe du navigateur) et l'écrit. 2 essais, un indice possible. |
| 🎧👆 **Écoute et choisis** | Il entend le mot et choisit parmi 4 mots arabes. |
| 🖼️👆 **Quel est le mot ?** | Il voit l'image et la traduction, et choisit le mot arabe. |
| 📖👆 **Que veut dire… ?** | Il lit le mot arabe et choisit sa traduction. |

### Écrire à la main ✍️ ou au clavier ⌨️

Pour la recopie et la dictée, l'enfant écrit par défaut **à la main sur une ardoise** (doigt, stylet ou souris).
Quand il a fini, l'app affiche le modèle à côté de son écriture et il indique lui-même (ou avec un parent)
si c'est pareil, lettres et voyelles comprises. Pour la recopie, le bouton **👻 Pointillés** affiche le mot
en pointillés pour repasser dessus. Le bouton **⌨️ Clavier** passe au clavier arabe à l'écran, avec correction automatique.

À la fin : étoiles, score et liste des mots à revoir (bouton « Revoir mes erreurs »).

## La liste de mots (espace parents)

Bouton **✏️ Mes mots (parents)** sur l'accueil. Un mot par ligne :

```
مَدَارِسُ ; écoles ; 🏫
تِلْمِيذٌ ; élève ; 🧑‍🎓
```

La traduction et l'emoji sont facultatifs (mais nécessaires pour les jeux « image » et « sens »).
La liste est enregistrée dans le navigateur. Le bouton **🔗 Copier un lien de partage** crée un lien
qui ouvre l'application avec cette liste (pratique pour l'envoyer à un autre appareil).

La liste par défaut est dans [`words.js`](words.js).

### Réglages

- **Exiger les voyelles (harakat)** pour la dictée (activé par défaut) ; la recopie les exige toujours.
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
