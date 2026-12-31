# ADR 0016 — La série de pronostics et le bonus « Autre carte »

Statut : accepté

## Contexte

Demandé par le propriétaire du projet : qu'une suite de bons pronostics fasse tourner la roue,
et de nouveaux bonus, « sans briser la dynamique du jeu ».

## Décision

**Cinq pronostics justes d'affilée valent un tour de roue**, en mode bonus seulement.

- *D'affilée*, et non au total. Mesuré sur des parties simulées, la roue tourne environ 8 fois
  par 100 cartes. Cinq au total y ajouteraient 20 à 27 tours ; cinq d'affilée, 3 à 12.
- Seule une carte où l'on a parié compte : jouer, lire ou s'abstenir ne casse pas la série.
- La roue se lance **au début du prochain tour** du gagnant, avant le dé : personne n'attend.
- Aucun point, aucun camembert direct : l'ADR 0014 tient toujours, parier contre quelqu'un ne
  rapporte rien contre lui.
- Une correction du verdict rend la série d'avant. Lancer la roue clôt cette correction.

**« Autre carte » remplace la question**, même catégorie, même niveau, avec un vrai temps de
lecture. Il prend l'un des trois quartiers 50/50 : c'est le seul bonus de carte utile sur un
Vrai/Faux ou une question ouverte. Toujours un seul bonus par carte, la nouvelle comprise.

## Conséquences

- La question change au milieu de la phase `question`. Les paris sur la première carte
  s'annulent, et une réponse envoyée pour elle est ignorée (`questionId`).
- La roue des pronostics a son propre état (`predictionWheel`) : celui de la case Surprise
  retient le chrono d'une carte, et il n'y en a pas encore.
