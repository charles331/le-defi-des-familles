# ADR 0019 — Les Six Villes et la Dernière Manche

Statut : accepté

## Contexte

La roue à six branches rappelait un jeu déposé, laissait vide la moitié d'un téléphone tenu
debout, et sa fin (réunir six emblèmes puis tomber juste au centre) traînait : 77 à 131 cartes
selon la simulation, pendant que les autres regardaient. Le propriétaire du projet a choisi, sur
maquettes, un plateau en rectangle avec des villes où l'on entre pour gagner un point, sans nom
de ville, et une finale où tout le monde joue.

## Décision

- **37 cases, six villes** : une à chaque coin, un port et une fête foraine au milieu des grands
  côtés. Debout sur un téléphone, couché sur la tablette : même graphe, deux dessins.
- **On entre dès que le dé suffit**, sans le chiffre exact. On choisit alors une catégorie **pas
  encore gagnée** : bonne réponse, l'emblème est à soi et un fanion reste planté. Une ville ne
  rapporte qu'une fois par joueur (`wonCities`), sans quoi on camperait devant la même.
- **La Dernière Manche** : le premier joueur complet la lance. Tous répondent en même temps, même
  catégorie, chacun à son niveau ; une erreur coûte une vie ; le dernier debout gagne. Après six
  questions, le plus de vies l'emporte, et une égalité continue. Ceux qui tombent tous ensemble
  sont repêchés : une finale sans vainqueur n'en est pas une.
- **Trois vies, quatre pour qui la lance.** Avec une vie par emblème, il gagnait huit finales
  sur dix en simulation ; le tour de table ne servait plus à rien.
- **Sur un seul appareil**, on se le passe, et chaque chrono ne part que quand son joueur ouvre
  sa carte. Les verdicts tombent ensemble.
- **Le décor est une image**, comme le pion (ADR 0018) : deux WebP, exportés de
  `assets-source/plateau/`. Le même export écrit `citiesLayout.ts`, la position de chaque case
  dans l'image. Les couleurs, qui dépendent des catégories de la partie, et les fanions sont
  dessinés par-dessus.
- **Les anciens plateaux restent au choix de l'organisateur**, avec leurs règles et leur fin.

## Révision — Une maquette plutôt qu'un jouet

Premier retour des joueurs : « le plateau n'est pas assez réaliste ». Le décor était rendu en
temps réel (three.js), en aplats de couleur. Il est refait sous Blender, en lancer de rayons :
pierre, brique, tuiles, herbe brin à brin, eau, bois, soleil et ombres douces. Cases, chemins et
règles ne bougent pas.

- **Matières calculées, aucune photo ni modèle récupéré** : rien à créditer ni à licencier.
- **La couleur des cases se multiplie à la pierre** au lieu de la recouvrir : un aplat posé sur un
  décor réaliste se voyait comme un autocollant.
- **Les images pèsent plus lourd**, chargées une fois et gardées un an. Le jeu, lui, ne
  calcule toujours aucune 3D.

## Conséquences

- 18 cartes (médiane) avant la finale en quatre emblèmes, 38 en six.
- La finale est un état à part (`src/server/finale.ts`) : elle ne passe ni par `resolveAnswer` ni
  par le lecteur de carte, et ses verdicts ne se corrigent pas.
- Une retouche du décor se ré-exporte ; déplacer une case à la main dans `citiesLayout.ts` la
  décalerait du dessin.
