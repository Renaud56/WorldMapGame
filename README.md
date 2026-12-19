# Atlas Junior

Jeu de géographie en français pour ordinateur. Aucune base de données ni connexion Internet n’est nécessaire une fois les fichiers téléchargés.

Le navigateur conserve une partie en cours distincte pour chaque grand mode, afin de pouvoir revenir au jeu après un changement de mode.

## Lancer le jeu

Ouvrez simplement `index.html` dans un navigateur moderne, puis utilisez le bouton plein écran.

Sur mobile, servez les fichiers via un serveur web HTTPS (GitHub Pages par exemple), puis utilisez l’option « Ajouter à l’écran d’accueil » du navigateur. L’application dispose alors de sa propre icône et peut être utilisée hors connexion après la première visite.

## Modifier et reconstruire

```bash
npm install
npm run build
```

Le fichier compilé est écrit dans `dist/app.js`.

## Modes

- **Continents & océans** : 7 continents et 5 océans, avec les noms au survol et sur les océans masquables.
- **Centrage** : la carte peut être centrée sur le pays choisi via un menu simple, avec la France par défaut et le réglage mémorisé localement.
- **Pays et capitales** : jouer sur un continent ou sur la carte entière. Le nom au survol est réglable et chaque réponse trouvée reste étiquetée sur la carte.
- **France** : les 13 régions, les 96 départements métropolitains, leurs numéros ou leurs chefs-lieux à retrouver. Les étiquettes d’aide sont réglables selon le mode.

Les micro-États trop petits pour apparaître dans une carte mondiale à cette échelle ne sont pas proposés.

Les contours administratifs français proviennent du projet [france-geojson](https://github.com/gregoiredavid/france-geojson) de Grégoire David.
