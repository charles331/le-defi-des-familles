# ADR 0015 — Le chrono attend la fin de la lecture

Statut : accepté

## Contexte

Le chrono partait à l'ouverture de la carte. Lue à voix haute, une question longue, ou lue
par un enfant, mangeait le temps de celui qui répond.

## Décision

- **Le lecteur touche « J'ai fini de lire »**, et le chrono part pour toute la table.
- **Il part seul après vingt secondes.** Un oubli ne bloque personne.
- Seulement quand quelqu'un lit et qu'il y a un chrono. En pass & play, l'écran « passez
  l'appareil » jouait déjà ce rôle.
- **Répondre pendant la lecture est permis** : qui sait déjà n'a pas à attendre.
- Un lecteur parti avant la fin laisse au suivant une lecture entière.

## Conséquences

`questionStartTime` est posé **dans l'avenir**, sans minuterie : une pause le décale, un
redémarrage le garde, et chaque écran sait qu'on lit encore. Il peut donc dépasser l'heure
courante : tout calcul de temps écoulé doit se borner à zéro.
