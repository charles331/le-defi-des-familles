# ADR 0018 — Le pion est la question : « La Question d'or »

Statut : accepté

## Contexte

Le propriétaire du projet trouvait que le camembert rappelait trop un jeu connu, et voulait que
le pion soit « l'emblème du jeu », avec « plus de valeur ». Une douzaine de formes dessinées à
plat ont été refusées. Trois pions modélisés en 3D ont alors été comparés par trois jurés qui
ignoraient qui avait fait quoi : le « ? » l'a emporté deux voix contre une, et a reçu les têtes
sculptées de son concurrent.

## Décision

- **Un « ? » d'émail à la couleur du joueur**, l'avatar sculpté dans sa boucle, six logements.
  Un emblème gagné s'y sertit ; au complet, le point s'allume.
- **Le camembert reste au choix de l'organisateur** (`settings.pawnStyle`), demandé par le
  propriétaire. Un seul pion par table : score, cases et fête le lisent dans `PawnStyleContext`.
- **Le mot « camembert » quitte l'écran** au profit d'« emblème », vrai pour les deux pions.
  Les identifiants internes (`camembert_joker`, `isCamembert`) restent : des parties sont
  sauvegardées avec.
- **La liste des joueurs montre les emblèmes en clair.** Sur un téléphone, le pion n'en laisse
  lire que les couleurs.
- **Des images, pas de 3D dans le jeu.** La batterie se joue au repos (ADR 0013) : 40 calques
  WebP superposés, environ 250 Ko pour une table de quatre, gardés un an en cache.

## Conséquences

- Une image modifiée change de dossier (`public/pion/1/` devient `2/`), sinon les appareils
  gardent l'ancienne. Sources et recette : `assets-source/pion/`.
- Un nouvel avatar, une nouvelle couleur ou une nouvelle catégorie demande son calque :
  `tests/pawnStyle.test.ts` échoue tant qu'il manque.
- Sur l'ambre, le cadre est en or blanc : l'or jaune s'y confondait avec le joueur.
- Aucune recherche d'antériorité n'a été faite sur la forme.
