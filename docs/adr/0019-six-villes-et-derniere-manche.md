# ADR 0019 — Les Six Villes et la Dernière Manche

Statut : accepté

## Contexte

La roue à six branches rappelait un jeu déposé, laissait vide la moitié d'un téléphone tenu
debout, et sa fin (réunir six emblèmes puis tomber juste au centre) traînait : 77 à 131 cartes
selon la simulation, pendant que les autres regardaient. Le propriétaire du projet a choisi, sur
maquettes, un plateau en rectangle avec des villes où l'on entre pour gagner un point, sans nom
de ville, et une finale où tout le monde joue.

## Décision

- **Six villes** (le nombre de cases a changé, voir la dernière révision) : une à chaque coin, un port et une fête foraine au milieu des grands
  côtés. Debout sur un téléphone, couché sur la tablette : même graphe, deux dessins.
- **On entre au chiffre exact** (voir la révision du rythme). On choisit alors une catégorie **pas
  encore gagnée** (le premier arrivé seulement, voir la dernière révision) : bonne réponse, l'emblème est à soi et la tête du joueur reste sur la ville. Une ville ne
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
  dans l'image. Les couleurs, qui dépendent des catégories de la partie, et les
  têtes des gagnants sont dessinées par-dessus.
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

## Révision — On arrivait trop vite dans les villes

D'abord, on entrait dès que le dé suffisait, et le départ touchait deux villes. En partie : « on
arrive beaucoup trop vite dans les villes ». Simulé à quatre joueurs et 60 % de bonnes réponses,
en visant toujours la ville la plus proche :

| Règle | Lancers qui ouvrent une ville | Questions de route par ville | Cartes, 4 / 6 emblèmes |
| --- | --- | --- | --- |
| Dès que le dé suffit | 75 % / 66 % | 0,2 à 0,4 | 22 / 39 |
| Chiffre exact | 38 % / 33 % | 0,7 à 1,2 | 30 / 63 |
| **Chiffre exact, sans rue au centre** | **30 % / 27 %** | **1,8 à 2,1** | **47 / 87** |

La dernière est retenue. Un laissez-passer à gagner en route donnait un rythme proche, mais une
règle de plus à expliquer ; « tomber pile dessus », tout le monde connaît.

## Révision — Des routes égales, et des villes qui vivent

Trois demandes : « il faut le même nombre de cases entre les villes et les routes peuvent être en
courbe », « des villes plus petites, mais animées », et « on n'a pas compris les drapeaux ».

- **Quatre cases sur chacune des sept routes**, à la même distance l'une de l'autre : la courbe sert
  à cela, puisque deux villes ne sont pas toutes à la même distance. Simulé : trois cases donnent
  37 / 78 cartes, **quatre 42 / 90**, cinq 58 / 118 ; quatre garde le rythme réglé juste avant.
- **On part du port**, et non plus d'une case au milieu : elle aurait coupé une route en deux. Un
  cinq au premier lancer ouvre une ville ; c'est un lancer sur six.
- **34 cases**, rondes : une case carrée devait pivoter dans chaque virage.
- **Les villes sont réduites d'un cinquième**, et la grande roue, les bateaux, le moulin, l'horloge,
  les drapeaux et les passants bougent. Le fond est rendu sans eux ; chaque ville a sa planche de
  24 images, où ne restent que les points qui changent. La tablette joue la boucle sans arrêt, à huit
  images par seconde ; un téléphone six secondes, puis plus rien. Rien pendant une question, ni
  pour qui a demandé moins d'animations.
- **La tête du joueur remplace son fanion** sur une ville gagnée, et la légende le dit : un drapeau de
  couleur ne disait ni à qui il était, ni ce qu'il annonçait.
- **Le premier gagnant fixe le thème de la ville** (`cityThemes`), proposé par les joueurs : choisir sa
  catégorie à chaque visite était trop facile. Une ville libre laisse choisir ; ensuite l'étoile prend
  la couleur du thème, et la ville ne donne plus que cet emblème-là.
- **Un thème déjà pris ne s'offre plus ailleurs.** Deux villes au même thème en laisseraient un sans
  ville, et personne ne finirait. Un test joue trois cents parties au hasard pour le garantir.
  Simulée, la règle ne change pas la durée : elle retire du choix, pas des villes.
- **Les parties en cours suivent** : `roomStore` ramène une case disparue au départ et garde les
  villes déjà gagnées.

## Conséquences

- 42 cartes (médiane) avant la finale en quatre emblèmes, 90 en six ; la roue en demandait 77 et 131.
- La finale est un état à part (`src/server/finale.ts`) : elle ne passe ni par `resolveAnswer` ni
  par le lecteur de carte, et ses verdicts ne se corrigent pas.
- Une retouche du décor se ré-exporte ; déplacer une case à la main dans `citiesLayout.ts` la
  décalerait du dessin.
