# ADR 0014 — Ceux qui regardent parient

Statut : accepté, complété par l'ADR 0016 (en mode bonus, une série rapporte un tour de roue)

## Contexte

Pendant une carte, les téléphones des autres joueurs n'affichaient que « Zoé réfléchit… ».
À six, on attend cinq tours sur six.

## Décision

- **« Saura » ou « Saura pas »**, dévoilé au verdict. Aucun effet sur le score : le jeu
  reste une course aux camemberts, et parier contre quelqu'un ne doit rien rapporter.
- **Ni le joueur, ni le lecteur.** Le lecteur a la solution et tranche les cartes ouvertes.
  **Sauf à deux joueurs** : il n'y aurait jamais de pronostic, et c'est demandé par des joueuses qui
  jouent à deux. Le lecteur parie alors, avant d'avoir fini de lire comme tout le monde. Il connaît
  la solution, pas ce que l'autre sait ; sur une carte ouverte il juge aussi la réponse, mais à voix
  haute devant la seule autre personne de la table.
- **Secret jusqu'à la réponse.** Les écrans montrent *qui* a parié, le serveur ne leur
  envoie pas *quoi* : le pari de la table souffle, ou décourage.
- **Rien n'attend un pari**, et n'en pas poser est normal.
- **On parie une fois, pendant la lecture.** Révisé le 1er janvier 2027 : le pari se changeait
  jusqu'au verdict, et on pariait après avoir entendu la réponse. Il ferme désormais au départ
  du chrono ; sans temps de lecture, vingt secondes après le tirage.

- **Une mention à la fin** pour qui a le plus souvent vu juste (`predictionTally`), pas des
  points. Un verdict corrigé corrige aussi ce bilan.

## Conséquences

Le pari nomme sa carte (`questionId`) au lieu d'être effacé à chaque changement de phase :
il ne déborde pas sur la suivante, et une correction (ADR 0012) le retrouve.
