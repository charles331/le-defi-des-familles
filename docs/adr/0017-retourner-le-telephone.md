# ADR 0017 — Retourner le téléphone pour lancer le dé

Statut : accepté, sensibilité à régler après essai sur de vrais téléphones

## Contexte

Demandé par le propriétaire du projet : avec la tablette au milieu de la table, retourner son
téléphone comme un gobelet et voir le dé rouler sur la tablette.

## Décision

- **On touche une fois, puis on retourne le téléphone, la main libre.** Sans ce toucher, poser
  son téléphone face contre la table lancerait le dé. Il vaut quinze secondes, pendant
  lesquelles le capteur est écouté : il ne coûte rien à la batterie le reste du temps.
- **Le pouce n'a plus à tenir le dé**, comme le voulait la première version : tourner le
  poignet en gardant le pouce au milieu de l'écran oblige à tenir le téléphone du bout des
  doigts. Signalé par le propriétaire du projet. Qui garde le pouce posé lance quand même.
- **Le dé du coin reste là.** Aucun tour ne dépend d'un capteur ou d'une autorisation.
- **Le geste fait le vol, le hasard fait la face** (ADR 0005). La vitesse donne la poussée, le
  côté où l'on verse donne l'écart de direction. Le serveur ne reçoit que ces deux nombres, déjà
  bornés ; les mesures ne quittent pas le téléphone.
- **Mode tablette seulement.** Ailleurs, celui qui retourne son écran ne voit plus le plateau.
- **Le geste s'explique une fois.** Chaque joueur voit comment lancer jusqu'à ce qu'il l'ait
  fait, puis plus jamais. L'appareil retient le prénom, car on peut jouer à plusieurs sur un
  téléphone ; retourner et glisser s'apprennent séparément.

## Conséquences

- `accelerometer` et `gyroscope` s'ouvrent à notre page seule dans la `Permissions-Policy` ;
  le magnétomètre reste fermé.
- Safari et Chrome demandent l'accord, après un toucher. Un accord ne prouve pas qu'un capteur
  existe : le gobelet n'apparaît qu'après une première mesure.
- On suit le haut du monde vu du téléphone, et non les angles bruts, qui sautent à la verticale.
- Les seuils (`phoneFlip.ts`) sont posés sans essai en main : ce sont eux qu'on réglera.
