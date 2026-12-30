# ADR 0012 — Revenir sur un verdict

- Statut : accepté
- Date : 2026-12-30
- Portée : réponse, tour, victoire (`src/server/verdictRevision.ts`)

## Contexte

Demandé en partie : pouvoir annuler une décision, surtout en Vrai/Faux où l'on touche
vite la mauvaise case, et laisser le lecteur revalider ou invalider une réponse quand le
temps a manqué. Un verdict était définitif dès le bouton « Valider » ou la fin du temps.

## Décision

1. **Avant de valider, « Annuler »** efface le choix sur le téléphone. Rien ne part au
   serveur.
2. **Après le verdict, seul le lecteur corrige**, dans les deux sens. La solution est
   alors à l'écran : celui qui répondait se donnerait raison. Sans mode lecteur, il n'y a
   donc pas de correction.
3. **Tant que la carte est affichée, puis quinze secondes.** Celui qui répond peut passer
   à la suite dès le verdict. Le recours se ferme dès que le dé est relancé : reprendre
   un lancer ferait sauter les pions de toute la table.
4. **On rejoue, on ne défait pas.** L'état d'avant le verdict est gardé (`answerUndo`) et
   `resolveAnswer` repasse dessus. Défaire score, camembert, joker, tour et victoire un à
   un aurait laissé un oubli.
5. **La table est prévenue** : « verdict corrigé » s'affiche sur tous les écrans.

## Conséquences

- `answerUndo` ne quitte pas le serveur et ne survit pas à un redémarrage. Le lecteur ne
  reçoit que `verdictRevision`, dont le délai est une durée et non une heure.
- Tout ce qui change l'ordre de la table ou lance le dé doit effacer `answerUndo`.
