# Statecraft — Élysée : Pouvoir & Chaos

Simulateur politique jouable tout de suite, sans compte et sans installation. Vous prenez un pays, un personnage réel ou le vôtre, et le temps avance d'une semaine, d'un mois ou d'un an. Le budget, la rue, les marchés et les institutions répondent.

**Jouer :** [https://simulateur-politique-france.onrender.com](https://simulateur-politique-france.onrender.com)

Licence [MIT](LICENSE).

![Accueil sur ordinateur](images/accueil-desktop.png)

Sur téléphone, la navigation principale est en bas. Les outils (sauver, partager, installer) s'ouvrent sur demande, pour laisser la place aux pas de temps.

![Accueil sur téléphone](images/accueil-mobile.png)

![Choix du personnage](images/personnage.png)

![Tableau de bord](images/tableau-desktop.png)

L'hémicycle suit les effectifs des groupes. Le trait doré marque la majorité absolue (289 à l'Assemblée). Sur un texte, les sièges passent au pour, au contre, à l'abstention ou à la censure.

![Hémicycle](images/hemicycle-desktop.png)

![Courbes du mandat sur téléphone](images/courbes-mobile.png)

![Une décision sur téléphone](images/decision-mobile.png)

![Bilan partageable](images/bilan-desktop.png)

## Jouer

- **Mandat complet** ouvre la France et le choix du personnage. La partie continue jusqu'à l'élection, ou jusqu'à ce que vous arrêtiez.
- **Partie rapide** dure un an, puis propose un bilan.
- **Défis** : ramener le déficit à 3 % du PIB, calmer la rue, tenir le spread, survivre à trois 49.3.
- **Continuer** reprend la partie enregistrée dans ce navigateur (sauvegarde automatique).
- **Personnage** : une personnalité, ou un nom, un parti et un programme créés. **Commencer au pouvoir**, ou **partir de zéro** : meetings, débat, levée de fonds, sondages, puis un scrutin.
- **Parlement** : hémicycle, et, après une dissolution, une campagne de quatre semaines qui recompose vraiment les groupes.
- **Régime** : article 16 (les conditions sont dites), RIC ou votations, VIe République avec une constituante dont les choix changent le vote et peuvent abolir le 49.3.
- **Retraites** : âge, annuités, cotisations, capitalisation, et le solde du régime à 1, 5 et 10 ans.
- **Une** : la manchette suit la crise, le 49.3, la réforme ou la censure, et se partage.
- Au premier tableau de bord, une prise en main en quatre étapes explique le temps, les décisions, les programmes et l'actu. Elle ne revient pas.

Les chiffres de départ ont une source, dans l'onglet Sources. Une estimation est écrite comme telle. Chaque décision affiche ce qui est faisable, difficile ou bloqué : Assemblée (289 voix), Sénat et CMP, 49.3, article 47, Constitution, droit de l'UE.

Seuls les candidats à la présidentielle française perdent la dernière lettre. Les autres personnalités gardent leur nom.

## Installer et partager

**Installer** utilise l'installation du navigateur (Android, ordinateur). Sur iPhone : Partager, puis Sur l'écran d'accueil. **Partager** envoie le lien, ou le copie. Le bilan (note sur 20, titre de mandat, chiffres) a son bouton Partager.

Un avis : [ouvrir une issue](https://github.com/sylvainmucci-rgb/simulateur-politique-france/issues/new).

## En local

Aucune dépendance à installer.

```bash
git clone https://github.com/sylvainmucci-rgb/simulateur-politique-france.git
cd simulateur-politique-france
python3 -m http.server
```

Ouvrir `http://127.0.0.1:8000`. Sans `?pays=`, l'accueil demande le pays. `?pays=fr` ouvre la France. Les autres codes : `us`, `gb`, `ir`, `il`, `cn`, `ru`, `de`, `br`, `in`, `it`, `jp`, `ca`, `mx`, `es`, `tr`.

Vérifier le moteur :

```bash
node test/journal-headless.js
node test/regime-headless.js
node test/carriere-headless.js
```

## Données et contribution

| Dossier / fichier | Contenu |
| --- | --- |
| `data/fr.js` (et les autres `data/xx.js`) | Agrégats, budget, règles, Parlement, sources |
| `data/programmes.js` | Mesures sourcées et leur faisabilité |
| `data/carriere.js` | Personnages jouables |
| `data/actu.json` | Faits datés |
| `moteur.js` | Spread, balance, diagnostic, dilemmes, note de mandat |
| `app.js` | Partie, temps, votes, écrans |

Le pas interne dure au plus une semaine. Une décision a un effet immédiat et des échéances (semaines, parfois un an). Le détail pour ajouter un événement, une réforme, un pays ou une source est dans [CONTRIBUTING.md](CONTRIBUTING.md).

## Hébergement

Le jeu en ligne est un site statique [Render](https://render.com), sans build, publié depuis la branche par défaut. `render.yaml` décrit le même service pour un fork (fichiers à la racine, en-têtes `no-cache` sur `index.html` et `sw.js` pour ne pas figer une vieille version). Synchroniser ce Blueprint crée un **nouveau** service : il ne remplace pas celui déjà configuré dans le tableau de bord.
