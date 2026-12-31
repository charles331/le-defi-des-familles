# ADR 0011 — Des cartes adultes qui se jouent, ni étiquettes ni évidences

- Statut : accepté
- Date : 2026-12-30
- Portée : banque de questions ; `scripts/audit-questions.ts`, `src/data/questionRules.ts`

## Contexte

Une relecture à la main de la banque, alors que l'audit était vert, a montré cinq
défauts qu'aucune règle ne voyait :

1. **Des consignes de manuel.** « Quelle œuvre de cette liste porte la signature
   de… ? », « À quel courant rattache-t-on… ? » : plus de cent cartes d'art adultes
   ne demandaient que de coller une étiquette.
2. **Des réponses qui se devinent** : mauvais choix absurdes, ou tirés d'une même
   liste. « Renaissance » servait de mauvaise réponse à quinze cartes d'art.
3. **Des cartes adultes qui recopient un niveau inférieur**, à quelques mots près.
4. **Des Vrai/Faux presque toujours vrais** : 57 sur 75. Répondre « Vrai » sans lire
   était la meilleure stratégie.
5. **Quelques erreurs de fait.**

## Décision

Environ 350 cartes sont réécrites, à volume constant (`qualiteRewrites.ts`). La
consigne du propriétaire du projet fixe le niveau : **jouable, mais pas trop
facile**. Une carte garde son sujet et pose une question dont la réponse se trouve en
réfléchissant — le nom passe dans l'énoncé, on interroge l'œuvre, son histoire, une
anecdote — face à trois choix qu'on pourrait défendre à table.

L'audit gagne trois règles :

| Règle | Seuil |
| --- | --- |
| Consigne de manuel (`isTextbookPrompt`), niveau adulte | aucune |
| Même mauvais choix, par catégorie adulte, nombres exclus | 8 fois au plus |
| Part de « Vrai » par niveau | entre 40 % et 60 % |

`isTextbookPrompt` vise le sujet **vague** (« quelle création est associée à… »), pas
le mot « associé » : « quel gâteau chinois est associé à la fête de la
Mi-Automne ? » décrit ce qu'on cherche et reste une bonne carte.

## Ce que l'audit ne sait toujours pas voir

- **Un fait faux.** Les cartes neuves ont été relues par des relecteurs indépendants,
  qui en ont corrigé une quarantaine ; une centaine de faits ont été recherchés
  en ligne, les autres relus de mémoire. Une légende se raconte avec « raconte-t-on ».
- **Le report d'un niveau à l'autre par paraphrase.** Un rapprochement plus sévère
  signalait quarante-six paires, dont une quinzaine seulement étaient de vrais
  doublons. En faire une règle aurait condamné des cartes saines : cela reste une
  relecture à faire à l'œil.
