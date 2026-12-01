# Contribuer à Statecraft

Le jeu est un site statique : HTML, CSS et JavaScript, sans étape de build. Un fork se lance avec un serveur de fichiers.

```bash
python3 -m http.server
```

Puis ouvrir `http://127.0.0.1:8000`. Les tests du moteur :

```bash
node test/journal-headless.js
node test/regime-headless.js
node test/carriere-headless.js
```

## Noms

Seuls les **candidats à la présidentielle française** perdent la dernière lettre (Le Pe, Mélencho, Philipp, Atta, Retaillea, Glucksman, Lisnar). Les autres personnalités gardent leur nom complet. Un personnage créé par le joueur garde le nom saisi. Ne pas inventer un fait d'actualité : s'il n'est pas déjà dans `data/actu.json` avec sa source, il n'entre pas.

## Ajouter un événement réel

1. Ouvrir `data/actu.json`.
2. Ajouter un objet avec `id`, `date` (`AAAA-MM-JJ`), `evenement`, `resume`, `propositions` (liste), `source`.
3. Optionnel : `biais` (points d'intention, règle du jeu, pas un sondage), `effet` (indicateurs immédiats), `differe` (échéances), `important`.
4. Si le fait déplace un chiffre déjà utilisé ailleurs (Smic, PLFSS), garder la même clé `cleUnique` pour ne pas compter deux fois.
5. Augmenter le nom du cache dans `sw.js` (`simfr-v27` → `simfr-v28`) pour que les joueurs reçoivent le fichier.

## Ajouter ou corriger une réforme

Les mesures de programme sont dans `data/programmes.js`, par pays. Chaque mesure a :

- `titre`, `propose`, `cout`, `source`
- `faisable` : `verdict` (`Faisable`, `Difficile`, `Bloqué` ou `Infaisable`), puis `budget`, `constitution`, `europe`, `marches`, `majorite`, `pourquoi`
- `immediat` et `differe` si le joueur peut l'appliquer

Un coût non publié se dit tel. On ne recopie pas un chiffrage d'un autre texte.

## Corriger un chiffre

Le tableau `sources` du pays (`data/fr.js`, etc.) porte la source à côté du chiffre. Remplacer le nombre **et** la source. Distinguer un arrêté (INSEE, loi, Banque de France) d'un ordre de grandeur de scénario. Les recettes, dépenses et la balance commerciale de départ sont des ordres de grandeur : le dire dans la source.

## Ajouter un pays

1. Copier `data/fr.js` vers `data/xx.js` (`xx` = code court).
2. Remplir `COUNTRIES.xx` : `eco`, `recettes`, `depenses`, `taux`, `politique.assemblee`, `election`, `regles`, `sources`.
3. Ajouter une ligne dans `data/carriere.js` (`figures` et `ordre`).
4. Dans `index.html`, ajouter `<script src="data/xx.js"></script>` **avant** `moteur.js`.
5. Ajouter `data/xx.js` à la liste `F` de `sw.js`, et changer le nom du cache.
6. Les effets de temps passent par `app.js` (`pasMacro`, `voter`). Le pays n'a pas besoin de son propre moteur.

## Architecture

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page, navigation, barre de temps |
| `style.css` | Mise en page, mobile compris |
| `moteur.js` | Spread, commerce, diagnostic institutionnel, bilan, dilemmes |
| `app.js` | Partie, temps, votes, écran |
| `data/*.js` | Pays, programmes, personnages |
| `data/actu.json` | Faits datés |
| `sw.js` | Cache de la PWA |

Le déploiement actuel est un site statique Render, sans build, depuis la branche par défaut. `render.yaml` décrit le même type de service pour un fork.
