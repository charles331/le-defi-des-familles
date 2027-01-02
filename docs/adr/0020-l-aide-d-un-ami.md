# ADR 0020 — Le bonus « L'aide d'un ami »

Statut : accepté

## Contexte

Demandé par le propriétaire du projet. Les autres bonus se jouent seul ; celui-ci fait participer
quelqu'un d'autre pendant une carte.

## Décision

- Pendant sa question, le joueur appelle **un ami de son choix**. L'ami touche la réponse qu'il
  donnerait, toute la table la voit, et **le joueur décide**. Sur une carte ouverte, il conseille à
  voix haute, comme lorsqu'un seul appareil circule.
- **Le chrono repart de zéro** : appeler à la dernière seconde ne servirait à rien.
- **Jamais le lecteur**, ni quelqu'un qui l'a été sur cette carte : il a la solution. À deux avec un
  lecteur, le bonus reste donc en poche.
- **L'appel ferme les paris**, et annule celui de l'ami : il pourrait mal conseiller pour le gagner.
- Un seul bonus par carte, comme les autres.
- Sur la roue, il prend le second quartier 50/50. Chaque lot a désormais le sien, et un seul
  quartier reste vide.

« L'appel à un ami » est évité : la formule évoque trop un jeu télévisé connu.

## Conséquences

- Le serveur ne reçoit que le choix de l'ami et le numéro de l'option conseillée, tous deux validés.
  Un conseil n'est jamais une réponse : il ne compte pas à la fin du temps.
- L'ami ne gagne rien. Un petit gain reste possible plus tard (`docs/idees.md`).
