# ADR 0010 — Mode tablette : un plateau au milieu de la table, qui ne joue pas

- Statut : accepté
- Date : 2026-12-30
- Portée : création du salon, vue de l'état, écran de table

## Contexte

Demandé par le propriétaire du projet : poser une tablette au milieu de la table,
comme un vrai plateau. Le maître du jeu y lance la partie mais n'y joue pas ; chacun
joue sur son téléphone. L'état du jeu y est visible en permanence, avec la question
et jamais la réponse.

Jusqu'ici, l'organisateur était toujours un joueur.

## Décision

1. **La tablette n'a pas de siège.** Elle tient `hostSocketId` et un jeton de session,
   mais n'entre pas dans `gameState.players`. L'autre voie, un joueur marqué
   « spectateur », obligeait chaque règle à le sauter : ordre des tours, lecteur,
   tirage, absents, victoire. Un oubli aurait donné un tour à la tablette.
2. **Le serveur décide.** Il refuse à la tablette toute action de jeu et lui dit
   qu'elle est l'écran de table (`isTableScreen`, posé à chaque envoi). La solution ne
   part vers elle qu'après la réponse.
3. **Le mode se fixe à la création.** Le changer ensuite laisserait un organisateur
   assis, ou une tablette sans rôle. Il exclut le mode local.
4. **Le plateau n'est jamais recouvert** : la carte, la roue et les scores s'affichent
   à côté (paysage) ou dessous (portrait).
5. **La carte n'est plus masquée sur le téléphone de celui qui répond**, même en mode
   lecteur : toute la table la lit sur la tablette. Le lecteur garde seul la réponse.

## Conséquences

- `gameState.players` peut être vide. Si le dernier joueur s'en va, la table revient
  au salon.
- La tablette reste allumée (Screen Wake Lock) : la directive `screen-wake-lock` de
  l'en-tête Permissions-Policy passe à `self`.
- La question et les choix sont visibles de tous pendant la réflexion : c'est voulu.
- Deux joueurs de même couleur reçoivent des pions distincts à leur arrivée.
