# ADR 0013 — L'écran prend la couleur de celui qui a la main

Statut : accepté

## Contexte

Demande du propriétaire du projet : que le fond de tous les téléphones et de la
tablette change quand un joueur prend la main, avec sa couleur ou celle de la question.

## Décision

- **Le fond dit à qui c'est ; la carte dit quelle catégorie.** Joueurs et catégories
  partagent cinq teintes : un fond qui passerait de l'une à l'autre voudrait dire
  « Léa » ou « Géographie » selon le moment. La carte est donc encadrée de la couleur de
  sa catégorie, et porte une pastille avec l'avatar du joueur.
- **La couleur n'est jamais seule.** L'avatar l'accompagne en filigrane : deux joueurs
  peuvent avoir la même couleur, et bleu et violet se confondent pour un daltonien.
- **Une vague d'une seconde au changement de main, puis plus rien ne bouge.** Seules
  l'opacité et l'échelle s'animent ; une animation continue empêcherait la tablette de se
  reposer. Rien ne bloque le dé, et le mouvement réduit la supprime.
- **Aucun texte à même le fond**, hormis celui du dé, qui a un contour. La teinte est
  franche : `slate-400` y tomberait sous 4,5:1 dès 27 % de jaune.
- **Rien n'est révélé trop tôt.** Le fond ne dépend ni du dé, ni de la case, ni de la
  roue ; au tirage il attend le vainqueur *annoncé*, pas celui que le serveur connaît déjà.

## Conséquences

`TurnBackdrop` se déduit de l'état du serveur, sans minuterie : une correction de verdict
(ADR 0012) rend la main, et la couleur avec. Le serveur accepte tout hexadécimal, donc
`ambientColor` écarte le noir et le blanc.
